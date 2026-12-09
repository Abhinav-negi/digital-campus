# Digital Campus: viva prep

What the project is, what it is built with, why each piece was chosen, and the questions an examiner is likely to ask. Everything below is checked against the real `package.json` files and the code (not only ARCHITECTURE.md, which lists a few libraries we planned but never installed).

## 1. The project in one minute

Digital Campus is a web app for one college with two halves:

- **Class space (official):** classes (batches), subjects, timetable with day-by-day changes, notices, exams, posts, attendance (roll call or a rotating 4-digit code), semester promotion.
- **Student Commons (informal):** a board for asks/offers, projects you can join, challenges, profiles and private messages. Students and admins only; teachers are blocked by design.

Four roles: **Student**, **CR** (class representative: a student who manages the class board and timetable), **Teacher** (staff), **Admin** (a badge on a staff account; the first one is the "chief").

It is one TypeScript codebase: an **API server** (`server/`) and a **React web app** (`web/`) that installs on a phone as a **PWA**.

## 2. Tech stack, layer by layer (what, and why over the alternative)

| Layer | What we used | Why this, not the alternative |
|---|---|---|
| Language | **TypeScript** (strict), both sides | One language end to end; types catch mistakes at compile time; shared API types between server and web. Plain JS would hide many bugs until runtime. |
| Runtime | **Node.js 24** | Same language as the frontend; built-in `node:crypto`, `node:test`, `--env-file`, so we need fewer libraries. |
| Repo | **npm workspaces** (`server`, `web`) | One `npm install`, one `npm test` for both apps, no extra tool like Lerna/Turborepo. |
| API framework | **Express 5** | The most widely known Node framework, tiny and well documented. Express 5 forwards errors from `async` handlers to the error handler automatically (Express 4 needed wrappers). NestJS would add a lot of structure we did not need. |
| Input validation | **zod 4** | Every request body/query/params is validated by a zod schema before the handler runs. One schema gives both the check and the TypeScript type. |
| API docs | **@asteasolutions/zod-to-openapi** → `GET /api/v1/openapi.json` | The same zod schemas generate the OpenAPI spec, so docs can't drift from the code. |
| Frontend API types | **openapi-typescript** → `web/src/api/schema.d.ts`, and a small hand-written typed `fetch` client (`web/src/api/client.ts`) | The web app gets compile-time types for every endpoint. (We did not install `openapi-fetch`; the client mimics its call shape in ~100 lines.) |
| Database | **PostgreSQL 17** | Relational data (users, classes, members, attendance) with real constraints, transactions, and good date/time support. MongoDB would lose joins and foreign keys we rely on. |
| ORM | **Prisma 6** | Schema file → typed client + versioned SQL migrations (`server/prisma/migrations`). 40 models. Safer than raw SQL strings; easier than TypeORM decorators. |
| Local DB | **embedded-postgres** (`npm run db:start`) | Real Postgres 17 without Docker or sudo, so it runs on any laptop. |
| Auth | Own session auth in `server/src/lib/auth.ts` using **node:crypto** | Opaque 32-byte random token; only its **SHA-256** is stored (a DB leak doesn't leak sessions). Passwords hashed with **scrypt** + random salt. No JWT: sessions can be revoked instantly (logout, disable, reset all delete the row). |
| Cookies / CSRF | **cookie-parser**, `HttpOnly; SameSite=Lax` cookie + **Origin check** on every write | JavaScript can't read the cookie (XSS can't steal it); writes from other sites are refused (CSRF). Mobile apps can use `Authorization: Bearer` instead. |
| Rate limits | Own in-memory fixed-window limiter (`rateLimit`, `perUser` in `auth.ts`) | Login keyed on IP + email (a lab shares one IP), plus per-user write throttles. No `express-rate-limit` dependency; fine for one server process. |
| Email | **nodemailer** + **Gmail SMTP** with an **App Password** | Free, no domain needed. `npm run setup` writes the settings. With `DEMO_INBOX` set, mail to any `@demo.edu` account is delivered to `you+name@gmail.com`, so one inbox receives every demo user's mail (Gmail ignores the `+tag`). With no SMTP set, mails are printed in the server log. |
| Files | Local disk (`.data/uploads`) behind **HMAC-signed, 15-minute URLs**; **magic-byte sniffing** on upload | Same "presigned URL" pattern as S3, so moving to cloud storage later means only a new driver. The signature covers method + key + expiry (+ size for uploads); the first bytes must match the file type (`%PDF-`, PNG header…). |
| Scheduled jobs | **node-cron** in the server process | Exam reminders, board expiry nudges, attendance digest, expired-ban lifting, cleanup of stale tokens/notifications. One process, so no job queue needed. |
| Frontend | **React 19** + **Vite** | Component UI, very fast dev server and build. Create-React-App is deprecated; Next.js server rendering isn't needed for a logged-in app. |
| Routing | **react-router** | Separate areas per role: `/s` student, `/t` teacher, `/a` admin, with guards. |
| Server state | **TanStack Query** | Caching, refetching and loading/error states for API data without writing a Redux store. |
| PWA | **vite-plugin-pwa** (Workbox service worker + manifest) | Can be installed on a phone home screen like an app, with no app-store build. The service worker is generated by the production build (`npm run build`, 82 precached files) and runs over HTTPS or on localhost; `npm run dev` does not register it. |
| Styling | Plain CSS (`web/src/styles/style.css`), **@fontsource/josefin-sans** | A small, hand-tuned design system (DESIGN.md). No Tailwind/UI kit, so it looks like ours. |
| Avatars | DiceBear URL + initials fallback | No image upload needed for profile pictures. |
| Tests | **node:test** + **supertest** (API, against a separate test DB), **jsdom** (web) | Built into Node, no Jest config. 185 server tests (incl. a "wall" suite: every route × every role) + 14 web tests. |
| Dev tools | **tsx** (run TS directly), **concurrently** (server + web in one terminal) | |

