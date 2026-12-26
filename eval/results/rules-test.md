# PaddleOCR and rules, test part

Made by `npm run eval:rules -- test` from the recognised text in `eval/saved/ocr-test.json`.

|  | Need no person | Of these right | Wrong | Wrong in an amount |
| --- | ---: | ---: | ---: | ---: |
| Trust every reading | 100 of 100 | 43 of 100 (43%, 34–53%) | 57 | 50 |
| Items, subtotal and total fit, everything else is ignored | 49 of 100 | 42 of 49 (86%, 73–93%) | 7 | 1 |
| Every amount is part of a sum that holds | 46 of 100 | 40 of 46 (87%, 74–94%) | 6 | 1 |
| ... and the payment confirms the total | 27 of 100 | 24 of 27 (89%, 72–96%) | 3 | 0 |
| ... and a sum confirms every quantity | 16 of 100 | 16 of 16 (100%, 81–100%) | 0 | 0 |

## Wrong, but called ready

- test-017: quantity
- test-053: quantity
- test-062: quantity
- test-073: quantity
- test-081: quantity
- test-083: subtotal, tax, total

## Right, but sent to a person

- test-043
- test-092
- test-099

## What was wrong in all readings

- items: 29 receipts
- total: 29 receipts
- tax: 16 receipts
- subtotal: 13 receipts
- quantity: 11 receipts
- discount: 3 receipts
- unit price: 1 receipts
- service charge: 1 receipts

Item names where the amounts are right: 152 of 167 (91%) have at least 80% of their characters in common with the label.
