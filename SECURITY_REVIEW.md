# Security review

Run on 2026-12-10 with `warden .`: no findings across the five vibe-code checks. These are heuristic checks, not a certified audit.

## Manual notes

- **Secrets in frontend code:** only the Supabase URL and publishable key are in the frontend. Both are designed to be public.
- **Data access without rules:** all seven tables have RLS enabled (profiles, rooms, room_members, canvas_items, code_docs, polls, votes). Policies use a `security definer` helper `is_member(room_id)` so membership is checked in the database. `create_room` and `join_room` are the only way to create rooms and memberships. The Supabase security advisor reports only the intentional executable functions.
- **Unlimited uploads:** there are no file uploads. Item payloads are capped at 16 KB by a check constraint.
- **Paid features unchecked on server:** there are no paid features.
- **Uncapped AI endpoints:** there are no AI endpoints.
- **Abuse limits:** 3000 items per room (trigger), 50 members per room, 20 rooms per owner.
- **Attack pass with a second account (2026-12-10, live):** a non-member could not read items or rooms, could not insert, update or delete items (0 rows affected), and could not add themselves to a room. Oversized item data and an unknown item kind were rejected by constraints. After joining with the room code, the second account received the first account's new item over Realtime.
- **To verify next:** Supabase auth rate limits for guest sign-ins, and a load pass with many clients in one room.
- **Code, Decide, Break room (2026-12-11):** `code_docs` is capped at 60,000 characters and writable only by room members. `polls` allow 2 to 8 options, 40 polls per room (trigger), and only the creator can close or delete. `votes` is one row per user per poll, and the insert and update policies reject votes on closed polls or out-of-range options. Break room uses broadcast only and stores nothing. All user text is rendered with `textContent`, never `innerHTML`.
- **Two-account attack pass on the new tabs (2026-12-11, live):** a second guest in the room could not delete or close another user's poll (0 rows) and could not insert a vote as another user id (blocked). Code edits, polls and votes synced between both accounts. Break room ties resolve to a single winner.
- **Light load pass:** 60 parallel reads plus 40 parallel inserts from one browser: 0 errors, p50 609 ms, p95 2.5 s (browser to Supabase ap-south-1, one connection). Test rows were deleted.
- **Supabase advisors:** remaining warnings are the intentional executable functions (`create_room`, `join_room`, `is_member`), anonymous sign-ins being allowed (guests are by design, every policy still requires `is_member`), and leaked-password protection being off. The last one is an Auth dashboard toggle the owner can enable.

## Vulnerability review 2026-12-11

Findings fixed in migrations `quorum_hardening_1` and `quorum_join_throttle_fix`:

- **Realtime channels were public (high).** Anyone who learned a room id could join its channels and inject code edits, cursors or game moves. All three channels are now private and `realtime.messages` policies require `is_member(room)` to receive or send. Verified live: a non-member got `CHANNEL_ERROR` on the private channel and received nothing.
- **Invite code brute force (high).** `join_room` had no attempt limit and codes were 6 hex characters. Failed attempts are now recorded and a user is blocked after 8 wrong codes in 10 minutes (verified live: attempts 9 and 10 were refused). New rooms get 10 character codes. Existing 6 character codes still work.
- **Profile enumeration (medium).** Any signed-in user could list every profile. Profiles are now visible only to yourself and people who share a room with you (verified: a fresh guest saw 1 profile, its own).
- **Column tampering (medium).** Members could rewrite `created_by` or `room_id` on canvas items, and a poll creator could change a poll's question or options after votes came in. Triggers now lock those columns.
- **Headers (low).** Added Permissions-Policy, Cross-Origin-Opener-Policy and HSTS.

Checked and clean: no `innerHTML`, `eval` or `document.write` anywhere in app code; the `next` redirect parameter is validated; the CSP allows only same-origin scripts and styles; no secrets in the repo (gitleaks green).

Open items for the owner (cannot be changed through the API): enable leaked-password protection in Supabase Auth, and in Supabase Realtime settings turn off "Allow public access" so every channel must be private. Guest sign-ins can be created in bulk by an attacker, so keep Supabase's anonymous sign-in rate limit (default per IP) and consider enabling CAPTCHA in Auth settings before a wide launch.

## Break room character and movement update 2026-12-11

- New character model (CC0 MakeHuman base mesh plus Blender-built garments) is a static GLB; no new endpoints, uploads or secrets. Swimming, speed and gait changes are client-side only; the Break room still uses the private broadcast channel `game:<room id>` and stores nothing.
- `node warden/bin/warden.js .` on the repo: 45 files, no findings.
- Not verified: two simultaneous players on the new model, touch controls and phone performance.

## Mobile app and voice (2026-12-12)

- `mobile/` uses the same publishable key and RLS policies as the web app; no new tables, keys or endpoints. Warden scan: 54 files, no findings.
- Voice commands (`public/voice.js`) use the browser's speech recognition (Chrome sends audio to Google's service; nothing is sent to Quorum servers). Commands only call existing RLS-protected inserts. `Permissions-Policy` now allows `microphone=(self)`; camera, geolocation and payment stay blocked.
