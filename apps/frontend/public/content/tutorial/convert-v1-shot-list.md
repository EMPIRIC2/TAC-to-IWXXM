# Convert tutorial — shot list (v1 / UI 0.0.1)

Record at 1920×1080 (or native Retina scaled). Keep chrome honest: no planning ids on screen.

| Shot | Duration | Visual | VO cue |
|------|----------|--------|--------|
| 1 | 0:00–0:08 | Convert page empty state; product name visible | Welcome… |
| 2 | 0:08–0:22 | Paste a METAR into the TAC editor; cursor visible | First, paste… |
| 3 | 0:22–0:35 | Toggle **Multiple TAC reports** on; type `====` between two METARs | For several bulletins… |
| 4 | 0:35–0:48 | Conversion options block; hover Soft-preview | Next, review Conversion options… |
| 5 | 0:48–0:55 | Click **Convert** (center column of action strip) | Click Convert… |
| 6 | 0:55–1:15 | Results drawer: status **Passed**, green validity strip, matching log | After convert, look at three places… |
| 7 | 1:15–1:30 | Force a lint error; show toast + same log line | If something fails… |
| 8 | 1:30–1:45 | Click issue → TAC highlight scrolls into view | Select an issue… |
| 9 | 1:45–1:55 | Issue with no span → plain “no highlighted span” message | If an issue has no span… |
| 10 | 1:55–2:10 | Help dialog with tutorial player + step list | Open Help any time… |
| 11 | 2:10–2:20 | End on Passed result | That is the Convert path… |

## Media drop

Place the recorded file at:

`apps/frontend/public/content/tutorial/convert-v1.mp4`

Keep `convert-tutorial.json` `uiVersion` equal to `apps/frontend/package.json` `version` (currently `0.0.1`). Bump both together when the Convert UI changes enough to invalidate the shots.
