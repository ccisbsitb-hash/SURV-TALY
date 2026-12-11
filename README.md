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

## Camera permission (Android app)
Continuous scanning in the APK needs `<uses-permission android:name="android.permission.CAMERA" />` in AndroidManifest.xml (add it in your build workflow).
