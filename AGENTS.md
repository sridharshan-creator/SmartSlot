# SmartSlot — agent instructions

## Purpose and working agreement
SmartSlot is a B.Sc. Computer Science major project: a multi-service appointment booking platform for customers, providers and administrators. Prioritize a reliable, understandable, demonstrable application over unnecessary complexity. Address the project owner as Mikey when appropriate.

These instructions document established project decisions, not a substitute for inspecting source code. If implementation differs from the intended behavior, identify the discrepancy and test before changing it. Do not claim that untested features work. Update this file when the owner explicitly changes a lasting requirement.

## Repository and local workflow
- Repository: sridharshan-creator/SmartSlot, branch main.
- Windows development; usual workspace E:\Projects\smartslot\smartslot. Use the actual open workspace rather than assuming this path.
- Root `npm run dev` runs setup.py (creates backend/.venv, installs dependencies when needed, upgrades schema and seeds missing fictional accounts) and launches Flask on port 5000 and Vite on port 5173. Stop running processes before migrations or reset.
- Sync local and remote work carefully: inspect git status, current branch, and incoming changes first. Use a fast-forward pull when appropriate; never overwrite uncommitted user changes, force-push, or reset hard. If conflicts or divergence occur, explain them and preserve both sets of work.
- Implement approved requests in local files, run relevant checks, summarize changes and limitations. When Mikey asks to commit, push the latest approved task changes to main after checking the diff and authentication/permissions. Do not include unrelated user changes. No destructive history rewrites; roll back via a new revert commit.
- ChatGPT's GitHub workflow and local Codex are separate sessions; synchronize the repository before switching between them. This file is shared project guidance, not a transcript or live connection.
- Never commit local databases, backups, virtual environments, node_modules, secrets, real customer records or generated build artifacts. Respect .gitignore. Do not reset the database without explicit permission.

## Architecture and source map
- React 19, Vite, Tailwind CSS v4, React Router, Axios, Lucide icons, Framer Motion, Recharts, jsQR.
- Flask, Flask-SQLAlchemy, Flask-JWT-Extended, SQLite, qrcode/Pillow, ReportLab, pytest.
- backend/app/__init__.py: application factory, API registration, non-destructive SQLite schema upgrades.
- backend/app/models.py: users, businesses, services, availability, bookings, reviews, closures, notifications.
- backend/app/scheduling.py and utils.py: booking time, lead time, capacity, eligibility, expiration and role helpers.
- backend/app/routes/: auth, catalog, bookings, provider, admin, reviews, scheduling, flexible.
- backend/app/automation.py and backend/run.py: local automation worker; request-time expiration remains a fallback.
- backend/seed_data.json and seed_demo.py: canonical fictional data. backend/reset_data.py is an explicit destructive reset tool that creates a backup; never run automatically.
- frontend/src/main.jsx, AuthContext.jsx, api.js: routing, auth and API access.
- frontend/src/pages/: Home, BusinessPage, MyBookings, MyProfile, Login, Register, ProviderDashboard, AdminDashboard.
- frontend/src/components/: BookingRules, ClosureReplacement, Flexible, QRCheckin, Reviews, Scheduling, Navbar, CategorySelect.
- frontend/src/index.css: global UI and motion rules. It contains several historical override blocks; inspect cascade/specificity before editing, and consolidate cautiously.
- backend/smartslot.db is local to each computer, not synchronized through GitHub.
- Times currently use naive server-local datetimes. Do not silently introduce timezone conversion; multi-region timezone support is future work.

## Product requirements and booking rules
### Roles
- Customer: discover businesses, filter/search, choose services and slots, book/cancel/reschedule, view history and QR pass/PDF, review completed bookings, edit profile and optional saved location.
- Provider: manage business, services, weekly availability, bookings, approvals, quotes, check-ins, completion/no-show, closures, calendar and reviews.
- Admin: separate provider and customer views, provider service details, activation/deactivation, categories, platform analytics and review moderation.
- Discovery: opt-in geolocation or saved coordinates; 25 km radius; category, name and rating/recommendation sorting. Recommendations use positive reviews adjusted for review count; unrated providers appear last.
- Reviews must belong to the authenticated customer and completed booking, one per booking.

