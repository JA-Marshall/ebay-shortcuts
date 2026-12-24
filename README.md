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

**[ebay-quick-offers.user.js (raw)](https://raw.githubusercontent.com/JA-Marshall/ebay-shortcuts/main/ebay-quick-offers.user.js)** adds **5% / 7.5% / 10% / 12.5% / 15%** buttons under each **Send offers** button on Seller Hub's active listings page. One click sends that discount to the listing's interested buyers, in the background, without opening eBay's form. eBay does not accept offers under 5%.

- It makes the same requests as eBay's form. The automated offer, its duration and counter-offers follow your saved eBay offer preferences, and the message is eBay's default.
- You can click several rows in a row; they are sent one at a time. The result shows under the buttons.
- There is no undo. If a cost box on the row shows the discount would lose money, the button asks for a second click.
- If eBay's answer never arrives, the row says so and stays locked, so an offer isn't sent twice.
