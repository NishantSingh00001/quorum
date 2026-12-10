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
