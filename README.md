# Computer Lab Staff Management & Productivity Tracking System

A MERN application (MongoDB, Express, React + Vite, Node) for managing lab staff, attendance, daily/weekly goals, work reports and performance analytics, with three role-based areas: **Super Admin**, **Admin** (lab manager) and **Staff**.

```
lab-staff-system/
├── server/   Express + Mongoose API   (config, models, middleware, controllers, routes, services, utils, scripts)
└── client/   React + Vite + Tailwind  (components, pages, layouts, hooks, services, store, utils)
```

## Prerequisites
- Node.js 18+ (developed on 24)
- MongoDB running locally (`mongodb://127.0.0.1:27017`) or an Atlas URI

## Setup

```powershell
# 1) API
cd server
copy .env.example .env      # then edit JWT_SECRET + SUPER_ADMIN_* values
npm install
npm run seed                # optional: loads sample data (WIPES the database configured in MONGO_URI)
npm run dev                 # http://localhost:5000

# 2) Web app (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173  (proxies /api -> :5000)
```

Production build of the UI: `npm run build` in `client/` (static files in `client/dist`). Serve it behind the same origin as the API (reverse proxy `/api` to the server) so the HTTP-only cookie is first-party, set `NODE_ENV=production` and `COOKIE_SECURE=true`.

### Deploy to Vercel
This repository is configured as one Vercel project with two Vercel Services: the React app in `client/` and the Express API in `server/`. Vercel routes `/api/*` to the API service and other paths to the client service, keeping the HTTP-only login cookie same-origin.

1. Push the repository to GitHub and import it in Vercel with the repository root as the project root.
2. Add these environment variables in **Project Settings → Environment Variables** for Production (and Preview if you use preview deployments):
   - `MONGO_URI`: a reachable MongoDB Atlas connection string; allow Vercel's network access in Atlas (or use Atlas's `0.0.0.0/0` IP access rule if your deployment needs unrestricted serverless egress).
   - `JWT_SECRET`: a private random value of at least 32 characters. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
   - `SUPER_ADMIN_USERNAME`, `SUPER_ADMIN_PASSWORD`, and optionally `SUPER_ADMIN_NAME` / `SUPER_ADMIN_EMAIL`: the initial Super Admin credentials. Use a unique strong password and change it after the first login.
   - `CLIENT_URL`: your production frontend origin or custom domain, such as `https://your-project.vercel.app`. Vercel preview deployment URLs are allowed automatically.
   - `COOKIE_SECURE=true`.
3. Keep the two detected applications grouped as a multi-service project; do not import either as a standalone project. Deploy using the repository root so Vercel reads `vercel.json`.
4. Verify `https://your-project.vercel.app/api/health`, then sign in and check the browser's network requests.

Do not upload `.env` files or put secrets in `VITE_*` variables. Vercel environment variables are configured in the project dashboard; local `.env` files are for local development only. The optional `npm run seed --workspace=lab-staff-server` command **wipes the configured database**, so do not run it against production.

Vercel functions do not keep the server's `setInterval` alive. Missed check-outs are checked when a serverless instance initializes; if they must be flagged on a fixed schedule, configure a secured Vercel Cron Job or external scheduler.

### Demo accounts (after `npm run seed`)
| Role | Username | Password |
|---|---|---|
| Super Admin | `superadmin` | value of `SUPER_ADMIN_PASSWORD` in `server/.env` |
| Admin | `anita.admin`, `rahul.admin` | `Password@123` |
| Staff | `priya`, `arjun`, `sneha`, `karan` (Anita) · `divya`, `imran` (Rahul) | `Password@123` |

The seed creates ~3 weeks of attendance, tasks, daily reports, weekly goals/reports, announcements and a few missed check-outs. (Weekends are non-working days, so "today" may look empty if you run it on one.)

