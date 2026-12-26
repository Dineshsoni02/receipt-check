# How readings are scored

These rules were written before any reader was scored.

## Data

[CORD v2](https://huggingface.co/datasets/naver-clova-ix/cord-v2) has photos of Indonesian receipts with labels for every printed amount. Two parts of 100 receipts each are used: `validation` to tune the rules and instructions, and `test` only for the final score. Dates, shop names and some payment details are blurred in the photos and have no labels, so they aren't read.

## When a reading is right

A reading is right if a bookkeeper could take it over without changing a number:

- **Total, tax and service charge** are the same as on the receipt. "Not printed" and 0 are the same.
- **Subtotal** is the same. If none is printed, the sum of the items is fine too.
- **Discounts** add up to the same amount, no matter whether they are written under an item or below the items. A discount that the receipt prints in both places counts once.
- **Items**: the amounts are the same from top to bottom, with the same quantities. No quantity means 1. Rows that cost nothing are skipped.
- **Unit prices** are the same where both have one.

Names are compared separately, because no sum can check them. The number of items, the payment, the change and the rounding only serve as evidence and aren't scored.

## From labels to the truth

`truth.ts` turns a label into the receipt that a perfect reader would return:

- An extra with a price of its own, such as a topping, is a line of its own. So is a discount under an item, with a negative amount.
- If no total is labelled, the total is the payment minus the change.
- CORD has no label for rounding. An unnamed amount of at most 1% of the total counts as rounding.

Some labels are wrong. A label is only corrected if its own numbers contradict each other and the photo shows what is really printed. The corrections, with the reason for each, are in `label-fixes.json`. Those for the test part were made before any reader was scored on it. Two gaps in `truth.ts` showed up at the same time and were closed then: a rounding behind zeros, and an amount that is only labelled as the one after the discount.

Some receipts don't add up on paper either. They keep their labels, and a person has to look at them even after a perfect reading.

## Simulated errors

`errors.ts` puts typical reading errors into the true receipts. This shows which kinds the check can notice at all, without any reader. The errors are synthetic, so the shares say nothing about how often a reader makes them.

One kind, the subtotal taken for the total, was added after a reader had done it on the test part. The rule for "ready" wasn't changed because of it.

## The final run of the model

The instructions were tuned on 34 validation receipts. Then the model read the test part once, on 26 December 2026. The README has the score of this run, as it was in commit `b1ab965`.

Its failures led to three changes:

- A payment that equals the total is no longer accepted if there was change. A few tills print the amount due like this, but `test-095` showed that it looks the same when a model takes the cash for the total.
- Amounts such as `*46000`, `[58,000]` and `8, 181` are read.
- A payment without a number, such as `GO-PAY`, counts as not printed.

`results/model-test.md` scores the same answers with these changes. It needed one more answer, the second look at `test-095`. The test part can't judge changes that it led to, so this isn't an independent score.
