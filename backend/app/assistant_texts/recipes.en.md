Suggest dishes for our household and send the recipes as JSON for the app LifeBase.

# What we have at home

{{stock}}

# What we need

- Suggest five dishes for the next days. Cook for {{portions}}.
- First use what spoils soon.
- Try to manage with what we have: a few purchases are fine.
- My wishes come first: {{wishes}}

# What to send

All the recipes in one JSON. If you can create files, send a file `recipes.json`. If not, send the JSON as one code block. No ellipses, gaps or comments.

```json
{
  "format": "lifebase.recipes",
  "version": 1,
  "recipes": [
    {
      "name": "Buckwheat with chicken",
      "portions": 2,
      "minutes": 40,
      "steps": "1. Fry the onion.\n2. Add the chicken.\n3. Add the buckwheat and water and stew for 20 minutes.",
      "ingredients": [
        { "name": "Chicken fillet", "amount": 400, "unit": "g", "optional": false },
        { "name": "Onion", "amount": 100, "unit": "g", "optional": false },
        { "name": "Salt", "amount": null, "unit": null, "optional": false }
      ]
    }
  ]
}
```

- `name` is the name of the dish. Call a product of the list above exactly as it is there.
- `portions` is how many portions all the amounts are for.
- `minutes` is how long it takes with the preparation.
- `steps` are short, each on a new line.
- `amount` and `unit` are a whole number and its unit: `g` grams, `ml` millilitres, `pcs` pieces. For "to taste" write `null`.
- `optional` is `true` when the dish works without this product.

At the end say in one sentence what to do next: load the file `recipes.json` into LifeBase, or copy the whole code block and paste it where I took this request.
