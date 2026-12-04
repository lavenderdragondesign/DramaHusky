// admin/live-preview/draft-state.js — shared draft state for Live Design Studio.
//
// Pure logic, no DOM: the admin shell (P1-A) and the preview pane share
// one instance. The pane wires undo/redo/reset buttons to it; the shell's
// settings editors call set()/patch() as the user edits.
//
// MODEL
//   original  — storefront defaults (shared/config-schema.js). Never mutated.
//   published — the live published config (GET /ldd-control/settings).
//               Never mutated by this module.
//   draft     — the working copy. Starts as a clone of `published`.
//               Only the draft is sent to the preview session and, on
//               explicit Publish, to PUT /ldd-control/settings.
//   dirty     — draft differs from published (deep comparison).
//
// HISTORY: every set()/patch() pushes the pre-change draft onto the undo
// stack (capped at maxHistory, default 100) and clears the redo stack.
// undo()/redo() swap snapshots. resetToPublished()/resetToOriginal() are
// themselves undoable (they push history too).
//
// Keys are addressed by dotted path ('neonAccent', 'cart.modalCopy') so
// the nested cart.* namespace works the same as flat keys. Values are
// stored as given; validation happens server-side (normalize() on session
// create / settings save) — this module never silently rewrites a value.
// Config values are JSON-safe, so snapshots are JSON clones.

export function cloneConfig(c) {
  return c == null ? c : JSON.parse(JSON.stringify(c));
}

function getPath(obj, path) {
  const parts = String(path).split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return cur;
}

function setPath(obj, path, value) {
  const parts = String(path).split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (cur[p] == null || typeof cur[p] !== 'object' || Array.isArray(cur[p])) cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Flat diff with dotted paths. Recurses into plain objects; arrays and
// scalars compare by JSON. Used by the compare panel and the dirty check.
export function diffConfigs(a, b, prefix = '') {
  const out = [];
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const k of keys) {
    const path = prefix ? `${prefix}.${k}` : k;
    const av = a ? a[k] : undefined;
    const bv = b ? b[k] : undefined;
    const bothObjects = av && bv && typeof av === 'object' && typeof bv === 'object'
      && !Array.isArray(av) && !Array.isArray(bv);
    if (bothObjects) {
      out.push(...diffConfigs(av, bv, path));
    } else if (!deepEqual(av, bv)) {
      out.push({ path, from: av, to: bv });
    }
  }
  return out;
}

export function createDraftState({ original, published, maxHistory = 100 } = {}) {
  if (!original || !published) throw new Error('createDraftState requires { original, published }');
  const originalSnap = cloneConfig(original);
  const publishedSnap = cloneConfig(published);
  let draft = cloneConfig(publishedSnap);
  let past = [];
  let future = [];
  let version = 0;
  const listeners = new Set();
  const emit = () => { for (const fn of [...listeners]) { try { fn(api); } catch { /* listener errors must not break state */ } } };

  const pushHistory = () => {
    past.push(cloneConfig(draft));
    if (past.length > maxHistory) past.shift();
    future = [];
  };

  const api = {
    get original() { return cloneConfig(originalSnap); },
    get published() { return cloneConfig(publishedSnap); },
    get draft() { return cloneConfig(draft); },
    get version() { return version; },
    get dirty() { return !deepEqual(draft, publishedSnap); },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    get undoDepth() { return past.length; },
    get redoDepth() { return future.length; },

    // Number of keys that differ from published (for the unsaved badge).
    get changedCount() { return diffConfigs(publishedSnap, draft).length; },

    // Full diff lists, for the compare panel.
    diffVsPublished() { return diffConfigs(publishedSnap, draft); },
    diffVsOriginal() { return diffConfigs(originalSnap, draft); },
    diffPublishedVsOriginal() { return diffConfigs(originalSnap, publishedSnap); },

    get(key) { return getPath(draft, key); },

    set(path, value) {
      if (deepEqual(getPath(draft, path), value)) return api;
      pushHistory();
      setPath(draft, path, value);
      version += 1;
      emit();
      return api;
    },

    // Shallow-merge a partial config into the draft (top-level keys;
    // `cart` is deep-merged one level so a partial cart patch does not
    // wipe the other cart keys).
    patch(partial) {
      if (!partial || typeof partial !== 'object') return api;
      const next = cloneConfig(draft);
      for (const [k, v] of Object.entries(partial)) {
        if (k === 'cart' && v && typeof v === 'object' && !Array.isArray(v)) {
          next.cart = { ...(next.cart || {}), ...v };
        } else {
          next[k] = v;
        }
      }
      if (deepEqual(next, draft)) return api;
      pushHistory();
      draft = next;
      version += 1;
      emit();
      return api;
    },

    // Replace the whole draft (e.g. loading a preset or an import).
    replace(nextDraft) {
      if (!nextDraft || typeof nextDraft !== 'object') return api;
      const next = cloneConfig(nextDraft);
      if (deepEqual(next, draft)) return api;
      pushHistory();
      draft = next;
      version += 1;
      emit();
      return api;
    },

    undo() {
      if (!past.length) return false;
      future.push(cloneConfig(draft));
      draft = past.pop();
      version += 1;
      emit();
      return true;
    },

    redo() {
      if (!future.length) return false;
      past.push(cloneConfig(draft));
      draft = future.pop();
      version += 1;
      emit();
      return true;
    },

    resetToPublished() {
      if (deepEqual(draft, publishedSnap)) return false;
      pushHistory();
      draft = cloneConfig(publishedSnap);
      version += 1;
      emit();
      return true;
    },

    resetToOriginal() {
      if (deepEqual(draft, originalSnap)) return false;
      pushHistory();
      draft = cloneConfig(originalSnap);
      version += 1;
      emit();
      return true;
    },

    // Called after a successful publish: the published snapshot becomes
    // the draft, history is kept (so publish itself is undoable in the
    // draft sense) but dirty clears.
    markPublished(newPublished) {
      const next = cloneConfig(newPublished || draft);
      // Replace the published snapshot in place (closure variable swap).
      for (const k of Object.keys(publishedSnap)) delete publishedSnap[k];
      Object.assign(publishedSnap, next);
      draft = cloneConfig(next);
      version += 1;
      emit();
      return api;
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return api;
}
