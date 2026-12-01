# TAC → IWXXM — Operator handbook

Short manual for meteorological operators and partners who use the converter day to day.
Start with the [Operator one-pager](operator-one-pager.md) for a single printed sheet.

## Login and access

- You can try the converter as a **guest**. Guest sessions do not keep cloud work history.
- **Sign in** when you need saved work sessions, longer history, or site features that
  require an account.
- Use the email and password issued by your organisation. If sign-in fails, check that
  you are on the correct site URL and that caps lock is off; then contact your local
  IT or MET systems contact; do not share passwords in chat or email.

## Convert and validate

1. Paste TAC or upload a file / select samples. Set the **product type** to match.
2. Set the **IWXXM version** and other conversion options your procedure requires.
3. Run **Convert**. Review notes on the TAC and the IWXXM result card.
4. Run **Validate IWXXM** on the XML before you treat the file as ready to share.
5. **Download** the `.xml` and store it per local SOPs.

**Soft preview** (live decode / sketch while editing) is advisory only. Official
products come from Convert (+ Validate), not from the preview alone.

## Bulletin date

When converting archived TAC, pass `bulletin_date` (`YYYY-MM-DD`) so day-of-month
stamps resolve to the correct month and year. Omit it for current traffic; Convert
uses today's UTC date.

## Work history

- When signed in, recent sessions appear in the work-history sidebar / history page.
- Open a past session to restore TAC and prior outputs for rework.
- Guests: use download promptly; clearing the browser may remove local drafts.
- Privacy settings (footer) control optional local storage; review them if you share a workstation.

## Troubleshooting

| Symptom | What to try |
|--------|-------------|
| Convert fails or empty result | Check TAC terminator (`=`), product type, and station groups; fix notes first. |
| Validation red / download blocked | Read the validation messages; fix TAC or confirm the IWXXM version. Output validation warnings block download until the XML passes. |
| Soft preview disagrees with Convert | Trust Convert/Validate; preview can lag or simplify edge cases. |
| Validate refuses paste | You pasted TAC into Validate IWXXM — convert first, then validate the XML. |
| Wrong month on day stamps | Pass `bulletin_date` for archived bulletins. |
| Remarks missing in IWXXM | annex3 may omit RMK national remarks; another profile may keep them. |
| Cannot sign in | Confirm URL, account, and network; reset password only via the approved flow. |
| History empty | Sign in; check privacy settings; confirm you are not in guest mode. |
| Slow or timeout | Retry once; if persistent, note the time and product and contact support. |

## Where to get help

- In-app **Help** opens the Convert instructions and links this one-pager.
- This handbook for day-to-day procedures.
- Local MET/IT support for accounts, network, and approved dissemination paths.
