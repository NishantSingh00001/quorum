import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, SafeAreaView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { sb, Note, Poll, Room, Vote } from './supabase';

const C = { bg: '#0a0c14', card: '#141826', line: '#262c42', text: '#f2f4fb', mute: '#8b93b0', lime: '#d4ff3a', ink: '#0a0c14', red: '#ff6b4a' };
const NOTE_COLORS = ['#d4ff3a', '#ffffff', '#ff6b4a', '#59c3ff', '#ffd24a', '#7b8cff'];
const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });

function Btn({ label, onPress, dim, danger }: { label: string; onPress: () => void; dim?: boolean; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.btn, dim && s.btnDim, danger && s.btnDanger, pressed && { opacity: 0.7 }]}>
      <Text style={[s.btnText, dim && { color: C.text }, danger && { color: C.red }]}>{label}</Text>
    </Pressable>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => { setUid(data.session?.user.id ?? null); setReady(true); });
    const { data } = sb.auth.onAuthStateChange((_e, sess) => setUid(sess?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  const guest = async () => { setErr(''); const { error } = await sb.auth.signInAnonymously({ options: { data: { name: 'Guest' } } }); if (error) setErr(error.message); };
  if (!ready) return <View style={s.center}><ActivityIndicator color={C.lime} /></View>;
  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="light" />
      {!uid ? <Login onGuest={guest} err={err} setErr={setErr} /> : room ? <RoomView room={room} uid={uid} onBack={() => setRoom(null)} /> : <Rooms onOpen={setRoom} onOut={() => sb.auth.signOut()} />}
    </SafeAreaView>
  );
}

function Login({ onGuest, err, setErr }: { onGuest: () => void; err: string; setErr: (e: string) => void }) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [up, setUp] = useState(false); const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!email.trim() || pw.length < 8) return setErr('Use your email and a password of at least 8 characters.');
    setBusy(true); setErr('');
    const { error } = up ? await sb.auth.signUp({ email: email.trim(), password: pw }) : await sb.auth.signInWithPassword({ email: email.trim(), password: pw });
    setBusy(false); if (error) setErr(error.message); else if (up) setErr('Check your email to confirm, then sign in.');
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.pad}>
      <Text style={s.logo}>Quorum</Text>
      <Text style={s.mute}>Decide, sketch and write together.</Text>
      <TextInput style={s.input} placeholder="Email" placeholderTextColor={C.mute} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={s.input} placeholder="Password (8+ characters)" placeholderTextColor={C.mute} secureTextEntry value={pw} onChangeText={setPw} />
      {!!err && <Text style={s.err}>{err}</Text>}
      <Btn label={busy ? 'Working' : up ? 'Create account' : 'Sign in'} onPress={go} />
      <Btn dim label={up ? 'I already have an account' : 'Create an account'} onPress={() => setUp(!up)} />
      <Btn dim label="Continue as guest" onPress={onGuest} />
    </KeyboardAvoidingView>
  );
}

function Rooms({ onOpen, onOut }: { onOpen: (r: Room) => void; onOut: () => void }) {
  const [rooms, setRooms] = useState<Room[]>([]); const [name, setName] = useState(''); const [code, setCode] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { setBusy(true); const { data } = await sb.from('rooms').select('id,code,name').order('created_at', { ascending: false }); setRooms((data as Room[]) || []); setBusy(false); }, []);
  useEffect(() => { load(); }, [load]);
  const create = async () => { setMsg(''); const { data, error } = await sb.rpc('create_room', { room_name: name.trim().slice(0, 60) || 'Untitled room' }); if (error || !data) return setMsg(error?.message || 'Could not create'); setName(''); onOpen(data as Room); };
  const join = async () => { setMsg(''); const c = code.trim().toUpperCase(); if (!/^[A-Z0-9]{6,12}$/.test(c)) return setMsg('Codes are 6 to 12 letters and digits.'); const { data, error } = await sb.rpc('join_room', { room_code: c }); if (error || !data || !(data as Room).code) return setMsg(error?.message || 'No room with that code'); setCode(''); onOpen(data as Room); };
  return (
    <View style={s.pad}>
      <View style={s.row}><Text style={s.h1}>Your rooms</Text><Btn dim label="Sign out" onPress={onOut} /></View>
      <View style={s.row}><TextInput style={[s.input, { flex: 1 }]} placeholder="New room name" placeholderTextColor={C.mute} value={name} onChangeText={setName} maxLength={60} /><Btn label="Create" onPress={create} /></View>
      <View style={s.row}><TextInput style={[s.input, { flex: 1 }]} placeholder="Join with a code" placeholderTextColor={C.mute} autoCapitalize="characters" value={code} onChangeText={setCode} maxLength={12} /><Btn label="Join" onPress={join} /></View>
      {!!msg && <Text style={s.err}>{msg}</Text>}
      <FlatList data={rooms} keyExtractor={(r) => r.id} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={C.lime} />} ListEmptyComponent={<Text style={s.mute}>No rooms yet. Create one or join with a code.</Text>}
        renderItem={({ item }) => (<Pressable style={s.card} onPress={() => onOpen(item)}><Text style={s.cardT}>{item.name}</Text><Text style={s.mute}>{item.code}</Text></Pressable>)} />
    </View>
  );
}

