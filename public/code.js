window.initCode = ({ sb, ch, room, user, prof, toast, peerColor }) => {
  const $ = (id) => document.getElementById(id);
  const view = $('codeView'), dview = $('decideView'), bview = $('breakView'), ta = $('src'), gut = $('gut'), carets = $('carets'), tabs = document.querySelectorAll('.mtabs button');
  const MAX = 60000;
  let text = '', lastEdit = 0, saveT = 0, syncT = 0, loaded = false;
  const others = new Map();
  const CH = 8.4, LH = 22;

  tabs.forEach((b) => { b.onclick = () => show(b.dataset.tab); });
  function show(name) {
    if (!name) return;
    tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    $('wrap').hidden = name !== 'canvas';
    view.hidden = name !== 'code'; dview.hidden = name !== 'decide'; bview.hidden = name !== 'break'; window.gameShow(name === 'break');
    if (name === 'canvas') dispatchEvent(new Event('resize'));
    if (name === 'code') { measure(); ta.focus(); paint(); }
  }
  function measure() {
    const s = document.createElement('span'); s.textContent = 'M'.repeat(50); s.className = 'probe'; view.append(s);
    const w = s.getBoundingClientRect().width / 50; s.remove(); if (w) ta.dataset.cw = w;
  }
  const cw = () => parseFloat(ta.dataset.cw) || CH;

  function gutter() {
    const n = text.split('\n').length; let s = '';
    for (let i = 1; i <= n; i++) s += i + '\n';
    gut.textContent = s;
  }
  function lc(off) { const before = text.slice(0, off); const ln = before.split('\n'); return { l: ln.length - 1, c: ln[ln.length - 1].length }; }
  function paint() {
    gut.scrollTop = ta.scrollTop;
    carets.replaceChildren();
    for (const [u, o] of others) {
      if (o.s == null) continue;
      const p = lc(Math.min(o.e, text.length));
      const el = document.createElement('div'); el.className = 'rc';
      el.style.left = 14 + p.c * cw() - ta.scrollLeft + 'px';
      el.style.top = 12 + p.l * LH - ta.scrollTop + 'px';
      el.style.background = o.color;
      const tag = document.createElement('span'); tag.textContent = o.name; el.append(tag);
      carets.append(el);
    }
  }
  function setText(t) {
    const a = ta.selectionStart, b = ta.selectionEnd;
    text = t; ta.value = t; ta.setSelectionRange(Math.min(a, t.length), Math.min(b, t.length)); gutter(); paint();
  }
  function applyOp(op) {
    const a = ta.selectionStart, b = ta.selectionEnd, p = Math.min(op.p, text.length), d = Math.min(op.d, text.length - p);
    text = text.slice(0, p) + op.t + text.slice(p + d);
    const shift = (x) => (x >= p + d ? x + op.t.length - d : x > p ? p + op.t.length : x);
    ta.value = text; ta.setSelectionRange(shift(a), shift(b)); gutter(); paint();
  }
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      const { error } = await sb.from('code_docs').upsert({ room_id: room.id, content: text, updated_by: user.id });
      if (error) toast(error.message);
    }, 900);
  }
  function sendSel() { ch.send({ type: 'broadcast', event: 'ccur', payload: { u: user.id, s: ta.selectionStart, e: ta.selectionEnd } }); }

  ta.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Tab') {
      e.preventDefault(); const a = ta.selectionStart;
      ta.setRangeText('  ', a, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input'));
    }
  });
  ta.addEventListener('input', () => {
    const next = ta.value;
    if (next.length > MAX) { ta.value = text; toast('Document is at its size limit'); return; }
    let i = 0; const m = Math.min(text.length, next.length);
    while (i < m && text[i] === next[i]) i++;
    let j = 0; while (j < m - i && text[text.length - 1 - j] === next[next.length - 1 - j]) j++;
    const op = { p: i, d: text.length - i - j, t: next.slice(i, next.length - j) };
    text = next; lastEdit = performance.now(); gutter(); paint(); save();
    ch.send({ type: 'broadcast', event: 'cop', payload: { u: user.id, ...op } });
    sendSel();
    clearTimeout(syncT);
    syncT = setTimeout(() => ch.send({ type: 'broadcast', event: 'cfull', payload: { u: user.id, t: text } }), 1200);
  });
  ['keyup', 'click', 'select'].forEach((ev) => ta.addEventListener(ev, sendSel));
  ta.addEventListener('scroll', paint);

  ch.on('broadcast', { event: 'cop' }, ({ payload: p }) => {
    if (!loaded || typeof p.p !== 'number' || typeof p.d !== 'number' || typeof p.t !== 'string') return;
    applyOp(p);
    const o = others.get(p.u) || {}; o.s = o.e = p.p + p.t.length; others.set(p.u, o); paint();
  });
  ch.on('broadcast', { event: 'cfull' }, ({ payload: p }) => {
    if (typeof p.t !== 'string' || p.t.length > MAX || p.t === text || performance.now() - lastEdit < 1500) return;
    setText(p.t);
  });
  ch.on('broadcast', { event: 'ccur' }, ({ payload: p }) => {
    const o = others.get(p.u) || {}; o.s = p.s; o.e = p.e;
    const pc = peerColor(p.u); o.name = pc.name; o.color = pc.color; others.set(p.u, o); paint();
  });

  (async () => {
    const { data, error } = await sb.from('code_docs').select('content').eq('room_id', room.id).maybeSingle();
    if (error) toast(error.message);
    text = data ? data.content : '// Shared by everyone in this room.\n// Type here and the others see it as you type.\n';
    ta.value = text; loaded = true; gutter();
    if (!data) save();
  })();
  addEventListener('resize', () => { measure(); paint(); });
};
