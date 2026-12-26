# Digital Campus

A web app for one college, with an official space for every class and a Commons that belongs to the students.

![A student's class page, with a pinned notice and the weekly timetable](docs/class.png)

Each class (batch) keeps its timetable, notices, posts and attendance in one place. In the Commons, students from every branch and year can ask for help, buy and sell things, or find a team for a project.

![The Commons, showing a featured project that students can ask to join](docs/commons.png)

The pictures show the demo data that comes with the project.

## Features
- **Roles:** student, CR (a student who keeps the class board up to date), teacher, and admin (a badge on a staff account).
- **Class space:** subjects and timetable, day-by-day schedule changes with clash detection, notices, exams, deadlines and files, teacher posts with "seen" counts and reminders, and semester promotion with read-only past terms.
- **Attendance:** roll call, or a check-in code that rotates every 20 seconds and flags two students using the same device.
- **Import:** the app shows a prompt that the CR pastes into any chatbot along with a timetable, syllabus or datesheet. The CR then pastes the JSON reply back and checks an editable preview before saving.
- **Commons (students only):** a board for Ask, Gig, Market, Lost and Found posts, plus projects to join, challenges, a people directory, message requests, and blocking and reporting. The server blocks teachers from every Commons route.
- **Admin:** manage people, classes and school setup, moderate the Commons, answer support tickets, and read an audit log of every admin write.
- **Notifications** in the app, scheduled jobs (`node-cron`) and email (SMTP, or printed to the server log in development).
- **API docs:** OpenAPI spec at `GET /api/v1/openapi.json`, generated from the zod schemas.

## Tech stack
A TypeScript monorepo: the Express API is in `server/` and the React PWA is in `web/`.

| Part | Used |
|---|---|
| Language | TypeScript, Node.js 24, npm workspaces |
| API | Express 5, zod 4, @asteasolutions/zod-to-openapi, nodemailer, node-cron |
| Database | PostgreSQL 17 with Prisma 6 (local development uses `embedded-postgres`, no Docker) |
| Web | React 19, Vite, React Router, TanStack Query, openapi-typescript, vite-plugin-pwa |
| Tests | `node:test`, supertest, jsdom |

## Run it locally
You need Node.js 24 (see `.nvmrc`).

```
npm install
npm run db:generate -w server   # build the Prisma client (newer npm versions skip this during install)
cp .env.example .env
npm run db:start      # Postgres on :5432 with the databases campus and campus_test; keep this terminal open
```
In a second terminal, the first time only, create the tables in both databases:
```
npm run prisma -w server -- migrate deploy
DATABASE_URL=postgresql://campus:campus@localhost:5432/campus_test npm run prisma -w server -- migrate deploy
```
Then:
```
npm run db:reset      # load demo data (run it again at any time to reseed)
npm run dev           # web on http://localhost:5173, API on :3000
npm test
```
Other scripts: `npm run typecheck`, `npm run build`, and `npm run gen:api` (regenerates `web/src/api/schema.d.ts` from the API).

### Demo logins
Every seeded account uses the password **`abhi8193`**, and the login page has one-click buttons for these four:

| Role | Email |
|---|---|
| Admin | `admin@demo.edu` |
| Teacher | `teacher@demo.edu` |
| CR | `cr@demo.edu` |
| Student | `student@demo.edu` |

To hide the buttons, build with `VITE_DEMO_LOGINS=off`.

### Email
Without any setup, invite and password-reset emails are printed in the `npm run dev` log. To send real mail through Gmail:
1. Turn on 2-Step Verification for the account and create an [App Password](https://myaccount.google.com/apppasswords).
2. Run `npm run setup`, then enter the Gmail address and the App Password. This writes `SMTP_*` and `DEMO_INBOX` into `.env` and sends a test email.
3. Restart `npm run dev`.

Mail sent to a seeded `@demo.edu` account goes to `you+<name>@gmail.com`, so every demo user's mail lands in one inbox.

### Testing on phones (same Wi-Fi)
Invite links are built from `APP_URL`, and the server refuses writes from any other origin.
1. Find the laptop's address, for example with `hostname -I`.
2. In `.env`, set `APP_URL=http://<that address>:5173`.
3. Start the API with `npm run dev -w server` and the web app with `npm run dev -w web -- --host`.
4. Open `http://<that address>:5173` on the laptop and the phones.

### Share a temporary public link
Run `npm run share` (with `npm run dev` stopped). It builds the web app, serves it on port 4173 and opens a public tunnel. The tunnel uses [`cloudflared`](https://github.com/cloudflare/cloudflared/releases) if it is installed and falls back to localhost.run over ssh. The link changes on every run and stops working when you press Ctrl+C. Anyone with the link can log in with the demo buttons, so stop sharing when you are done.

## Deployment
So far the app has been built and tested only on localhost. [docs/DEPLOY-CHECKLIST.md](docs/DEPLOY-CHECKLIST.md) lists what a real deployment still needs, including the S3 storage driver, which is a stub for now (files are stored on local disk).

## Docs
- [ARCHITECTURE.md](ARCHITECTURE.md): decisions, roles, data model, API and key flows
- [DESIGN.md](DESIGN.md): the visual system
- [docs/DEPLOY-CHECKLIST.md](docs/DEPLOY-CHECKLIST.md): what's left before going live

## Licence
No licence file has been added yet.
