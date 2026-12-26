# gemini-3.1-flash-lite, test part

Made by `npm run eval:model -- test` from the answers in `eval/saved/answers.jsonl` (2026-12-26, instructions b287c866). All runs so far sent 161 requests to this model, tuning and further tries included.

## First look only

|  | Need no person | Of these right | Wrong | Wrong in an amount |
| --- | ---: | ---: | ---: | ---: |
| Trust every reading | 100 of 100 | 96 of 100 (96%, 90–98%) | 4 | 4 |
| Items, subtotal and total fit, everything else is ignored | 93 of 100 | 91 of 93 (98%, 92–99%) | 2 | 2 |
| Every amount is part of a sum that holds | 91 of 100 | 89 of 91 (98%, 92–99%) | 2 | 2 |
| ... and the payment confirms the total | 76 of 100 | 74 of 76 (97%, 91–99%) | 2 | 2 |
| ... and a sum confirms every quantity | 52 of 100 | 50 of 52 (96%, 87–99%) | 2 | 2 |

## With a second look where the numbers contradict each other

|  | Need no person | Of these right | Wrong | Wrong in an amount |
| --- | ---: | ---: | ---: | ---: |
| Trust every reading | 100 of 100 | 96 of 100 (96%, 90–98%) | 4 | 4 |
| Items, subtotal and total fit, everything else is ignored | 94 of 100 | 92 of 94 (98%, 93–99%) | 2 | 2 |
| Every amount is part of a sum that holds | 92 of 100 | 90 of 92 (98%, 92–99%) | 2 | 2 |
| ... and the payment confirms the total | 76 of 100 | 74 of 76 (97%, 91–99%) | 2 | 2 |
| ... and a sum confirms every quantity | 53 of 100 | 51 of 53 (96%, 87–99%) | 2 | 2 |

The model was asked again about 8 receipts. After that 1 of them were ready, and of these were right: 1 of 1 (100%, 21–100%).

On average, a receipt took 1339 input tokens, 241 output tokens and 5.9 seconds, with its second look and without further tries.

## Wrong, but called ready

- test-039: discount
- test-095: total

## Right, but sent to a person

- test-000
- test-012
- test-043
- test-059
- test-060
- test-071

## What was wrong in all readings

- total: 3 receipts
- items: 2 receipts
- discount: 1 receipts
- subtotal: 1 receipts

Item names where the amounts are right: 227 of 236 (96%) have at least 80% of their characters in common with the label.
