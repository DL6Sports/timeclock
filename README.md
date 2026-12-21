# DL6 Time Clock

Staff time clock for DL6 Sports. Open it at **https://dl6sports.github.io/timeclock/** (kiosk mode: add `?mode=kiosk`).

- This repository holds only the app's page (`index.html`, `app.css`, `app.js`). It contains no staff data or logins.
- All data (staff, punches, locations, settings, audit log) lives in the DL6 Google Sheet and is handled by the Google Apps Script project "DL6 Time Clock" (crm@dl6sports.com).
- `API_URL` at the top of `app.js` points at that Apps Script web app.

To update the look or screens, edit `app.css` / `app.js` here. To change rules, permissions or data, edit the Apps Script project.
