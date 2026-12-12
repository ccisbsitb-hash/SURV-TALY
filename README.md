# Survey Tally System

1. Put your Supabase URL and anon key in `www/config.js`.
2. Upload everything to a PRIVATE GitHub repository (include `.github/workflows/apk.yml`).
3. Every push builds the app. Download `SurveyTally.apk` from the repo's **Releases** page (newest build on top).
4. Open the APK on your Android phone and install it.

Print sheets from a computer by opening `www/index.html` in Chrome.
A new database needs `schema.sql` run once.
**Existing database?** Run `schema-update.sql` once in Supabase > SQL Editor. It is safe to run again. It adds the Activity log, survey targets, and flag/notes on responses. The app still works without it, but those three features will ask you to run it.

## What's new in v5 (no database update needed)
- **Results filters:** quick date buttons (Today, Last 7 days, Last 30 days, All time), and "only people who answered Q2 = Yes" style filters. Summary, charts, exports and reports all follow the filters.
- **Charts:** switch the Summary between bars and doughnut charts.
- **Responses list:** search by sheet ID *or by what people answered or wrote*, and sort by newest, oldest or sheet ID. Refresh button.
- **Edit history:** admins see who changed a response and when, inside the editor.
- **Templates:** start a new survey from Community needs, Customer satisfaction, Household profile or Event feedback.
- **Restore backup:** Surveys page can restore from the JSON backup made in Results.
- **Account:** text size (Small / Normal / Large), scan sound on/off, and "My work" (sheets you saved, in total and today).
- **Dashboard:** Refresh button.

## What's new in v4
- **New look:** clean line icons in the menu and on buttons instead of emoji, cards, status chips, and a left sidebar on tablets and computers.
- **Dark mode:** Account > Appearance (Phone setting / Light / Dark).
- **Survey targets:** set a target number of responses; progress bars show on the Dashboard and the Surveys page.
- **Flag and notes:** admins can flag a response for review and add a note when editing. Filter Results > Responses by Complete, Partly scanned, or Flagged.
- **Select many:** tick several responses to export them, flag them, or delete them. Every delete has an **Undo** button for 8 seconds.
- **Results:** a Top answer badge, a "Check these questions" warning when many people left a question blank, Share summary (WhatsApp, Messenger, etc.), and Print report (from a computer).
- **Dashboard:** Recently saved list.

Earlier versions: admin editing of saved answers, typing in responses by hand, editing and duplicating surveys, Word (.docx) import, continuous scanning, duplicate-ID warnings, CSV/Excel/JSON export, Compare, Activity log.

## App icon
The app icon and header use your original logo (`assets/logo.png` and `www/logo.png`), unchanged. `assets/icon-only.png`, `icon-foreground.png` and `icon-background.png` are made from it: the logo on white.