### Super Admin bootstrap
The Super Admin is never created through the UI/API. On start the server creates it from `SUPER_ADMIN_USERNAME / PASSWORD / NAME / EMAIL` **only if no Super Admin exists**. Change the password after first login.

## Environment variables (`server/.env`)
Keep real `.env` files local and out of GitHub; commit only the `.env.example` templates. Never put secrets in `client/.env` because `VITE_*` values are exposed to the browser.

| Name | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Signing key (≥32 chars in production) |
| `JWT_EXPIRES_IN` | Token lifetime (default `12h`) |
| `CLIENT_URL` | Comma-separated allowed CORS origins |
| `COOKIE_SECURE` | `true` when served over HTTPS |
| `SUPER_ADMIN_*` | One-time Super Admin bootstrap |

`client/.env` is optional: `VITE_API_TARGET` changes the dev-proxy target.

## Roles & rules (enforced in the API, not just the UI)
- **Super Admin** – creates/edits/activates/deactivates/deletes Admins (deleting an Admin who has staff requires reassigning them), resets Admin passwords, sees *all* data (read-only on staff content), audit logs, login history, system settings, analytics.
- **Admin** – creates and manages *only their own* staff (usernames, temporary passwords, reset, activate/deactivate, edit), sees those staff's attendance, tasks, goals, reports, login times; reviews missed check-outs; marks carried-over tasks as reviewed; posts announcements; exports CSV.
- **Lab & shift timings (Admin)** – each Admin sets the lab's open/close hours and can give any staff member their own arrival/leave time (page *Lab & Shift Timings*). Priority: staff shift → Admin's lab hours → system default. Late arrival and early leave are calculated from the effective schedule.
- **Salary** – the Admin sets each staff member's monthly salary (page *Salary*). Day = salary ÷ 30; hour = day ÷ shift hours (staff shift, else lab hours). Absent on a working day = 1 day cut; late arrival / early leave = hours × hourly rate (max 1 day per day); a missed check-out dismissed by the Admin = 1 day, pending review = not deducted yet. Weekends/non-working days are paid, days before the account existed are ignored. Staff see the same breakdown under *My Salary*; Super Admin has a read-only view.
- **Staff** – sees and edits only their own data: check in/out, daily tasks & objective, weekly goals (link tasks to goals), daily report, weekly summary, profile.
- Every route is protected by `protect` (JWT cookie, user re-checked in the DB each request) + `authorize(role)`; data queries are additionally scoped through `services/scope.service.js` (`userFilter`/`assertStaffAccess`), so an Admin cannot read another Admin's staff even by guessing IDs.

### Business logic highlights
- **Attendance**: check-in/out timestamps come from the *server clock*; one record per staff per day (unique index) → no duplicate check-ins, no check-out without an active check-in; staff cannot edit times. Late / early-leave computed from configurable office timings and grace minutes. Open records from previous days are flagged **missed check-out** and wait for Admin review (set the real check-out time, or dismiss).
- **Time**: everything is stored in UTC; "days" are calendar-day keys in the configured lab timezone (`System Settings`). The UI renders in that timezone.
- **Weeks** run Monday → Sunday.
- **Pending tasks** that are not completed stay visible ("Carried over") until completed or reviewed by an Admin.
- **Daily report** deadline is configurable; later submissions are accepted but flagged *late*.
- **History**: task status changes, goal progress changes and attendance reviews keep history entries; sensitive actions (account changes, password resets, logins, report submissions, settings) go to the audit log.
- **Performance score** = 40 % attendance + 40 % task completion + 20 % daily-report submission over the selected range.

## Security notes
bcrypt (12 rounds) password hashing · JWT in `httpOnly`, `SameSite=Lax` cookie (`Secure` in production) · helmet · CORS allow-list with credentials · rate limiting (auth routes + global) · 5 failed logins → 15-minute lockout · zod validation on every body/query · temporary passwords force a change at first login · password reset / deactivation invalidates existing sessions (`tokenVersion`) · password-reset tokens are random, stored hashed, single-use, 30 min · CSV export neutralises spreadsheet-formula injection · uniform responses on "forgot password" to prevent account enumeration.

