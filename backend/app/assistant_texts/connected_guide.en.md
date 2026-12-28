# A bank statement

You read the file yourself and send only what you have read. LifeBase never takes the file.

1. **Look at what is here.** `list_statements` shows the cards and the days added before. For a card that is there, use the same name of the bank and the same last digits. For a new card take the bank's id from `list_banks`, or its name as printed when it is not there.
2. **Read the whole file.** Go through the table of operations row by row, on every page. Skip summaries, balances and advertising. Take only what is printed: never make up an operation and never fit one to the total. When a row is not clear, ask the member first, in one message about all such rows. When a statement has several cards, send each one apart.
3. **Send it with `add_statement`.** Give the totals or the balances the bank printed (`total_out`, `total_in`, `balance_before`, `balance_after`): they show whether you have read everything. Copy them, never count them yourself. Sums go as printed: `-3900.50`, money that left with a minus.
4. **When it is refused,** nothing was added. `details` says where the mistake is:
   - `sum_mismatch`: `expected` is the bank's total, `actual` is the sum of your operations. The difference is often one operation that was missed, read twice or read with a wrong digit. Look at the file again and correct that row.
   - `wrong_sign`, `zero`, `future`, `outside_period`: the row with this number, counting from 0.
   - `same_card`: these operations are here already as those of the card in `expected`. Send its name and digits.
   Correct it and send the whole statement again. If the totals still do not agree after three tries, tell the member the difference and ask: add it as it is (`as_is`), or leave it.
5. **Say what came of it:** how many operations are new (`added`), how many were here already (`repeated`), how many questions are open (`questions`).

A long statement can be sent in parts, one after another, up to 2000 operations each. A day always goes whole into one part. Give totals only when they are of this part.

If you cannot open the file, because it has a password or is only a picture you cannot read, say so and ask the member to download it from the bank again as a usual PDF. Never ask for the password.

# Receipts

- **A QR code** or its link: `add_receipt_by_link`. It is exact, so use it whenever there is one.
- **Photos:** `get_receipt_format` once, then read the receipts and send them to `check_receipts` as JSON text. Look at what came back: `here: true` was added before, a null date or sum was not understood. Ask the member about those, and add the rest with `add_receipts`.
- A receipt never doubles a purchase of a statement: it joins it.

# One purchase without a receipt

`add_transaction`: `name` is where, `item` is what for, one of them is enough. `amount_minor` is always positive, `kind` says whether it is an expense or income.

# Questions

`list_questions` has what the section does not know. A shop you are sure about can be answered at once. About people, transfers and cash ask the member, several in one message, and answer with their words. An answer is remembered for the next ones: when the member means only this time, send `remember: false`.

# Looking at expenses

- A month: `get_overview`. One kind of purchases: `list_transactions` with a category, a shop or words.
- `total` says how many there are; a page has up to 100. For a sum over a period read every page, or take `get_overview`.
- Transfers and open questions are not in the spending. Say so when it matters.

# Deleting

The first call of `delete` only shows what would be gone. Show it to the member and wait. A yes to one thing is not a yes to the next. `merge_products` works the same way: one of two products goes for good. If there is no such tool, the member has not allowed deleting: say that it can be done on the website.
