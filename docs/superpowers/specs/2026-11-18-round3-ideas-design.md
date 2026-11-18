# Round 3: the owner's list, built in order (2026-11-18)

The owner asked for new ideas (interface, operations, convenience, smartness), got thirteen, and
answered "lần lượt đi": build them all, in the order below. He opted out of questions long ago:
every product call here is Claude's, recorded so he can veto it. Each idea ships on its own
(tests green, deploy, push) before the next one is reported as done.

## What the ideas answer (production, read-only, 2026-11-18)

- In use since 2026-11-02. Week one: 3 sessions, 4 weigh-ins, food on 7 days. From 2026-11-09:
  no session (last 2026-11-07), 1 weigh-in, food on 4 days. Steps never logged, no if-then plan.
- He lives on a shifted, irregular cycle: 4 of 6 logged sleeps are daytime (wake 15:30-19:30),
  9 of 35 dishes typed at 02:00, weigh-ins typed at 04:30, 06:26, 07:39, 12:32, 14:01.
- Plan: 4 days a week, upper/lower (`ul4`), 60 min, preferred 20:00. Templates exist for 4 and 5
  days only. Push works (1 subscription); the weigh-in reminder now lands at 14:01 (the wake cap).
- Nightly backup: the dump is written to the iCloud Drive folder on the Mac (26 files) but iCloud has
  0 bytes left, the prune step fails ("Operation not permitted") so launchd reports exit 1 every
  night, and the age private key (`~/.config/forge/backup.key`) is only on this Mac.
- Docker AutoStart is off; the Mac sleeps after 1 idle minute unless something holds it awake.

Standing rules: each metric against its own range, silent inside it; Forge never blames; a kidney
user is never told to eat more protein; nothing changes his plan or targets without his tap; a mark
is not a log (see memory `forge-day-marks`); production DB is read-only outside the app.

## 1. Backups that leave the Mac (ops, small)

- `scripts/backup.sh` keeps writing the encrypted dump locally, then, when `FORGE_BACKUP_GIT` names
  a git clone, copies it there, commits and pushes (private GitHub repo `doxuta/forge-backups`,
  created with `gh`). A failed push or prune is logged and makes the run exit non-zero, but never
  loses the local file.
- The launchd job writes to `~/.config/forge/backups` (no TCC) instead of iCloud Drive.
- A restore drill into a scratch database in the sim Postgres proves a pushed dump restores.
- His part: copy `backup.key` into his password manager. Claude never reads or prints it.

## 2. A programme for 2 or 3 sessions a week (engine, large)

- New templates `fb2` (Toàn thân A/B) and `fb3` (A/B/C): every session trains the whole body, so
  each muscle is hit 2 to 3 times a week at the frequency the plan asks for. `daysPerWeek` becomes
  2 | 3 | 4 | 5 everywhere (profile, onboarding, Cài đặt, DB checks, migration).
- Chest and shoulders are not hard-coded first: the existing priority (focus) machinery places extra
  sets; the templates only make sure a press and a shoulder movement are in every session.
- Volume bands stay as they are (evidence); nothing blames a 2-day plan for sitting under a band.
- Forge suggests a switch, never makes it: when the last two complete weeks together have at most
  half the planned sessions (weeks with 3+ flagged days are skipped), a card offers the programme
  matching what he did (2 or 3), with "Đổi" and "Giữ"; "Giữ" hides it for 4 weeks.
- Evidence card with sources for frequency and minimum effective dose.

## 3. The day follows his cycle (engine + web, medium)

- Food already ends its day at 04:00 (`foodDayAt`). Before 04:00 Hôm nay's calories and protein
  (rings, checklist rows, the meals card, the dish suggestions) show the day being lived, with one
  line saying so. The server sends that day's targets as `TodayTargets.living` in the small hours.
  Weigh-in, sleep and session rows stay on the calendar day: their storage is keyed by it.
- The morning reminder hour may be set, and followed from logged wake times, up to 20:00 (was 14:00).
- Copy: "Cân sau khi dậy" replaces "Cân buổi sáng" everywhere, so a day-sleeper weighs at the same
  point of his cycle.

## 4. "Chỉ cần cân" mode (engine + web, medium)

- A profile setting (`logFood`, default true). Off: Hôm nay stops asking for food (no food rows, no
  missed-days food ask, no kcal/protein rings); the summary shows the week's weigh-ins against the
  4 the check-in needs, the trend in words, and, when Monday's check-in moved the target, what that
  is in his own usual dishes. The check-in's rules do not change.
- Built: `profiles.log_food` (migration 0023), `PUT /api/profile/log-food` (one column, so a
  switch never rides on a whole-profile save), `TodayTargets.logFood: false` so the saved copy of
  the day carries it offline. In the mode the server leaves food out of the missed days and tells
  the chat not to ask for it; Hôm nay shows `WeighOnlyCard` in place of the rings, the checklist
  has no food rows, and the meals card shows only when he logged something. Cài đặt › Ghi món ăn.

## 5. Hỏi Forge remembers what he tells it (api + web, small)

- Table `assistant_notes`; an assistant action proposes a note ("tôi ngủ ngày"), saved on Áp dụng;
  the notes go into the assistant's context; Cài đặt lists them with delete. At most 20, 200
  characters each.
