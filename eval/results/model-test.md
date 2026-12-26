# gemini-3.1-flash-lite, test part

Made by `npm run eval:model -- test` from the answers in `eval/saved/answers.jsonl` (2026-12-26, instructions b287c866). All runs so far sent 162 requests to this model, tuning and further tries included.

## First look only

|  | Need no person | Of these right | Wrong | Wrong in an amount |
| --- | ---: | ---: | ---: | ---: |
| Trust every reading | 100 of 100 | 98 of 100 (98%, 93–99%) | 2 | 2 |
| Items, subtotal and total fit, everything else is ignored | 96 of 100 | 94 of 96 (98%, 93–99%) | 2 | 2 |
| Every amount is part of a sum that holds | 93 of 100 | 92 of 93 (99%, 94–100%) | 1 | 1 |
| ... and the payment confirms the total | 76 of 100 | 75 of 76 (99%, 93–100%) | 1 | 1 |
| ... and a sum confirms every quantity | 53 of 100 | 52 of 53 (98%, 90–100%) | 1 | 1 |

## With a second look where the numbers contradict each other

|  | Need no person | Of these right | Wrong | Wrong in an amount |
| --- | ---: | ---: | ---: | ---: |
| Trust every reading | 100 of 100 | 98 of 100 (98%, 93–99%) | 2 | 2 |
| Items, subtotal and total fit, everything else is ignored | 97 of 100 | 95 of 97 (98%, 93–99%) | 2 | 2 |
| Every amount is part of a sum that holds | 94 of 100 | 93 of 94 (99%, 94–100%) | 1 | 1 |
| ... and the payment confirms the total | 76 of 100 | 75 of 76 (99%, 93–100%) | 1 | 1 |
| ... and a sum confirms every quantity | 54 of 100 | 53 of 54 (98%, 90–100%) | 1 | 1 |

The model was asked again about 6 receipts. After that 1 of them were ready, and of these were right: 1 of 1 (100%, 21–100%).

On average, a receipt took 1310 input tokens, 238 output tokens and 5.8 seconds, with its second look and without further tries.

## Wrong, but called ready

- test-039: discount

## Right, but sent to a person

- test-000
- test-012
- test-043
- test-059
- test-071

## What was wrong in all readings

- discount: 1 receipts
- total: 1 receipts

Item names where the amounts are right: 232 of 241 (96%) have at least 80% of their characters in common with the label.
