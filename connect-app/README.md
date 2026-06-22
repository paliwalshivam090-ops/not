# N O T

A small membership site:

- Anyone can create an account with a **name + password**. The site generates a
  **unique 10-digit member ID** for them automatically.
- Logged-in members can **share a photo or short video**, which appears on the
  **home page feed** (with tabs for All / Photos / Videos).
- Posts can be **liked** and **commented on** by any logged-in member.
- A **chat widget in the bottom-right corner** (green, with a message icon)
  lets any two members message each other live (Socket.io), with history
  saved so it's there next time they log in.
- A **Settings page** (gear icon, top right) lets anyone pick from **10
  themes**. If logged in, the choice is saved to their account; otherwise
  it's remembered on that browser only.
- Every member has a **profile page** (click your N ID top-right, or click
  any name/ID shown on a post) showing their badge, follower/following
  counts, and every post they've ever shared. From someone else's profile
  you can **Follow** them and jump straight into a **Message** with them.
- The home feed is **ranked by the poster's follower count** (most-followed
  members' posts appear first), with newest-first as the tiebreaker.
- An **admin panel** (`/admin.html`, linked from Settings) lists every N ID
  and lets you set a bonus follower number per member — it's added on top
  of their real followers and shown everywhere as `1k` / `1.9k` / `1M` style
  numbers.

### About the admin panel

The default password is `n1o2t3010seq`, set in `routes/admin.js`. You can
override it without touching code by setting an `ADMIN_PASSWORD` environment
variable on your host — recommended once real people are using the site,
since anyone with the password can see every member's ID and edit follower
counts. The admin session uses the same cookie mechanism as regular logins
(see the Security notes below about `SESSION_SECRET`).

## Running it locally

You need [Node.js](https://nodejs.org) version 18 or newer.

```bash
npm install
npm start
```

Then open **http://localhost:3000**.

## Hosting it for real

This app has no native dependencies (no SQLite/Postgres needed to get started),
so it runs on almost any Node host: a VPS, Render, Railway, Fly.io, a DigitalOcean
droplet, etc.

1. Copy this whole folder to your server.
2. Set a real session secret as an environment variable (don't skip this):
   ```bash
   export SESSION_SECRET="a-long-random-string"
   export PORT=3000
   ```
3. `npm install && npm start` (or use a process manager like `pm2` so it
   restarts automatically: `pm2 start server.js --name connect-id`).
4. Put it behind a reverse proxy with HTTPS (e.g. nginx + certbot, or your
   host's built-in TLS) — required for cookies/sessions to behave well in
   production and for camera/mic-style permissions if you ever add those.

### Where the data lives

- **Accounts, media metadata, and chat messages** are stored in a single file:
  `data.json`, created automatically the first time the server runs.
- **Uploaded photos/videos** are stored as real files under `uploads/photos/`
  and `uploads/videos/`.

This is intentionally simple so you can inspect/back up your data by just
copying `data.json` and the `uploads/` folder. If the site grows busy, swap
`db.js` for a real database — every other file only calls the functions
exported from `db.js`, so that's the one place you'd need to change.

### Upload limits

Set in `routes/media.js`:
- Photos: 8MB max (JPEG, PNG, GIF, WebP)
- Videos: 25MB max (MP4, WebM, MOV) — keeps videos "short and small" as
  requested; raise `MAX_VIDEO_BYTES` if you want to allow bigger files (and
  make sure your host's disk has room).

### Security notes before going live

- Change `SESSION_SECRET` (see above) — without it, anyone could forge login
  sessions.
- Passwords are hashed with bcrypt before being stored; the plain password is
  never saved.
- There is currently **no password-reset flow** — a lost member ID or
  password can't be recovered. Add one (e.g. via email) before relying on
  this for real users who might forget their ID.
- `data.json` has no encryption at rest — if you're storing anything
  sensitive, secure the server's filesystem accordingly.

## Project structure

```
server.js          - app entry point, sessions, Socket.io chat
db.js               - all data access (swap this file to change storage)
routes/auth.js      - register / login / logout / me
routes/media.js     - photo & video upload + home feed
routes/social.js    - member list, conversations, chat history
middleware/requireAuth.js
public/             - all front-end HTML/CSS/JS
uploads/             - uploaded photos & videos
```