function RoomView({ room, uid, onBack }: { room: Room; uid: string; onBack: () => void }) {
  const [tab, setTab] = useState<'board' | 'decide' | 'code'>('board');
  return (
    <View style={{ flex: 1 }}>
      <View style={[s.row, s.head]}>
        <Btn dim label="Back" onPress={onBack} />
        <Text style={[s.cardT, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>{room.name}</Text>
        <Btn dim label="Invite" onPress={() => Share.share({ message: 'Join my Quorum room with code ' + room.code })} />
      </View>
      <View style={s.tabs}>{(['board', 'decide', 'code'] as const).map((t) => (<Pressable key={t} accessibilityRole="tab" onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabOn]}><Text style={[s.tabT, tab === t && { color: C.ink }]}>{t === 'board' ? 'Board' : t === 'decide' ? 'Decide' : 'Code'}</Text></Pressable>))}</View>
      {tab === 'board' ? <Board room={room} /> : tab === 'decide' ? <Decide room={room} uid={uid} /> : <CodeDoc room={room} uid={uid} />}
    </View>
  );
}

function usePoll(fn: () => Promise<void>, ms: number) { const f = useRef(fn); f.current = fn; useEffect(() => { f.current(); const t = setInterval(() => f.current(), ms); return () => clearInterval(t); }, [ms]); }

function Board({ room }: { room: Room }) {
  const [notes, setNotes] = useState<Note[]>([]); const [text, setText] = useState(''); const [color, setColor] = useState(NOTE_COLORS[0]); const [msg, setMsg] = useState('');
  const load = async () => { const { data } = await sb.from('canvas_items').select('id,kind,data,z').eq('room_id', room.id).eq('kind', 'note').order('z', { ascending: false }).limit(300); setNotes((data as Note[]) || []); };
  usePoll(load, 4000);
  const add = async () => {
    const t = text.trim(); if (!t) return; setMsg('');
    const top = notes.reduce((m, n) => Math.max(m, n.z), 0) + 1;
    const { error } = await sb.from('canvas_items').insert({ id: uuid(), room_id: room.id, kind: 'note', data: { x: Math.round(Math.random() * 600), y: Math.round(Math.random() * 400), w: 200, h: 160, text: t.slice(0, 500), color }, z: top });
    if (error) return setMsg(error.message); setText(''); load();
  };
  const del = async (id: string) => { const { error } = await sb.from('canvas_items').delete().eq('id', id); if (error) setMsg(error.message); else load(); };
  return (
    <View style={s.pad}>
      <View style={s.row}><TextInput style={[s.input, { flex: 1 }]} placeholder="Write a note" placeholderTextColor={C.mute} value={text} onChangeText={setText} maxLength={500} /><Btn label="Add" onPress={add} /></View>
      <View style={s.row}>{NOTE_COLORS.map((c) => (<Pressable key={c} accessibilityLabel={'Colour ' + c} onPress={() => setColor(c)} style={[s.dot, { backgroundColor: c }, color === c && { borderColor: C.text, borderWidth: 3 }]} />))}</View>
      {!!msg && <Text style={s.err}>{msg}</Text>}
      <FlatList data={notes} keyExtractor={(n) => n.id} numColumns={2} columnWrapperStyle={{ gap: 10 }} ListEmptyComponent={<Text style={s.mute}>No notes yet. Notes made on the web board show up here too.</Text>}
        renderItem={({ item }) => (<Pressable onLongPress={() => del(item.id)} style={[s.note, { backgroundColor: item.data?.color || C.lime }]}><Text style={s.noteT}>{item.data?.text}</Text></Pressable>)} />
      <Text style={s.mute}>Long press a note to delete it.</Text>
    </View>
  );
}

