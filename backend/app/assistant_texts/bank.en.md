I am attaching a statement of my bank to this message. The LifeBase app doesn't know how it is laid out. Describe its layout as JSON: by this description the app will read this statement and the next ones of this bank by itself. If there is no statement in the message yet, ask me for it and wait.

# How to describe it

- What matters is the table of operations: rows with a date and a sum. Skip summary tables and advertisements.
- Copy the titles of the columns and the bank's words exactly as printed: in the same language, with the same abbreviations and signs.
- Describe only the layout. Don't write my name, numbers, sums, names of shops or the operations themselves.
- If something can't be seen, don't make it up: put `null` or leave the field out.
- Before sending, check on three rows of the table that your description gives the right date, sum and sign.

# What to send

If you can create files, send a file `bank.json`. If not, send the JSON as one code block, without comments.

```json
{
  "format": "lifebase.bank",
  "version": 1,
  "bank": "Example Bank",
  "columns": [
    { "title": "Date", "holds": "date" },
    { "title": "Amount", "holds": "amount" },
    { "title": "Operation", "holds": "operation" },
    { "title": "Description", "holds": "details" },
    { "title": "Balance", "holds": "other" }
  ],
  "date_format": "DD.MM.YYYY",
  "unsigned": "spent",
  "currency": "KZT",
  "account_after": "Card number",
  "operations": {
    "Purchase": "purchase",
    "Refund": "refund",
    "Transfer": "transfer",
    "Deposit": "incoming"
  },
  "totals": { "spent": "Total debited", "received": "Total credited", "opening": null, "closing": null }
}
```

Fields:
- `bank`: the name of the bank.
- `columns`: every column of the table of operations from left to right, from 2 to 12. `title` is the whole title, even when it is printed in two lines. If the table has no titles, put `null` for all of them.
- `holds`: what the column has:
  - `date`: the day of the operation. Exactly one column has it. Mark a second date, for example of the posting, as `other`.
  - `amount`: the sum, when money that left and money that came stand in one column.
  - `spent` and `received`: when they stand in different columns. Then `amount` is not needed.
  - `currency`: the currency.
  - `operation`: the kind of the operation in the bank's word.
  - `details`: the shop, the recipient, the purpose.
  - `other`: everything else: the balance, a fee, the number of a document, the sum in another currency.
- `date_format`: how the date is printed, made of `D`, `DD`, `M`, `MM`, `MMM` (the month as a word), `YY`, `YYYY`. For example `DD.MM.YY` or `D MMM YYYY`. Leave the time out.
- `unsigned`: what a sum without a plus or a minus means: `spent` for money that left, `received` for money that came.
- `currency`: the code of the currency, if no column has it.
- `account_after`: the words right before the number of the card or the account. Don't write the number itself.
- `operations`: the bank's words for kinds of operations and what they mean. Take all of them in the statement, and those you know this bank uses:
  - `purchase`: a purchase, a payment for services, a fee;
  - `pending`: a purchase the bank has not confirmed yet;
  - `refund`: money back from a shop;
  - `transfer`: a transfer to another person;
  - `incoming`: a deposit, a salary, a transfer from another person;
  - `own`: between my own accounts, to savings, a payment of a loan;
  - `cash`: cash from an ATM;
  - `reward`: interest and cashback.
- `totals`: the words right before the bank's own totals for the period: `spent` for all money that left, `received` for all money that came, `opening` and `closing` for the balance at the start and at the end. The app checks itself by them.

Don't add other fields. The app takes no program code and no regular expressions.

At the end say in one sentence what to do next: load the file `bank.json` into LifeBase, or copy the whole code block and paste it in the same place where I got this request.
