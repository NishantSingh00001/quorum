# Security review

Run on 2026-12-10 with `warden .`: no findings across the five vibe-code checks. These are heuristic checks, not a certified audit.

## Manual notes

- **Secrets in frontend code:** only the Supabase URL and publishable key are in the frontend. Both are designed to be public.
- **Data access without rules:** all four tables have RLS enabled. Policies use a `security definer` helper `is_member(room_id)` so membership is checked in the database. `create_room` and `join_room` are the only way to create rooms and memberships. The Supabase security advisor reports only the intentional executable functions.
- **Unlimited uploads:** there are no file uploads. Item payloads are capped at 16 KB by a check constraint.
- **Paid features unchecked on server:** there are no paid features.
- **Uncapped AI endpoints:** there are no AI endpoints.
- **Abuse limits:** 3000 items per room (trigger), 50 members per room, 20 rooms per owner.
- **To verify next:** an attack pass with two accounts (a non-member must not read or write another room's items), and the Supabase auth rate limits for guest sign-ins.
