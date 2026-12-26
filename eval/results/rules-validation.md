# PaddleOCR and rules, validation part

Made by `npm run eval:rules -- validation` from the recognised text in `eval/saved/ocr-validation.json`.

|  | Need no person | Of these right | Wrong | Wrong in an amount |
| --- | ---: | ---: | ---: | ---: |
| Trust every reading | 100 of 100 | 61 of 100 (61%, 51–70%) | 39 | 27 |
| Items, subtotal and total fit, everything else is ignored | 70 of 100 | 59 of 70 (84%, 74–91%) | 11 | 1 |
| Every amount is part of a sum that holds | 66 of 100 | 57 of 66 (86%, 76–93%) | 9 | 1 |
| ... and the payment confirms the total | 40 of 100 | 36 of 40 (90%, 77–96%) | 4 | 0 |
| ... and a sum confirms every quantity | 23 of 100 | 22 of 23 (96%, 79–99%) | 1 | 1 |

## Wrong, but called ready

- validation-010: quantity
- validation-011: quantity
- validation-012: quantity
- validation-025: quantity
- validation-035: quantity
- validation-054: quantity
- validation-057: quantity
- validation-063: subtotal
- validation-090: quantity

## Right, but sent to a person

- validation-061
- validation-075
- validation-091
- validation-095

## What was wrong in all readings

- items: 20 receipts
- subtotal: 13 receipts
- total: 13 receipts
- quantity: 13 receipts
- tax: 12 receipts
- discount: 5 receipts
- service charge: 1 receipts

Item names where the amounts are right: 154 of 179 (86%) have at least 80% of their characters in common with the label.
