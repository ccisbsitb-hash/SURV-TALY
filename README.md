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


## Offline mode, install on phone, access code (v6)

Run **`schema-update-v6.sql`** once in Supabase (after v4 and v5) for the access code. Offline mode and installing need no database change.

- **Scan with no signal:** if the internet drops while you save a scanned sheet, it is kept on the phone instead of being lost. A button at the corner shows *N sheets waiting to upload*. They upload by themselves when the internet returns (or press *Upload now*). The same sheet scanned twice on one phone is refused. If another device already saved that sheet, yours is **not** uploaded over it; you can review it and discard it.
- **Open the app with no signal:** the website remembers your login and survey list from the last time you used it online. Dashboard, Results and other pages need a connection, but Scan still works.
- **Install on a phone:** open the website in Chrome and choose *Add to Home screen* (or *Install app*). It then opens like an app. Only the app's own files are stored for offline use, never your survey data. The first visit must be online.
- **Access code (optional):** Surveys > Share link > Options > *Access code*. Only people you give the code to can send answers on the shared link. Share the code separately. Use 4 or more characters. It keeps casual strangers out; it is not meant to protect highly sensitive data.
- **Backup reminder:** admins see a notice on the Dashboard when no backup was downloaded in the last 7 days.
- **Answers per day:** Results > Summary shows a chart of the last 14 days (it follows your filters).

Note for the Android app: the APK already contains its files, so install-on-phone is only for the website. Offline saving works in both.

## Settings, dark mode, paper sizes (v7)

Run **`schema-update-v7.sql`** once in Supabase (after v4, v5 and v6) for organization settings and the "open on" date. A brand-new database gets everything from `schema.sql`.

**Settings page** (More > Settings on a phone). Everyone gets *This device* settings; admins also get *Organization*.
- **Theme** Automatic, Light or Dark, and **text size** Normal, Large or Extra large.
- **Scanning:** sound on/off, save clean sheets automatically on/off, how dark a mark must be (Strict, Normal, Sensitive), back or front camera, and which survey opens first.
- **Printing:** paper size A4, Letter (short bond), Legal or Long bond. Sheets and reports are scaled to fit one page, and the scanner reads any size.
- **Organization (admin):** your barangay name and tagline (shown in the menu, on public survey pages, reports and QR posters), a message at the bottom of public pages, and default instructions for new surveys.
- **This device:** shows sheets waiting to upload, install button, clear the offline copy, reset settings.

**Scan sensitivity.** Normal suits pen and firm pencil. Sensitive accepts light pencil and ticks but may count a faint smudge, so check the flagged rows. In our tests with simulated phone photos, Strict and Normal never accepted a wrong answer without flagging it, while Sensitive let through 1 faint smudge in 333 questions. A dark mark next to a much fainter one is always flagged for you.

**Other additions:** survey *Open on* date and *One answer per phone* (a simple check only), search Results by written answers, export the Activity log to CSV.

**Fixed:** sheets printed on Letter (short bond) used to spill onto a second page. Messages like "Survey not available" and "This survey is closed" on shared links now really show instead of the form.

## More tools (v8) - no database update needed

**Results page**
- **Quick dates:** All time, Today, Last 7 days, Last 30 days, This month.
- **Quality tab:** warnings to look at: incomplete sheets, mostly blank sheets, the same rating on every question, identical answers on two sheets (possible double entry), and bursts of online answers (possible spam). Click a sheet ID to open it.
- **Margin of error:** enter how many people or households are in your community and Summary shows the margin of error (95% confidence). It also appears in the printed report. It is only reliable if the people were chosen fairly.
- **Copy summary:** copies a short text summary (top answers per question) to paste into Messenger or Facebook.
- **Export for analysis:** a coded CSV (answers as numbers, multiple choice as 0/1 columns) plus a codebook CSV, for SPSS, Stata, R or pivot tables. The Excel export now has a *Codebook* sheet too.
- **Delete all answers** (admin): asks you to type the survey title, downloads a backup first, then deletes. You can undo it with *Restore backup*.