### Scheduling
- Four service types: fixed duration, hourly, event (quote), custom/project request (quote and delivery date). Hourly prices snapshot the booked duration; event timing and quotation rules differ from fixed slots.
- Capacity is per service. Photography additionally has shared business-team capacity. Customers may book overlapping different services; prevent duplicate overlapping reservations of the same service. Completed timed bookings still consume reserved capacity until their original end.
- Salon advance booking minimum is 120 minutes; other lead times are configurable. Provider form uses hours/minutes inputs. Explain rules to customers in friendly sentences.
- Pending and quoted requests reserve capacity until deadline. Timed response deadlines must not exceed the cancellation cutoff; event/project default approval time is 24 hours when unset.
- Cancellation policy is per service and snapshotted on the booking. Default is 120 minutes; seeded wedding/corporate event services use 48 hours. Ordinary confirmed cancellation/rescheduling must respect the snapshot. Pending/quoted cancellation is supported.
- Optional last-minute reopened availability: customer-cancelled intervals for the same service, within special lead-time rules, with a disclosed two-hour cancellation notice. Manual approval/quote rules still apply as configured. Do not treat all arbitrary slots as reopened.
- Planned closure requires 24 hours' notice; emergency closure can begin immediately with mandatory reason. Affected future bookings are cancelled and customers notified. Eligible timed bookings offer self-service replacement; preserve original history and link replacement. No automatic reactivation or manual provider rescheduling of every affected customer.
- QR check-in: provider's own confirmed timed booking, between start and end, once only; camera on secure context or localhost, image upload/manual code alternatives. Do not recolor QR images in a way that compromises scanning.
- Timed completion requires check-in and at least 50% of scheduled duration elapsed. No-show is provider-marked only after midpoint without check-in. Project requests are handled separately.

### Automation
- Local serving process scans every 30 seconds, with request-time expiration fallback.
- Confirmed upcoming timed bookings: customer and provider reminders within 24 hours and 1 hour; skip obsolete day reminder if first scan is within an hour.
- Pending approvals: provider reminder within one hour of response deadline. Outstanding quotes: customer reminder within one hour.
- Persist reminder claims to prevent repeats; rescheduling to a changed start allows reminders for the new time. Notifications and claims commit together. Test concurrent scans and changed dates.
- Expired requests release capacity and notify both parties. Notification UI supports All/Unread, mark all read, timestamps and polling every 10 seconds.
- In-app only; not SMS/email/OS push. Worker runs only while backend is running; current launcher starts it in the Werkzeug serving child. Production worker deployment remains future work.

## Current UI direction — preserve unless explicitly changed
The owner approved the Creative SaaS hybrid layout (commit 3d2ef62): portfolio-inspired Home hero, practical booking screens, bento analytics, compact professional dashboards. Avoid redesigning working pages just to implement a backend feature.
- Latest theme at time of writing: emerald + marigold (0b66790), dark emerald canvas #0F3B33, cards #174A3F, marigold #E0A11B, golden text #F2C14E. No white/cream main surfaces. Use dark green text on gold. Verify contrast and preserve explicit error/status labels and QR scan contrast.
- Chillax is the preferred font, loaded via Fontshare in frontend/index.html with local DM Sans fallback. External font loading must be verified; do not claim Chillax rendered offline.
- Minimal glass, restrained spatial depth, no flashy gradients, cursor tilt or excess decoration. Maintain horizontal curved navigation with local moving bubble, username/account status, stable-width local device clock and logout.
- Main card/group entrance 820 ms; hover transition 580 ms; navigation bubble 460 ms; no per-card stagger. Booking pages should feel like Profile. Respect prefers-reduced-motion. Avoid remounting on polling, competing nested animation layers and expensive backdrop blur.
- Keep mobile layouts responsive, accessible labels, keyboard focus, readable status and error messages. Booking forms should be clear for first-time users.

