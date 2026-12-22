// ==UserScript==
// @name         eBay quick offers (5 / 10 / 15%)
// @namespace    https://github.com/JA-Marshall/ebay-shortcuts
// @version      1.0.0
// @description  One-click 5%, 10% and 15% "Send offers" buttons on Seller Hub's active listings page.
// @match        https://www.ebay.co.uk/sh/lst/active*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/JA-Marshall/ebay-shortcuts/main/ebay-quick-offers.user.js
// @downloadURL  https://raw.githubusercontent.com/JA-Marshall/ebay-shortcuts/main/ebay-quick-offers.user.js
// ==/UserScript==

// Each button drives eBay's own "Send offers" form: open it, type the percentage,
// check the form shows the right item and discount, press Send offers.
// Everything else in the form (automated offer, duration, counter-offers, message)
// is left as eBay fills it in. If a check fails, nothing is sent and the form stays open.

(() => {
  'use strict';

  const PERCENTS = [5, 10, 15];
  const CONFIRM_MS = 4000;

  const state = new Map(); // listing id -> { text, colour, locked }
  const queue = [];
  let running = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function waitFor(test, ms) {
    const end = Date.now() + ms;
    for (;;) {
      const got = test();
      if (got) return got;
      if (Date.now() > end) return null;
      await sleep(100);
    }
  }

  const visible = (selector) =>
    [...document.querySelectorAll(selector)].filter((el) => !el.hidden && el.getClientRects().length);

  const offerForm = () =>
    visible('[role="dialog"]').find((d) => /^\s*Send offers/.test(d.textContent));

  const successPopup = () =>
    visible('.auto-offer__success, .snackbar-dialog').find(
      (d) => d.matches('.auto-offer__success') || /offer/i.test(d.textContent));

  const sendButtonIn = (row) =>
    [...row.querySelectorAll('.primary-action__button')].find((b) => b.textContent.trim() === 'Send offers');

  const findRow = (id) => document.querySelector(`tr.grid-row[data-id="${CSS.escape(id)}"]`);

  // Margin after the discount, read from the Storehouse cost box when it is on the row.
  function marginAt(row, percent) {
    const box = row.querySelector('.storehouse-cost-box');
    const m = box && box.textContent.match(new RegExp(`(?:^|\\D)${percent}%:\\s*(-?\\d+)%`));
    return m ? Number(m[1]) : null;
  }

  function setStatus(id, text, colour, locked) {
    state.set(id, { text, colour, locked });
    const row = findRow(id);
    if (row) paint(row, id);
  }

  // Send was pressed but eBay's answer was not seen, so keep the row locked against a second offer.
  const unconfirmed = (message) => Object.assign(new Error(message), { pressed: true });

  async function sendOffer(id, percent) {
    if (offerForm()) throw new Error('Close the open offer form first');
    const row = findRow(id);
    const open = row && sendButtonIn(row);
    if (!open) throw new Error('Listing no longer on the page');
    open.click();

    const ready = await waitFor(() => {
      const f = offerForm();
      return f && f.querySelector(`a[href*="/itm/${id}"]`) && f.querySelector('input.textbox__control') && f;
    }, 15000);
    if (!ready) throw new Error('Form did not load, nothing sent');

    const items = new Set(
      [...ready.querySelectorAll('a[href*="/itm/"]')].map((a) => a.pathname.match(/\/itm\/(\d+)/)?.[1]));
    if (items.size !== 1 || !items.has(id)) throw new Error('Wrong item in form, nothing sent');
    const type = ready.querySelector('.listbox-button__control');
    if (!type || type.textContent.trim() !== 'Percent off') throw new Error('Form not on Percent off, nothing sent');

    const input = ready.querySelector('input.textbox__control');
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(percent));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.blur();

    // eBay shows "Offer: £x £y ( 10% off)" once it has accepted the figure.
    const accepted = new RegExp(`\\(\\s*${percent}% off\\s*\\)`);
    const send = await waitFor(() => {
      const f = offerForm();
      if (!f || !accepted.test(f.textContent)) return null;
      return [...f.querySelectorAll('button.btn--primary')].find(
        (b) => b.textContent.trim() === 'Send offers' && !b.disabled);
    }, 5000);
    if (!send) throw new Error(`eBay did not accept ${percent}%, nothing sent`);
    send.click();

    // The form closes when eBay has answered; it stays open to show an error.
    if (!(await waitFor(() => !offerForm(), 20000))) throw unconfirmed('Not confirmed, see the form');
    const popup = await waitFor(successPopup, 5000);
    if (!popup) throw unconfirmed('Not confirmed, check your Offers page');
    popup.querySelector('.lightbox-dialog__close')?.click();
    await waitFor(() => !visible('.auto-offer__success').length, 3000);
  }

  async function run() {
    if (running) return;
    running = true;
    while (queue.length) {
      const { id, percent } = queue.shift();
      setStatus(id, `Sending ${percent}%…`, '#9ca3af', true);
      try {
        await sendOffer(id, percent);
        setStatus(id, `✓ ${percent}% sent`, '#4ade80', true);
      } catch (e) {
        setStatus(id, e.message, '#f87171', Boolean(e.pressed));
        // Stop here: a form may be open and needs looking at.
        for (const q of queue.splice(0)) setStatus(q.id, 'Not sent, stopped after an error', '#fbbf24', false);
      }
    }
    running = false;
  }

  function click(id, percent, button) {
    if (state.get(id)?.locked) return;
    const margin = marginAt(findRow(id), percent);
    if (margin !== null && margin < 0 && !button.dataset.armed) {
      button.dataset.armed = '1';
      button.textContent = 'Loss! Sure?';
      setTimeout(() => {
        delete button.dataset.armed;
        button.textContent = `${percent}%`;
      }, CONFIRM_MS);
      return;
    }
    queue.push({ id, percent });
    setStatus(id, `Queued ${percent}%`, '#9ca3af', true);
    run();
  }

  function paint(row, id) {
    const bar = row.querySelector('.quick-offers');
    if (!bar) return;
    const s = state.get(id);
    bar.querySelectorAll('button').forEach((b) => {
      b.disabled = Boolean(s?.locked);
      b.style.opacity = s?.locked ? '0.4' : '1';
    });
    const note = bar.querySelector('span');
    note.textContent = s ? s.text : '';
    note.style.color = s ? s.colour : '';
  }

  function addButtons() {
    document.querySelectorAll('tr.grid-row[data-id]').forEach((row) => {
      const id = row.dataset.id;
      const anchor = sendButtonIn(row);
      const old = row.querySelector('.quick-offers');
      if (old && old.dataset.id === id && (anchor || state.has(id))) return;
      old?.remove();
      if (!anchor) return;

      const bar = document.createElement('div');
      bar.className = 'quick-offers';
      bar.dataset.id = id;
      bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin-top:8px;font:12px/1.4 system-ui,sans-serif';
      for (const percent of PERCENTS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `${percent}%`;
        b.title = `Send a ${percent}% off offer now`;
        b.style.cssText =
          'flex:1 1 0;min-width:44px;padding:5px 4px;border:0;border-radius:14px;background:#0968f6;color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer';
        b.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          click(id, percent, b);
        });
        bar.append(b);
      }
      const note = document.createElement('span');
      note.style.cssText = 'flex-basis:100%;white-space:normal';
      bar.append(note);
      anchor.closest('td').append(bar);
      paint(row, id);
    });
  }

  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      addButtons();
    }, 200);
  }).observe(document.body, { childList: true, subtree: true });
  addButtons();
})();
