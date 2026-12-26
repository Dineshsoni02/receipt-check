# Simulated reading errors, test part

Made by `npm run eval:simulate -- test`. The errors are synthetic: each kind was put 20 times into each of the 100 true receipts, at random places (seed 1).

A receipt needs no person if:

- **A**: Trust every reading
- **B**: Items, subtotal and total fit, everything else is ignored
- **C**: Every amount is part of a sum that holds
- **D**: ... and the payment confirms the total
- **E**: ... and a sum confirms every quantity

The first row shows how many true receipts each rule lets through. The others show how many of the wrong readings it lets through as well.

|  | Readings | A | B | C | D | E |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| No error | 100 | 100% | 96% | 93% | 72% | 45% |
| Wrong digit in an item amount | 2000 | 100.0% | 1.6% | 1.4% | 1.1% | 0.8% |
| Wrong digit in the subtotal | 1300 | 100.0% | 2.0% | 1.7% | 1.2% | 0.3% |
| Wrong digit in the tax, service charge or discount | 860 | 100.0% | 3.8% | 1.5% | 0.5% | 0.2% |
| Wrong digit in the total | 1889 | 100.0% | 1.5% | 1.5% | 1.1% | 1.2% |
| Lost digit in an item amount or the total | 1911 | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Item missing | 2000 | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Item read twice | 2000 | 100.0% | 1.0% | 0.0% | 0.0% | 0.0% |
| Tax, service charge or discount left out | 860 | 100.0% | 3.8% | 2.3% | 2.3% | 0.0% |
| Payment taken for the total | 920 | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Subtotal taken for the total, and nothing below it read | 840 | 100.0% | 97.6% | 97.6% | 0.0% | 11.9% |
| Tax and service charge mixed up | 220 | 100.0% | 100.0% | 90.9% | 9.1% | 18.2% |
| Subtotal left out | 1300 | 100.0% | 96.9% | 92.3% | 66.2% | 47.7% |
| Wrong quantity, unit price printed | 677 | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Wrong quantity, no unit price | 1320 | 100.0% | 97.0% | 70.2% | 52.4% | 0.5% |
| Amounts of two items swapped | 1120 | 100.0% | 69.0% | 67.2% | 46.4% | 15.1% |
| Two wrong amounts that cancel out | 1081 | 100.0% | 69.3% | 67.4% | 46.1% | 15.4% |
| Item missing, and the sums calculated to fit | 1140 | 100.0% | 98.2% | 33.3% | 0.0% | 5.3% |
| Wrong digit in an item amount, and the sums calculated to fit | 1900 | 100.0% | 66.0% | 28.0% | 1.3% | 8.5% |