## Verification and next development phase
Previously committed features have not been comprehensively runtime-tested. Existing tests are in backend/tests; extend them with deterministic fixtures using temporary SQLite databases. Do not use actual user data.
Run from repository root (Windows PowerShell):
- `Push-Location backend; .\.venv\Scripts\python.exe -m pytest -q; Pop-Location`
- `npm --prefix frontend run build`
- `npm run dev` for interactive smoke tests (stop when finished).
Report exact commands/results and any blockers; never say tests passed if not run.

Priority order:
1. Security/reliability: shared SQLite BEGIN IMMEDIATE guard added for scheduling mutations and worker. Concurrency regression tests added; run them and expand approval/quote, replacement and expiration race coverage. Verify capacity-policy edits against existing reservations and test before claiming reliability.
2. Session security: revoke/invalidate old JWTs on password changes, deactivation and reset as appropriate; verify role/ownership checks; secure deployment secrets and configuration. Never expose password hashes or real credentials.
3. Automation tests: idempotent reminders, expiration without requests, late startup, rescheduling, worker lifecycle, errors and concurrency. Avoid starting worker in seed/test processes.
4. UI polish only as requested: accessible confirmation dialogs/toasts, responsive screens, synchronized booking motion, readable statuses. Do not change the approved theme or typography without approval.
5. End-to-end tests for all roles and all service types; document actual results. Then deployment, architecture diagrams, project report, presentation and viva preparation.

Known limitations to investigate rather than assume fixed: request/project cancellation and completion semantics, closures of in-progress work, global booking concurrency, repeated reschedules to previously reminded times, possible same-service reselection slot refresh issue, production worker support, legacy README seed credentials and concurrency claims (check canonical seed data and source before documenting), browser performance and contrast. Preserve current behavior until an intentional fix is approved.

## Communication
Keep explanations clear, beginner-friendly and practical. Summarize files changed, behavioral changes, test results, unresolved issues and commit hash. Prefer the existing two-command launch workflow after remote commits. Ask only when necessary; do not silently invent requirements or claim access to another session's private chat history.

## Phase 6 enhancements
Customer favourites persist in SQLite; rebooking selects the current service and requires new booking confirmation. Provider calendar queries an explicit date range rather than the capped recent-bookings endpoint. CSV and summary reports are role-scoped and use scheduled start date, with completed booking value distinguished from actual payment. Test all new routes and UI before release. Normal workflow is ChatGPT + GitHub, no Codex required.

## Phase 7 UI polish
Original Emerald & Marigold remains default. Optional deeper night palette is stored per browser; keep Chillax and existing motion. Shared native dialog with themed presentation handles confirmations; transient toasts are distinct from persistent booking notifications and only report action results, not polling. Preserve keyboard accessibility and reduced-motion support. Browser verification remains outstanding.

## Glass refinement
Owner requested approximately 60% glass treatment in both themes. Main surface tint is 60% opaque with 12px backdrop blur (7px mobile); navigation and overlays use stronger tint for readability. Keep solid controls, QR contrast, existing layout and motion. Avoid stacking backdrop filters. Visual performance and contrast need browser verification.

## Phase 8 verification
Use npm test (existing local dependencies) or GitHub Actions verification workflow. Consult TESTING.md for manual role, responsive, theme and camera checks. Do not label the phase verified until actual results are recorded. Preserve latest glass refinement. New regression tests cover flexible flows, disabled providers, approval working hours, closure replacement.

## Information hierarchy refinement
Highlight actionable appointment dates and times, monetary values, approval/quote/cancellation deadlines, capacity and statuses with shared BookingDetails components. Preserve server-local schedule display, both theme palettes, 60% glass, and existing business rules. Pending quote values are starting estimates rather than confirmed payments.

