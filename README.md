# Poem Nest

A full-stack social platform for original poetry: write and publish poems, follow authors, and discuss the exact line that landed, with a built-in moderation workspace.

**Live demo:** https://poem-website-jjl0zvbm2-geenteas-projects.vercel.app/
**Demo login:** `demo@example.com` / `demo12345`

## Screenshots

<table>
  <tr>
    <td><img src="Screenshot/HomePage/homepagedesktop.png" alt="Home feed with tag filter" /></td>
    <td><img src="Screenshot/PoemPage/poempagedesktop.png" alt="Poem page" /></td>
  </tr>
  <tr>
    <td align="center">Home feed with tag filter</td>
    <td align="center">Poem page with likes, share and report</td>
  </tr>
  <tr>
    <td><img src="Screenshot/NewPoemPage/newpoempagedesktop.png" alt="Poem editor" /></td>
    <td><img src="Screenshot/ModerationPage/moderationpagedesktop.png" alt="Moderation: open reports" /></td>
  </tr>
  <tr>
    <td align="center">Editor with tags and draft toggle</td>
    <td align="center">Moderation: open reports</td>
  </tr>
</table>

<p align="center">
  <img src="Screenshot/HomePage/homepageMobile.png" alt="Home on mobile" width="190" />
  <img src="Screenshot/PoemPage/poempagemobile.png" alt="Poem on mobile" width="190" />
  <img src="Screenshot/MobileNavBar/mobilenavigationsidebar.png" alt="Mobile navigation" width="190" />
  <img src="Screenshot/ModerationPage/moderationpagemobile.png" alt="Moderation on mobile" width="190" />
</p>

<details>
<summary>More screenshots</summary>

| | |
|---|---|
| ![Author profile](Screenshot/UserProfile/userprofiledesktop.png) | ![Comments](Screenshot/PoemPage/commentsdesktop.png) |
| Author profile | Comments ("notes") with replies |
| ![My poems](Screenshot/MyPoemPage/mypoempagedesktop.png) | ![Appearance settings](Screenshot/SettingPage/settingpagedesktop2.png) |
| My poems: published, drafts, hidden | Appearance: theme and poem text size |
| ![Your data](Screenshot/SettingPage/settingpagedesktop3.png) | ![Moderation: users](Screenshot/ModerationPage/moderationpagedesktop2.png) |
| Export poems / delete account | Moderation: user search and bans |
| ![Moderation: log](Screenshot/ModerationPage/moderationpagedesktop3.png) | ![Moderation: team](Screenshot/ModerationPage/moderationpagedesktop4.png) |
| Moderation audit log (admin) | Team: role management (admin) |

</details>

## Features

**Poems & tags**
- Write poems as drafts or publish them; edit, delete, or hide/unhide later. The new-poem editor autosaves a local draft and has a preview mode.
- Up to 5 tags per poem from a curated list; browse the feed by tag, or search by title, text or author.

**Social**
- Likes on poems and on comments; comments with threaded replies, editing and deletion.
- Follow authors; public followers / following lists on every profile.
- Notifications for poem likes, comments, replies, comment likes and new followers, with an unread badge and mark-as-read / mark-all-read.

**Profiles & settings**
- Author profiles with avatar upload, display name, bio and poem/follower counts.
- Change password, username, or email (confirmed with a code sent to the current address); forgot-password flow with an email code.
- Active sessions list with sign-out of a single device or all others.
- Light/dark theme and poem text size, stored in cookies so the page renders correctly on first paint.
- Export all your poems as a Markdown file; permanently delete your account.

**Reports & moderation**
- Report poems, comments or users with a reason; moderators are notified of new reports.
- Moderation workspace (moderators and admins): user search by name, username or email; ban with a reason / unban.
- Report resolution: dismiss, remove content (hide the poem / delete the comment) or ban the author.
- Roles `USER` / `MODERATOR` / `ADMIN`: admins promote and demote moderators.
- Append-only moderation audit log (bans, unbans, role changes, report decisions), visible to admins.

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, lucide-react |
| Backend | NestJS 11, TypeScript, class-validator, `@nestjs/jwt`, argon2, Nodemailer |
| Database | PostgreSQL, Prisma ORM 7 (`@prisma/adapter-pg` driver adapter) |
| Hosting | Vercel (frontend), Railway (backend + PostgreSQL) |