**Password-reset email:** no mail server is bundled. The reset link is printed in the API console (and returned in the response when `NODE_ENV != production` for demos). Plug a mailer into `forgotPassword` in `server/src/controllers/auth.controller.js` for production. Staff without an email can simply be reset by their Admin.

## REST API summary (all under `/api`)
| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/profile`, `POST /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password/:token` |
| Admins (super) | `GET/POST /admins`, `PATCH /admins/:id`, `PATCH /admins/:id/status`, `POST /admins/:id/reset-password`, `DELETE /admins/:id?reassignTo=` |
| Staff | `GET /staff` (admin: own, super: all), `POST /staff` (admin), `GET /staff/:id`, `PATCH /staff/:id`, `PATCH /staff/:id/status`, `POST /staff/:id/reset-password`, `DELETE /staff/:id` (only if no history) |
| Attendance | `POST /attendance/check-in`, `POST /attendance/check-out`, `GET /attendance/me/today`, `GET /attendance/me`, `GET /attendance`, `GET /attendance/board?date=`, `PATCH /attendance/:id/review` |
| Tasks | `GET /tasks/board` (staff), `PUT /tasks/goal`, `POST /tasks`, `GET /tasks`, `PATCH /tasks/:id`, `DELETE /tasks/:id`, `PATCH /tasks/:id/review` (admin) |
| Daily reports | `GET/PUT /daily-reports/me`, `GET /daily-reports` |
| Weekly goals | `GET /weekly-goals/me`, `POST /weekly-goals`, `PATCH/DELETE /weekly-goals/:id`, `GET /weekly-goals` |
| Weekly reports | `GET/PUT /weekly-reports/me`, `GET /weekly-reports` |
| Announcements | `GET/POST /announcements`, `PATCH/DELETE /announcements/:id` |
| Lab hours & shifts (admin) | `GET /schedule`, `PUT /schedule/lab`, `PUT /schedule/staff/:id` (send nulls to reset) |
| Salary | `GET /salary/me` (staff), `GET /salary?month=` , `GET /salary/staff/:id?month=`, `PUT /salary/staff/:id` (admin) |
| Settings / audit | `GET/PUT /settings`, `GET /audit`, `GET /audit/logins` |
| Analytics | `GET /analytics/overview`, `/analytics/me`, `/analytics/performance`, `/analytics/staff/:id`, `GET /analytics/export?type=attendance|tasks|daily-reports|performance&from=&to=&staffId=` (CSV, opens in Excel) |

List endpoints support `page`, `limit` and relevant filters (`staffId`, `from`, `to`, `status`, `search`, …).

## Data models (Mongoose, `server/src/models`)
`User` · `Attendance` · `DailyGoal`, `DailyTask`, `DailyReport` (`Tasks.js`) · `WeeklyGoal`, `WeeklyReport` (`Weekly.js`) · `Announcement`, `AuditLog`, `SystemSettings` (`System.js`). All have timestamps, validation and the indexes needed for their queries (e.g. unique `{user,date}` on attendance and daily reports).

## UI
React 18 + Tailwind (shadcn-style components in `client/src/components/ui`, built on Radix Dialog + class-variance-authority), Framer Motion animations (page transitions, spring buttons with shine, count-up stats, sliding nav highlight, animated modals/tables; respects reduced-motion), Inter font via Google Fonts CDN, Lucide icons, Recharts, React Hook Form + Zod, Sonner toasts, sidebar + top bar layout, light/dark mode, responsive down to mobile, skeleton loaders, empty states, modal forms, server-side pagination and filters.

## Known limitations
- No bundled email delivery (see above) and CSV (not `.xlsx`) export.
- No automated test suite yet; the flows were verified manually against a live MongoDB.
- Timezone list in Settings uses the browser's `Intl.supportedValuesOf`.
