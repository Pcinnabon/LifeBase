I am attaching receipts to this message: photos, screenshots or files. Read every one of them and send me the result as JSON for the LifeBase app. If there are no receipts in the message yet, ask me for them and wait.

# How to read

- Read all the receipts. One picture can hold several receipts, and one long receipt can be photographed in parts: put it together into one.
- Write only what you can see. Don't make anything up: if something can't be read, put `null`.
- If a date or a total can't be seen, ask me first, in one message about all such receipts. If I don't know, put `null`.
- Copy every product, in the order they are printed. Don't merge or shorten the list.
- After each receipt check that the products add up to the total. If they don't, read the receipt again.

# What to send

All the receipts in one JSON. If you can create files, send a file `receipts.json`. If not, send the JSON as one code block. No ellipses, gaps or comments.

```json
{
  "format": "lifebase.receipts",
  "version": 1,
  "receipts": [
    {
      "seller": "Corner Shop",
      "bin": null,
      "address": "1 Example Street",
      "date": "2026-12-24",
      "time": "18:05",
      "currency": "KZT",
      "total": 1870.00,
      "payment": "card",
      "refund": false,
      "category": "groceries",
      "items": [
        { "name": "Milk 3.2% 1 l", "quantity": 2, "total": 1120.00, "barcode": null, "category": "groceries" },
        { "name": "Dish sponges, 5 pcs", "quantity": 1, "total": 750.00, "barcode": null, "category": "home" }
      ]
    }
  ]
}
```

Fields of a receipt:
- `seller`: the name of the shop, as its customers know it. If the receipt has only a legal entity, write that.
- `bin`: the seller's tax number in Kazakhstan (BIN or IIN), 12 digits.
- `address`: the address of the shop.
- `date`: the day of the purchase, year-month-day. `time`: hours:minutes.
- `currency`: the three-letter code of the currency. The tenge is `KZT`.
- `total`: how much was paid in all, with discounts.
- `payment`: `card` for a card, a transfer or a QR payment, `cash` for cash, `null` if it can't be seen.
- `refund`: `true` for a receipt of a refund, otherwise `false`. Sums have no minus, in a refund too.
- `category`: what people usually buy in this shop, one value of the list below.

Fields of a product:
- `name`: the name as printed, without the number of the row, the code and the price.
- `quantity`: the number of pieces or the weight.
- `total`: how much was paid for the whole row, not for one piece. Take a discount off the product it belongs to, and split a discount on the whole receipt between the products. Don't make separate rows for discounts.
- `barcode`: the bar code, only if it is printed in digits.
- `category`: one value of the list below, the closest to the product.

Categories, write them exactly like this:
{{categories}}

At the end say in one sentence what to do next: load the file `receipts.json` into LifeBase, or copy the whole code block and paste it in the same place where I got this request.
