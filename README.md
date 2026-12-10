# Digital Campus

A class space + student commons for one institution: an Express 5 API (`server/`) and a React PWA (`web/`).

## Quick start
```
cp .env.example .env         # local settings (npm run setup also creates it)
npm install
npm run setup                 # once: your Gmail + App Password → .env (see "Email" below); skip to keep mails in the log
npm run db:start              # postgres:5432, no Docker; keep this terminal open
npm run db:reset              # demo data (reseed any time)
npm run dev                   # http://localhost:5173 (API :3000)
npm test
```
First time on a fresh database (or if tests fail with `relation "Institution" does not exist`), apply the migrations to both databases once, with `npm run db:start` running:
```
npm run prisma -w server -- migrate deploy
DATABASE_URL=postgresql://campus:campus@localhost:5432/campus_test npm run prisma -w server -- migrate deploy
```

## Demo logins
Every demo account's password is **`abhi8193`**. The login page has one-click buttons for these four:

| Role | Email | Who |
|---|---|---|
| Admin (chief) | `admin@demo.edu` | Office of Academics |
| Teacher | `teacher@demo.edu` | Dr. Meera Iyer, class teacher of CSE 2nd year A |
| CR | `cr@demo.edu` | Riya Patel, CR of CSE 2nd year A |
| Student | `student@demo.edu` | Myra Reddy, CSE 2nd year A |

Other seeded accounts keep their emails (e.g. `david.mathew@demo.edu`, `25csea003@students.demo.edu`), same password. Build with `VITE_DEMO_LOGINS=off` to hide the buttons.

Other scripts: `npm run typecheck`, `npm run build`, `npm run gen:api`.

## Email (one Gmail for everything)
Without setup, invite and reset emails are printed in the `npm run dev` log. To send real ones:
1. On your Gmail, turn on 2-Step Verification, then create an App Password at https://myaccount.google.com/apppasswords.
2. Run `npm run setup` and type your Gmail and the 16-letter App Password. It writes `SMTP_*` and `DEMO_INBOX` into `.env` and sends a test email.
3. Restart `npm run dev`.

The app sends every email from that Gmail. Mail to any `@demo.edu` account is delivered to `you+<name>@gmail.com` (e.g. `admin@demo.edu` → `you+admin@gmail.com`), so all demo users' mail lands in your one inbox, with `[for admin@demo.edu]` in the subject. Invites to real addresses go to those addresses. Gmail allows about 500 emails a day. Tests never send real mail.

## Demo on phones (same Wi-Fi)
Invite links are built from `APP_URL`, so `localhost` links won't open on a phone.
1. Find the laptop's Wi-Fi address with `hostname -I` (e.g. `192.168.1.20`).
2. In `.env`: `APP_URL=http://192.168.1.20:5173`, then start the web app with `npm run dev -w web -- --host` (and the server with `npm run dev -w server`).
3. Open `http://192.168.1.20:5173` on the laptop **and** the phones. Writes check that the browser's origin matches `APP_URL`, so `localhost` won't work in this setup.

## Share with another laptop (any network)
Stop `npm run dev` first, then run `npm run share`. It builds the web app, opens a free tunnel, starts the API and the built app (port 4173) with `APP_URL` set to the tunnel, and prints a public `https://….trycloudflare.com` link once it works.
- Tunnel: a Cloudflare quick tunnel if [`cloudflared`](https://github.com/cloudflare/cloudflared/releases) is on your PATH (fast, no account; on this laptop it is in `~/.local/bin`). Without it, localhost.run over ssh (nothing to install, but its free tier adds ~4 s to every request).
- Open that link on this laptop too: writes from `localhost` are refused while sharing.
- The link changes every run. Ctrl+C stops sharing (the link goes dead).
- Anyone with the link can open the app, log in with the demo buttons and trigger mail, so stop sharing when the demo is over.

## Deploying
Runs locally; hosting is not in scope. What a real deployment would need is listed in [docs/DEPLOY-CHECKLIST.md](docs/DEPLOY-CHECKLIST.md) (note: free Render/Railway plans block Gmail SMTP).

## Docs
- [ORCHESTRATOR.md](ORCHESTRATOR.md): how the build is run
- [ARCHITECTURE.md](ARCHITECTURE.md): decisions, stack, data model, API
- [DESIGN.md](DESIGN.md): the visual system
- [INDEX.md](INDEX.md): the task board
- [docs/VIVA.md](docs/VIVA.md): tech stack, why each choice, and likely viva questions
- [docs/DEMO.md](docs/DEMO.md): demo walk-through and results
- [docs/DEPLOY-CHECKLIST.md](docs/DEPLOY-CHECKLIST.md): what's left for a real deployment
