// ==UserScript==
// @name         eBay shortcut buttons
// @namespace    https://github.com/JA-Marshall/ebay-shortcuts
// @version      1.1.0
// @description  Adds coloured shortcut buttons (Offers, Orders, Purchases, Labels, Listings) to eBay UK's top bar, after "Help & Contact".
// @match        https://www.ebay.co.uk/*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/JA-Marshall/ebay-shortcuts/main/ebay-shortcuts.user.js
// @downloadURL  https://raw.githubusercontent.com/JA-Marshall/ebay-shortcuts/main/ebay-shortcuts.user.js
// ==/UserScript==

(function () {
  'use strict';

  // Edit this list to add, remove or recolour buttons.
  const BUTTONS = [
    { text: 'Offers',          url: 'https://www.ebay.co.uk/sh/mktv2/offers',                          color: '#f5a623' }, // amber
    { text: 'All orders',      url: 'https://www.ebay.co.uk/sh/ord/?filter=status:ALL_ORDERS',          color: '#4da3ff' }, // blue
    { text: 'To dispatch',     url: 'https://www.ebay.co.uk/sh/ord/?filter=status:AWAITING_SHIPMENT',   color: '#ff5c5c' }, // red
    { text: 'Postage labels',  url: 'https://www.ebay.co.uk/lbr/labels-history/seller-hub',              color: '#b57bff' }, // purple
    { text: 'Active listings', url: 'https://www.ebay.co.uk/sh/lst/active',                              color: '#3ddc84' }, // green
    { text: 'Drafts',          url: 'https://www.ebay.co.uk/sh/lst/drafts',                              color: '#9aa5b1' }, // grey
    { text: 'Purchases',       url: 'https://www.ebay.co.uk/mye/myebay/purchase',                        color: '#2dd4bf' }, // teal
  ];

  const MARK = 'data-ebay-shortcut';

  function findHelpLink() {
    return [...document.querySelectorAll('a')].find(
      (a) => a.textContent.replace(/\s+/g, ' ').trim() === 'Help & Contact'
    );
  }

  function style(a, color) {
    a.style.setProperty('font-weight', '700', 'important');
    a.style.setProperty('color', color, 'important');
    a.style.setProperty('background', color + '22', 'important');
    a.style.setProperty('border', '1px solid ' + color + '66', 'important');
    a.style.setProperty('border-radius', '6px', 'important');
    a.style.setProperty('padding', '2px 10px', 'important');
    a.style.setProperty('margin-left', '6px', 'important');
    a.style.setProperty('text-decoration', 'none', 'important');
    a.style.setProperty('white-space', 'nowrap', 'important');
    a.addEventListener('mouseenter', () => a.style.setProperty('background', color + '44', 'important'));
    a.addEventListener('mouseleave', () => a.style.setProperty('background', color + '22', 'important'));
  }

  function inject() {
    if (document.querySelector('[' + MARK + ']')) return true;
    const help = findHelpLink();
    if (!help) return false;
    const li = help.closest('li');
    let after = li || help;

    BUTTONS.forEach((b) => {
      const item = after.cloneNode(true);
      item.setAttribute(MARK, b.text);
      const a = item.tagName === 'A' ? item : item.querySelector('a');
      if (!a) return;
      a.href = b.url;
      a.textContent = b.text;
      a.removeAttribute('_sp');
      a.removeAttribute('aria-expanded');
      a.removeAttribute('aria-controls');
      a.title = b.text;
      // Drop any dropdown/flyout copied from the Help & Contact item.
      if (item !== a) [...item.children].forEach((c) => { if (c !== a && !c.contains(a)) c.remove(); });
      style(a, b.color);
      after.after(item);
      after = item;
    });
    return true;
  }

  // eBay builds its header late, so retry every 500ms for up to 10s.
  let tries = 0;
  const timer = setInterval(() => {
    if (inject() || ++tries >= 20) clearInterval(timer);
  }, 500);
})();