## 3. Architecture

```
 Phone / laptop browser (React PWA)
        │  HTTPS in prod, http://localhost in dev
        ▼
 Vite dev server :5173 ──proxy /api──▶ Express API :3000  (one Node process)
                                         │  /api/v1/... routers per module
                                         │  zod validate → auth guard → handler
                                         ├──▶ Prisma ──▶ PostgreSQL 17
                                         ├──▶ nodemailer ──▶ Gmail SMTP
                                         ├──▶ local disk (.data/uploads) via signed URLs
                                         └──  node-cron jobs (same process)
```

- Server code is split by **module**: `auth, admin, staff, classes, posts, attendance, me, commons, tickets, files, invites` (`server/src/modules/*`). Shared helpers live in `server/src/lib` (db, auth, http errors, audit, notify, mail, storage, openapi, dates).
- Every response error has one shape `{ code, message }`; lists are paginated with a cursor.
- Config comes only from environment variables, validated by zod at startup (`server/src/config.ts`). A bad `.env` stops the server with a clear message.

## 4. Data model (main tables)

- **Institution, Branch** (CSE, IT, …) → **Class** (a batch: branch + year + section) → **Term** (one per semester).
- **User** (role `student`/`staff`, flags `isAdmin`, `isChief`; status `invited`/`active`/`disabled`), **ClassMember** (role `student`/`cr`), **Invite**, **PasswordReset**, **LoginSession**.
- **Subject** (has a teacher), **TimetableSlot** (weekly), **ScheduleChange** (cancel/move/extra/event on a date), **BoardItem** (notice/exam/deadline/file).
- **Post**, **PostTarget**, **PostSeen**, **Reminder**.
- **AttendanceSession**, **Attendance** (one row per student per session).
- Commons: **Profile, BoardPost, Answer, Project, ProjectMember, JoinRequest, ProjectUpdate, Challenge, Submission, Conversation, Message, Block, Report**.
- **Ticket, TicketReply** (admin inbox), **Notification**, **AuditLog** (before/after of every admin write).

## 5. Roles and the permission "wall"

Enforced **on the server** (`server/src/lib/auth.ts`), never only in the UI:

