// tests/cart/harness/mock-origin/mock-native.js
// Faithful-enough simulation of the live MyDesigns Vue cart lifecycle,
// derived from the 2026-12-04 investigation of dramahusky.com:
//  - cart state lives ONLY in localStorage `store_cart` (array of items
//    { publicationId, itemId, quantity, price }); invalid items discard
//    the whole array (mirrors assets/cart-DlWTb3w9.js).
//  - the native cart control is a floating button rendered ONLY when
//    itemCount > 0, aria-label "Open cart, N item(s)"; clicking it opens
//    the native drawer (sets window.__nativeCartOpened + renders a drawer
//    with aria-label "Your Cart"). There is NO /cart page (live: 404).
//  - the product page has an "Add to Cart" button that appends to
//    store_cart; the drawer has a remove button per line.
// This file is harness-only. It is NOT the real native code.
(function () {
  var KEY = 'store_cart';
  function read() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      var ok = arr.every(function (e) {
        return e && typeof e === 'object' && !('variantId' in e)
          && typeof e.publicationId === 'number' && e.publicationId > 0
          && 'itemId' in e && (e.itemId === null || typeof e.itemId === 'number');
      });
      return ok ? arr : [];
    } catch (e) { return []; }
  }
  function count() {
    return read().reduce(function (n, e) { return n + (e.quantity > 0 ? e.quantity : 0); }, 0);
  }
  function renderNativeButton() {
    var old = document.getElementById('native-cart-button');
    if (old) old.remove();
    var n = count();
    if (n <= 0) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'native-cart-button';
    b.className = 'fixed right-6 bottom-6 z-50 flex size-14 items-center justify-center rounded-full text-white shadow-lg';
    b.style.backgroundColor = '#2563eb';
    b.setAttribute('aria-label', 'Open cart, ' + n + (n === 1 ? ' item' : ' items'));
    b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/></svg><span>' + n + '</span>';
    b.addEventListener('click', function () {
      window.__nativeCartOpened = true;
      openDrawer();
    });
    document.body.appendChild(b);
  }
  function openDrawer() {
    if (document.getElementById('native-cart-drawer')) return;
    var d = document.createElement('div');
    d.id = 'native-cart-drawer';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', 'Your Cart');
    d.setAttribute('data-testid', 'cart-drawer');
    var items = read();
    var html = '<h2>Your Cart</h2><ul>' + items.map(function (e, i) {
      return '<li>Item ' + e.publicationId + ' x' + e.quantity +
        ' <button type="button" data-remove-index="' + i + '">Remove</button></li>';
    }).join('') + '</ul><button type="button" id="native-checkout">Checkout</button>';
    d.innerHTML = html;
    d.querySelectorAll('[data-remove-index]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var arr = read();
        arr.splice(Number(btn.getAttribute('data-remove-index')), 1);
        window.localStorage.setItem(KEY, JSON.stringify(arr));
        window.dispatchEvent(new window.StorageEvent('storage', { key: KEY }));
        d.remove();
        window.__nativeCartOpened = false;
        renderNativeButton();
      });
    });
    document.body.appendChild(d);
  }
  window.addEventListener('storage', function (e) {
    if (e.key === KEY || e.key === null) renderNativeButton();
  });
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('button') : null;
    if (t && /^\s*add to cart\s*$/i.test(t.textContent || '')) {
      var arr = read();
      var item = { publicationId: 5515365, itemId: null, quantity: 1, price: 1999 };
      var idx = arr.findIndex(function (x) { return x.publicationId === item.publicationId; });
      if (idx >= 0) arr[idx].quantity += 1; else arr.push(item);
      window.localStorage.setItem(KEY, JSON.stringify(arr));
      renderNativeButton();
    }
  });
  // Simulate Vue hydration delay: native button appears after mount.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderNativeButton);
  } else { renderNativeButton(); }
})();