## Architecture

- **Browser never talks to the API directly.** Client code calls same-origin `/api/*` routes; a Next.js catch-all route handler (`frontend/app/api/[...path]`) forwards them to NestJS and adds the `Authorization: Bearer` header. Server Components fetch the API directly on the server. The backend URL (`API_URL`) is server-only and never shipped to the browser.
- **Token storage.** Login sets two `httpOnly`, `SameSite=Lax` cookies: a 1-hour JWT access token and a 30-day opaque refresh token. The backend keeps one `Session` row per login and stores only the SHA-256 hash of the refresh token.
- **Silent refresh.** `frontend/proxy.ts` (Next 16's replacement for middleware) runs before every page and API request; if the access token is missing or expires within a minute it calls `POST /auth/refresh` and rewrites the cookie, so the page renders with a fresh token. A revoked session or banned account logs the user out.
- **Guards.** `AuthGuard` verifies the JWT *and* checks the session in the database (revoked, expired or banned → rejected), so signing out or a ban takes effect immediately. `RolesGuard` + `@Roles(...)` read the user's current role from the database for moderator/admin endpoints.
- **Bans hide content.** Banning sets `bannedAt` and revokes all of the user's sessions in one transaction; feed, poem, comment and follower queries filter on `author.bannedAt = null`, so a banned user's content disappears without being deleted and returns on unban.
- **Deployment.** Frontend on Vercel; NestJS API and PostgreSQL on Railway. CORS is restricted to `FRONTEND_URL`.

## Getting started

**Prerequisites:** Node.js ≥ 22, pnpm (each app pins its version in `packageManager`; Corepack recommended), and a PostgreSQL database.

**1. Environment variables** — copy the templates and fill in your values:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

| App | Variable | Purpose |
|---|---|---|
| backend | `DATABASE_URL` | PostgreSQL connection string |
| backend | `JWT_SECRET` | Secret for signing access tokens |
| backend | `PORT` | API port (default `3001`) |
| backend | `FRONTEND_URL` | Allowed CORS origin (default `http://localhost:3000`) |
| backend | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Outgoing mail; leave `SMTP_HOST` empty to print emails to the backend console |
| frontend | `API_URL` | Backend URL, read on the Next.js server only (default `http://localhost:3001`) |

**2. Backend**

```bash
cd backend
pnpm install
pnpm prisma migrate dev --config prisma7.config.ts   # apply migrations
pnpm prisma generate --config prisma7.config.ts      # generate the client into backend/generated/prisma
pnpm seed:demo            # English demo data: 12 authors (incl. demo@example.com), poems, likes, comments, follows
pnpm start:dev            # http://localhost:3001
```

Optional:
- `pnpm prisma db seed --config prisma7.config.ts` runs `prisma/seed.ts`: tags plus a small development dataset (test users `*@test.dev`).
- `pnpm make-admin <email>` promotes an existing user to `ADMIN` (needed once; further roles are managed on `/moderation/team`).

**3. Frontend** (in a second terminal)

```bash
cd frontend
pnpm install
pnpm dev                  # http://localhost:3000
```

## Things I found interesting

For me, the main draw of this project was learning the backend side with NestJS. Originally, the whole thing was built to explore a new technology and use it alongside Prisma, and I really enjoyed how structured and well-organized that backend stack felt.

Beyond picking up new tech, it was exciting to build my first social network, inspired by manga-reading sites and fanfiction platforms.

I wanted the site to have a modern look like glassmorphism, which I feel I achieved only partially—it ended up leaning more minimalist than true glass effect.

I also ran into a challenge optimizing for mobile. My 4GB Samsung A16 couldn't deliver the same smoothness as a desktop, so I had to work on frontend optimization by removing unnecessary transparency effects to lower the load on the device. That improved performance while barely changing how the site looked on the surface.

## Project structure

```
.
├── backend/      # NestJS API: src/ (feature modules), prisma/ (schema, migrations, seeds)
├── frontend/     # Next.js app: app/ (routes + /api proxy), components/, lib/, proxy.ts
└── Screenshot/   # Images used in this README
```