- `auth()` logged in and not disabled; `staff()`, `admin()`, `chief()`.
- `commons()`: student or admin. The whole Commons router is behind it, so a teacher gets **403** on every Commons URL.
- `classAccess(classId, need)` with `need` = read / board / teach / own, checked from ClassMember and Subject.teacherId. Admin passes all.
- A CR can edit the class board and timetable but **can never take attendance**.
- Admin actions are written to **AuditLog**. Reading a private Commons conversation is audited too.

## 6. Key flows

1. **Invites, no self sign-up.** Admin invites a teacher by email; a teacher creates a class and pastes `ID, email` rows (preview shows Ready / Duplicate / Bad email). Each student gets a single-use link (14 days), sets a password, picks skills, and is locked to that class.
2. **Timetable import via any chatbot.** The app shows a ready prompt; the CR gives it plus a PDF/photo to ChatGPT/Gemini/Claude, pastes the JSON back; the server validates it with zod and shows an editable preview. No AI API key and no cost.
3. **Timetable follows reality.** Weekly slots + per-date changes. Clashes are computed when read and shown as a badge; both teachers are notified, nothing is blocked.
4. **Attendance.** Roll call (tap the absent) or **code mode**: a 4-digit code that changes every 20 s; students type it in their app. Two students from the same device are flagged (not rejected).
5. **Posts** to several classes, "12 of 30 seen", and Remind for the rest.
6. **Semester promotion.** "Start next semester": semester +1, year = ceil(semester/2), roster carries over, the old term stays read-only. After semester 8: Graduate.
7. **Tickets.** Anyone opens a ticket; it lands in the admin inbox with Commons reports; the admin's reply notifies the owner.

## 7. Security summary

- Passwords: scrypt + salt; unknown emails cost the same time (no user enumeration by timing).
- Sessions: random token, stored hashed, HttpOnly cookie, SameSite=Lax, Origin check on writes, deleted on logout/disable/reset.
- Every input validated by zod; Prisma uses parameterised queries (no SQL injection).
- Files: signed short-lived URLs, owner-only keys, magic-byte check, path-traversal check.
- Rate limits on login, forgot-password and content-creating endpoints.
- Tests never send real mail (`server/test/setup.ts` clears SMTP).

## 8. How to run it (demo)

```
cp .env.example .env
npm install
npm run setup        # once: your Gmail + App Password → .env, sends a test mail
npm run db:start     # keep open (local Postgres)
npm run db:reset     # demo data
npm run dev          # http://localhost:5173
```
Every demo account's password is **abhi8193**. The login page has one-click buttons for Admin, Teacher, CR and Student.

## 9. Limits and what we would do next

- One server process: in-memory rate limits, single-use upload links and cron jobs assume one instance (next step: Redis/Postgres-backed limits and a job queue like pg-boss).
- Files on local disk: for hosting, add the S3/R2 driver (the presigned-URL API is already in place).
- One institution per deployment.
- Not hosted: free hosts (Render, Railway) block Gmail SMTP ports and wipe local disk, so hosting would need an HTTPS email API and cloud storage.
- Ideas: QR-code attendance, CSV export of attendance, web push notifications, a Flutter app on the same API (Bearer auth + OpenAPI make that straightforward).

## 10. Likely viva questions

