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

Open http://127.0.0.1:3700 and choose **Try the samples**. The eight receipts come with saved readings, so you need no key and nothing is sent. These readings are from local text recognition and rules, not from a model.

To let a model read your own photos, copy `.env.example` to `.env.local` and add a key for Gemini, or the address and key of another service with an OpenAI-style chat API that accepts images. **The photos are then sent to that service.** On Google's free tier, [people may read them, and they must not contain personal information](https://ai.google.dev/gemini-api/terms#data-use-unpaid). At the [paid price](https://ai.google.dev/gemini-api/docs/pricing) of December 2026, 100 receipts cost about 7 US cents.

![The start page with four receipts to review and four that are ready](docs/start.png)

## How it works

1. **The model only copies.** It returns every number as it is printed. It is told never to calculate, because a calculated total would always fit.
2. **Code reads the numbers.** As an amount, `12.500` and `12,500` are both 12,500 rupiah. As a quantity, `12.500` is 12.5 kg. Money is kept as whole numbers in the smallest unit of the currency. ([money.ts](src/core/money.ts), [quantity.ts](src/core/quantity.ts))
3. **Code checks the sums**, in the few layouts that tills really use, such as a discount before or after the subtotal. ([check.ts](src/core/check.ts))
4. **If numbers contradict each other, the model looks once more** and is told the exact contradiction. The new reading only counts if it has fewer problems. ([read.ts](src/reader/read.ts))
5. **A person corrects the rest.** The check runs again with every key, <kbd>Enter</kbd> goes to the next field, and <kbd>Ctrl</kbd> <kbd>Enter</kbd> confirms the receipt and opens the next one. The result is exported as CSV.

### When is a receipt ready?

Fitting sums don't prove that a reading is right: two errors can cancel out, or a model can leave out an item and calculate the sums to fit. So I put 18 kinds of synthetic errors into the true values of real receipts and compared five rules ([all numbers](eval/results/simulation-test.md)).

The app uses the one in the middle: **no sum may fail, and every amount has to be part of a sum that holds.** On the test receipts it lets 93% of the error-free readings through, and these shares of the wrong ones:

| Error in the reading                                    | Not noticed |
| ------------------------------------------------------- | ----------: |
| A wrong digit in an amount                              |        1–2% |
| An item missing or read twice                           |          0% |
| Two wrong amounts that cancel out                       |         67% |
| A wrong quantity on a receipt without unit prices       |         70% |
| The subtotal taken for the total, nothing below it read |         98% |

Stricter rules catch more, but send 28% or 55% of the error-free readings to a person. On about half of the receipts, no sum confirms every quantity. So a quantity without a proof doesn't stop a receipt, but the app and the export point it out.

## Results

Measured on the 100 receipts in the test part of [CORD v2](https://huggingface.co/datasets/naver-clova-ix/cord-v2), photos of Indonesian receipts with labels. A reading is right if a bookkeeper could take it over without changing a number. The [full rule](eval/README.md) was written before the first score, and everything was tuned on other receipts. Three labels of the test part were corrected before any scoring, only where a label contradicts itself and the photo shows what is printed ([list](eval/label-fixes.json)).

| Reader                                                                                     | Need no person | Of these right | Wrong |
| ------------------------------------------------------------------------------------------ | -------------: | -------------: | ----: |
| [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) and rules, every reading is trusted |            100 |       43 (43%) |    57 |
| The same, with the check                                                                   |             46 |       40 (87%) |     6 |
| Gemini 3.1 Flash-Lite, every reading is trusted                                            |            100 |       96 (96%) |     4 |
| The same, with the check                                                                   |             91 |       89 (98%) |     2 |
| The same, with the check and a second look                                                 |             92 |       90 (98%) |     2 |

For the weak reader, the check makes the difference between 43% and 87%. The model is so good that 100 receipts are too few to say how much the check adds to it. Of its four wrong readings, only the first is a real mistake:

- It took the cash for the total and called the change a rounding, so the sums fitted. The check let this pass because of an exception for tills that print the amount due as the payment.
- On a receipt that prints each amount after its discount, it returned the discounts instead. They are correct, but the label doesn't have them. This passed as well.
- Twice it copied the print correctly, as `*46000` and `8, 181`, and my code couldn't read it. The check stopped both.

Of the six other receipts that went to a person, four don't add up on paper. The second look settled only one of eight receipts.

Afterwards I removed the exception and taught the app these two forms, which gives [93 right of 94](eval/results/model-test.md). The test part can't judge changes that it led to, so the table keeps the [first and only run](https://github.com/Dineshsoni02/receipt-check/blob/b1ab965/eval/results/model-test.md).

CORD is from 2019, and its second version from 2022, so the model may have been trained on these receipts. New ones can turn out worse.

```sh
npm run eval:download              # the photos and labels, 200 receipts
npm run eval:simulate -- test      # the synthetic errors
npm run eval:rules -- test         # PaddleOCR and rules, from the saved text
npm run eval:model -- test         # the model, from its saved answers
```

With `--requests 130`, the last one asks the model again where no answer is saved.

## Limits

- Nobody uses it yet.
- Only measured on Indonesian receipts. For other currencies there are tests of the number formats, but no real receipts.
- The model read every test receipt only once, so I can't say how much its answers vary.
- No sum can confirm the names of items.
- Receipts whose prices already include the tax always go to a person, because no sum uses the tax.
- The date and the shop aren't read. CORD has them blurred, so I couldn't measure them.
- One currency for all receipts, and no invoices or other documents.
- No user accounts and no link to accounting software. The app only listens on your own computer, and [refuses requests under other names](src/proxy.ts), so that no website can read the receipts.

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
