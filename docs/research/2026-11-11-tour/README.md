# App tour, 2026-11-10 and 11

The owner asked for a walk round the app with fresh eyes ("dạo một vòng xem app còn cần cải thiện nâng
cấp gì không"). Five audits by agents, as they wrote them. Nothing here was built: these are findings.

| File | What it covers | How far to trust it |
|---|---|---|
| `engine-irregular-use.txt` | Missed sessions, breaks, deloads, the calorie target, reminders | PROVEN items ran the real engine functions (scripts in `~/.cache/forge-tour/engine-work/`); READ items are code reading |
| `flows-walked.txt` | Logging food, a workout, body data, settings, offline, on the sim | Each finding was reproduced in WebKit with a screenshot (`~/.cache/forge-tour/flows/shots/`) |
| `visual-critique.txt` | Every screen, light and dark, four profiles | SEEN items were looked at in tiles; INFERRED ones were not |
| `web-client.txt` | Client robustness, from code | Code reading; re-check before acting |
| `ops.txt` | Backups, the host, failure modes | Code and host state reading; the backup failure was re-checked by hand on 2026-11-10 |

The ranked summary the owner received is in the session's report (an artifact, 2026-11-11). Owner facts
the ranking leans on (production, read-only, 2026-11-11): goal gain 0.25 %/week, usual hour 20:00, five
sessions a week planned, three done, four weigh-ins.

Screenshots and scripts are not in the repo: they live in `~/.cache/forge-tour/`.
