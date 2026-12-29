
# The description of the statement

The app reads statements of this bank by the description below, and it can be the reason why some operations were not read. If it has a mistake, correct it and send the whole description in the field `template` next to `operations`. If it has none, leave `template` out.

```json
{{template_json}}
```

Fields of the description:
{{bank_fields}}

If you can't check a field by this statement, keep its value from the description above.

Don't remove the bank's words from `operations` of the description, even when this statement has none of them. Don't add other fields. The app takes no program code and no regular expressions.
