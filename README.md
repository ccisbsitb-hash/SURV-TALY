# Survey Tally System (v4)

1. Put your Supabase URL and anon key in `www/config.js`.
2. Upload everything to a PRIVATE GitHub repository (include `.github/workflows/apk.yml`).
3. Every push builds the app. Download `SurveyTally.apk` from the repo's **Releases** page (newest build on top).
4. Open the APK on your Android phone and install it.

Print sheets from a computer by opening the website (or `www/index.html` in Chrome).
A new database needs `schema.sql` run once. **Existing database?** Run `schema-update.sql` once (adds the Activity log). No database changes are needed for v4.

## What's new in v4 (everything is free, no paid services, no AI)
**Scanner**
- More accurate reading (`www/scanner.js`): finds the four squares under uneven light, handles sheets turned sideways or upside down, removes shadows, re-centres on each circle, and votes across 3 live frames before auto-saving. Unclear marks are flagged instead of guessed. Warns about blur and low light.
- Live scanning extras: Capture now button, flashlight, zoom slider, screen stays awake, vibration and beep (can be switched off), goal bar ("scan 50 sheets today"), Undo last save, and download the session list as CSV.
- Offline: sheets scanned without internet are kept on the phone and uploaded later. All libraries and the font are bundled in `www/vendor`.

**Results**
- Quick findings written automatically (top answers, averages, skipped questions, small-sample warning) with Copy and Share.
- Filter by date (Today, 7 days, 30 days) or by an answer ("only people who answered X in Q3").
- Margin of error, sheets-per-day chart, bar or doughnut charts, word chips for written answers, print report.
- "To finish" tab lists sheets that are missing a page.
- Backup (JSON) and now **Restore** from a backup file (admin).

**Dashboard and tools**
- Find a sheet by its ID, sample-size calculator ("how many sheets do I need?"), offline queue banner.

**Surveys**
- 8 ready-made templates (barangay needs, service satisfaction, health program, school, livelihood training, disaster preparedness, event, customer), Word (.docx) import, preview.

**Design**
- New icon and splash (`assets/`, old logo kept in `assets/old/`), dark mode, text size, sidebar on desktop and bottom tabs with a big Scan button on phones, built-in help tips on the Account page.

Written (handwritten) answers are read on the phone with free OCR (needs internet the first time). Always check them. It is not as good as human reading.

**Round 2 additions**
- Works better offline: after one login the app opens without internet, keeps the survey list on the phone, and goes straight to Scan.
- **Filipino language** (Account > Language). Fixed labels are translated; your survey text is never changed.
- **Mark sensitivity** (Strict / Normal / Sensitive) for light pencil, and a switch to turn auto-save of clean sheets off.
- Results: **Break down** (every question split by one question, e.g. by age group), **Written** (search all handwritten answers), **Quality** (sheets with no shading, same answer on every scale question, or identical to another sheet), "Most votes first".
- Surveys: **Check survey** (finds repeated questions, long questions, missing "check all that apply", etc.) and an automatic **draft** so a half-written survey is never lost.
- Scan: sheets-per-hour pace and a "goal reached" alert. Account: lock after being idle (5/15/30 min) for shared phones, and Install on this device.
- Excel export has a new **Codebook** sheet (question numbers and choice numbers).

**Round 3 additions**
- **Interview mode** (Scan page): no paper needed. Ask the questions, tap the answers, save. Works offline and can be undone.
- **Park for later**: set a doubtful sheet aside and keep scanning. Parked sheets stay on the phone until you open and save or delete them.
- Results: **Satisfaction index** and **Top 2 choices** for scale questions; download any chart as a **PNG picture** (good for posting or reports); download written answers as CSV.
- Dashboard: **Copy today's report** (share or paste into a message).
- Surveys: **Save design file / Load design file** to share a survey layout between offices.
- Account: **High contrast** mode.

## Please test with your own sheets
The scanner was tested on 150 synthetic photos (including rotated, shadowed, blurry and faint-pencil cases) and a simulated app run, not on real paper from your office yet. Try 10 to 20 real sheets, and send photos of any that read wrong.
