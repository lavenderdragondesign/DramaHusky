// storefront/src/clients/welcome.js — welcome popup.
// Ported from the main client() (STOREFRONT_ORIGINAL.js lines 5830–5957).
// Config: welcome (off by default), welcomeTitle, welcomeText,
// welcomeButton, welcomeDelay (0–60 s; see the v53 quirk note in
// shared/config-schema.js). Shown once per session (sessionStorage
// `ldd-welcome-seen`) unless dismissed forever (localStorage
// `ldd-welcome-dismissed` via the "don't show again" checkbox).
// Focus is returned to the previously focused element on close.

export function welcomeClient(c) {
  if (window.__dhWelcome) return;
  window.__dhWelcome = true;
  if (!c.welcome) return;
  let popup = null;
  try {
    if (sessionStorage.getItem('ldd-welcome-seen') || localStorage.getItem('ldd-welcome-dismissed')) return;
  } catch { /* storage unavailable: show once per load */ }
  const previous = document.activeElement;
  function close() {
    try {
      sessionStorage.setItem('ldd-welcome-seen', '1');
      const check = popup?.querySelector('input[type="checkbox"]');
      if (check?.checked) localStorage.setItem('ldd-welcome-dismissed', '1');
    } catch { /* ignore */ }
    popup?.remove();
    popup = null;
    if (previous?.isConnected) previous.focus?.();
  }
  function open() {
    if (popup) return;
    popup = document.createElement('div');
    popup.className = 'ldd-welcome';
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-modal', 'true');
    popup.setAttribute('aria-label', c.welcomeTitle || 'Welcome to the chaos.');
    popup.style.cssText = 'position:fixed;inset:0;z-index:900;display:flex;align-items:center;justify-content:center;background:rgba(16,12,24,.6);backdrop-filter:blur(4px)';
    popup.innerHTML = `<div style="background:#faf7ff;color:#241733;border-radius:24px;padding:28px;max-width:420px;width:calc(100vw - 32px);text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.35)"><img src="/__ldd/beans.png" alt="Beans" style="width:120px;height:auto"><h2 style="margin:12px 0 8px"></h2><p style="margin:0 0 16px;line-height:1.5"></p><button type="button" style="background:#7029A4;color:#fff;border:0;border-radius:999px;padding:12px 24px;font-weight:700;cursor:pointer"></button><label style="display:block;margin-top:14px;font-size:13px;color:#626268"><input type="checkbox"> Don&rsquo;t show again</label></div>`;
    popup.querySelector('h2').textContent = c.welcomeTitle;
    popup.querySelector('p').textContent = c.welcomeText;
    const btn = popup.querySelector('button');
    btn.textContent = c.welcomeButton;
    btn.onclick = close;
    popup.addEventListener('click', (e) => { if (e.target === popup) close(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape' && popup) { close(); document.removeEventListener('keydown', esc); } });
    document.body.append(popup);
    btn.focus();
  }
  setTimeout(open, (c.welcomeDelay || 0.25) * 1000);
}

export default welcomeClient;
