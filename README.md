# Quorum

A shared room for teams. One login, one set of rooms, one live presence layer, four tabs:

- **Canvas** (available): infinite board with notes, text, shapes, freehand ink, live cursors, undo, pan and zoom.
- **Code**, **Decide**, **Break room**: in build.

Similar tools: Miro, FigJam, Excalidraw (canvas), CodeSandbox and Replit multiplayer (code), Slido and Mentimeter (decide).

## Stack

Static frontend on Vercel, no build step. Supabase for auth, Postgres with row-level security, and Realtime (postgres changes for saved items, broadcast for cursors and live drags, presence for who is in the room).

## Security model

- The Supabase URL and publishable key in `public/config.js` are public by design. Access is enforced by row-level security.
- Every table has RLS. Only room members can read or write that room's items. Rooms are joined by code through the `join_room` function, never by direct insert.
- Caps enforced in the database: item data 16 KB, 3000 items per room, 50 people per room, 20 rooms per owner.
- No inline scripts or styles, strict CSP in `vercel.json`, and no `innerHTML` with user data.

See `SECURITY_REVIEW.md`.

## Run locally

Serve `public/` with any static server, for example `npx serve public`.
