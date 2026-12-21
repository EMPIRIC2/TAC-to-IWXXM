# TAC → IWXXM — Operator one-pager

Print this page (one sheet). For more detail, see the [Operator handbook](operator-handbook.md).

## What this app does

Turn Traditional Alphanumeric Code (METAR, SPECI, TAF, and related products) into
IWXXM XML you can download and validate.

## Quick path

1. Open Convert in your browser (guest mode works for a quick try; sign in to save history).
2. Paste or upload TAC text (or try an example chip). Set the product type to match the TAC.
3. Select Convert. Watch the status strip and any notes on the TAC.
4. Download latest when the bulletin is valid.
5. Open Help anytime for the in-app instructions.

## Soft preview vs Convert

Soft preview (when enabled) is a best-effort decode and IWXXM sketch while you edit.
It is guidance only. Soft preview never means ready to publish. Always use Convert
for the file you will archive or distribute.

## Convert vs Validate IWXXM

- **Convert** turns TAC into IWXXM XML.
- **Validate IWXXM** checks existing IWXXM XML. Do not paste TAC there — convert first.
- Status **Needs attention** / **Do not publish** means fix the listed problems before you share the file.

## Paste tips

- You may paste a WMO abbreviated heading above the report (for example
  `SAXX31 TNCM 081200` before a METAR). The converter strips it when it can.
- End each report with `=` when the format requires it.
- Keep product type consistent with heading TT letters (SA vs SPECI, FT/FC vs TAF).

## Bulletin date and time

TAC day groups (`ddhhmm`) need a calendar month and year. Convert uses the current
UTC date when you do not supply a bulletin date. For archived bulletins, pass
`bulletin_date` as `YYYY-MM-DD` on API or file convert forms. Bulletin time comes
from the TAC groups; the bulletin date only anchors the month and year.

## Product selection

Set the product type on the toolbar to match the TAC. Wrong product selection
yields wrong IWXXM structure. Example chips load known-good samples.

## Common pitfalls

- Wind and visibility units must match the TAC (for example KT vs MPS).
- ICAO annex3 profiles may omit national remarks after RMK; some national profiles keep remarks. Pick the profile your centre expects.
- When output validation warns (including `OUTPUT_VALIDATION_WARNING`), download stays blocked until the XML passes. Soft preview does not bypass that gate.

## Version

Pick the IWXXM release line your centre or partner expects. If you are unsure, ask
your aviation MET supervisor before changing the default.

## Need more?

Open **Help** in the app header, or read the [Operator handbook](operator-handbook.md).