## Native-inspired design refinement
Owner requested professional macOS/iOS-inspired styling. Default is now silver/mist light with blue accents; night is graphite/slate with blue accents. Keep Chillax headings and native system-style body typography, capsule navigation, highlighted booking details, original features, reduced-motion and reduced-transparency options. native.css owns the final palette and motion, loaded after index.css. Live backdrop filters are restricted to navigation/overlays; list cards use translucent tint to reduce rendering work. Provider/Admin/MyBookings are lazy-loaded. Previous Emerald/Marigold design is recoverable at commit 46b80cd; browser appearance/performance needs user verification.

## Approved custom Dual Tone redesign
Day: exact canvas #179b81, card #a7bea2, accent #000000. Night is derived from teal/sage with light sage action text for contrast. dualtone.css is the final style layer after native.css. New discovery bento/category gallery, booking workbench and calendar, date tiles, live customer booking bento and provider overview, administration metrics, settings and split auth. Preserve existing routes, security, booking rules and contextual timing toasts; no DB changes. Overview uses existing provider endpoint (up to 200 rows), no fabricated statistics. Browser visual testing remains required.

## Spacing refinement
Keep the approved Dual Tone colours and design. Use a shared 4px-based spacing rhythm, consistent responsive page gutters/panel padding, named section stacks, measured header clearance, clean booking actions and filter panel, aligned discovery cards, and wider calendar events. No backend or data changes. Browser verification is still needed.

## Premium liquid-glass layer
liquid.css follows dualtone.css; keep the approved daytime #179b81 / #a7bea2 / #000000 and derived night mode, with responsive spacing. LiveEffects.jsx provides decorative CSS ambient motion, pointer glow and bounded perspective tilt via a delegated requestAnimationFrame listener, no React state per pointer move. Pause control persists locally, respects reduced motion, pauses when hidden, and disables tilt on touch. Use true blur only on prominent surfaces, optical glass on lists, solid readable input/QR surfaces. Never transform a layout ancestor containing fixed overlays. Visual/performance testing on actual devices remains required. No database, backend or dependency changes.

## Loading and slower motion
No live-effects toggle; ambient motion is automatic subject to OS reduced-motion and document visibility, and the old stored pause setting is removed. Initial HTML splash appears before React loads; LoadingScreen is shared by auth restoration, Suspense and major initial data loads. Indeterminate indicator represents actual loading, with no artificial waiting time. motion.css is final timing layer, with slow visual easing (about 0.4–0.9 seconds, QR sheet 1.05 seconds), slower ambient movement, and immediate control actions. Keep reduced-motion behavior. No backend/database/dependency changes. Browser verification still required.

## Repeatable scroll motion
ScrollReveal.jsx attaches to the common route container. Two IntersectionObservers provide an entry boundary and a wider exit/re-arm boundary, with 900ms direction-aware opacity/translate reveals on cards, headings and eligible groups. Short cards animate together, tall sections reveal child groups, and dynamically loaded cards are registered with a batched MutationObserver. No hiding, artificial delay, React scroll state, overlay animations or changes to booking logic. Focus/pointer interaction cancels a reveal; reduced motion, tab visibility and cleanup are respected. Browser visual and scroll-performance checks are required.

## Status pages and booking-themed loaders
Unknown routes and missing businesses use the branded 404 screen; service/network failures use a 503-style native modal after a separate /api/health probe (not automatic retries of operations). Retry checks health, then explicitly reloads once recovered. Initial GET timeout 15s; health probe 5s. A route error boundary provides a 500 fallback. public/404.html and public/503.html are standalone hosting templates, not automatically configured HTTP error responses; configure the deployment host when deploying. If the entire frontend origin is unreachable, no custom page can be served by it. Booking-themed loaders use calendar/clock/spinner icons and actual loading state. No database or backend changes. Browser outage/recovery testing remains required.

## Black and Yellow palette
Supersedes the earlier green Dual Tone palette. Normal mode graphite canvas #151515, panels #252525, yellow #FFD21F; night mode near-black #080808, panels #191919, soft gold #EFC344. Text, selected controls, chart axes, liquid reflections, startup/loading and standalone error pages are coordinated. Preserve semantic green/red/amber status colors and white QR image backgrounds. Layout, motion and booking behavior are unchanged. Visual verification on actual screens remains required.
