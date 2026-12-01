# Convert tutorial assets

Pinned by `uiVersion` in `convert-tutorial.json` (match `apps/frontend/package.json`).

| File | Role |
|------|------|
| `convert-tutorial.json` | Version pin + step prompts + video path |
| `convert-v1-audio-script.md` | Voice-over script |
| `convert-v1-shot-list.md` | Shot-by-shot recording guide |
| `convert-v1.mp4` | Optional binary (add after recording; not required for CI) |

The Help dialog and first-run step prompts load the JSON from `/content/tutorial/convert-tutorial.json`.
