# HTTP API example

This example shows one public convert call for a METAR on the staging API. No
JWT is required for convert.

## Goal

Send one report as JSON to `POST /api/v1/convert` and receive IWXXM XML in the
JSON answer.

## Sample TAC

```text
METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005=
```

## Before you start

1. Open `https://api.staging.tac-to-iwxxm.com/docs`.
2. Find `POST /api/v1/convert`.
3. Keep the sample TAC ready, including the final `=`.

## Steps

1. Set the API base to `https://api.staging.tac-to-iwxxm.com`.
2. Send `POST /api/v1/convert` with a JSON body.
3. Set `product` to `metar`.
4. Set `tac` to the sample TAC.
5. Read the JSON answer.
6. Store the IWXXM from `reports[0].iwxxm` when `ok` is true.
7. Call `POST /api/v1/validate` with that XML in `iwxxm` when your procedure needs the full check.

## Curl example

```bash
curl -sS -X POST "https://api.staging.tac-to-iwxxm.com/api/v1/convert" \
  -H "Content-Type: application/json" \
  -d '{"tac": "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005=", "product": "metar"}'
```

## What you should see

| Check | Expected result |
|-------|-----------------|
| HTTP status | Success class for a valid convert |
| `ok` | `true`; `reports[0].issues` has no error |
| `reports[0].iwxxm` | IWXXM XML text |

## Optional: decode on the API

1. Send `POST /api/v1/decode-tac` with the same TAC and product.
2. Read the plain-language summary in the response.

## Optional: work session (signed in)

1. Sign in through `/auth/login` when your site enables auth.
2. Call `/api/v1/work-sessions*` with the JWT.
3. Guests skip this path.

## If something fails

| Symptom | What to do |
|---------|------------|
| 4xx on convert | Read `message`; it names the wrong input. Make sure that `product` is lower case. |
| Empty XML | Make sure that the TAC ends with `=`. Fix lint errors. Call convert again. |
| Unexpected product | Set `product` to match the TAC type. |

## Next step

- Field detail: [First convert call](https://github.com/EMPIRIC2/TAC-to-IWXXM/wiki/HTTP-API-First-convert-call)
- Other paths: [Examples](https://github.com/EMPIRIC2/TAC-to-IWXXM/wiki/Examples)
