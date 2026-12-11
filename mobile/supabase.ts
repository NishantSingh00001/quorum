import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// The Supabase URL and publishable key are meant to ship inside the app.
// Access is enforced by row-level security policies in the database, not by hiding this key.
const URL = 'https://bsvkjzbivljblgikpezx.supabase.co';
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY || 'sb_publishable_yQJNXM82UcD5AnZMLTlHfA_hV2JtO9M';

export const sb = createClient(URL, KEY, { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } });

export type Room = { id: string; code: string; name: string };
export type Note = { id: string; kind: string; data: { x: number; y: number; w: number; h: number; text: string; color: string }; z: number };
export type Poll = { id: string; question: string; options: string[]; closed: boolean };
export type Vote = { poll_id: string; user_id: string; opt: number };
