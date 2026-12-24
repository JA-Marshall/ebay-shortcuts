// ==UserScript==
// @name         eBay quick offers (5 to 15%)
// @namespace    https://github.com/JA-Marshall/ebay-shortcuts
// @version      2.0.0
// @description  One-click 5%, 7.5%, 10%, 12.5% and 15% offers on Seller Hub's active listings page, sent in the background.
// @match        https://www.ebay.co.uk/sh/lst/active*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/JA-Marshall/ebay-shortcuts/main/ebay-quick-offers.user.js
// @downloadURL  https://raw.githubusercontent.com/JA-Marshall/ebay-shortcuts/main/ebay-quick-offers.user.js
// ==/UserScript==

// Each button makes the same requests as eBay's own "Send offers" form, without opening it:
// read the listing's price and eligibility, then send the offer. The automated offer, its
// duration and counter-offers follow the seller's saved eBay offer preferences, as the form does.

(() => {
  'use strict';

  const PERCENTS = [5, 7.5, 10, 12.5, 15]; // eBay refuses anything under 5%
  const MESSAGE = "Here's your chance to get this item at a great price."; // eBay's default
  const CONFIRM_MS = 4000;
  const ENDPOINT = '/sh/lst/sio/gql';

  // eBay only answers queries it knows, so these must keep every field its own form asks for.
  const PREFERENCES = `query getSellerPreferenceV2 {
    currentUser { sellerProfile {
      sellerPreferences { sellerOfferPreferences {
        allowAutoSIO allowCounterOffers couponMessage sendCoupon showAutoSIOHelpText singlePriceMode bulkPriceMode
        showItemBasedAutoSIOEducationBanner skipSendOfferSuccessMessage selectedAutomationDuration
        showSendOfferCheckBoxHelpText showOfferMgmtHelpText
      } }
      sellerInitiatedOfferEligibility { priceModeEligibility { map { key value } } }
    } }
  }`;

  const DETAILS = `query getListingItemsDetailV3($listingsByIdsInput: ListingsByIdsInput!) {
    listingsByIdsV2(input: $listingsByIdsInput) { listings {
      id title image { height id url width }
      sellerInitiatedOfferDetails {
        minimumOfferDiscountPercent maximumOfferDiscountPercent
        minimumAmountOffDiscount { original { amount currency } }
        maximumAmountOffDiscount { original { amount currency } }
        minimumOfferAmount { original { amount currency } }
        maximumOfferAmount { original { amount currency } }
        interestedBuyerCount
        eligibilityDetails {
          manualOffer { eligible ineligibilityReasons }
          automatedOfferSetup { eligible ineligibilityReasons }
        }
      }
      price { buyNowPrice { original { amount currency } } }
      minimalShippingCostToBuyer { shippingType isFree costType cost { original { amount currency } } }
    } }
  }`;

  const SEND = `mutation initiateSIO($sendBulkSellerInitiatedOfferInput: SendBulkSellerInitiatedOfferInput!) {
    sendBulkSellerInitiatedOffer(input: $sendBulkSellerInitiatedOfferInput) {
      sellerInitiatedOfferStatuses { configAllowAutoSIOSuccess sendOfferSuccess listingId sendOfferFailureReasons }
      sellerInitiatedOfferError { message }
    }
  }`;

  const AUTOMATE = `mutation SetupAutomatedOffers($input: SetupAutomatedOfferInput) {
    setupAutomatedOffers(input: $input) { setupAutomatedOfferResults { listingId success } }
  }`;

  const state = new Map(); // listing id -> { text, colour, locked }
  const queue = [];
  let running = false;
  let token = ''; // eBay returns a fresh one with every answer
  let preferences = null;

  async function ask(query, moduleName, variables) {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/graphql-response+json',
        srt: token,
      },
      body: JSON.stringify({ query, variables, moduleName }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`eBay answered ${response.status}`);
    const answer = await response.json();
    if (answer.csrfToken) token = answer.csrfToken;
    if (answer.errors?.length || !answer.data) throw new Error(answer.errors?.[0]?.message || 'eBay gave no answer');
    return answer.data;
  }

  // Midnight today to the end of the last day, as eBay's form sends it.
  function automationDates(days) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return [start.toISOString(), new Date(start.getTime() + (days + 1) * 86400000 - 1).toISOString()];
  }

  const money = (amount, currency) =>
    new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount);

  // Returns the status text. Errors thrown after the send request carry `pressed`,
  // because eBay may have sent the offer even though no clear answer came back.
  async function sendOffer(id, percent) {
    if (!preferences) {
      const p = await ask(PREFERENCES, 'SIO-getSellerPreference');
      preferences = p.currentUser?.sellerProfile?.sellerPreferences?.sellerOfferPreferences;
      if (!preferences) throw new Error('Could not read your offer settings, nothing sent');
    }

    const details = await ask(DETAILS, 'SIO-fetchItemDetails', { listingsByIdsInput: { listingIds: [{ id }] } });
    const listing = details.listingsByIdsV2?.listings?.find((l) => l.id === id);
    const offer = listing?.sellerInitiatedOfferDetails;
    const price = listing?.price?.buyNowPrice?.original;
    if (!offer || !(Number(price?.amount) > 0)) throw new Error('Could not read the listing, nothing sent');
    if (percent < Number(offer.minimumOfferDiscountPercent) || percent > Number(offer.maximumOfferDiscountPercent)) {
      throw new Error(`eBay does not allow ${percent}% here, nothing sent`);
    }

    const auto = Boolean(preferences.allowAutoSIO);
    const counter = Boolean(preferences.allowCounterOffers);
    const { manualOffer, automatedOfferSetup } = offer.eligibilityDetails;
    const manual = manualOffer.eligible;
    if (!manual && !(auto && automatedOfferSetup.eligible)) {
      throw new Error(`Not eligible (${[manualOffer.ineligibilityReasons].flat().filter(Boolean).join(', ') || 'no reason given'})`);
    }

    const [start, end] = automationDates(preferences.selectedAutomationDuration ?? 7);
    const amount = (+(Number(price.amount) * (1 - percent / 100)).toFixed(2)).toFixed(2);
    const listings = [{ listingId: id, offerPrice: { amount, currency: price.currency } }];
    const shown = money(amount, price.currency);

    try {
      if (!manual) {
        const data = await ask(AUTOMATE, 'SIO-setupAutomatedOffers', {
          input: {
            allowCounterOffers: counter,
            message: MESSAGE,
            selectedPriceMode: 'PERCENTAGE_OFF',
            listings,
            startDate: start,
            endDate: end,
          },
        });
        const result = data.setupAutomatedOffers?.setupAutomatedOfferResults?.find((r) => r.listingId === id);
        if (!result) throw new Error('no clear answer');
        if (!result.success) throw Object.assign(new Error('eBay refused the automated offer'), { refused: true });
        return `✓ ${percent}% automated offer on (${shown})`;
      }

      const data = await ask(SEND, 'SIO-launchSIO', {
        sendBulkSellerInitiatedOfferInput: {
          bulkSellerInitiatedOffer: {
            message: MESSAGE,
            listings,
            sellerInitiatedOfferConfigInput: {
              selectedPriceMode: 'PERCENTAGE_OFF',
              allowCounterOffer: counter,
              allowAutoSIO: auto,
              ...(auto && { automationStartDate: start, automationEndDate: end }),
            },
          },
        },
      });
      const sent = data.sendBulkSellerInitiatedOffer;
      const result = sent?.sellerInitiatedOfferStatuses?.find((r) => r.listingId === id);
      if (!result && !sent?.sellerInitiatedOfferError) throw new Error('no clear answer');
      if (!result?.sendOfferSuccess) {
        const why = [result?.sendOfferFailureReasons].flat().filter(Boolean).join(', ') ||
          sent.sellerInitiatedOfferError?.message || 'no reason given';
        throw Object.assign(new Error(`eBay refused: ${why}`), { refused: true });
      }
      const buyers = offer.interestedBuyerCount;
      return `✓ ${percent}% sent, ${shown}` + (buyers ? ` to ${buyers} buyer${buyers === 1 ? '' : 's'}` : '');
    } catch (e) {
      if (e.refused) throw e;
      throw Object.assign(new Error(`Not confirmed (${e.message}). Check your Offers page`), { pressed: true });
    }
  }

  const sendButtonIn = (row) =>
    [...row.querySelectorAll('.primary-action__button')].find((b) => b.textContent.trim() === 'Send offers');

  const findRow = (id) => document.querySelector(`tr.grid-row[data-id="${CSS.escape(id)}"]`);

  // Margin after the discount, read from the Storehouse cost box when it is on the row.
  // It lists whole 5% steps, so a step in between is taken as halfway.
  function marginAt(row, percent) {
    const box = row.querySelector('.storehouse-cost-box');
    if (!box) return null;
    const listed = new Map(
      [...box.textContent.matchAll(/(\d+)%:\s*(-?\d+)%/g)].map((m) => [Number(m[1]), Number(m[2])]));
    const below = listed.get(Math.floor(percent / 5) * 5);
    const above = listed.get(Math.ceil(percent / 5) * 5);
    return below === undefined || above === undefined ? null : (below + above) / 2;
  }

  function setStatus(id, text, colour, locked) {
    state.set(id, { text, colour, locked });
    const row = findRow(id);
    if (row) paint(row, id);
  }

  async function run() {
    if (running) return;
    running = true;
    while (queue.length) {
      const { id, percent } = queue.shift();
      setStatus(id, `Sending ${percent}%…`, '#9ca3af', true);
      try {
        setStatus(id, await sendOffer(id, percent), '#4ade80', true);
      } catch (e) {
        setStatus(id, e.message, '#f87171', Boolean(e.pressed));
      }
    }
    running = false;
  }

  function click(id, percent, button) {
    if (state.get(id)?.locked) return;
    const margin = marginAt(findRow(id), percent);
    if (margin !== null && margin < 0 && !button.dataset.armed) {
      button.dataset.armed = '1';
      button.textContent = 'Loss?';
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
          'flex:1 1 44px;padding:5px 2px;border:0;border-radius:14px;background:#0968f6;color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer';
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
