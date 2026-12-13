# Survey Tally System

1. Put your Supabase URL and anon key in `www/config.js`.
2. Upload everything to a PRIVATE GitHub repository (include `.github/workflows/apk.yml`).
3. Every push builds the app. Download `SurveyTally.apk` from the repo's **Releases** page (newest build on top).
4. Open the APK on your Android phone and install it.

Print sheets from a computer by opening `www/index.html` in Chrome.
A new database needs `schema.sql` run once.
**Existing database?** Run `schema-update.sql` once (adds the Activity log). The app still works without it.

## What's new
- **Admin can edit saved answers** (Results > Responses > Edit, or Verify > Edit answers). The scanned paper is shown beside the form, and every change is written to the Activity log.
- **Type in a response by hand** when a scan will not read (Scan page, or Results > Type in a response).
- **Edit surveys** (title, wording, choices), **Duplicate** a survey, safer delete (type DELETE).
- **Results**: date filter, Responses list with search and paging, Compare two questions, common words for written answers, complete vs partly scanned.
- **Exports**: Excel, CSV, and a full JSON backup (admin).
- **Dashboard**: today, last 7 days, 14-day chart, partly scanned count, sheets saved per person (admin).
- **Users**: search, confirm before making an admin, cannot change your own role.
- **Activity** page (admin) and **Account** page (change password). Login has Forgot password.



## What's new in this version

**Scanner (much more accurate)**
- New engine in `www/scanlib.js`. It finds the four corner squares with a *local* threshold (shadows and uneven light no longer hide them), ignores the QR code's own squares, and works at any rotation, even upside down.
- Each circle is located individually, so small errors from bent paper or lens distortion no longer shift the reading. Shading is measured from the printed ring inward.
- Light pencil, partial shading and ticks are handled; anything unclear is flagged for you instead of being guessed.
- A photo that is blurry, too small, or not lined up is rejected with a clear message instead of giving wrong answers.
- Live camera shows the detected sheet outline and waits until the sheet is held still before reading.
- The check screen shows the straightened sheet with green (read) and amber (please check) rings.

**Design**
- New stylesheet (`www/style.css`): sidebar on desktop, bottom tab bar on phones with a "More" menu, icons, cleaner cards, chips for answers, sticky Confirm bar.

## Tips for best scans
Lay the sheet flat, keep all four black squares in view, fill the screen with the sheet, avoid a strong shadow across the page. Dark pen or soft pencil pressed firmly works best.


## Share a survey by link (new)

1. **Run `schema-update-v4.sql` once** in Supabase, SQL Editor, then Run. (A brand-new database already gets it from `schema.sql`.)
2. Go to **Surveys**, press **Share link** on a survey, and switch on *Accept answers online*.
3. Copy the link, or use **Share…**, Facebook, Text, Email, **Download QR**, or **Print QR poster** (put it on a barangay hall bulletin board).
4. Anyone who opens the link can answer on their phone, with no login. Answers appear in **Results** marked **Online**; filter by *Source* to see paper or online only. Exports have a Source column.

Options per survey: close on a date, stop after N answers, require every question, and your own thank-you message.

Good to know
- If the website is also used from the Android app, add `site: 'https://your-site.vercel.app'` to `www/config.js` so the app shows the correct link.
- Visitors cannot read your data. They can only send answers through a checked function (wrong or oversized answers are refused, and closed, full or archived surveys stop taking answers).
- The same person can answer more than once (there is no login). For tight control, scan paper sheets or share the link only with people you trust.
- Turn off *Accept answers online* at any time and the link stops working immediately.


## More features (v5)

Run **`schema-update-v5.sql`** once in Supabase (after `schema-update-v4.sql`) for the live-results page and targets. A brand-new database gets everything from `schema.sql`.

- **Live results link:** in Surveys > Share link, switch on *Publish live results*. Anyone with the results link sees bar charts of the counts, refreshed every 30 seconds. Names, individual responses and written answers are never shown. Good for posting on the barangay Facebook page.
- **Target number of answers:** set it under Share link > Options. Shows a progress bar on the Dashboard, in Results, and on the live results page.
- **Templates:** when creating a survey, choose *Start from a template* (barangay services, household profile, event feedback, health and sanitation, disaster preparedness) and edit freely.
- **Print report:** Results > *Print report* makes a clean one-page-per-few-questions report with totals, bars, averages and common words (respects your date, source and answer filters). Use the browser's *Save as PDF* to keep a copy.
- **Filter by answer:** in Results, pick *Only people who answered* a question with a certain answer (for example, only those who said "No"). Summary, list, report and exports all follow the filter.
- **Restore backup:** admins can restore a file made with *Backup everything*. Existing items are updated and nothing is deleted.
- **Filipino / English:** the public survey form and results page have a language button, and remember the choice. If the visitor's phone is set to Filipino, it starts in Filipino. Your own questions stay as you typed them.
