// admin/live-preview/preview-pane.js — Live Design Studio preview pane.
//
// MOUNT CONTRACT (for the P1-A admin shell — see README.md in this folder):
//   mountLivePreview(container, {
//     draftState,            // required: createDraftState() instance (shared
//                            //   with the shell's settings editors)
//     createSession,         // required: async (draft, mode) => { expiresAt }
//                            //   — P1-A implements this as POST
//                            //   /ldd-preview/session with the admin Bearer
//                            //   token. The pane calls it (debounced) on
//                            //   every draft/mode change.
//     revokeSession,         // optional: async () => void (DELETE session)
//     onPublish,             // required: async (draft) => publishedConfig
//                            //   — P1-A implements the explicit publish
//                            //   (PUT /ldd-control/settings). The pane only
//                            //   calls it from the Publish button.
//     onSelect,              // optional: (selection) => void — click-to-edit
//                            //   hit { component, label, keys[] }.
//     onBlocked,             // optional: (block) => void — a real action was
//                            //   blocked inside the preview.
//     onError,               // optional: (error) => void — session/save errors.
//     initialPath,           // optional, default '/'
//     previewBase,           // optional, default '/ldd-preview'
//   })
// Returns { el, destroy(), getState(), refresh() }.
//
// WHAT THE PANE DOES
//  - Renders the preview toolbar + resizable split + <iframe> for the real
//    storefront preview (same-origin framing; sandbox without
//    allow-top-navigation so the preview can never navigate the admin).
//  - Viewport presets (desktop 1280 / tablet 768 / mobile 390) + fullscreen.
//  - Page navigation (home, collections, product detail, extra pages) —
//    the draft persists server-side in the preview session, so navigation
//    never loses unsaved changes.
//  - Light/dark preview, animation replay, simulated cart state
//    (empty/populated/unknown), click-to-edit arm/disarm.
//  - Original / published / draft compare: a mode select switches which
//    config the iframe renders; a compare panel shows the per-key diff.
//  - Undo/redo/reset wired to the shared draftState; unsaved badge shows
//    the changed-key count; Publish is explicit and disabled when clean.
//  - Draft apply flow: on draft change (debounced 350 ms) the pane calls
//    createSession(draft, mode) and then posts dh-preview:apply to the
//    iframe; the bridge reloads and the worker re-renders with the new
//    draft. If session creation FAILS, the pane reports the error and
//    keeps the last-good preview — it never reloads onto a stale draft
//    and never touches published settings.
//  - All postMessages are validated (origin === location.origin,
//    event.source === the iframe window, schema via
//    shared/preview-protocol.js). No message carries a secret or token.

import { PREVIEW_MESSAGE_TYPES, validatePreviewMessage, isAllowedPreviewPath } from '../../shared/preview-protocol.js';
import { renderCompareTable } from './compare.js';

export const VIEWPORTS = Object.freeze({
  desktop: { label: 'Desktop', width: null }, // full pane width
  tablet: { label: 'Tablet', width: 768 },
  mobile: { label: 'Mobile', width: 390 },
});

export const PREVIEW_PAGES = Object.freeze([
  { path: '/', label: 'Homepage' },
  { path: '/collections', label: 'Collections' },
  { path: '/products/escape-artist-husky-tee-5515361', label: 'Product detail (sample)' },
  { path: '/about', label: 'About' },
  { path: '/faq', label: 'FAQ' },
  { path: '/shipping', label: 'Shipping' },
  { path: '/blog', label: 'Blog' },
]);

const APPLY_DEBOUNCE_MS = 350;
const MIN_PANE_WIDTH = 320;
const MAX_PANE_WIDTH = 1400;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

