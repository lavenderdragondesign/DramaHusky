// storefront/src/clients/recommendations.js — recommendationStyleClient.
// Ported from STOREFRONT_ORIGINAL.js lines 5779–5784.
// Restyles the native "You may also like" heading to "MORE DRAMA, PLEASE!"
// on product pages. Debounced via rAF; no polling.

export function recommendationsClient() {
  if (window.__dhRecommendations) return;
  window.__dhRecommendations = true;
  let queued = false;
  function scan() {
    queued = false;
    if (!/^\/products\/[^/]+\/?$/.test(location.pathname)) return;
    for (const h of document.querySelectorAll('main h2,main h3,[role=main] h2,[role=main] h3')) {
      if (/you may also like/i.test(h.textContent || '') && !h.dataset.dhRestyled) {
        h.textContent = 'MORE DRAMA, PLEASE!';
        h.dataset.dhRestyled = '1';
        h.classList.add('ldd-recommendations-heading');
      }
    }
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(scan); } }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', schedule);
  schedule();
}

export const recommendationStyleClient = recommendationsClient;
export default recommendationsClient;
