# SmartSlot verification
## Automated checks
From the Windows project root, with dependencies already installed by the normal launcher:
```powershell
npm test
```
Runs backend pytest against temporary databases and a Vite production build. It does not reset or seed the real database. GitHub Actions also defines the two checks on push/PR; inspect the actual run result before claiming success.

## Manual browser checklist
- Guest: discover businesses, categories, search, sign up, invalid credentials.
- Customer: fixed/hourly/event/project flow, current prices, duplicate prevention, favourites, rebooking, history, CSV, QR/PDF, reviews, reschedule, cancellation, replacement, session invalidation.
- Provider: availability, capacity, approval/quote, check-in before/during/after window, midpoint completion/no-show, closures, calendar and reports.
- Admin: enable/disable accounts and businesses, review moderation, categories and reports; verify another role cannot access them.
- Both themes: mobile/desktop layout, 60% glass contrast, keyboard dialogs, toast dismissal, reduced motion, refresh/theme persistence. Test QR camera permissions on localhost/HTTPS.
- Automation: day/hour reminders and request expiration; restart server and confirm no duplicate notifications.
- Verify existing SQLite upgrade without data loss using a backed-up copy. Never reset live project data just to run tests.

## Known remaining work
The frontend lockfile predates additional dependencies; normal npm install reconciles it. Commit a regenerated lockfile after a real install and switch CI to npm ci. Production configuration and deployment still need separate verification. Manual browser results are not implied by successful API tests/build.