export function mountLivePreview(container, opts = {}) {
  const draftState = opts.draftState;
  if (!draftState) throw new Error('mountLivePreview requires opts.draftState');
  if (typeof opts.createSession !== 'function') throw new Error('mountLivePreview requires opts.createSession(draft, mode)');
  if (typeof opts.onPublish !== 'function') throw new Error('mountLivePreview requires opts.onPublish(draft)');
  const previewBase = opts.previewBase || '/ldd-preview';
  const onSelect = opts.onSelect || (() => {});
  const onBlocked = opts.onBlocked || (() => {});
  const onError = opts.onError || (() => {});

  let viewport = 'desktop';
  let fullscreen = false;
  let theme = 'light';
  let editMode = true;
  let cartState = 'empty';
  let compareMode = 'draft'; // 'draft' | 'published' | 'original'
  let compareOpen = false;
  let iframeReady = false;
  let pendingPath = opts.initialPath && isAllowedPreviewPath(opts.initialPath) ? opts.initialPath : '/';
  let currentPath = pendingPath;
  let destroyed = false;
  let applyTimer = 0;
  let sessionBusy = false;

  // ---- DOM ---------------------------------------------------------------
  const root = el('div', 'dh-live-preview');
  root.dataset.viewport = viewport;

  const toolbar = el('div', 'dh-lp-toolbar');

  const pageSelect = el('select', 'dh-lp-page');
  pageSelect.setAttribute('aria-label', 'Preview page');
  for (const p of PREVIEW_PAGES) {
    const o = document.createElement('option');
    o.value = p.path;
    o.textContent = p.label;
    pageSelect.appendChild(o);
  }
  pageSelect.value = pendingPath;

  const viewportGroup = el('div', 'dh-lp-viewport-group');
  viewportGroup.setAttribute('role', 'group');
  viewportGroup.setAttribute('aria-label', 'Viewport');
  const viewportButtons = {};
  for (const [key, v] of Object.entries(VIEWPORTS)) {
    const b = el('button', 'dh-lp-btn dh-lp-viewport-btn', v.label);
    b.type = 'button';
    b.dataset.viewport = key;
    b.setAttribute('aria-pressed', key === viewport ? 'true' : 'false');
    b.addEventListener('click', () => setViewport(key));
    viewportGroup.appendChild(b);
    viewportButtons[key] = b;
  }
  const fullscreenBtn = el('button', 'dh-lp-btn', 'Fullscreen');
  fullscreenBtn.type = 'button';
  fullscreenBtn.setAttribute('aria-pressed', 'false');
  fullscreenBtn.addEventListener('click', () => setFullscreen(!fullscreen));

  const themeBtn = el('button', 'dh-lp-btn', 'Dark preview');
  themeBtn.type = 'button';
  themeBtn.setAttribute('aria-pressed', 'false');
  themeBtn.addEventListener('click', () => setTheme(theme === 'light' ? 'dark' : 'light'));

  const editBtn = el('button', 'dh-lp-btn', 'Click-to-edit: on');
  editBtn.type = 'button';
  editBtn.setAttribute('aria-pressed', 'true');
  editBtn.addEventListener('click', () => setEditMode(!editMode));

  const replayBtn = el('button', 'dh-lp-btn', 'Replay animations');
  replayBtn.type = 'button';
  replayBtn.addEventListener('click', () => { postToPreview({ type: PREVIEW_MESSAGE_TYPES.REPLAY }); setStatus('Animations replayed.'); });

  const cartSelect = el('select', 'dh-lp-cart');
  cartSelect.setAttribute('aria-label', 'Simulated cart state');
  for (const [v, label] of [['empty', 'Cart: empty'], ['populated', 'Cart: populated'], ['unknown', 'Cart: unknown']]) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = label;
    cartSelect.appendChild(o);
  }
  cartSelect.value = cartState;
  cartSelect.addEventListener('change', () => setCartState(cartSelect.value));

  const modeSelect = el('select', 'dh-lp-mode');
  modeSelect.setAttribute('aria-label', 'Preview config');
  for (const [v, label] of [['draft', 'Draft'], ['published', 'Published'], ['original', 'Original']]) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = label;
    modeSelect.appendChild(o);
  }
  modeSelect.value = compareMode;
  modeSelect.addEventListener('change', () => setCompareMode(modeSelect.value));

  const compareBtn = el('button', 'dh-lp-btn', 'Compare');
  compareBtn.type = 'button';
  compareBtn.setAttribute('aria-pressed', 'false');
  compareBtn.addEventListener('click', () => setCompareOpen(!compareOpen));

  const undoBtn = el('button', 'dh-lp-btn', 'Undo');
  undoBtn.type = 'button';
  undoBtn.addEventListener('click', () => { if (draftState.undo()) setStatus('Undid last change.'); });
  const redoBtn = el('button', 'dh-lp-btn', 'Redo');
  redoBtn.type = 'button';
  redoBtn.addEventListener('click', () => { if (draftState.redo()) setStatus('Redid last change.'); });
  const resetBtn = el('button', 'dh-lp-btn', 'Reset to published');
  resetBtn.type = 'button';
  resetBtn.addEventListener('click', () => { if (draftState.resetToPublished()) setStatus('Draft reset to published settings.'); });

  const dirtyBadge = el('span', 'dh-lp-dirty', '');
  dirtyBadge.setAttribute('role', 'status');
  const publishBtn = el('button', 'dh-lp-btn dh-lp-publish', 'Publish');
  publishBtn.type = 'button';
  publishBtn.addEventListener('click', publish);

  toolbar.append(pageSelect, viewportGroup, fullscreenBtn, themeBtn, editBtn, replayBtn, cartSelect, modeSelect, compareBtn, undoBtn, redoBtn, resetBtn, dirtyBadge, publishBtn);

  const comparePanel = el('div', 'dh-lp-compare');
  comparePanel.hidden = true;
  const compareBody = el('div', 'dh-lp-compare-body');
  comparePanel.appendChild(compareBody);

  const body = el('div', 'dh-lp-body');
  const resizeHandle = el('div', 'dh-lp-resize-handle');
  resizeHandle.setAttribute('role', 'separator');
  resizeHandle.setAttribute('aria-label', 'Resize preview pane');
  resizeHandle.tabIndex = 0;
  const frame = el('div', 'dh-lp-frame');
  const iframe = document.createElement('iframe');
  iframe.className = 'dh-lp-iframe';
  iframe.title = 'Live storefront preview';
  // Same-origin framing is required for the postMessage protocol and the
  // preview cookie; allow-scripts + allow-forms only. Deliberately NO
  // allow-top-navigation: the preview must never navigate the admin, and
  // NO allow-popups: share links open in the preview, not new windows.
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  frame.appendChild(iframe);
  body.append(resizeHandle, frame);

  const status = el('div', 'dh-lp-status');
  status.setAttribute('role', 'status');

  root.append(toolbar, comparePanel, body, status);
  container.appendChild(root);

  // ---- helpers -------------------------------------------------------------
  function setStatus(text) {
    status.textContent = text;
  }

  function postToPreview(msg) {
    if (!iframe.contentWindow) return false;
    try {
      iframe.contentWindow.postMessage(msg, window.location.origin);
      return true;
    } catch { return false; }
  }

  function refreshChrome() {
    for (const [key, b] of Object.entries(viewportButtons)) b.setAttribute('aria-pressed', key === viewport ? 'true' : 'false');
    root.dataset.viewport = viewport;
    frame.style.width = VIEWPORTS[viewport].width ? `${VIEWPORTS[viewport].width}px` : '';
    fullscreenBtn.setAttribute('aria-pressed', String(fullscreen));
    root.classList.toggle('dh-lp-fullscreen', fullscreen);
    fullscreenBtn.textContent = fullscreen ? 'Exit fullscreen' : 'Fullscreen';
    themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
    themeBtn.textContent = theme === 'dark' ? 'Light preview' : 'Dark preview';
    editBtn.setAttribute('aria-pressed', String(editMode));
    editBtn.textContent = `Click-to-edit: ${editMode ? 'on' : 'off'}`;
    compareBtn.setAttribute('aria-pressed', String(compareOpen));
    comparePanel.hidden = !compareOpen;
    undoBtn.disabled = !draftState.canUndo;
    redoBtn.disabled = !draftState.canRedo;
    const changed = draftState.changedCount;
    dirtyBadge.textContent = draftState.dirty ? `Unsaved changes (${changed} setting${changed === 1 ? '' : 's'})` : 'All changes saved';
    dirtyBadge.classList.toggle('dh-lp-dirty-on', draftState.dirty);
    publishBtn.disabled = !draftState.dirty;
    if (compareOpen) {
      renderCompareTable(compareBody, {
        original: draftState.original,
        published: draftState.published,
        draft: draftState.draft,
      });
    }
  }

  function setViewport(key) {
    if (!VIEWPORTS[key] || key === viewport) return;
    viewport = key;
    refreshChrome();
    setStatus(`Viewport: ${VIEWPORTS[key].label}${VIEWPORTS[key].width ? ` (${VIEWPORTS[key].width}px)` : ''}.`);
  }

  function setFullscreen(on) {
    fullscreen = on;
    refreshChrome();
  }

  function setTheme(next) {
    theme = next;
    refreshChrome();
    if (iframeReady) postToPreview({ type: PREVIEW_MESSAGE_TYPES.THEME, theme });
    setStatus(`Preview theme: ${theme}.`);
  }

  function setEditMode(on) {
    editMode = on;
    refreshChrome();
    postToPreview({ type: PREVIEW_MESSAGE_TYPES.EDIT_MODE, enabled: on });
  }

  function setCartState(state) {
    cartState = state;
    cartSelect.value = state;
    postToPreview({ type: PREVIEW_MESSAGE_TYPES.CART_STATE, state });
    setStatus(`Simulated cart state: ${state} (preview only — no real cart touched).`);
  }

  async function setCompareMode(mode) {
    if (!['draft', 'published', 'original'].includes(mode) || mode === compareMode) return;
    compareMode = mode;
    modeSelect.value = mode;
    refreshChrome();
    await applyDraft(true);
    setStatus(`Previewing ${mode} settings.`);
  }

  function setCompareOpen(open) {
    compareOpen = open;
    refreshChrome();
  }

  // ---- draft apply ---------------------------------------------------------
  // (Re)create the server-side preview session for the current draft/mode,
  // then tell the bridge to reload. Debounced for typing-speed edits.
  // On failure the last-good preview stays put and the error is reported;
  // published settings are never touched by this path.
  async function applyDraft(immediate = false) {
    if (destroyed) return;
    if (!immediate) {
      window.clearTimeout(applyTimer);
      applyTimer = window.setTimeout(() => { void applyDraft(true); }, APPLY_DEBOUNCE_MS);
      return;
    }
    if (sessionBusy) {
      // A session create is already in flight; re-run after it lands so
      // the newest draft wins (no overlapping creates).
      window.clearTimeout(applyTimer);
      applyTimer = window.setTimeout(() => { void applyDraft(true); }, APPLY_DEBOUNCE_MS);
      return;
    }
    sessionBusy = true;
    try {
      await opts.createSession(draftState.draft, compareMode);
      if (destroyed) return;
      if (iframeReady) {
        postToPreview({ type: PREVIEW_MESSAGE_TYPES.APPLY, draftVersion: draftState.version });
      } else {
        loadPreview();
      }
      setStatus(draftState.dirty ? 'Draft applied to preview (unsaved).' : 'Preview up to date.');
    } catch (err) {
      const msg = err && err.message ? err.message : 'unknown error';
      setStatus(`Could not update the preview (${msg}). Published settings unchanged; the last preview is still shown.`);
      onError(err instanceof Error ? err : new Error(msg));
    } finally {
      sessionBusy = false;
    }
  }

  function loadPreview() {
    iframe.src = previewBase + currentPath;
  }

  async function publish() {
    if (!draftState.dirty) return;
    publishBtn.disabled = true;
    setStatus('Publishing…');
    try {
      const published = await opts.onPublish(draftState.draft);
      draftState.markPublished(published || draftState.draft);
      refreshChrome();
      await applyDraft(true);
      setStatus('Published. The preview now shows the live settings.');
    } catch (err) {
      const msg = err && err.message ? err.message : 'unknown error';
      setStatus(`Publish failed (${msg}). Your draft is intact — nothing was saved.`);
      onError(err instanceof Error ? err : new Error(msg));
      publishBtn.disabled = false;
    }
  }

  // ---- preview navigation ----------------------------------------------------
  pageSelect.addEventListener('change', () => {
    const path = pageSelect.value;
    if (!isAllowedPreviewPath(path)) return;
    currentPath = path;
    if (iframeReady) {
      postToPreview({ type: PREVIEW_MESSAGE_TYPES.NAVIGATE, path });
    } else {
      loadPreview();
    }
    setStatus(`Previewing ${path}.`);
  });

  // ---- resize handle (drag the split) ---------------------------------------
  let resizing = false;
  resizeHandle.addEventListener('pointerdown', (e) => {
    resizing = true;
    try { resizeHandle.setPointerCapture(e.pointerId); } catch { /* jsdom / older browsers: move events still arrive on the handle */ }
    e.preventDefault();
  });
  resizeHandle.addEventListener('pointermove', (e) => {
    if (!resizing) return;
    const rect = root.getBoundingClientRect();
    // The handle sits on the pane's left edge: dragging it left widens the
    // pane. Width is applied to the root so the admin flex layout follows.
    const newWidth = Math.max(MIN_PANE_WIDTH, Math.min(MAX_PANE_WIDTH, rect.width + (rect.left - e.clientX)));
    root.style.width = `${newWidth}px`;
  });
  const endResize = () => { resizing = false; };
  resizeHandle.addEventListener('pointerup', endResize);
  resizeHandle.addEventListener('pointercancel', endResize);

  // ---- inbound messages -------------------------------------------------------
  function onMessage(e) {
    if (e.origin !== window.location.origin) return;
    if (e.source !== iframe.contentWindow) return;
    const msg = validatePreviewMessage(e.data);
    if (!msg) return;
    switch (msg.type) {
      case PREVIEW_MESSAGE_TYPES.READY:
        iframeReady = true;
        currentPath = msg.path;
        if (pageSelect.value !== msg.path && PREVIEW_PAGES.some((p) => p.path === msg.path)) pageSelect.value = msg.path;
        setStatus('Preview ready.');
        break;
      case PREVIEW_MESSAGE_TYPES.NAVIGATED:
        currentPath = msg.path;
        if (PREVIEW_PAGES.some((p) => p.path === msg.path)) pageSelect.value = msg.path;
        break;
      case PREVIEW_MESSAGE_TYPES.SELECTED:
        onSelect({ component: msg.component, label: msg.label, keys: msg.keys });
        setStatus(`Selected: ${msg.label} — edit ${msg.keys.slice(0, 3).join(', ')}${msg.keys.length > 3 ? ` (+${msg.keys.length - 3} more)` : ''}.`);
        break;
      case PREVIEW_MESSAGE_TYPES.BLOCKED:
        onBlocked({ kind: msg.kind, detail: msg.detail });
        setStatus(`Preview blocked a real action (${msg.kind}) — nothing left the preview.`);
        break;
      case PREVIEW_MESSAGE_TYPES.ERROR:
        setStatus(`Preview reported an error: ${msg.message}`);
        onError(new Error(msg.message));
        break;
      case PREVIEW_MESSAGE_TYPES.PONG:
        break;
      default:
        break;
    }
  }
  window.addEventListener('message', onMessage);

  // ---- draft subscription -------------------------------------------------------
  const unsubscribe = draftState.subscribe(() => {
    refreshChrome();
    // Mode 'draft' follows edits; published/original views are snapshots
    // and do not re-apply on edit (the user is comparing, not editing).
    if (compareMode === 'draft') void applyDraft(false);
  });

  // ---- boot ---------------------------------------------------------------------
  refreshChrome();
  setStatus('Creating preview session…');
  void applyDraft(true);

  return {
    el: root,
    getState() {
      return { viewport, fullscreen, theme, editMode, cartState, compareMode, compareOpen, dirty: draftState.dirty, changedCount: draftState.changedCount, currentPath, iframeReady };
    },
    refresh() { refreshChrome(); },
    destroy() {
      destroyed = true;
      window.clearTimeout(applyTimer);
      window.removeEventListener('message', onMessage);
      unsubscribe();
      if (typeof opts.revokeSession === 'function') {
        try { void opts.revokeSession().catch(() => {}); } catch { /* revoke is best-effort */ }
      }
      root.remove();
    },
  };
}
