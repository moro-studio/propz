/* 마을 옮겨 다니기 (크리스마스 ↔ 새해). 두 마을이 같이 쓰는 파일
   1. 언제 어느 마을이 열리는지  2. 옮겨 갈 때 가져가는 짐  3. 이동 화면
   누가 언제 바꾸는지(10초 알림, 취소, 1분 쿨타임)는 각 마을의 game.js가 정한다 */
window.Travel = (() => {
  'use strict';
  /* ---------- 1. 여는 날. 한국 시간 ---------- */
  const DAYS = {
    christmas: { name: '크리스마스 마을', short: '크리스마스', until: '2027-02-01T00:00:00+09:00' },     // 1월 31일까지
    newyear:   { name: '새해 마을', short: '새해', from: '2026-12-28T00:00:00+09:00' },
  };
  const TIPS = {
    christmas: ['무궁화꽃은 "멈춰!"에 가만히 있어야 해요', '눈싸움은 하트 10개를 지키면 이겨요', '얼음땡에서 F를 누르면 얼음이 돼요', '1~4를 누르면 이모지가 나와요'],
    newyear:   ['Space를 누르면 큰절을 해요', '세뱃돈은 앞에 있는 친구한테 절하면 받아요', 'F를 누르면 간식을 던져요', '둘이 동시에 절하면 무효예요'],
  };
  // 3D 소품에 적힌 글씨(효자손, 압류 딱지)가 그려지기 전에 글꼴을 받아 둔다
  for (const w of [700, 800]) document.fonts?.load(`${w} 20px NanumSquareRound`, '압류').catch(() => {});
  const HERE = document.documentElement.dataset.village, OTHER = HERE === 'christmas' ? 'newyear' : 'christmas';
  // 내 컴퓨터에서 연 것. 여는 날과 상관없이 둘 다 볼 수 있고, 채널도 '연습'으로 따로 써서 진짜 마을과 섞이지 않는다
  const local = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  /* 테스트 서버: 여는 날 전에도 두 마을을 다 열어 주는 방 하나. 입장 화면 맨 아래에서 비밀번호를 쓰면 들어간다
     방 코드는 비밀번호로 만들고, 여기에는 코드를 확인하는 숫자(mark)만 둔다. 비밀번호를 바꾸려면 콘솔에서 await Travel.testMark('새 비밀번호') 를 쳐서 나온 숫자로 바꾼다
     4자리라 마음먹으면 뚫을 수 있다. 들켜도 되는 것만 올린다 */
  const TEST = { mark: 1472514835, name: '테스트 서버' }, inRoom = (new URLSearchParams(location.search).get('room') || '').replace(/^local/, '');
  const markOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; }, testing = markOf(inRoom) === TEST.mark;
  const codeOf = async pw => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('christmas-village-test:' + pw))), b => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
  const isOpen = v => { const d = DAYS[v], now = Date.now(); return local || testing || !(d.from && now < Date.parse(d.from)) && !(d.until && now >= Date.parse(d.until)); };
  const path = v => new URL((HERE === 'newyear' ? '../' : './') + (v === 'newyear' ? 'newyear/' : '') + (location.protocol === 'file:' ? 'index.html' : ''), location.href);

  /* ---------- 2. 짐. 이 탭에만 잠깐 두고, 도착하면 바로 지운다 ---------- */
  const KEY = 'village-travel', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function unpack() {
    let text = null; try { text = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch { /* 저장소가 막힌 곳 */ }
    if (!text && location.hash.startsWith('#go=')) { try { text = decodeURIComponent(location.hash.slice(4)); } catch { /* 깨진 주소 */ } }
    if (location.hash.startsWith('#go=')) history.replaceState(null, '', location.pathname + location.search);
    try { const b = JSON.parse(text); return b && b.to === HERE && Date.now() - b.at < 60000 && typeof b.name === 'string' && b.name ? b : null; } catch { return null; }
  }
  const arrival = unpack();
  // 주소 뒤에 붙어 온 말. start: 회의실에서 고른 마을 (빈 공개 채널에 들어가면 그 마을에서 시작한다)
  const mark = location.hash, wish = /start=(\w+)/.exec(mark)?.[1] ?? '', cameBy = mark.includes('from-meeting');
  let spot = null, wearing = () => null; const spotOf = () => { const n = /(\d)번 마을$/.exec(spot?.room ?? '')?.[1], q = new URLSearchParams(location.search), code = spot ? spot.room : q.get('room'); return spot && !spot.secret && n ? '?ch=' + n : code ? '?' + new URLSearchParams({ room: code, name: spot?.name || q.get('name') || code }) : ''; };
  if (wish) history.replaceState(null, '', location.pathname + location.search + (cameBy ? '#from-meeting' : ''));
  // 마을에서 입장 화면으로 돌아오며 남긴 말 { say 알림, name 닉네임 }
  const NOTE = 'village-note'; let note = null; if (!arrival) try { note = JSON.parse(sessionStorage.getItem(NOTE)); sessionStorage.removeItem(NOTE); } catch { /* 저장소가 막힌 곳 */ }

  let canGo = false;
  // 문을 연 날이 지났어도 파일이 아직 안 올라갔으면 못 간다 (빈 페이지로 가지 않게)
  async function check() {
    if (!isOpen(OTHER)) { canGo = false; return false; }
    if (canGo || location.protocol === 'file:') { fetchArt(OTHER); return canGo = true; }
    try { canGo = (await fetch(path(OTHER), { method: 'HEAD', cache: 'no-store' })).ok; if (canGo) fetchArt(OTHER); } catch { canGo = false; }
    return canGo;
  }
  /* 입장 화면은 새해 마을 것 하나만 쓰고, 빈 채널도 새해 마을로 시작한다. 마을은 채널 안에서 바꾼다
     크리스마스 마을 주소로 바로 오면 입장 화면으로 보낸다 (혼자 시험하는 ?solo 는 그대로). 크리스마스 마을이 문을 닫은 뒤에도 같다 */
  const oneDoor = HERE === 'christmas' && isOpen('newyear') && !new URLSearchParams(location.search).get('solo');
  const shut = !isOpen(HERE) && HERE === 'newyear';
  if (shut) location.replace(path(OTHER));
  else if (oneDoor && !arrival) { try { if (note) sessionStorage.setItem(NOTE, JSON.stringify(note)); } catch { /* 저장소가 막힌 곳 */ } document.documentElement.style.visibility = 'hidden'; const u = path(OTHER); u.search = location.search; u.hash = [wish && 'start=' + wish, cameBy && 'from-meeting'].filter(Boolean).join('&'); location.replace(u); }
  const ready = Promise.resolve().then(check);
  setInterval(check, 60000);

  /* ---------- 3. 이동 화면 ---------- */
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  // 배경 그림은 게임의 3D 모델을 그대로 찍은 것 (travel 폴더). travel.css가 깔고, 여기서는 떠나기 전에 미리 받아 둔다
  const ART = new URL('travel/', document.currentScript.src).href, kept = [];
  const fetchArt = v => { if (!kept.length) kept.push(...['near', 'far', 'sky'].map(n => { const i = new Image(); i.src = `${ART}${v}-${n}.webp`; return i; })); };

  let cover = null, word = null, late = 0;
  // same: { tip, since } 떠난 페이지에서 보던 이동 화면. 새 페이지에서도 같은 글과 같은 자리에서 이어진다
  let seen = null; function curtain(to, still, same) {
    const tips = TIPS[to], since = same?.since ?? Date.now(), late = Math.min(60, Math.max(0, (Date.now() - since) / 1000)) || 0; seen = { tip: (same?.tip ?? Math.random() * tips.length | 0) % tips.length || 0, since };
    cover?.remove(); cover = el('div', 'travel' + (still ? '' : ' is-coming')); cover.dataset.to = to; cover.style.setProperty('--late', `${-late}s`); cover.setAttribute('role', 'status');
    const sky = el('div', 'travel__sky'), text = el('div', 'travel__text'), hills = el('div', 'travel__hills'), road = el('div', 'travel__road');
    sky.innerHTML = '<i class="travel__moon"></i>' + Array.from({ length: 26 }, (_, i) => `<i class="travel__snow" style="left:${(i * 37.7) % 100}%;--d:${6 + i % 5 * 1.3}s;--w:${-(i * 1.7 % 9) - late}s;--s:${4 + i % 4 * 2}px"></i>`).join('');
    word = el('p', 'travel__word');
    text.append(el('h2', 'travel__title', `${DAYS[to].name}로 가는 중`), word, el('p', 'travel__tip', tips[seen.tip])); cover.append(sky, hills, road, text); document.body.prepend(cover);
  }
  const say = s => { if (word) word.textContent = s; };
  // 도착했다. 이동 화면을 걷는다
  // 마을을 처음 그릴 때는 잠깐 버벅이니, 화면이 매끄럽게 이어지는 것을 보고 나서 걷는다 (길어도 2.5초)
  function done() {
    clearTimeout(late); const c = cover; if (!c || c.dataset.done) return; c.dataset.done = '1'; let n = 0, last = performance.now(), over = false; const from = last;
    const open = () => { if (over) return; over = true; cover = word = null; document.documentElement.classList.remove('is-traveling', 'is-arriving'); c.classList.remove('is-coming'); c.classList.add('is-gone'); setTimeout(() => c.remove(), calm ? 250 : 900); };
    const look = now => { if (over) return; n = now - last < 60 ? n + 1 : 0; last = now; if (n >= 8 && now - from > 350 || now - from > 2500) open(); else requestAnimationFrame(look); }; requestAnimationFrame(look); setTimeout(open, 3000);
  }
  let going = false;
  // bag: { room, name, items, cast, sound, moved, hop }, before: 떠나기 전에 할 일 (연결 끊기)
  async function go(bag, before) {
    if (going) return; stay(); going = true; document.querySelectorAll('dialog[open]').forEach(d => d.close());
    curtain(OTHER, false); say('짐 싸는 중…'); document.documentElement.classList.add('is-traveling');
    await new Promise(r => setTimeout(r, 900)); try { await before?.(); } catch { /* 이미 끊김 */ }
    const text = JSON.stringify({ ...bag, ...seen, to: OTHER, at: Date.now() }), url = path(OTHER); url.search = location.search;
    try { sessionStorage.setItem(KEY, text); } catch { /* 저장소가 막힌 곳 */ }
    if (location.protocol === 'file:') url.hash = 'go=' + encodeURIComponent(text);
    location.replace(url);
  }
  // 크리스마스 마을에서 나가면 하나뿐인 입장 화면으로 간다. 이 페이지의 입장 화면을 써야 하면 false
  function home(name, say, left) {
    if (!oneDoor) return false; if (going) return true; going = true;
    try { sessionStorage.setItem(NOTE, JSON.stringify({ name, say })); } catch { /* 저장소가 막힌 곳 */ }
    document.documentElement.style.visibility = 'hidden'; const u = path(OTHER); u.search = location.search;
    Promise.race([left, new Promise(ok => setTimeout(ok, 600))]).catch(() => {}).then(() => location.replace(u)); return true;
  }
  addEventListener('pageshow', e => { if (e.persisted && going) location.reload(); });
  let shown = Promise.resolve();       // 이동 화면이 다 그려졌는지. scene.js는 이걸 기다렸다가 마을을 짓기 시작한다
  if (arrival && !shut) {
    // 앞 페이지의 이동 화면과 겹쳐 넘어가는 것은 브라우저가 한다 (travel.css의 @view-transition)
    document.documentElement.classList.add('is-traveling', 'is-arriving'); curtain(HERE, true, arrival); say('마을 짓는 중…'); fetchArt(HERE);
    shown = Promise.race([Promise.allSettled([...kept.map(i => i.decode()), document.fonts?.load('40px SungkokSemiSerif', '마을')]), new Promise(ok => setTimeout(ok, 350))]).then(() => new Promise(ok => setTimeout(ok, 520)));      // 겹쳐 넘어가는 동안은 무거운 일을 미룬다
    late = setTimeout(() => { if (!cover) return; say('생각보다 오래 걸려요'); const b = el('button', 'button button--secondary', '입장 화면으로'); b.type = 'button'; b.addEventListener('click', () => location.replace(location.pathname + location.search)); cover.querySelector('.travel__text').append(b); }, 40000);
  }
  /* ---------- 모임방 가기. 모임방 = 회의실 (meeting 폴더) ----------
     마을: '게임 고르기' 위에 늘 있다 (놀이 중에는 게임 고르기와 함께 숨는다). 입장 화면: 모임방에서 놀러 왔을 때만 위 가운데에 뜬다
     마을 채널마다 모임방이 하나씩 있다. 같은 채널에서 간 사람끼리 모인다. 어느 채널인지는 game.js가 at()으로 알려준다. 닉네임과 입은 옷은 이 탭에 남긴다 */
  const FROM = 'propz-from-meeting', room = new URL('../meeting/', ART).href; let visiting = cameBy;
  try { if (visiting) sessionStorage.setItem(FROM, '1'); visiting ||= sessionStorage.getItem(FROM) === '1'; } catch { /* 저장소가 막힌 곳 */ }
  // 마지막으로 입고 있던 옷. 입장 화면에서 모임방으로 갈 때도 그 옷으로 간다
  const LAST = 'propz-last';
  function lastWorn() { try { const w = wearing(); if (w) sessionStorage.setItem(LAST, JSON.stringify(w)); return w ?? JSON.parse(sessionStorage.getItem(LAST)); } catch { return wearing(); } }
  setInterval(lastWorn, 2000);
  /* 이 채널에 머문 표시. 이 탭에만 두고, 채널에 있는 동안 계속 새로 적는다. 입장 화면으로 나오면 지운다
     모임방 보드는 서버가 아니라 각자 브라우저에 남는다. 보드에 적힌 번호가 이 번호와 다르면, 채널을 떠났다 온 것이니 meeting.js가 예전 보드를 버린다 */
  const STAY = 'propz-stay'; let stayId = '', stayAt = '';
  function stay() {
    if (going || cover) return; const key = wearing() ? String(spot?.room ?? '').replace(/^local/, '') : '';
    try {
      if (!key) { sessionStorage.removeItem(STAY); stayId = ''; return; }
      if (!stayId || stayAt !== key) { const m = JSON.parse(sessionStorage.getItem(STAY)); stayId = m?.key === key && Date.now() - m.at < 180000 ? m.id : Array.from(crypto.getRandomValues(new Uint8Array(10)), v => (v % 36).toString(36)).join(''); stayAt = key; }
      sessionStorage.setItem(STAY, JSON.stringify({ key, id: stayId, at: Date.now() }));
    } catch { /* 저장소가 막힌 곳 */ }
  }
  stay(); setInterval(stay, 2000); addEventListener('pagehide', stay);
  // 같은 채널의 모임방에 있는 사람 수(n)를 받는다. 수가 바뀌었으면 true (왼쪽 위 인원에 더해서 보여준다)
  // 마을에 있는 친구(near)보다 모임방에 있는 사람이 많으면 채팅창 위 가운데에 알림을 띄운다. ×로 닫으면 모임방이 빌 때까지 다시 안 뜬다
  let call = null, closed = false, meetN = 0;
  function meeting(n, near = 0, free = false) {
    const moved = n !== meetN; meetN = n; if (!n) closed = false; const on = free && n > near && !closed && document.getElementById('moving').hidden && !cover;
    if (!call) { if (!on) return moved; call = el('div', 'moving moving--meet'); const s = el('span'), x = el('button', 'moving__close', '×'), b = el('button', 'button button--primary', '이동하기'); call.hidden = true; s.setAttribute('role', 'status'); b.type = x.type = 'button'; x.setAttribute('aria-label', '닫기'); b.addEventListener('click', () => leave()); x.addEventListener('click', () => { closed = true; call.hidden = true; }); call.append(s, b, x); document.querySelector('.chat').append(call); }
    if (call.hidden === on) { call.hidden = !on; call.firstChild.textContent = on ? '다들 모임방에 모여있어요' : ''; } return moved;
  }
  let leave = () => {};
  document.addEventListener('DOMContentLoaded', () => {
    const again = document.getElementById('again'), nick = document.getElementById('nick');
    const off = () => {
      if (going || again?.disabled) return; stay(); going = true; const w = lastWorn();
      try { sessionStorage.setItem('propz-village', HERE); sessionStorage.removeItem(FROM); if (w) sessionStorage.setItem('propz-wear', JSON.stringify(w)); if (nick?.value.trim()) sessionStorage.setItem(NOTE, JSON.stringify({ name: nick.value.trim() })); } catch { /* 저장소가 막힌 곳 */ }
      location.href = room + (location.protocol === 'file:' ? 'index.html' : '') + spotOf() + (location.protocol === 'file:' && w ? '#wear=' + encodeURIComponent(JSON.stringify(w)) : '');
    };
    leave = off;
    // 왼쪽 위 인원 표시 옆의 '→ 모임방' 단추
    if (again) { const b = el('button'); b.id = 'meet'; b.type = 'button'; b.title = '모임방으로'; b.setAttribute('aria-label', '모임방으로'); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>'; b.append(el('span', '', '모임방')); b.addEventListener('click', off); document.querySelector('.topbar').append(b); }
  });
  /* ---------- 4. 테스트 서버 문. 두 마을의 입장 화면 맨 아래 ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const ask = new URLSearchParams(location.search), credit = document.querySelector('#entry .credit'), nick = document.getElementById('nick'); if (!credit || !nick || ask.get('room') || ask.get('solo')) return;
    const door = el('form', 'test-door'), open = el('button', 'test-door__open', TEST.name), pin = el('input', 'channel__input channel__pin'), enter = el('button', 'channel__copy', '입장'), note = el('p', 'test-door__note');
    open.type = 'button'; open.setAttribute('aria-expanded', 'false'); enter.type = 'submit'; note.setAttribute('role', 'status'); pin.type = 'text'; pin.inputMode = 'numeric'; pin.maxLength = 4; pin.autocomplete = 'off'; pin.placeholder = '비밀번호 숫자 4자리'; pin.setAttribute('aria-label', '테스트 서버 비밀번호 숫자 4자리');
    const warn = s => { note.textContent = s; note.scrollIntoView({ block: 'nearest' }); };
    const show = on => { pin.hidden = enter.hidden = !on; open.setAttribute('aria-expanded', on); note.textContent = ''; pin.value = ''; if (on) pin.focus({ preventScroll: true }); door.scrollIntoView({ block: 'nearest' }); };
    open.addEventListener('click', () => show(pin.hidden)); pin.addEventListener('input', () => { pin.value = pin.value.replace(/[^0-9]/g, ''); note.textContent = ''; }); pin.addEventListener('keydown', e => { if (e.key === 'Escape') { show(false); open.focus(); } });
    door.addEventListener('submit', async e => {
      e.preventDefault(); const name = nick.value.trim(); if (pin.value.length !== 4) { warn('숫자 4자리를 써주세요'); pin.focus(); return; }
      const code = await codeOf(pin.value); if (markOf(code) !== TEST.mark) { warn('비밀번호가 달라요'); pin.value = ''; pin.focus(); return; }
      if (!name) { warn('닉네임부터 써주세요'); nick.focus(); return; }
      if (going) return; enter.disabled = true; const live = location.protocol === 'file:' || await fetch(path('newyear'), { method: 'HEAD', cache: 'no-store' }).then(r => r.ok, () => false); enter.disabled = false;
      if (!live) { warn('새해 마을 파일이 아직 안 올라왔어요. 조금 뒤에 다시 눌러주세요'); return; }
      if (going) return; going = true; enter.disabled = true; const url = path('newyear'), text = JSON.stringify({ to: 'newyear', at: Date.now(), room: '', name, items: [], cast: [{ n: name }], sound: document.getElementById('sound-entry')?.getAttribute('aria-pressed') === 'true', hop: 0 });
      url.search = ''; url.searchParams.set('room', (local ? 'local' : '') + code); url.searchParams.set('name', TEST.name);       // 내 컴퓨터에서 열면 진짜 테스트 서버와 섞이지 않는다
      try { sessionStorage.setItem(KEY, text); } catch { /* 저장소가 막힌 곳 */ } if (location.protocol === 'file:') url.hash = 'go=' + encodeURIComponent(text);
      location.href = url.href;
    });
    door.append(open, pin, enter, note); credit.before(door); show(false); if (document.activeElement === pin) pin.blur();
  });
  return { testing, testMark: async pw => markOf(await codeOf(pw)), opens: DAYS.newyear.from.slice(0, 10), HERE, OTHER, name: DAYS[OTHER].name, short: v => DAYS[v]?.short ?? '', known: v => Object.hasOwn(DAYS, v), local, tag: local ? '연습 ' : '', at: v => { spot = v; }, wear: f => { wearing = f; }, meeting, get there() { return meetN; }, arrival, wish, note, home, shown, get covered() { return !!cover; }, ready, go, say, done, get canGo() { return canGo; } };
})();
