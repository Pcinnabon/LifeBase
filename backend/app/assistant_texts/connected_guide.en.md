# A bank statement

1. **Send the file.** Call `send_statement`, put the path of the PDF into the command and run it in your shell. One file at a time. If you have no shell, or it cannot reach LifeBase, ask the member to add the statement themselves at the address from `without_shell`. When everything can be read, it is added at once and you have nothing to do. When not, the page has a button "Hand to my assistant": after it the file waits for you, find it with `list_waiting_statements`.
2. **Choose the bank.** `list_banks` has the banks that can be read. If the member's bank is not there, go to "A new bank".
3. **Add it.** Call `add_statement` with `waiting_id` and the bank.
   - `added`: say how many operations are new, how many were here already and how many questions are open.
   - `partly`: nothing has been added. Go on.
4. **Find what is missing.** `gap_minor` is the difference from the bank's own total, `lines` are the lines that could not be read, `request` explains the format of the answer. Read the file with `read_statement_text`, or look at the PDF itself if you have it. Take only operations that are printed in the file.
5. **Try it.** Send them to `check_statement_answer`. `found` were taken, `refused` were not: the file does not have that day and sum. With `whole: true` everything is found.
6. **Add it again** with the same `answer`. If something is still missing after two tries, tell the member the difference and the lines, and ask: add it as it is (`as_is`), or leave it.

A file with a password (`statement_locked`) or a scan (`statement_no_text`) cannot be read: ask the member to download the statement from the bank again as a usual PDF without a password. Never ask for the password.

# A new bank

1. `get_bank_format` explains how to describe the layout of a statement. Look at the file with `read_statement_text`.
2. Send your description to `check_bank` and compare a few operations with the file. With `mistakes` or `whole: false` correct it and try again.
3. Show the member the bank's name, how many operations were read and whether the totals agree. After that keep it with `add_bank` and add the statement with the new bank.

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

The first call of `delete` only shows what would be gone. Show it to the member and wait. A yes to one thing is not a yes to the next. If there is no such tool, the member has not allowed deleting: say that it can be done on the website.
