I am attaching a statement of my bank to this message. The LifeBase app doesn't know how it is laid out. Describe its layout as JSON: by this description the app will read this statement and the next ones of this bank by itself. If there is no statement in the message yet, ask me for it and wait.

# How to describe it

- What matters is the table of operations: rows with a date and a sum. Skip summary tables and advertisements.
- Copy the titles of the columns and the bank's words exactly as printed: in the same language, with the same abbreviations and signs.
- Describe only the layout. Don't write my name, numbers, sums, names of shops or the operations themselves.
- If something can't be seen, don't make it up: leave the field out. `null` may stand only where the fields below allow it.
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
{{bank_fields}}

Don't add other fields. The app takes no program code and no regular expressions.

At the end say in one sentence what to do next: load the file `bank.json` into LifeBase, or copy the whole code block and paste it in the same place where I got this request.