- Built: action `note` (one line of his words, cut at 200), `GET/POST/DELETE /api/assistant/notes`,
  the context line "Điều người dùng dặn nhớ" marked as facts about him and not instructions, and
  "Forge đang nhớ" in Cài đặt (shown only when something is kept).

## 6. A nudge when a game ends (ops, speculative)

- Check first that the League client's local API can be read on this Mac while a game runs. If it
  can: a host watcher asks the API to push once a day, when a session is due and not done. If it
  cannot be verified without him playing, say so and leave it.
- Built without the client's API (it needs the lockfile's password): launchd watches the game's
  log folder, `scripts/game-watch.sh` waits for the process `LeagueofLegends` to exit, then
  `ops-notify.ts --game` pushes when today's session is expected and not done. One nudge a day.
  Checked from the logs of matches already played; the live path waits for his next match
  (`docs/ops/watch.md`).

## 7. iPhone Shortcut pushes Health data (api + web, medium)

- A personal token (hashed, revocable, shown once) and `POST /api/ingest/health` taking steps (7-day
  total), last night's sleep and a weight; each lands through the same code as the manual path.
  Cài đặt explains the Shortcut step by step with copy buttons. No native code.
- Built: table `ingest_tokens` (one per user, SHA-256 only, a new one replaces the old),
  `GET/POST/DELETE /api/ingest/token` behind the session, `POST /api/ingest/health` behind
  `Authorization: Bearer fg_…`. Fields: `stepsWeek` (kept as the daily average), `bedTime` +
  `wakeTime`, `weightKg` + `weightDay` (taken only when that day is today, so a Shortcut that
  resends the newest sample never turns an old weight into today's). The answer names what was
  kept, never the numbers. A leaked token can write those three for its one user and read nothing.
- The page (Cài đặt › Số bước từ iPhone) walks through steps only: the one thing he never logs.
  Not checked on a real iPhone: the Shortcut itself is his to build; the endpoint is tested.

## 8. Meal photo (api + web, medium)

- He set this aside on 2026-10-29. A photo goes through the InBody photo pipeline (EXIF off, about
  1000 px) to the vision model and comes back as estimates in the meal sheet's existing "AI ước
  tính" list, unticked until he confirms.
- Built in two steps so the photo adds no numbers of its own: `POST /api/food/photo` (route
  `food_photo`, 1024 px JPEG redrawn on a canvas, 1.5 MB cap, one of the day's AI calls) only names
  what the photo shows as a sentence he could have typed; the sheet puts it in the text field and
  reads it through the existing `/api/food/parse` with every line unticked. He can fix the
  sentence and read again. Not checked with a real photo on the sim: AI stays off there.

## 9. Rest end by push (api + web, small)

- When a rest starts the client asks the server to push "Hết giờ nghỉ" at its end; the client cancels
  it if the page is visible then. In-memory timer, lost on restart.
- Built: `PUT`/`DELETE /api/push/rest` (one timer per user, at most 15 minutes ahead) and
  `lib/restPush.ts`; the ask is taken back when the rest is skipped, the next set starts, or the
  screen is still watched three seconds before the end. Only where notifications are on.

## 10. Interface: training map on the 3D body, a year grid, one next thing

- 3D: a "Tuần này" layer tints each muscle by the week's sets (none: grey); a site under its
  standard shows the standard's lower edge as a faint outer ring.
- Tiến độ: a 53-week grid, one cell a day, darker the more of weigh, eat, sleep, train was done.
- Hôm nay: the checklist's first open item, chosen by where he is in his day, becomes its primary
  button; no new card.
- Built (3D): a "Lần đo | Tuần này" switch under the figure. The week layer greys every muscle
  and tints a trained group in the training blue by done / (done + planned), read per part from a
  small lookup texture (`week3d.ts`, `body3dScene.ts`); labels, rings and site buttons hide while
  it shows. A site under its standard gets a faint neutral band where the standard's lower edge
  lies (the site's ring scaled by lowCm / cm): a band, because a thin concentric ring was hidden
  by the tape ring itself. Seen with real data only all grey (no set this week on the sim).
- Built: `GET /api/progress/year` + `YearGrid` (the grid starts at his first week, 21 weeks at
  least and 53 at most, shades of the label colour since the four things are counted together, a
  tap names the day; marks count as on the calendar's rings). `nextThing` in `TodayChecklist`
  picks the button: a session left open, the weigh-in while nothing is eaten, last night's sleep,
  the session from an hour before his usual time, the food, then what is left.

## 11. The server stands up and says when it is down (ops)

- A LaunchAgent starts Docker and the stack at login; a watcher every 5 minutes restarts the API
  when it is down and tells him when the app was down, cannot be reached from outside, or the
  nightly backup has not finished. The Mac's sleep setting is his to change.
- Built as `scripts/watch.sh` (decisions tested by `scripts/watch.test.sh`), how-to in
  `docs/ops/watch.md`. The alert is a push sent by a small CLI run inside the api container
  (`apps/api/src/ops-notify.ts`), so there is no new secret and no new public route; a macOS
  notification when the push cannot go out. Off switch: `~/.config/forge/watch.off`.
- Dropped: the AI alert. The gateway's health is already passive, the app shows a failed AI call
  where it happens, and the fix (the 9router login) is his in any case.

## Order and shipping

1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11. Agents may build non-overlapping ideas in parallel worktrees
(two at a time: he plays games on this Mac), but each is reviewed, tested and deployed in order.