**Printing:** *Number the sheets* on each survey: set a prefix and start number (for example `Purok1-` from 7) to print sheets numbered Purok1-007, Purok1-008... so each sheet belongs to a known household. You are warned if those numbers already have saved answers.

**Scanning**
- **Practice mode:** read sheets and see the results, but nothing is saved. Good for training new staff.
- **Photo quality:** after each scan you see Good, Fair or Poor, with a tip (move closer, avoid shadows).

**Sharing:** the Share panel now also has Messenger, Viber, WhatsApp and Telegram buttons.

## Filipino for the staff app (v9) - no database update needed

Open **More > Settings > Language** and choose **Filipino**. The menus, buttons, messages, pop-up questions, the straightened-sheet legend, printed sheet captions ("ID ng sheet... Pahina 1 ng 1"), reports and the Settings page switch to Filipino. Choose **English** to switch back. The default stays English.

- **Never translated:** survey titles, questions, choices and answers typed by people, sheet IDs, emails, and entries already saved in the Activity log (they stay as they were written).
- **Public survey pages** keep their own English/Filipino button for the people answering.
- Anything not translated yet simply stays in English. To fix or add a phrase, edit the list near the top of `www/i18n.js` (English on the left, Filipino on the right), then reload.
- Tested by walking through Dashboard, Scan and its check screen, Verify, all Results tabs, Surveys (including the share panel and editor), Users, Activity, Account and Settings. The wording was written by an AI, so please have a Filipino-speaking staff member read it and tell us what sounds odd.

## Skip logic (v10) - run `schema-update-v8.sql` after v4 to v7

Ask a question only when an earlier answer says so. Add `{if N: choice}` at the end of the question line:

```
yesno  | Do you have children?
single | How many? | One; Two; Three or more {if 1: Yes}
text   | Names and ages {if 2: Three or more}
```

- `N` is the question number; the choice can be typed (Yes) or numbered (`{if 1: 1}`).
- The question it depends on must be EARLIER and on the SAME printed page (questions 1-10, 11-20, ...), and cannot be a written answer.
- Online form: the question appears only when the answer matches (and chains). Hidden answers are never sent, and hidden questions are not "required".
- The database (v8) also refuses answers to skipped questions.
- Paper: the sheet prints "Answer only if Q1 = Yes". The scanner marks a blank skipped question as "Skipped" instead of flagging it Unanswered.
- Results, report and Excel use the right base ("Asked of N respondent(s)"), so percentages are not diluted by people who were never asked. Live public results do the same.

## More settings (v11) - no database update needed

Settings now also has: colour (blue, green, purple, orange, red), high contrast, animations on/off, separate vibration switch, keep the screen on while scanning, default date range and rows per page for Results, and saving or loading your settings as a file (for a new phone).

## Safety settings (v12) - no database update needed

Admins can choose how often to be reminded to download a backup (week, 2 weeks, month, never; Settings shows the last backup date on that device) and can turn on automatic sign-out after 15, 30 or 60 minutes with no touch (good for shared phones). Sheets waiting to upload are kept.

## Scanner extras (v13) - no database update needed

- **Undo last saved sheet** (admins): puts the previous answers back, or removes the response if the sheet was new. Shown under the scan log. Encoder accounts cannot delete, so they do not see it.
- **Flashlight and zoom** buttons appear under the camera when the phone supports them.
- **Hold-still time** (Settings > Scanning): Fast, Normal or Careful.

## More options (v14) - no database update needed

Spacing (comfortable/compact), font (default/phone/easy to read), date style, start-camera-on-open, pause after unreadable tries, scan goal with progress bar, and summary as count / % / both.

## Tidier Results and quick find (v15) - no database update needed