1. **Why TypeScript and not JavaScript?** Compile-time type checking across server and web; API types are generated from the server's schemas, so a changed endpoint breaks the frontend build instead of production.
2. **What is Express and why version 5?** A minimal Node web framework of routes + middleware. v5 passes errors thrown in async handlers to the error middleware without wrappers.
3. **What is middleware?** A function that runs before the route handler, e.g. `cookieParser`, JSON body parsing, our `auth()` guard, rate limiter, zod validation.
4. **Why PostgreSQL over MongoDB?** The data is relational (users ↔ classes ↔ subjects ↔ attendance); we need foreign keys, unique constraints and transactions.
5. **What is an ORM? Why Prisma?** It maps tables to typed objects. Prisma generates a typed client from `schema.prisma` and keeps migrations as SQL files in git.
6. **What is a migration?** A versioned SQL change to the schema; `prisma migrate deploy` applies pending ones in order.
7. **How is a password stored?** Never in plain text: scrypt(password, random 16-byte salt) stored as `salt:hash`. Login recomputes and compares with `timingSafeEqual`.
8. **Why scrypt and not SHA-256 for passwords?** SHA-256 is fast, so it's easy to brute-force; scrypt is deliberately slow and memory-hard.
9. **Sessions vs JWT: why sessions?** A session row can be deleted to log someone out instantly (disable, password reset). A JWT stays valid until it expires.
10. **Why store only the SHA-256 of the session token?** If the database leaks, the stored hashes can't be used as cookies.
11. **What do HttpOnly and SameSite do?** HttpOnly: page JavaScript can't read the cookie (limits XSS). SameSite=Lax: the browser doesn't send it on cross-site POSTs (limits CSRF).
12. **How else do you stop CSRF?** Every state-changing request with a cookie must carry an `Origin` header equal to `APP_URL`, or it's refused with 403.
13. **How do you validate input?** zod schemas on body, params and query; invalid input → 422 with a readable message before any DB call.
14. **How do you prevent SQL injection?** Prisma sends parameterised queries; we never build SQL from user strings.
15. **How do permissions work?** Guards on the server (`auth`, `staff`, `admin`, `commons`, `classAccess`). The UI hides buttons, but the server is the real wall; a test suite hits every route as every role.
16. **How does code-mode attendance work?** The teacher opens a session; the server generates a 4-digit code that rotates every 20 s; a student posts the code; the server checks the code, that the student belongs to the class, and records which device sent it.
17. **Can a student mark attendance from home?** Only with the live code, which changes every 20 s; same-device check-ins for two students are flagged for the teacher.
18. **How do emails work?** nodemailer connects to Gmail's SMTP server (port 587) with an App Password. Invites and password resets carry single-use tokens.
19. **What is a Gmail App Password?** A 16-letter password Google generates for one app when 2-Step Verification is on; it can be revoked without changing the real password.
20. **What is `DEMO_INBOX`?** Our demo trick: emails to `admin@demo.edu` are sent to `you+admin@gmail.com`; Gmail delivers `+anything` to `you@gmail.com`, so one inbox sees every demo user's mail.
21. **How are files uploaded?** The client asks for a presigned URL (signed with HMAC, 15 minutes, fixed size), uploads directly to it, then attaches the returned key. The server checks the first bytes match the file type.
22. **What is a PWA?** A website with a manifest and a service worker so it can be installed on the home screen and load its shell offline. Ours is built by vite-plugin-pwa; the service worker is active in the production build (HTTPS or localhost), not in `npm run dev`.
23. **What is TanStack Query for?** It fetches and caches server data, handles loading/error states and refetches after changes.
24. **What is OpenAPI and how do you use it?** A standard description of the API. We generate it from zod, serve it at `/api/v1/openapi.json`, and generate the web app's TypeScript types from it.
25. **What does the chatbot import do, and why no AI API?** The user runs the prompt in any free chatbot and pastes JSON back; the server only validates. No API key, no cost, and nothing is sent to an AI from our server.
26. **How do clashes work?** Computed on read (same class overlapping, or one teacher in two places), shown as a badge, both teachers notified; never blocked, because real timetables do change.
27. **What happens at semester end?** "Start next semester" creates a new Term; the old one stays read-only; after semester 8 the class graduates.
28. **How do you test?** `node:test` + supertest against a separate Postgres database that is reseeded per suite; 185 API tests + 14 web tests; plus a scripted browser walkthrough of the demo.
29. **What are cron jobs used for?** Exam reminders, board expiry nudges, attendance digests, lifting expired bans and purging stale tokens, on a schedule in the institution's time zone.
30. **How would you scale it?** Move rate limits and single-use links to Redis/Postgres, run jobs in a queue (pg-boss), files to S3/R2, then run several server instances behind a load balancer.
31. **Why no Docker?** The whole stack (including Postgres via embedded-postgres) runs with plain Node, which is simpler for a college lab; a Dockerfile can be added later.
32. **What is the audit log?** A table of who changed what, with before/after values, for every admin action and board/attendance edit.
