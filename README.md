# receipt-check

[![CI](https://github.com/Dineshsoni02/receipt-check/actions/workflows/ci.yml/badge.svg)](https://github.com/Dineshsoni02/receipt-check/actions/workflows/ci.yml)

For the person who types paper receipts into the books of a small business. A vision model reads most receipts well, but it doesn't say which ones it got wrong, so somebody has to compare all of them with the paper again.

This app lets the receipt check the model. A receipt says many things twice: quantity times price is the amount, the items make the subtotal, and the subtotal with tax, service charge and discount makes the total. If every amount is confirmed by such a sum, the receipt is ready. If not, a person gets the photo beside the numbers, with the failing sum marked.

![A receipt in review: the sum of items and tax is marked, because it doesn't fit the total](docs/review.jpg)

## Try it

You need Node.js 22.13 or newer.

```sh
git clone https://github.com/Dineshsoni02/receipt-check
cd receipt-check
npm ci
npm run build
npm start
```

Open http://127.0.0.1:3700 and choose **Try the samples**. The eight receipts come with saved readings, so you need no key and nothing is sent. The saved readings are results of local text recognition and rules, not of a model.

To let a model read your own photos, copy `.env.example` to `.env.local` and add a key for Gemini, or the address and key of another service with an OpenAI-style chat API that accepts images. **The photos are then sent to that service.** On Google's free tier, [people may read them, and they must not contain personal information](https://ai.google.dev/gemini-api/terms#data-use-unpaid).

![The start page with four receipts to review and four that are ready](docs/start.png)

## How it works

1. **The model only copies.** It returns every number as text, exactly as printed. It is told never to calculate, because a calculated total would always fit.
2. **Code reads the numbers.** As an amount, `12.500` and `12,500` are both 12,500 rupiah. As a quantity, `12.500` is 12.5 kg. Money is kept as whole numbers in the smallest unit of the currency. ([money.ts](src/core/money.ts), [quantity.ts](src/core/quantity.ts))
3. **Code checks the sums**, in the few layouts that tills really use, such as a discount before or after the subtotal. ([check.ts](src/core/check.ts))
4. **If numbers contradict each other, the model looks once more** and is told the exact contradiction. The new reading only counts if it has fewer problems. ([read.ts](src/reader/read.ts))
5. **A person corrects the rest.** The check runs again with every key, <kbd>Enter</kbd> goes to the next field, and <kbd>Ctrl</kbd> <kbd>Enter</kbd> confirms the receipt and opens the next one. The result is exported as CSV.

### When is a receipt ready?

Fitting sums don't prove that a reading is right: two errors can cancel out, or a model can leave out an item and calculate the sums to fit. So I put 18 kinds of synthetic errors into the true values of real receipts and compared five rules, from trusting everything to demanding that a sum confirms every quantity.

The app uses the rule in the middle: **no sum may fail, and every amount has to be part of a sum that holds.** On the test receipts it lets 93% of the error-free readings through, and these shares of the wrong ones ([all kinds and rules](eval/results/simulation-test.md)):

| Error in the reading                                    | Not noticed |
| ------------------------------------------------------- | ----------: |
| A wrong digit in an amount                              |        1–2% |
| An item missing or read twice                           |          0% |
| Two wrong amounts that cancel out                       |         67% |
| A wrong quantity on a receipt without unit prices       |         70% |
| The subtotal taken for the total, nothing below it read |         98% |

The two stricter rules catch more of this, but send 28% and 55% of the error-free readings to a person, because half of the receipts print neither unit prices nor the number of items. So a quantity without a proof doesn't stop a receipt. The app says how many of them there are, and the export has a column for it.

## Results

Measured on the 100 receipts in the test part of [CORD v2](https://huggingface.co/datasets/naver-clova-ix/cord-v2), photos of Indonesian receipts with labels. A reading is right if a bookkeeper could take it over without changing a number. The [full rule](eval/README.md) was written before the first score, and everything was tuned on another 100 receipts.

| Reader                                                                                     | Need no person | Of these right |
| ------------------------------------------------------------------------------------------ | -------------: | -------------: |
| [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) and rules, every reading is trusted |            100 |       43 (43%) |
| The same, with the check                                                                   |             46 |       40 (87%) |

Of the six wrong receipts that passed the check, five have a wrong quantity and one has wrong amounts: its left edge is cut off, so the subtotal was taken for the total. Three right ones were sent to a person: one has the tax already in its prices, and in two the rounding or the number of items was misread. ([Details](eval/results/rules-test.md))

The vision model isn't measured yet. The script for it is ready and saves every answer, so a repeated run sends nothing twice.

```sh
npm run eval:download              # the photos and labels, 200 receipts
npm run eval:simulate -- test      # the synthetic errors
npm run eval:rules -- test         # PaddleOCR and rules, from the saved text
npm run eval:model -- test --requests 145
```

CORD is from 2019, and its second version from 2022. Today's models may have been trained on these photos and labels, so new receipts can turn out worse.

## Limits

- Nobody uses it yet.
- Only measured on Indonesian receipts. For other currencies there are tests of the number formats, but no real receipts.
- No sum can confirm the names of items.
- Receipts whose prices already include the tax always go to a person, because no sum uses the tax.
- The date and the shop aren't read. CORD has them blurred, so I couldn't measure them.
- One currency for all receipts, no user accounts and no link to accounting software. It only listens on your own computer.
- Only receipts, no invoices or other documents.

## Similar tools

- [TaxHacker](https://github.com/vas3k/TaxHacker) and [Receipt Wrangler](https://github.com/Receipt-Wrangler/receipt-wrangler) are complete apps for expenses that also read receipts with a model. In December 2026, I found no check of a reading's sums in TaxHacker. Receipt Wrangler's form refuses items that add up to more than the total.
- Paid services such as [Azure Document Intelligence](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/concept/accuracy-confidence) return a confidence for every field, and you choose a limit. Here the receipt's own sums decide, and the app can say what is wrong.

## Development

Next.js with the App Router, TypeScript, SQLite, and Playwright for the main path. `npm run dev` starts the app, and CI runs these checks:

```sh
npm run lint && npm run typecheck && npm test && npm run build && npm run e2e
```

`dev` and `build` use Webpack, because Turbopack loads the SQLite and image packages through directory links, which don't work on every Windows setup.

## License

The code is under the [MIT license](LICENSE). The sample receipts are from CORD by Seunghyun Park, Seung Shin, Bado Lee, Junyeop Lee, Jaeheung Surh, Minjoon Seo and Hwalsuk Lee, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ([details](samples/README.md)).
