/* Voice-first control for a room. Uses the browser's own speech recognition (no server, no keys).
   Commands: "open canvas|code|decide|break room", "add note <text>", "new poll <question> options <a>, <b>, <c>",
   "copy invite", "help". */
(() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = document.getElementById('vmic'), say = document.getElementById('vsay');
  if (!SR || !btn) return;
  btn.hidden = false;
  let rec = null, on = false, clear = 0;
  const speak = (t) => {
    say.textContent = t; clearTimeout(clear); clear = setTimeout(() => { say.textContent = ''; }, 4500);
    try { if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(t); u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); } } catch (e) { /* speech output is optional */ }
  };
  const TABS = { canvas: 'canvas', board: 'canvas', whiteboard: 'canvas', code: 'code', decide: 'decide', decisions: 'decide', polls: 'decide', poll: 'decide', break: 'break', 'break room': 'break', game: 'break' };
  const clean = (s) => s.toLowerCase().replace(/[.,!?]+$/g, '').trim();
  async function run(raw) {
    const t = clean(raw), R = window.QRoom;
    let m;
    if ((m = t.match(/^(?:open|go to|show|switch to)\s+(?:the\s+)?(.+)$/)) && TABS[m[1]]) {
      const b = document.querySelector('.mtabs button[data-tab="' + TABS[m[1]] + '"]'); if (b) { b.click(); return speak('Opening ' + m[1]); }
    }
    if ((m = raw.match(/^(?:add|new|create)\s+(?:a\s+)?note[\s:,]+(.+)$/i))) {
      if (!R) return speak('The board is not ready yet');
      document.querySelector('.mtabs button[data-tab="canvas"]').click();
      const it = await R.addNote(m[1].trim()); return speak(it ? 'Note added' : 'Could not add the note');
    }
    if ((m = raw.match(/^(?:new|create|start|ask)\s+(?:a\s+)?poll[\s:,]+(.+?)\s+(?:options?|choices?)[\s:,]+(.+)$/i)) || (m = raw.match(/^(?:new|create|start|ask)\s+(?:a\s+)?poll[\s:,]+(.+?)[:,]\s*(.+)$/i))) {
      if (!R) return speak('The room is not ready yet');
      const opts = m[2].split(/,|\band\b|\bor\b/i).map((x) => x.trim()).filter(Boolean).slice(0, 8).map((x) => x.slice(0, 60));
      if (opts.length < 2) return speak('A poll needs at least two options');
      const { error } = await window.sb.from('polls').insert({ room_id: R.room.id, question: m[1].trim().slice(0, 140), options: opts });
      if (error) return speak(error.message); document.querySelector('.mtabs button[data-tab="decide"]').click(); return speak('Poll created with ' + opts.length + ' options');
    }
    if (/^(?:copy|share)\s+(?:the\s+)?invite/.test(t)) { document.getElementById('code').click(); return speak('Invite link copied'); }
    if (/^help|what can i say/.test(t)) return speak('Say open decide, add note, new poll with options, or copy invite');
    speak('I heard ' + raw.slice(0, 60) + '. Say help for commands.');
  }
  function start() {
    rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    rec.onresult = (e) => { const r = e.results[e.results.length - 1]; say.textContent = r[0].transcript; if (r.isFinal) run(r[0].transcript.trim()); };
    rec.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { stop(); speak('Microphone access was blocked'); } };
    rec.onend = () => { if (on) { try { rec.start(); } catch (e) { /* already started */ } } };
    on = true; btn.setAttribute('aria-pressed', 'true'); btn.textContent = 'Listening'; try { rec.start(); } catch (e) { /* already started */ }
  }
  function stop() { on = false; btn.setAttribute('aria-pressed', 'false'); btn.textContent = 'Mic'; try { rec && rec.stop(); } catch (e) { /* not running */ } }
  btn.onclick = () => (on ? stop() : start());
  document.addEventListener('keydown', (e) => { if (e.key === 'm' && e.altKey) btn.click(); });
})();