- Results: dates, filters and export buttons are now in two collapsible panels, so the numbers show first on a phone (open by default on a computer).
- Dashboard: "Find a sheet" box (type an ID, press Enter) jumps to Results > Responses. The backup reminder can be snoozed for a day and uses your chosen number of days.
- Summary: the leading answer is marked with a star; Settings > Results can sort answers by most votes.

## Responses tools and shortcuts (v16) - no database update needed

- Responses list: show All / Partly scanned only / Complete only, and order by newest, oldest or sheet ID.
- "Export written answers" (Results > Export and tools): a CSV of only the written answers, one per row.
- Keyboard shortcuts on a computer: g then d/s/v/r/u/t to switch pages, / to search, ? for help.

## New look and more tools (v17) - no database update needed

Just upload the new files. A "What's new" window appears once on each device.

**New design**
- Calmer colours, clearer cards and buttons, a better dark mode, and smooth page changes. A grey placeholder shows while a page loads.
- Sidebar (computer): a **Search** box, a light/dark switch, and your account with an online/offline dot at the bottom.
- Phone: search and light/dark buttons at the top; the bottom tab bar is see-through and easier to tap.
- Messages at the bottom now show a tick (done), a warning sign (problem) or an "i" (information). You get a message when the internet drops and when it comes back.

**Quick search (Ctrl+K, or the search button)**: type to jump to any page, open a survey's results, find a sheet by ID, start a new survey, type in a response, switch light/dark, or log out. Use the arrow keys and Enter.

**New Dashboard**
- A greeting with today's count, quick buttons, and the *Find a sheet* box.
- Number tiles compare today with yesterday and this week with the week before (with an arrow and the change in %).
- *Responses over time*: a 14 or 30 day chart. Point at or tap a bar to see the exact number; *Show as table* lists every day.
- *Latest sheets*: the 7 newest sheets. Tap one to open it in Results.
- *Surveys*: a card per survey with its count, progress to the target and when the last answer came in.
- Doughnut charts use a colour set that people with colour blindness can tell apart.

**Visual question editor** (Surveys > New survey or Edit)
- Pick the question type from a list, type the question and its choices, add or remove choices (up to 6), and move questions up or down, copy or delete them.
- Skip logic without codes: open *Ask only if…* and pick the earlier question and the answer.
- A dashed line shows where each printed page starts (every 10 questions). The box at the bottom says if the survey is ready to save or what to fix, and marks the question with the problem in red.
- *Type as text* switches back to the old one-line-per-question box; both always stay in step. Templates and Word import fill the visual editor too. The app remembers which editor you used last.

**Surveys list**: search by title, show All / Active / Online / Archived, labels such as *Taking answers online*, *Closed*, *Live results*, and when the last answer came in. A new **Results** button opens the survey's results. *Duplicate, Archive* and *Delete* are now under **More…** so they are not pressed by accident.

**Results > Insights** (follows your dates, source and answer filters)
- Respondents, number of days collecting, the busiest day and hour, and paper vs online.
- Answers per day (per week for long surveys), by day of the week, and by time of day: plan field work for the busy hours.
- *Satisfaction at a glance*: every rating and agree/disagree question as one bar from lowest (red) to highest (blue), with % positive, % negative and the average, best first.
- A word cloud of the most used words in each written-answer question.

**Results > Present**: shows the results one question per screen in large print, for barangay assemblies and meetings. Use the arrow keys, swipe on a phone, or the Back/Next buttons; the button at the top right goes full screen. Written answers appear only as common words, never as single answers.

**Other**
- Activity: search the log and filter by kind of change.
- Users: counts per role at the top.
- Account: your initials and what your role can do, plus **Sign out on all devices** (for a lost phone).
- Settings > About: buttons for *What's new* and *Keyboard shortcuts*. Press **?** anywhere for the shortcut list.
- The new Filipino wording was written by an AI; please have a Filipino-speaking staff member check it.

For developers: the new code is in `www/ux.js`, loaded last; it also starts the app (this line moved there from `features.js`). The service worker cache is now `survey-tally-v17`.
