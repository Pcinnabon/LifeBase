I attach a statement of my bank to this message. The app LifeBase has not read all of it. Find the operations that are missing and send them as JSON. If the statement is not here yet, ask me to send it and wait.

# What is missing

{{missing}}

# What has been read

The day and the sum of every operation, money that left with a minus. Don't send these again.

```
{{read}}
```

# How to look

- Go through the table of operations row by row and compare it with this list. Skip summaries, balances and advertising.
- Write only what the statement has. Don't make anything up and don't fit it to the total: the app compares the day and the sum with the statement and takes nothing else.
- Some sums are printed with letters that look like digits, such as `3 9OO,OO`. Write them in digits: `3900.00`.
- If a row is not clear, ask me first, in one message about all such rows.
- Before you send it, check that what was read and what you found add up to the bank's total.

# What to send

If you can make files, send a file `statement.json`. If not, send the JSON as one code block without comments.

```json
{
  "format": "lifebase.statement",
  "version": 1,
  "operations": [
    { "date": "2026-12-24", "amount": -3900.00, "currency": "KZT", "name": "KOFE 3", "operation": "purchase" }
  ]
}
```

Fields of an operation:
- `date`: the day of the operation, year-month-day.
- `amount`: the sum, money that left with a minus.
- `currency`: the code of the currency.
- `name`: the shop, the recipient or the purpose, exactly as printed, without the date and the sum.
- `operation`: what it is:
  - `purchase`: a purchase, a payment for services, a fee;
  - `pending`: a purchase the bank has not confirmed yet;
  - `refund`: money back from a shop;
  - `transfer`: a transfer to another person;
  - `incoming`: a deposit, a salary, a transfer from another person;
  - `own`: between my own accounts, to savings, a payment of a loan;
  - `cash`: cash from an ATM;
  - `reward`: interest and cashback.

If everything has been read and there is nothing to find, send an empty list of `operations`.
{{template}}
At the end say in one sentence what to do next: load the file `statement.json` into LifeBase, or copy the whole code block and paste it in the same place where I got this request.
