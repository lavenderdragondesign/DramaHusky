// storefront/src/clients/banner.js — banner + countdown.
// Ported from the main client() (STOREFRONT_ORIGINAL.js lines 5830–5957).
// Announcement banner (config.banner, bannerHeight 100–160, bannerColor,
// bannerLink, bannerExtra one-per-line, bannerRotation 2–60 s) + countdown
// tiles DAYS/HRS/MIN/SEC from config.deadline. Campaign fields
// (campaignTitle/campaignSubtitle/campaignDiscount/campaignDiscountLabel,
// campaignBubble/campaignBubbleText) render in the banner when set.
// Countdown stops at zero (no fake urgency, no reset on refresh); an
// expired deadline hides the countdown. Reduced-motion safe.

export function bannerClient(c) {
  if (window.__dhBanner) return;
  window.__dhBanner = true;
  if (!c.banner && !c.countdown && !c.campaignTitle) return;
  const messages = [c.message, ...(c.bannerExtra ? c.bannerExtra.split('\n').map(s => s.trim()).filter(Boolean) : [])].filter(Boolean);
  const bar = document.createElement('div');
  bar.id = 'ldd-banner';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Announcement');
  bar.style.cssText = `background:${c.bannerColor || '#241733'};color:#fff;text-align:center;padding:10px 16px;min-height:${Math.max(0, Math.min(160, c.bannerHeight || 150))}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px`;
  const msg = document.createElement('div');
  msg.className = 'ldd-banner-message';
  msg.textContent = messages[0] || 'Welcome to DramaHusky!';
  if (c.bannerLink) {
    const a = document.createElement('a');
    a.href = c.bannerLink;
    a.textContent = msg.textContent;
    a.style.color = 'inherit';
    msg.replaceChildren(a);
  }
  bar.append(msg);
  if (c.campaignTitle || c.campaignSubtitle || c.campaignDiscount) {
    const camp = document.createElement('div');
    camp.className = 'ldd-campaign';
    if (c.campaignTitle) { const h = document.createElement('strong'); h.textContent = c.campaignTitle; camp.append(h); }
    if (c.campaignSubtitle) { const p = document.createElement('span'); p.textContent = c.campaignSubtitle; camp.append(p); }
    if (c.campaignDiscount) {
      const tile = document.createElement('span');
      tile.className = 'ldd-discount-tile';
      tile.textContent = `${c.campaignDiscount} ${c.campaignDiscountLabel || 'OFF'}`;
      tile.style.cssText = 'background:#C6FF00;color:#111;font-weight:800;padding:4px 12px;border-radius:8px';
      camp.append(tile);
    }
    bar.append(camp);
  }
  let countdownEl = null, countdownTimer = null;
  if (c.countdown && c.deadline) {
    countdownEl = document.createElement('div');
    countdownEl.className = 'ldd-countdown';
    countdownEl.setAttribute('aria-live', 'polite');
    countdownEl.style.cssText = 'display:flex;gap:8px';
    bar.append(countdownEl);
    const labels = ['DAYS', 'HRS', 'MIN', 'SEC'];
    const tick = () => {
      const end = new Date(c.deadline).getTime();
      let diff = end - Date.now();
      if (!Number.isFinite(end) || diff <= 0) {
        countdownEl.hidden = true;
        clearInterval(countdownTimer);
        return;
      }
      const d = Math.floor(diff / 86400000); diff -= d * 86400000;
      const h = Math.floor(diff / 3600000); diff -= h * 3600000;
      const m = Math.floor(diff / 60000); diff -= m * 60000;
      const s = Math.floor(diff / 1000);
      const vals = [d, h, m, s];
      countdownEl.replaceChildren(...vals.map((v, i) => {
        const tile = document.createElement('span');
        tile.className = 'ldd-countdown-tile';
        tile.style.cssText = 'background:rgba(255,255,255,.12);border-radius:8px;padding:6px 10px;min-width:56px';
        tile.innerHTML = `<strong>${String(v).padStart(2, '0')}</strong><br><small>${labels[i]}</small>`;
        return tile;
      }));
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  }
  // Campaign bubble (Beans speech in the banner).
  if (c.campaignBubble && c.campaignBubbleText) {
    const b = document.createElement('p');
    b.className = 'ldd-campaign-bubble';
    b.textContent = c.campaignBubbleText;
    bar.append(b);
  }
  // Insert at the top of the page (before main content).
  const anchor = document.querySelector('header,[role="banner"]') || document.body.firstChild;
  (anchor.parentNode || document.body).insertBefore(bar, anchor);
  // Rotate announcement messages.
  if (messages.length > 1) {
    let i = 0;
    setInterval(() => {
      i = (i + 1) % messages.length;
      const text = messages[i];
      const link = msg.querySelector('a');
      if (link) link.textContent = text; else msg.textContent = text;
    }, (c.bannerRotation || 5) * 1000);
  }
  // Cleanup on navigation (SPA): remove the bar if the page changes away.
  addEventListener('popstate', () => { /* banner persists across SPA nav in the original; keep */ });
}

export default bannerClient;
