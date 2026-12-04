// storefront/src/clients/size-chart.js — sizeChartClient.
// Ported from STOREFRONT_ORIGINAL.js lines 5969–5979.
// On product pages, finds the native "Find my size" trigger and adds a
// DramaHusky trigger that opens #dh-size-dialog (Gildan 5000, S–3XL) with
// Inches/Centimeters unit toggle, backdrop-click + close-button dismiss,
// focus returned to the trigger on close. Never opens over another dialog.
//
// OPEN ITEM (P0, see docs/PARITY.md): the original embeds the two chart
// images as ~1.1 MB of inline data:image/webp in line 5976. Per
// ARCHITECTURE.md principle 2 (no base64 assets in Worker code) the P0 port
// references same-origin asset URLs instead, served by the worker route
// /assets/size-chart/* (storefront/src/index.js step 2b), which 302s to the
// versioned GitHub-raw URL — the same pattern as the Beans aliases. The
// chart image files exist in the repo at
//   assets/size-chart/gildan-5000-in.webp
//   assets/size-chart/gildan-5000-cm.webp
// (exported from the originals' embedded images). They are NOT on the
// `studio-v1.8-dev` branch yet (binary push is not possible from the
// sandbox) — until they are pushed there, the 302 target 404s upstream and
// the dialog opens with the image alt text + the "reference only" note, and
// logs a console warning. At the v1.8 merge, flip SIZE_CHART_BRANCH in
// storefront/src/assets.js from 'studio-v1.8-dev' to 'main'.

export const SIZE_CHART_ASSETS = {
  in: '/assets/size-chart/gildan-5000-in.webp',
  cm: '/assets/size-chart/gildan-5000-cm.webp',
};

export function sizeChartClient() {
  if (window.__dhSizeChart) return;
  window.__dhSizeChart = true;
  let trigger = null, dialog = null, queued = false;
  const allowed = () => /^\/products\/[^/]+\/?$/.test(location.pathname);
  const find = () => [...document.querySelectorAll('button,a,[role=button]')].find(n => n.textContent.trim().toLowerCase() === 'find my size' && !n.closest('dialog,[role=dialog]'));
  function open() {
    if (!allowed() || !find() || document.querySelector('dialog[open],[aria-modal=true]')) return;
    dialog?.remove();
    dialog = document.createElement('dialog');
    dialog.id = 'dh-size-dialog';
    dialog.setAttribute('aria-labelledby', 'dh-size-title');
    dialog.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;gap:8px;margin:0 0 8px;position:relative;padding-inline:36px"><h2 id="dh-size-title" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">Size Chart</h2><button type="button" aria-label="Close" style="position:absolute;right:0;top:0;padding:5px 9px">✕</button><button type="button" data-unit="in" aria-pressed="true">Inches</button><button type="button" data-unit="cm" aria-pressed="false">Centimeters</button></div><img class="dh-beans" style="width:100%;height:auto;max-height:calc(100dvh - 92px);object-fit:contain;margin:0 auto" alt="Gildan 5000 size chart in inches" src="${SIZE_CHART_ASSETS.in}"><p>Gildan 5000 reference only. Garment measurements, not body measurements.</p>`;
    const charts = SIZE_CHART_ASSETS;
    const render = (unit) => {
      const img = dialog.querySelector('img');
      img.src = charts[unit];
      img.alt = 'Gildan 5000 size chart in ' + (unit === 'cm' ? 'centimeters' : 'inches');
      for (const b of dialog.querySelectorAll('[data-unit]')) b.setAttribute('aria-pressed', String(b.dataset.unit === unit));
    };
    dialog.querySelector('[aria-label=Close]').onclick = () => dialog.close();
    for (const b of dialog.querySelectorAll('[data-unit]')) b.onclick = () => render(b.dataset.unit);
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
      }
    });
    dialog.addEventListener('close', () => { dialog.remove(); trigger?.focus(); });
    document.body.append(dialog);
    dialog.showModal();
    // Warn once if the chart assets are not yet in the repo.
    fetch(SIZE_CHART_ASSETS.in, { method: 'HEAD' }).then(r => { if (!r.ok) console.warn('[DramaHusky] size-chart asset missing:', SIZE_CHART_ASSETS.in); }).catch(() => {});
  }
  function sync() {
    queued = false;
    const native = allowed() ? find() : null;
    const options = [...document.querySelectorAll('[data-testid="size-option"]')];
    if (!native || !options.length) { trigger?.remove(); trigger = null; return; }
    if (!trigger) {
      trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.id = 'dh-size-link';
      trigger.className = 'ldd-native-size-help';
      trigger.textContent = 'Size chart';
      trigger.onclick = open;
      native.after(trigger);
    }
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(sync); } }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('popstate', schedule);
  schedule();
}

export default sizeChartClient;