function Decide({ room, uid }: { room: Room; uid: string }) {
  const [polls, setPolls] = useState<Poll[]>([]); const [votes, setVotes] = useState<Vote[]>([]); const [q, setQ] = useState(''); const [opts, setOpts] = useState(''); const [msg, setMsg] = useState('');
  const load = async () => { const [a, b] = await Promise.all([sb.from('polls').select('id,question,options,closed').eq('room_id', room.id).order('created_at', { ascending: false }), sb.from('votes').select('poll_id,user_id,opt').eq('room_id', room.id)]); setPolls((a.data as Poll[]) || []); setVotes((b.data as Vote[]) || []); };
  usePoll(load, 4000);
  const vote = async (p: Poll, i: number) => { const { error } = await sb.from('votes').upsert({ poll_id: p.id, room_id: room.id, opt: i, user_id: uid }); if (error) setMsg(error.message); else load(); };
  const create = async () => {
    const options = opts.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 8);
    if (!q.trim() || options.length < 2) return setMsg('Add a question and at least two options, separated by commas.'); setMsg('');
    const { error } = await sb.from('polls').insert({ room_id: room.id, question: q.trim().slice(0, 140), options: options.map((o) => o.slice(0, 60)) });
    if (error) return setMsg(error.message); setQ(''); setOpts(''); load();
  };
  return (
    <View style={s.pad}>
      <TextInput style={s.input} placeholder="Question" placeholderTextColor={C.mute} value={q} onChangeText={setQ} maxLength={140} />
      <View style={s.row}><TextInput style={[s.input, { flex: 1 }]} placeholder="Options, comma separated" placeholderTextColor={C.mute} value={opts} onChangeText={setOpts} /><Btn label="Ask" onPress={create} /></View>
      {!!msg && <Text style={s.err}>{msg}</Text>}
      <FlatList data={polls} keyExtractor={(p) => p.id} ListEmptyComponent={<Text style={s.mute}>No polls yet.</Text>}
        renderItem={({ item: p }) => {
          const mine = votes.find((v) => v.poll_id === p.id && v.user_id === uid)?.opt;
          const counts = p.options.map((_, i) => votes.filter((v) => v.poll_id === p.id && v.opt === i).length); const total = counts.reduce((a, b) => a + b, 0);
          return (
            <View style={s.card}>
              <Text style={s.cardT}>{p.question}{p.closed ? ' (closed)' : ''}</Text>
              {p.options.map((o, i) => (
                <Pressable key={i} disabled={p.closed} onPress={() => vote(p, i)} style={[s.opt, mine === i && { borderColor: C.lime }]}>
                  <View style={[s.bar, { width: `${total ? (counts[i] / total) * 100 : 0}%` }]} />
                  <Text style={s.optT}>{o}</Text><Text style={s.mute}>{counts[i]}</Text>
                </Pressable>))}
            </View>);
        }} />
    </View>
  );
}

function CodeDoc({ room, uid }: { room: Room; uid: string }) {
  const [text, setText] = useState(''); const [status, setStatus] = useState(''); const dirty = useRef(false); const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const load = async () => { if (dirty.current) return; const { data } = await sb.from('code_docs').select('content').eq('room_id', room.id).maybeSingle(); if (!dirty.current) setText(((data as { content: string } | null)?.content) || ''); };
  usePoll(load, 5000);
  const save = async (t: string) => { const { error } = await sb.from('code_docs').upsert({ room_id: room.id, content: t, updated_by: uid }); dirty.current = false; setStatus(error ? error.message : 'Saved'); };
  const change = (t: string) => { setText(t.slice(0, 60000)); dirty.current = true; setStatus('Saving'); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => save(t.slice(0, 60000)), 700); };
  return (
    <View style={s.pad}>
      <TextInput style={[s.input, s.code]} multiline value={text} onChangeText={change} placeholder="Shared code or notes" placeholderTextColor={C.mute} autoCapitalize="none" autoCorrect={false} textAlignVertical="top" />
      <Text style={s.mute}>{status}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg }, center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  pad: { flex: 1, padding: 16, gap: 10 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, head: { paddingHorizontal: 12, paddingTop: 8 },
  logo: { color: C.lime, fontSize: 40, fontWeight: '800' }, h1: { color: C.text, fontSize: 24, fontWeight: '700', flex: 1 }, mute: { color: C.mute, fontSize: 14 }, err: { color: C.red, fontSize: 14 },
  input: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 10, color: C.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  btn: { backgroundColor: C.lime, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11, alignItems: 'center' }, btnDim: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1 }, btnDanger: { backgroundColor: 'transparent' },
  btnText: { color: C.ink, fontWeight: '700', fontSize: 15 },
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 10, gap: 8 }, cardT: { color: C.text, fontSize: 17, fontWeight: '600' },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 8 }, tab: { flex: 1, backgroundColor: C.card, borderRadius: 10, paddingVertical: 10, alignItems: 'center' }, tabOn: { backgroundColor: C.lime }, tabT: { color: C.text, fontWeight: '700' },
  dot: { width: 30, height: 30, borderRadius: 15, borderColor: 'transparent', borderWidth: 3 },
  note: { flex: 1, minHeight: 110, borderRadius: 8, padding: 12, marginBottom: 10 }, noteT: { color: C.ink, fontSize: 16 },
  opt: { borderColor: C.line, borderWidth: 1, borderRadius: 10, padding: 12, flexDirection: 'row', justifyContent: 'space-between', overflow: 'hidden' }, optT: { color: C.text, fontSize: 16, flex: 1 }, bar: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(212,255,58,0.18)' },
  code: { flex: 1, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 14 },
});
