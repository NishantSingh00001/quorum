# Quorum mobile (Expo, React Native)

Same Supabase backend and row-level-security rules as the web app. Features: guest or email sign-in, create and join rooms by code, notes board (shared with the web canvas notes), polls and voting, shared code doc.

## Run
```
cd mobile
npm install
npx expo start        # scan the QR code with Expo Go
```
Type check: `npm run typecheck`. Web bundle: `npm run export:web`.

## Notes
- The Supabase URL and publishable key in `supabase.ts` are public by design. Set `EXPO_PUBLIC_SUPABASE_KEY` in `.env` to override.
- Data refreshes by polling every 4 to 5 seconds, not Realtime.
- Verified: TypeScript passes and the web bundle builds. Not yet run on a physical phone.
