# Simulated reading errors, validation part

Made by `npm run eval:simulate -- validation`. The errors are synthetic: each kind was put 20 times into each of the 100 true receipts, at random places (seed 1).

A receipt needs no person if:

- **A**: Trust every reading
- **B**: Items, subtotal and total fit, everything else is ignored
- **C**: Every amount is part of a sum that holds
- **D**: ... and the payment confirms the total
- **E**: ... and a sum confirms every quantity

The first row shows how many true receipts each rule lets through. The others show how many of the wrong readings it lets through as well.

|  | Readings | A | B | C | D | E |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| No error | 100 | 100% | 99% | 97% | 76% | 46% |
| Wrong digit in an item amount | 2000 | 100.0% | 1.4% | 1.1% | 0.8% | 0.8% |
| Wrong digit in the subtotal | 1340 | 100.0% | 1.3% | 0.9% | 0.8% | 0.4% |
| Wrong digit in the tax, service charge or discount | 900 | 100.0% | 3.7% | 1.4% | 0.7% | 0.2% |
| Wrong digit in the total | 1954 | 100.0% | 1.0% | 0.7% | 0.1% | 0.7% |
| Lost digit in an item amount or the total | 1972 | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Item missing | 2000 | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Item read twice | 2000 | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Tax, service charge or discount left out | 880 | 100.0% | 2.3% | 2.3% | 2.3% | 0.0% |
| Payment taken for the total | 880 | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Subtotal taken for the total, and nothing below it read | 900 | 100.0% | 91.1% | 91.1% | 0.0% | 20.0% |
| Tax and service charge mixed up | 240 | 100.0% | 100.0% | 100.0% | 16.7% | 33.3% |
| Subtotal left out | 1340 | 100.0% | 98.5% | 94.0% | 65.7% | 46.3% |
| Wrong quantity, unit price printed | 620 | 100.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| Wrong quantity, no unit price | 1387 | 100.0% | 98.6% | 73.9% | 58.0% | 1.0% |
| Amounts of two items swapped | 1020 | 100.0% | 75.7% | 73.7% | 50.2% | 23.5% |
| Two wrong amounts that cancel out | 934 | 100.0% | 74.4% | 72.5% | 48.6% | 21.3% |
| Item missing, and the sums calculated to fit | 1040 | 100.0% | 96.2% | 30.8% | 0.0% | 5.8% |
| Wrong digit in an item amount, and the sums calculated to fit | 1960 | 100.0% | 69.7% | 31.3% | 0.5% | 7.4% |
