# First convert call

This procedure shows one convert request.

## Before you start

1. Choose an API base URL from [Getting started](https://github.com/EMPIRIC2/TAC-to-IWXXM/wiki/Getting-started).
2. Open `{API}/docs` and find `POST /api/v1/convert`.
3. Prepare one TAC string that ends with the terminator `=`.

## Call convert

1. Send `POST {API}/api/v1/convert` with a JSON body.
2. Set `product` to the TAC product type in lower case (for example `metar`).
3. Set `tac` to your TAC string. It can hold several reports, or a bulletin with its heading.
4. Set `iwxxm_version` to `2023-1` only when your procedure needs that version. The default is `2025-2`.
5. Read `ok` in the answer. Each entry of `reports` has the IWXXM in `iwxxm` and its `issues`.

To send files, use `multipart/form-data` with `files` in place of `tac`.

## Curl example

```bash
curl -sS -X POST "https://api.staging.tac-to-iwxxm.com/api/v1/convert" \
  -H "Content-Type: application/json" \
  -d '{"tac": "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005=", "product": "metar"}'
```

## After the call

1. Make sure that the response reports a successful convert when your TAC is valid.
2. Store the returned IWXXM XML per your local procedure.
3. Validate the IWXXM when your procedure needs a schema check before share.

## Common failures

| Symptom | What to do |
|---------|------------|
| Empty or failed convert | Make sure that the TAC ends with `=`. Make sure that `product` matches the TAC. |
| `ok` is false | Read `issues` and `stopped_at` of the report. Fix the TAC text. Call convert again. |
| 422 `unknown_input` | The message names the input that the route does not have. Compare your inputs to OpenAPI for that host. |

## Next step

Read [Authentication](https://github.com/EMPIRIC2/TAC-to-IWXXM/wiki/HTTP-API-Authentication) if you need saved work sessions.
