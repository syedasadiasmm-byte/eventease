# EventEase - Event Management System (Full Stack)

Frontend: HTML + CSS + JavaScript (no build step)
Backend: Node.js + Express + JWT login + bcrypt password hashing
Database: a simple JSON file (`data/db.json`), created automatically. No database install needed.

## Run in VS Code (3 steps)

1. Install **Node.js 18 or newer** (https://nodejs.org) and open this folder in VS Code.
2. Open the terminal (`Ctrl + ~`) and run:
   ```
   npm install
   npm start
   ```
3. Open **http://localhost:3000** in your browser. That's it - the backend serves the website too.

For auto-restart while editing the backend use `npm run dev`.
To wipe everything back to demo data use `npm run reset-db`.

## Demo accounts

| Role      | Email                | Password |
|-----------|----------------------|----------|
| Admin     | admin@gmail.com      | admin123 |
| Organizer | organizer@gmail.com  | org123   |
| User      | register a new one on the site |

## What each role can do

- **User**: register, browse/search events, choose a package, book, pay (demo payment), cancel, see booking and payment status.
- **Organizer**: add / edit / delete their own events, see and confirm/cancel bookings for their events, see revenue.
- **Admin**: everything above for all events, plus the Users tab (change roles, delete users).

Making someone an organizer: login as admin -> Dashboard -> Users -> change their role.

## Using VS Code "Live Server" (optional)

Keep `npm start` running, then open `public/index.html` with Live Server (port 5500).
The site automatically talks to the backend on `http://localhost:3000`.
If you changed the port in `.env`, add this line above `<script src="script.js">` in `public/index.html`:
`<script>window.EVENTEASE_API = "http://localhost:YOUR_PORT";</script>`

## Folder structure

```
server.js            - starts Express, serves /api and the website
src/db.js            - JSON database + demo data
src/auth.js          - JWT + role checks
src/routes/          - auth, events, bookings, admin APIs
public/              - index.html, style.css, script.js (the frontend)
data/                - db.json (auto-created, delete it to reset)
```

## API summary

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/events`, `GET /api/events/:id`, `POST/PUT/DELETE /api/events` (admin/organizer)
- `POST /api/bookings`, `GET /api/bookings/mine`, `GET /api/bookings` (admin/organizer)
- `PATCH /api/bookings/:id/cancel`, `POST /api/bookings/:id/pay`, `PATCH /api/bookings/:id/status`
- `GET /api/admin/stats`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `DELETE /api/admin/users/:id`

Note: payment is a demo - it records the method and a reference number only. No real money moves and no card data is stored.
