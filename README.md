# eBay shortcut buttons

A Tampermonkey userscript that adds coloured shortcut buttons to the top bar of eBay UK (www.ebay.co.uk), right after **Help & Contact**:

| Button | Goes to |
|---|---|
| Offers | Seller Hub offers |
| All orders | Seller Hub orders, all |
| To dispatch | Seller Hub orders awaiting dispatch |
| Postage labels | Seller Hub postage labels |
| Active listings | Seller Hub active listings |
| Drafts | Seller Hub draft listings |
| Purchases | My eBay purchases |

## Install

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. Open **[ebay-shortcuts.user.js (raw)](https://raw.githubusercontent.com/JA-Marshall/ebay-shortcuts/main/ebay-shortcuts.user.js)**. Tampermonkey shows an install page; click **Install**.
3. Reload any ebay.co.uk page.

Tampermonkey checks this repo for new versions and updates the script by itself.

## Change the buttons

Edit the `BUTTONS` list at the top of the script: each entry is a label, a link and a colour. Bump `@version` so installed copies pick up the change.

## Quick offers (separate script)

**[ebay-quick-offers.user.js (raw)](https://raw.githubusercontent.com/JA-Marshall/ebay-shortcuts/main/ebay-quick-offers.user.js)** adds **5% / 10% / 15%** buttons under each **Send offers** button on Seller Hub's active listings page. One click sends that discount to the listing's interested buyers.

- It fills in and submits eBay's own Send offers form, so automated offers, duration, counter-offers and the message stay at eBay's defaults.
- You can click several rows in a row; they are sent one at a time.
- It checks the item and discount in the form before sending. If anything is off, it stops and leaves the form open.
- There is no undo. If a cost box on the row shows the discount would lose money, the button asks for a second click.
