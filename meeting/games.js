/* 프롭즈 모임방 · 실내 게임: 주사위와 테트리스, 번호표
   오른쪽 아래 game 단추를 누르면 부채꼴로 펼쳐진다. 두 게임 모두 지금 보고 있는 페이지에서 한다. 다른 페이지에 있는 사람은 하던 일을 계속할 수 있다
     주사위    방장이 숫자를 한 번만 정해서 모두에게 보낸다. 각자 보고 있는 화면 가운데에 떨어지고 보드 내용은 그대로 보인다
     번호표    누가 누르면 같은 페이지에 있는 모두의 머리 위에 빈 번호표가 생긴다. 숫자는 각자 적고, 떼는 것도 각자 한다. 숫자는 위치 소식(meeting.js의 spotNow)에 얹어 보낸다
     던지기    구경하는 사람이 쓰레기나 토마토를 던진다. 방장이 순서를 정해 알리고, 판에 채우는 일은 하는 사람 쪽에서만 한다
     테트리스  시작한 사람의 브라우저에서만 계산하고, 바뀐 판을 방장을 거쳐 모두에게 보낸다. 나머지는 받은 그림만 그린다
   보드에 쓴 것은 화면에서 숨기기만 한다. data는 건드리지 않는다
     주고받는 것  ask 해도 되는지 묻기 · dice 숫자 · toss 던지기 · tetgo 시작 · tet 지금 판 · tetend 끝 (모두 t: 'game' 안의 k)          */
window.makeGames = kit => {
'use strict';
const { THREE, C, BOARD, UNIT, VIEW, TILT, $, view, size, world, room, board, people, calm, me, NET, make } = kit;
const { min, max, abs, sin, cos, PI, floor, random, hypot } = Math;
const pageNow = () => kit.data().page.id, state = () => kit.state(), boss = () => state() !== 'guest';      // 혼자 있을 때는 내가 정한다
const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, SAFE = /^[a-z0-9]{1,24}$/;

/* ---------- 단추 ---------- */
const play = $('play'), fan = $('play-fan'), knob = $('play-open');
function openFan(on) { fan.hidden = !on; play.classList.toggle('is-open', on); knob.setAttribute('aria-expanded', on); }
knob.addEventListener('click', e => { openFan(fan.hidden); if (e.detail) knob.blur(); });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.play')) openFan(false); });
play.addEventListener('keydown', e => { if (e.key === 'Escape' && !fan.hidden) { e.stopPropagation(); openFan(false); knob.focus(); } });
$('play-dice').addEventListener('click', () => { openFan(false); document.activeElement?.blur(); ask('dice'); });
$('play-tag').addEventListener('click', () => { openFan(false); document.activeElement?.blur(); ask('tag'); });
$('play-tetris').addEventListener('click', () => { openFan(false); document.activeElement?.blur(); ask('tetris'); });
function ask(what) {
  if (state() === 'wait') { kit.toast('연결하고 있어요. 조금만 기다려 주세요'); return; }
  if (what !== 'tag' && tet && (what === 'tetris' || tet.g === pageNow())) { kit.toast(`${nameOf(tet.id)} 님이 테트리스 하는 중이에요`); return; }
  if (what === 'dice' && roll && !roll.done) { kit.toast('주사위가 아직 굴러가고 있어요'); return; }
  const m = { t: 'game', k: 'ask', w: what, g: pageNow() }; if (boss()) allow(NET, m); else kit.toHost(m);
}
const nameOf = id => people.find(a => a.id === id)?.name ?? '친구';
// 방장만: 겹치지 않으면 허락하고 모두에게 알린다
const rolled = new Map();                               // 페이지 → 마지막으로 던진 때
function allow(id, m) {
  if (!kit.hasPage(m.g)) return;
  if (tet && !kit.hasPage(tet.g)) finish('page');
  if (m.w === 'dice') { if (tet?.g === m.g || Date.now() - (rolled.get(m.g) ?? 0) < ROLL + 200) return; rolled.set(m.g, Date.now()); tell({ k: 'dice', id, g: m.g, v: [1 + floor(random() * 6), 1 + floor(random() * 6)], r: floor(random() * 1e6) }); }
  else if (m.w === 'tag') tell({ k: 'tag', id, g: m.g });
  else if (m.w === 'tetris' && !tet) tell({ k: 'tetgo', id, g: m.g, r: kit.uid() });
}
const tell = m => { kit.all({ t: 'game', ...m }); take(m); };          // 방장이 모두에게, 나에게도

/* ---------- 받은 것 ---------- */
function fromGuest(id, m) {
  if (m.k === 'ask' && SAFE.test(m.g)) allow(id, m);
  else if (m.k === 'toss') allowToss(id, m);
  else if (m.k === 'tet') { const s = safe({ ...m, id }); if (!s) return; if (over.has(s.r) || tet && tet.r !== s.r) { kit.send(id, { t: 'game', k: 'tetend', id, r: s.r, c: s.c, why: 'busy' }); return; } kit.all({ t: 'game', ...m, id }, id); take({ ...s, k: 'tet' }); }
  else if (m.k === 'tetend' && tet?.id === id && tet.r === m.r) tell({ k: 'tetend', id, r: m.r, c: whole(m.c, 0, 1e8) ? m.c : 0, why: String(m.why).slice(0, 8) });
}
function fromHost(m) {
  if (m.k === 'dice') { if (SAFE.test(m.g) && Array.isArray(m.v) && m.v.length === 2 && m.v.every(v => whole(v, 1, 6)) && whole(m.r, 0, 1e6)) take(m); }
  else if (m.k === 'tag') { if (SAFE.test(m.g) && typeof m.id === 'string') take(m); }
  else if (m.k === 'toss') { if (tet && m.r === tet.r && typeof m.id === 'string' && WHAT.includes(m.w) && whole(m.c, 0, 199) && whole(m.v, 0, 3)) take(m); }
  else if (m.k === 'tet') { const s = safe(m); if (s && s.id !== NET) take({ ...s, k: 'tet' }); }
  else if ((m.k === 'tetgo' || m.k === 'tetend') && typeof m.id === 'string' && SAFE.test(m.r)) take({ ...m, g: SAFE.test(m.g) ? m.g : '', c: whole(m.c, 0, 1e8) ? m.c : 0 });
}
// 다른 사람이 보낸 판은 모양을 확인하고 쓴다
function safe(m) {
  if (typeof m.id !== 'string' || !SAFE.test(m.r) || !SAFE.test(m.g) || typeof m.s !== 'string' || !/^[0-9ab]{200}$/.test(m.s) || !whole(m.c, 0, 1e8) || !whole(m.l, 0, 1e5) || !whole(m.n, 1, 7)) return null;
  const p = Array.isArray(m.p) && whole(m.p[0], 1, 7) && whole(m.p[1], 0, 3) && whole(m.p[2], -4, 12) && whole(m.p[3], -4, 22) ? m.p.slice(0, 4) : null;
  return { id: m.id, r: m.r, g: m.g, s: m.s, p, n: m.n, c: m.c, l: m.l, z: m.z ? 1 : 0 };
}
function take(m) {
  if (m.k === 'dice') { if (m.g === pageNow()) throwDice(m); kit.news(`${nameOf(m.id)} 님 주사위 ${m.v[0]} + ${m.v[1]} = ${m.v[0] + m.v[1]}`, m.g === pageNow() ? ROLL : -1); return; }
  if (m.k === 'tag') { handOut(m); return; }
  if (m.k === 'toss') { fly(m); return; }
  if (m.k === 'tetgo') { if (tet?.r === m.r || over.has(m.r)) return; begin(m); return; }
  if (m.k === 'tet') { if (over.has(m.r)) return; if (tet && tet.r !== m.r) { if (tet.id === NET) return; clear(); } if (!tet) begin(m); Object.assign(tet, { s: m.s, p: m.p, n: m.n, c: m.c, l: m.l, z: m.z, heard: Date.now() }); paint(); return; }
  if (m.k === 'tetend') { over.add(m.r); if (tet?.r !== m.r) return; const name = nameOf(tet.id), c = max(tet.c, m.c), seen = on; clear(); if (!seen && m.id !== NET) return; const s = m.why === 'busy' ? '다른 친구가 먼저 시작해서 게임이 끝났어요' : m.why === 'rest' ? '오래 쉬고 있어서 테트리스를 끝냈어요' : `${name} 님 테트리스 끝! ${c.toLocaleString('ko-KR')}점`; kit.toast(s); if (m.why !== 'busy') kit.news(`${name} 님 테트리스 ${c.toLocaleString('ko-KR')}점`, 0); }
}

/* ---------- 번호표 ----------
   사람마다 num 하나: '' 없음 · '-' 아직 안 적음 · '1'~'999'. 내 것만 고치고 뗄 수 있다 */
const FLAG = '<svg viewBox="0 0 52 46" preserveAspectRatio="none" aria-hidden="true"><path d="M5 3h42a2.500 2.500 0 0 1 2.500 2.500v23a3 3 0 0 1-1.600 2.700L27.300 42.500a3 3 0 0 1-2.600 0L4.100 31.200a3 3 0 0 1-1.600-2.700v-23A2.500 2.500 0 0 1 5 3Z"/></svg>';
function number(a, n) {
  a.num = n; a.tag.classList.toggle('has-num', !!n); a.tagAt = ''; kit.redraw();
  if (!n) { a.numBox?.remove(); a.numBox = null; return; }
  if (!a.numBox) {
    const box = a.numBox = make('div', 'tag__num'); box.innerHTML = FLAG; a.numText = make(a === me ? 'input' : 'span', 'tag__digits'); box.append(a.numText); a.tag.append(box);
    if (a === me) {
      const i = a.numText, x = make('button', 'tag__off', '×'); Object.assign(i, { type: 'text', inputMode: 'numeric', maxLength: 3, placeholder: '번호', autocomplete: 'off', enterKeyHint: 'done' }); i.setAttribute('aria-label', '내 번호'); x.type = 'button'; x.setAttribute('aria-label', '번호표 떼기'); box.append(x);
      for (const t of ['pointerdown', 'pointerup']) box.addEventListener(t, e => e.stopPropagation());      // 보드를 누른 것으로 치지 않게
      i.addEventListener('input', () => { const v = i.value.replace(/[^0-9]/g, '').slice(0, 3); if (v !== i.value) i.value = v; me.num = v || '-'; kit.kick(); });
      i.addEventListener('keydown', e => { e.stopPropagation(); if ((e.key === 'Enter' || e.key === 'Escape') && !e.isComposing) i.blur(); });
      x.addEventListener('click', () => { i.blur(); number(me, ''); });
    }
  }
  const s = n === '-' ? '' : n; if (a !== me) a.numText.textContent = s || '?'; else if (a.numText.value !== s) a.numText.value = s;
}
document.addEventListener('pointerdown', e => { if (me.numBox && document.activeElement === me.numText && !me.numBox.contains(e.target)) me.numText.blur(); }, true);
function handOut(m) {
  if (m.g !== pageNow()) return; if (!me.num) number(me, '-'); kit.news(`${nameOf(m.id)} 님이 번호표를 나눠줬어요`, 0);
  if (m.id === NET) me.numText.focus({ preventScroll: true }); else if (me.num === '-') kit.toast('머리 위 번호표를 눌러서 숫자를 적어요');
}

/* ---------- 주사위 ----------
   사람이나 가구에 가리지 않게 카메라 쪽으로 당겨서 띄운다. 원근이 없는 카메라라 당겨도 보이는 자리와 크기는 그대로다 */
const ROLL = calm ? 300 : 1500, STAY = 3800, FACES = [[0, 1, 0], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, -1, 0]], CLOSER = new THREE.Vector3(0, sin(TILT), cos(TILT)).multiplyScalar(30);
const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, 1], [-1, 1], [1, -1]], [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]]];
let cubes = null, roll = null; const sum = $('dice-sum'), UP = new THREE.Vector3(0, 1, 0);
function buildDice() {
  const one = () => {
    const g = new THREE.Group(), white = C.clay('#FFFDF8', { roughness: 0.45 }), navy = C.clay('#2B2F5A', { roughness: 0.6 }), pink = C.clay('#C42B60', { roughness: 0.6 }); C.put(g, C.rbox(2, 2, 2, 0.34), white, 0, 0, 0);
    FACES.forEach((f, i) => { const n = new THREE.Vector3(...f), q = new THREE.Quaternion().setFromUnitVectors(UP, n), u = new THREE.Vector3(1, 0, 0).applyQuaternion(q), v = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      for (const [a, b] of PIPS[i + 1]) { const r = i ? 0.2 : 0.32, m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), i ? navy : pink); m.scale.set(1, 0.24, 1); m.quaternion.copy(q); m.position.copy(n).addScaledVector(u, a * 0.5).addScaledVector(v, b * 0.5); g.add(m); } });
    g.traverse(m => { m.castShadow = m.receiveShadow = false; }); return g;
  };
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), r = x.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(43,47,90,.5)'); r.addColorStop(1, 'rgba(43,47,90,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
  const dark = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, toneMapped: false });
  cubes = [0, 1].map(() => { const g = one(), s = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), dark); s.rotation.x = -PI / 2; g.visible = s.visible = false; world.add(g, s); return { g, s }; });
}
function throwDice(m) {
  if (!cubes) buildDice(); const now = performance.now(), rnd = i => { const v = sin(m.r * 0.37 + i * 12.9898) * 43758.5453; return v - floor(v); }, k = min(3.2, max(1, 38 / view.s));
  roll = { v: m.v, t: now, k, x: min(BOARD.w - 4, max(4, view.x)), z: min(BOARD.h - 3, max(4, view.z)), done: false, end: false, to: m.v.map((v, i) => new THREE.Quaternion().setFromAxisAngle(UP, (rnd(i) - 0.5) * 1.1).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...FACES[v - 1]), UP))), axis: [0, 1].map(i => new THREE.Vector3(rnd(i + 4) - 0.5, rnd(i + 6) * 0.4, -1).normalize()), side: rnd(9) > 0.5 ? 1 : -1 };
  sum.hidden = true; for (const c of cubes) c.g.visible = c.s.visible = true; kit.kick();
}
function hideDice() { if (!roll) return; roll = null; sum.hidden = true; for (const c of cubes) c.g.visible = c.s.visible = false; kit.redraw(); }
const spin = new THREE.Quaternion();
function moveDice(now) {         // 움직이는 동안 true
  if (!roll) return false; const d = now - roll.t, t = min(1, d / ROLL), left = (1 - t) ** 2, k = roll.k;
  if (d > ROLL + STAY) { hideDice(); return true; }
  if (!roll.end) cubes.forEach((c, i) => {
    const x = roll.x + ((i ? 1.45 : -1.45) + roll.side * left * 11) * k, z = roll.z + ((i ? 0.25 : -0.2) + left * 3) * k, h = calm ? 0 : abs(cos(t * PI * 2.5)) * 5 * (1 - t) ** 1.6;
    c.g.scale.setScalar(k); c.g.position.set(x, (1 + h) * k, z).add(CLOSER); c.g.quaternion.setFromAxisAngle(roll.axis[i], roll.side * left * (13 + i * 3)).multiply(roll.to[i]);
    c.s.scale.setScalar(k * (1 + h * 0.08)); c.s.position.set(x, 0.02, z + 0.15 * k).addScaledVector(CLOSER, 0.85);
  });
  if (t === 1 && !roll.done) { roll.done = true; sum.textContent = `${roll.v[0]} + ${roll.v[1]} = ${roll.v[0] + roll.v[1]}`; sum.hidden = false; setTimeout(kit.kick, STAY + 50); }
  if (roll.done) { const [x, y] = kit.toScreen(roll.x, roll.z + 1.7 * k); sum.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`; if (!roll.end) { roll.end = true; return true; } return false; } return true;
}

/* ---------- 테트리스: 판 ---------- */
const COLS = 10, ROWS = 20, CELL = 1.85, GRID = { x: BOARD.w / 2 - COLS * CELL / 2, z: 3, w: COLS * CELL, h: ROWS * CELL }, WALL = { x0: GRID.x - 1.3, x1: GRID.x + GRID.w + 1.3, z: 2.3, lane: 1.7 };      // WALL: 판 위로는 못 걸어 들어간다. 위쪽 좁은 길(lane)로만 건너다닌다
const HUE = ['', '#A9D3F5', '#FFC65C', '#E0CDF7', '#8FE3BF', '#FFB3C1', '#4D8FE0', '#F79A5B'];
const SHAPE = ['', [[0, 1], [1, 1], [2, 1], [3, 1]], [[1, 0], [2, 0], [1, 1], [2, 1]], [[1, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]], [[2, 0], [0, 1], [1, 1], [2, 1]]];
const cellsOf = (k, r) => { const n = k === 1 ? 4 : 3; let c = SHAPE[k]; if (k === 2) return c; for (let i = 0; i < r; i++) c = c.map(([x, y]) => [n - 1 - y, x]); return c; };
let tet = null, sim = null, on = false, before = null; const over = new Set();       // tet: 지금 하는 판 (누구 화면에나) · sim: 하는 사람만 · on: 내가 보는 페이지가 게임판인지
const mine = () => tet?.id === NET;
const cv = document.createElement('canvas'), px = 74; cv.width = COLS * px; cv.height = ROWS * px; cv.className = 'board__tetris'; cv.hidden = true; cv.setAttribute('aria-hidden', 'true');
Object.assign(cv.style, { left: GRID.x * UNIT + 'px', top: GRID.z * UNIT + 'px', width: GRID.w * UNIT + 'px', height: GRID.h * UNIT + 'px' }); board.insertBefore(cv, $('items'));
const x2 = cv.getContext('2d'), nextCv = $('tet-next'), hud = $('tet'), pad = $('tet-pad');
function brick(x, k, a, b, s, ghost) {
  x.beginPath(); x.roundRect(a + s * 0.04, b + s * 0.04, s * 0.92, s * 0.92, s * 0.2);
  if (ghost) { x.strokeStyle = HUE[k]; x.globalAlpha = 0.6; x.lineWidth = s * 0.06; x.stroke(); x.globalAlpha = 1; return; }
  x.fillStyle = HUE[k]; x.fill(); x.fillStyle = 'rgba(255,255,255,.42)'; x.beginPath(); x.roundRect(a + s * 0.16, b + s * 0.13, s * 0.68, s * 0.16, s * 0.08); x.fill();
}
function paint() {
  if (!tet || !on) return; const { s, p } = tet; x2.fillStyle = '#2B2F5A'; x2.fillRect(0, 0, cv.width, cv.height);
  x2.fillStyle = '#3D4275'; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { x2.beginPath(); x2.roundRect(x * px + 5, y * px + 5, px - 10, px - 10, 12); x2.globalAlpha = 0.45; x2.fill(); } x2.globalAlpha = 1;
  for (let i = 0; i < 200; i++) if (s[i] !== '0') { const k = parseInt(s[i], 16), a = i % COLS * px, b = floor(i / COLS) * px; if (k < 8) brick(x2, k, a, b, px); else junk(x2, k - 8, a, b, px); }
  if (p) { const c = cellsOf(p[0], p[1]), hit = y => c.some(([a, b]) => { const q = b + y; return q >= ROWS || q >= 0 && s[q * COLS + a + p[2]] !== '0'; }); let y = p[3]; if (!hit(y)) { while (!hit(y + 1)) y++; if (y !== p[3]) for (const [a, b] of c) brick(x2, p[0], (a + p[2]) * px, (b + y) * px, px, true); } for (const [a, b] of c) brick(x2, p[0], (a + p[2]) * px, (b + p[3]) * px, px); }
  if (tet.z) { x2.fillStyle = 'rgba(43,47,90,.72)'; x2.fillRect(0, 0, cv.width, cv.height); x2.fillStyle = '#FFFFFF'; x2.textAlign = 'center'; x2.font = '700 76px EorapsyoGeoduri, "Malgun Gothic", sans-serif'; x2.fillText('잠깐 멈춤', cv.width / 2, cv.height / 2); }
  $('tet-score').textContent = tet.c.toLocaleString('ko-KR'); $('tet-lines').textContent = tet.l;
  const n = nextCv.getContext('2d'), c = cellsOf(tet.n, 0), xs = c.map(q => q[0]), ys = c.map(q => q[1]), u = 22, w = max(...xs) + min(...xs) + 1, h = max(...ys) + min(...ys) + 1; n.clearRect(0, 0, nextCv.width, nextCv.height); for (const [a, b] of c) brick(n, tet.n, nextCv.width / 2 + (a - w / 2) * u, nextCv.height / 2 + (b - h / 2) * u, u);
}

/* ---------- 테트리스: 시작과 끝 ---------- */
function begin(m) {
  lastAny = 0; lastMine = { trash: 0, big: 0 }; tet = { id: m.id, g: m.g, r: m.r, s: '0'.repeat(200), p: null, n: 1, c: 0, l: 0, z: 0, heard: Date.now() };
  if (mine()) { sim = { bag: [], fall: 0, at: performance.now(), sent: 0, dirty: true, idle: 0 }; tet.n = draw(); spawn(); sim.timer = setInterval(tick, 40); }
  sync(); kit.drawPages();
}
function clear() { if (!tet) return; if (sim) { clearInterval(sim.timer); clearTimeout(sim.hold); } tet = sim = null; wash(); sync(); kit.drawPages(); }
// 끝낸다. 하는 사람이 부르거나, 하는 사람이 사라졌을 때 방장이 부른다
function finish(why) { if (!tet) return; const m = { k: 'tetend', id: tet.id, r: tet.r, c: tet.c, why }; if (boss()) tell(m); else { if (mine()) kit.toHost({ t: 'game', ...m }); take(m); } }
// 보는 페이지나 게임이 바뀌면 화면을 맞춘다. 여러 번 불러도 된다
function sync() {
  if (tet && mine() && tet.g !== pageNow()) { finish('page'); return; }
  const now = !!tet && tet.g === pageNow(), own = now && mine();
  if (now !== on) {
    on = now; if (on) { hideDice(); kit.settleHands(); before = { x: view.x, z: view.z, s: view.s }; document.body.classList.add('is-tetris'); } else { document.body.classList.remove('is-tetris'); if (before) Object.assign(view, before); before = null; }
    cv.hidden = hud.hidden = !on; kit.still();
  }
  document.body.classList.toggle('is-tetris-mine', own); pad.hidden = $('tet-stop').hidden = $('tet-how').hidden = !own; play.hidden = own; tossBox.hidden = $('toss-wait').hidden = $('toss').hidden = !now || own; if (!on) wash(); cool();
  if (on) { $('tet-who').textContent = own ? '내 차례' : `${nameOf(tet.id)} 님`; if (own && !sim.seated) { sim.seated = true; kit.clearKeys(); me.goal = null; } if (!me.seat && inWall(me.x, me.z)) me.goal = side(me.x, me.z); openFan(false); fit(); paint(); }
  badges(); kit.redraw();
}
const ICON = {
  pad: ['게임 중', '<svg viewBox="0 0 40 28" aria-hidden="true"><path fill="#D6336C" d="M11 4h18c6 0 9 6 10 14 .6 6-5 8-8.500 4L27 18.500H13L9.500 22C6 26 .4 24 1 18 2 10 5 4 11 4Z"/><path stroke="#fff" stroke-width="2.600" stroke-linecap="round" d="M12 8v7M8.500 11.500h7"/><circle cx="26" cy="13.500" r="2" fill="#FFC65C"/><circle cx="30.500" cy="9.500" r="2" fill="#8FE3BF"/></svg>'],
  eyes: ['구경 중', '<svg viewBox="0 0 40 28" aria-hidden="true"><g fill="#fff" stroke="#2B2F5A" stroke-width="2"><ellipse cx="11.500" cy="14" rx="8" ry="11"/><ellipse cx="28.500" cy="14" rx="8" ry="11"/></g><g fill="#2B2F5A"><circle cx="14" cy="16" r="4.500"/><circle cx="31" cy="16" r="4.500"/></g><g fill="#fff"><circle cx="15.500" cy="14" r="1.500"/><circle cx="32.500" cy="14" r="1.500"/></g></svg>'],
};
// 머리 위 그림: 하는 사람은 게임기, 보는 사람은 눈알
function badges() {
  for (const a of people) {
    const k = on && kit.here(a) ? a.id === tet.id ? 'pad' : 'eyes' : ''; if ((a.badgeK ?? '') === k) continue; a.badgeK = k; a.badge?.remove(); a.badge = null; a.tag.classList.toggle('has-badge', !!k); a.tagAt = '';
    if (k) { const b = a.badge = make('span', 'tag__badge'); b.innerHTML = ICON[k][1]; b.setAttribute('role', 'img'); b.setAttribute('aria-label', ICON[k][0]); a.tag.append(b); }
  }
}
// 판 전체가 위아래 단추에 가리지 않고 들어오게 맞춘다
function fit() {
  if (!on || !size.w) return; const box = q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && r.width ? r : null; }, W = GRID.w + 1.4, H = (GRID.h + 1.4) * VIEW.flat, bottom = size.h - (size.w > 1023 ? 72 : size.w > 767 ? 120 : 108);       // 1023px부터는 채팅 두 줄이 놓일 자리를 비운다 (style.css)
 
  const small = size.w <= 767 && size.h > 500; let top = small ? (box('#tet')?.bottom ?? 210) + 8 : 10, s = 0; const wide = small ? size.w - 156 : min(size.w - 24, ((box('#tet')?.left ?? size.w) - 8 - size.w / 2) * 2);
  for (let i = 0; i < 4; i++) {
    s = min((bottom - top) / H, wide / W, 44); if (small) break; const half = W * s / 2, l = size.w / 2 - half - 8, r = size.w / 2 + half + 8; let next = top;
    for (const q of ['.title', '.pages', '.crowd-row', '.top__right']) { const b = box(q); if (b && b.bottom + 8 > next && b.right > l && b.left < r) next = b.bottom + 8; } if (next === top) break; top = next;
  }
  view.s = s; view.x = GRID.x + GRID.w / 2; view.z = GRID.z + GRID.h / 2 - ((top + bottom) / 2 - size.h / 2) / s / VIEW.flat; kit.still();
}

/* ---------- 걷기: 게임판 옆에서 구경한다 ---------- */
const side = (x, z) => [x < BOARD.w / 2 ? min(x, WALL.x0 - 0.6) : max(x, WALL.x1 + 0.6), z], inWall = (x, z) => x > WALL.x0 && x < WALL.x1 && z > WALL.z;
// 가려는 곳까지 판이 막고 있으면 위쪽 길로 돌아간다. 다음에 향할 곳을 준다
function way(a, goal) {
  if (!on) return goal; if (inWall(goal[0], goal[1])) { const [x, z] = side(goal[0], goal[1]); goal[0] = x; goal[1] = z; }
  if (inWall(a.x, a.z)) return side(a.x, a.z); const at = x => x <= WALL.x0 ? -1 : x >= WALL.x1 ? 1 : 0, p = at(a.x), q = at(goal[0]); if (p === q) return goal; const up = a.z <= WALL.lane + 0.15;
  if (p && !up) return [p < 0 ? min(a.x, WALL.x0 - 0.1) : max(a.x, WALL.x1 + 0.1), min(a.z, WALL.lane)]; if (!q) return goal; return [q < 0 ? WALL.x0 - 0.2 : WALL.x1 + 0.2, WALL.lane];
}
// 한 걸음 옮긴 자리가 판 안이면 막힌 쪽으로는 못 간다
function step(a, x, z) { if (!on || a !== me || !inWall(x, z) || inWall(a.x, a.z)) return [x, z]; return !inWall(a.x, z) ? [a.x, z] : !inWall(x, a.z) ? [x, a.z] : [a.x, a.z]; }

/* ---------- 테트리스: 하는 사람 ---------- */
const PACE = l => max(90, 800 * 0.84 ** floor(l / 10)), REST = 60000;        // PACE: 한 칸 내려오는 시간(ms). 열 줄마다 빨라진다. REST: 이만큼 멈춰 있으면 끝낸다
function draw() { if (!sim.bag.length) { sim.bag = [1, 2, 3, 4, 5, 6, 7]; for (let i = 6; i; i--) { const j = floor(random() * (i + 1)); [sim.bag[i], sim.bag[j]] = [sim.bag[j], sim.bag[i]]; } } return sim.bag.pop(); }
const hits = p => cellsOf(p[0], p[1]).some(([a, b]) => { const x = a + p[2], y = b + p[3]; return x < 0 || x >= COLS || y >= ROWS || y >= 0 && tet.s[y * COLS + x] !== '0'; });
function spawn() { const k = tet.n; tet.n = draw(); tet.p = [k, 0, 3, k === 1 ? -1 : 0]; sim.fall = 0; if (hits(tet.p)) { finish('over'); return false; } return true; }
function shift(dx, dy) { const p = [tet.p[0], tet.p[1], tet.p[2] + dx, tet.p[3] + dy]; if (hits(p)) return false; tet.p = p; sim.dirty = true; return true; }
function turn() { for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]]) { const p = [tet.p[0], (tet.p[1] + 1) % 4, tet.p[2] + dx, tet.p[3] + dy]; if (!hits(p)) { tet.p = p; sim.dirty = true; return; } } }
function land() {
  const g = [...tet.s]; for (const [a, b] of cellsOf(tet.p[0], tet.p[1])) { const y = b + tet.p[3]; if (y >= 0) g[y * COLS + a + tet.p[2]] = String(tet.p[0]); }
  sweep(g); return spawn();
}
// 꽉 찬 줄을 지우고 점수를 더한다. 쓰레기가 낀 줄도 똑같다
function sweep(g) {
  const rows = []; for (let y = 0; y < ROWS; y++) { const r = g.slice(y * COLS, y * COLS + COLS).join(''); if (r.includes('0')) rows.push(r); } const n = ROWS - rows.length;
  tet.s = '0'.repeat(COLS * n) + rows.join(''); tet.c += [0, 100, 300, 500, 800][n] * (1 + floor(tet.l / 10)); tet.l += n; sim.dirty = true;
}
// 날아온 쓰레기를 칸에 채운다. 그 사이 블록이 놓였거나 지나가는 중이면 빗나간다
function dump(c, v) {
  if (!sim || !tet.p || tet.s[c] !== '0' || cellsOf(tet.p[0], tet.p[1]).some(([a, b]) => (b + tet.p[3]) * COLS + a + tet.p[2] === c)) return;
  const g = [...tet.s]; g[c] = (8 + v).toString(16); sweep(g); for (let i = 0; i < 5 && hits(tet.p); i++) tet.p = [tet.p[0], tet.p[1], tet.p[2], tet.p[3] - 1]; if (hits(tet.p)) { finish('over'); return; } paint(); push(true);
}
function act(k) {
  if (!sim || !tet.p || tet.z) return; if (performance.now() < flipTo && (k === 'left' || k === 'right')) k = k === 'left' ? 'right' : 'left'; if (k === 'left') shift(-1, 0); else if (k === 'right') shift(1, 0); else if (k === 'turn') turn(); else if (k === 'down') { if (shift(0, 1)) { tet.c++; sim.fall = 0; } } else if (k === 'drop') { let n = 0; while (shift(0, 1)) n++; tet.c += n * 2; if (!land()) return; }
  if (sim.dirty) { paint(); push(); }
}
function push(force) {
  const now = Date.now(); if (!force && (!sim.dirty || now - sim.sent < (kit.far() ? 500 : 90))) return; sim.sent = now; sim.dirty = false; const m = { t: 'game', k: 'tet', id: NET, r: tet.r, g: tet.g, s: tet.s, p: tet.p, n: tet.n, c: tet.c, l: tet.l, z: tet.z };
  if (state() === 'guest') kit.toHost(m); else if (state() === 'host') kit.all(m);
}
function tick() {
  if (!sim) return; const now = performance.now(), dt = now - sim.at; sim.at = now;
  const z = document.hidden || kit.typing() || document.querySelector('dialog[open]') ? 1 : 0; if (z !== tet.z) { tet.z = z; sim.idle = now; sim.dirty = true; paint(); }       // 채팅을 쓰거나 다른 창을 보면 잠깐 멈춘다
  if (z) { if (now - sim.idle > REST) { finish('rest'); return; } }
  else { sim.fall += min(dt, 200); if (sim.fall >= PACE(tet.l)) { sim.fall = 0; if (!shift(0, 1) && !land()) return; paint(); } }
  push(Date.now() - sim.sent > 1000);
}
const KEY = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down', ArrowUp: 'turn', KeyW: 'turn', Space: 'drop' };
// 눌린 키를 게임이 썼으면 true. 보는 사람은 걷기, 던지기(Space), 이모지, 마이크만 되고 보드 도구는 잠긴다
function key(e) {
  if (!on) return false; if (mine() && KEY[e.code]) { if (e.code === 'Space' && e.target.closest?.('button')) return false; e.preventDefault(); const k = KEY[e.code]; if (!e.repeat || k !== 'turn' && k !== 'drop') act(k); return true; }
  if (e.code === 'Space' && !mine()) { if (e.target.closest?.('button, a')) return false; e.preventDefault(); if (!e.repeat) sendToss('hit', 0); return true; }
  return ['KeyV', 'KeyT', 'KeyP', 'KeyE', 'Delete', 'Backspace'].includes(e.code);
}

/* ---------- 던지기: 구경하는 사람의 방해 (또는 도움) ---------- */
const WHAT = ['trash', 'tomato', 'hit'], FLY = 1000, REST1 = 10000, REST2 = 3000, REST3 = 3000, SAFETOP = 4, SPLAT = 1000, FLIP = 2000;      // FLY: 날아가는 시간. REST1: 한 사람이 토마토나 던지기(둘이 함께 센다)를 다시 할 때까지. REST2: 쓰레기는 따로 이만큼. REST3: 누가 던지든 이만큼은 쉰다. SAFETOP: 맨 위 이만큼의 줄에는 쓰레기를 못 던진다. SPLAT: 토마토가 가리는 시간. FLIP: 맞은 사람의 좌우가 바뀌는 시간 (ms)
// 그림 하나는 [모양, 채우는 색, 선 색, 선 굵기]의 묶음 (24칸)
const TRASH = [
  [['M12 2.500c1.100 0 1.600.7 1.500 1.700-.2 3.300 1.500 5.300 4.500 7.300 2.700 1.800 4 4.200 4 7.500-2-2.400-4-3.500-6.300-3.900.4 2.500-.2 4.900-1.700 7.400-.6-3-1.300-4.900-2.500-6.400-2 2.900-4.900 4.300-9 4.400 3-2.500 4.500-5 5.500-8.500.8-2.800 2.400-4.700 2.500-7.800 0-1 .4-1.700 1.500-1.700Z', '#FFC65C', '#2B2F5A', 1.2]],
  [['M9 12h10M12 8.500v7M15 9.300v5.400M19 12l3-3.500v7Z', '', '#FFFFFF', 1.8], ['M9.500 12c0 3-2 4.500-4 4.500S1.800 14 1.800 12 3.500 7.500 5.500 7.500s4 1.500 4 4.500Z', '#FFFFFF', '', 0], ['M5 10.700h.01', '', '#2B2F5A', 2.4]],
  [['M8 3.500 14.500 2.800 19.500 6 21.500 12 19 18.500 13 21.200 6.500 19.500 2.800 14 4 7.500Z', '#FFFFFF', '#5C6190', 1.2], ['M8 3.500 11 9l8.500-3M11 9l-7-1.500M11 9l2 6 8.500-3M13 15l-6.500 4.500M13 15v6.200', '', '#5C6190', 1.2]],
  [['M6 5h12v14.500c0 1.300-2.500 2.200-6 2.200s-6-.9-6-2.200Z', '#8FE3BF', '#2B2F5A', 1.2], ['M6 10h12v6H6Z', '#D6336C', '', 0], ['M6 5c0-1.300 2.500-2.200 6-2.200s6 .9 6 2.200-2.500 2.200-6 2.200S6 6.300 6 5Z', '#DADCEC', '#2B2F5A', 1.2]],
], TOMATO = [['M12 6.500c5.500-2 10 1 10 6.500 0 5-4.500 8.500-10 8.500S2 18 2 13c0-5.500 4.500-8.500 10-6.500Z', '#D9483B', '#2B2F5A', 1.2], ['m12 8.800-3.500 1.700.7-3L6 5.800l4 .1L12 2.500l2 3.400 4-.1-3.200 1.700.7 3Z', '#3F8F7A', '', 0]];
const svgOf = l => `<svg viewBox="0 0 24 24" aria-hidden="true">${l.map(([d, f, c, w]) => `<path d="${d}" fill="${f || 'none'}" stroke="${c || 'none'}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`;
const inks = TRASH.map(l => l.map(([d, ...q]) => [new Path2D(d), ...q]));
function junk(x, v, a, b, s) {
  x.fillStyle = '#6E7180'; x.beginPath(); x.roundRect(a + s * 0.04, b + s * 0.04, s * 0.92, s * 0.92, s * 0.2); x.fill(); x.save(); x.translate(a + s * 0.12, b + s * 0.12); x.scale(s * 0.76 / 24, s * 0.76 / 24); x.lineCap = x.lineJoin = 'round';
  for (const [p, f, c, w] of inks[v]) { if (f) { x.fillStyle = f; x.fill(p); } if (c) { x.strokeStyle = c; x.lineWidth = w; x.stroke(p); } } x.restore();
}
const mess = make('div', 'mess'), sky = make('div', 'sky'), flipEl = make('p', 'mess__flip', '왼쪽과 오른쪽이 바뀌었어요!'), tossBox = $('tet-toss'), flights = [], tosses = new Map(); let hold = 'trash', lastMine = { trash: 0, big: 0 }, lastAny = 0, flipTo = 0, flipT = 0;       // mess: 판 위에 묻은 것 (보드와 같이 움직인다) · sky: 날아가는 것 (화면 기준, 캐릭터보다 앞) · tosses: 방장만. 사람 → 마지막으로 던진 때 { trash, big }
mess.setAttribute('aria-hidden', 'true'); sky.setAttribute('aria-hidden', 'true'); Object.assign(mess.style, { left: GRID.x * UNIT + 'px', top: GRID.z * UNIT + 'px', width: GRID.w * UNIT + 'px', height: GRID.h * UNIT + 'px' }); board.insertBefore(mess, $('items')); room.insertBefore(sky, $('dice-sum'));
// 하는 사람에게 직접 던지는 단추 (채팅 옆, 폰은 점수판 아래). 날아가는 것은 마을과 같은 오너먼트, 맞으면 별이 터진다
const hitters = [...document.querySelectorAll('[data-hit]')], BALL = $('toss').querySelector('svg').outerHTML, STARS = `<svg viewBox="0 0 100 100" aria-hidden="true">${[[50, 46, 26, '#FFC65C'], [16, 24, 13, '#FFFFFF'], [84, 20, 14, '#F2A2B8'], [14, 76, 13, '#A9D3F5'], [85, 74, 15, '#FFC65C']].map(([x, y, r, c]) => `<path fill="${c}" stroke="#2B2F5A" stroke-width="2.500" stroke-linejoin="round" d="M${Array.from({ length: 10 }, (_, i) => { const a = i * PI / 5 - PI / 2, d = i % 2 ? r * 0.48 : r; return `${(x + cos(a) * d).toFixed(1)} ${(y + sin(a) * d).toFixed(1)}`; }).join('L')}Z"/>`).join('')}</svg>`;
hitters.forEach(b => b.addEventListener('click', () => { document.activeElement?.blur(); if (on && !mine()) sendToss('hit', 0); }));
const cellAt = c => [GRID.x + (c % COLS + 0.5) * CELL, GRID.z + (floor(c / COLS) + 0.5) * CELL];
function wash() { mess.replaceChildren(); for (const f of flights) f.el.remove(); flights.length = 0; flipTo = 0; clearTimeout(flipT); $('tet-who').classList.remove('is-flip'); }
const picks = [...tossBox.querySelectorAll('[data-toss]')]; picks.forEach(b => { b.querySelector('i').innerHTML = svgOf(b.dataset.toss === 'tomato' ? TOMATO : TRASH[0]); b.addEventListener('click', () => { hold = b.dataset.toss; picks.forEach(q => q.setAttribute('aria-pressed', q === b)); document.activeElement?.blur(); cool(); }); });
// 다시 던질 수 있을 때까지 남은 시간 (초)
const groupOf = w => w === 'trash' ? 'trash' : 'big', restFor = w => w === 'trash' ? REST2 : REST1, left = w => { const now = Date.now(); return max(0, Math.ceil(max(lastMine[groupOf(w)] + restFor(w) - now, lastAny + REST3 - now) / 1000)); };
function cool() { if (tossBox.hidden) return; const n = left(hold), h = left('hit'); $('toss-wait').textContent = n ? `${n}초 뒤에 또 던질 수 있어요` : `게임판이나 ${nameOf(tet.id)} 님을 눌러요`; picks.forEach(b => b.classList.toggle('is-cooling', left(b.dataset.toss) > 0)); hitters.forEach(b => { b.classList.toggle('is-cooling', !!h); b.querySelector('span').textContent = h ? `${h}초` : '던지기'; }); }
setInterval(cool, 250);
// 누른 곳 (보드 칸)이 게임판이면 던지고 true. 쓰레기는 손가락이 조금 빗나가도 가까운 빈칸을 찾는다
const inGrid = (x, z) => on && !mine() && x > GRID.x && x < GRID.x + GRID.w && z > GRID.z && z < GRID.z + GRID.h;
function toss(x, z) {
  if (!inGrid(x, z)) return false; const cx = floor((x - GRID.x) / CELL), cy = floor((z - GRID.z) / CELL); let c = cy * COLS + cx;
  if (hold === 'trash') {
    let near = 1.8; c = -1; for (let y = SAFETOP; y < ROWS; y++) for (let a = 0; a < COLS; a++) { if (tet.s[y * COLS + a] !== '0') continue; const d = hypot((x - GRID.x) / CELL - a - 0.5, (z - GRID.z) / CELL - y - 0.5); if (d < near) { near = d; c = y * COLS + a; } }
    if (c < 0) { kit.toast(cy < SAFETOP ? '맨 위 네 줄에는 못 던져요. 조금 아래를 눌러요' : '여기는 꽉 찼어요. 빈칸을 눌러요'); return true; }
  } sendToss(hold, c); return true;
}
function tossAt(a) { if (!on || mine() || a.id !== tet.id) return false; sendToss('hit', 0); return true; }
function sendToss(w, c) {
  if (tet.z) { kit.toast('잠깐 멈춰 있어요. 다시 시작하면 던져요'); return; } const n = left(w); if (n) { kit.toast(`${n}초 뒤에 또 던질 수 있어요`); return; }
  const m = { t: 'game', k: 'toss', w, c, r: tet.r }; if (boss()) allowToss(NET, m); else kit.toHost(m);
}
// 방장만: 순서를 지켰는지 보고 모두에게 알린다. 여럿이 한꺼번에 던지면 먼저 닿은 것만 간다
function allowToss(id, m) {
  const now = Date.now(), a = people.find(q => q.id === id); if (!tet || m.r !== tet.r || tet.z || id === tet.id || !a || id !== NET && a.page !== tet.g || id === NET && !on || !WHAT.includes(m.w) || !whole(m.c, 0, 199)) return;
  if (now - lastAny < REST3 - 150 || now - (tosses.get(id)?.[groupOf(m.w)] ?? 0) < restFor(m.w) - 300 || m.w === 'trash' && (m.c < SAFETOP * COLS || tet.s[m.c] !== '0')) return;
  tosses.set(id, { ...tosses.get(id), [groupOf(m.w)]: now }); tell({ k: 'toss', id, w: m.w, c: m.c, r: tet.r, v: floor(random() * 4) });
}
function fly(m) {
  if (!tet || tet.r !== m.r) return; lastAny = Date.now(); if (m.id === NET) lastMine[groupOf(m.w)] = lastAny; cool(); if (!on) return;
  const from = people.find(a => a.id === m.id), aim = people.find(a => a.id === tet.id), [cx, cz] = cellAt(m.c), el = make('span', 'sky__it'); el.innerHTML = m.w === 'hit' ? BALL : svgOf(m.w === 'trash' ? TRASH[m.v] : TOMATO); el.hidden = calm; sky.append(el);
  if (from) { from.hopAt = performance.now(); if (from === me && !me.seat) { const [tx, tz] = m.w === 'hit' && aim ? [aim.x, aim.z] : [cx, cz]; me.face = Math.atan2(tx - me.x, tz - me.z); } }
  if (m.w === 'trash') { const k = make('i', 'mess__mark'); k.style.left = m.c % COLS * 10 + '%'; k.style.top = floor(m.c / COLS) * 5 + '%'; mess.append(k); setTimeout(() => k.remove(), FLY); }
  const f = { el, t: performance.now(), from: from ? [from.x, from.z] : [cx < BOARD.w / 2 ? 4 : BOARD.w - 4, cz], to: m.w === 'hit' ? null : [cx, cz], aim }; flights.push(f); setTimeout(() => { el.remove(); const i = flights.indexOf(f); if (i >= 0) flights.splice(i, 1); if (tet?.r === m.r && on) hitDown(m, nameOf(m.id)); }, FLY); kit.kick();
}
function hitDown(m, name) {
  const by = make('b', 'mess__by', name), x = (m.c % COLS + 0.5) * 10, y = (floor(m.c / COLS) + 0.5) * 5;
  if (m.w === 'trash') { by.style.left = min(88, max(12, x)) + '%'; by.style.top = y - 5 + '%'; mess.append(by); setTimeout(() => by.remove(), 1400); if (sim) dump(m.c, m.v); }
  else if (m.w === 'tomato') { const s = make('div', 'mess__splat'); s.innerHTML = splat(m.c + m.v * 7); s.style.left = x + '%'; s.style.top = y + '%'; s.append(make('b', '', name)); mess.append(s); setTimeout(() => s.remove(), SPLAT); }
  else {
    flipTo = performance.now() + FLIP; mess.querySelector('.mess__flip')?.remove(); mess.append(flipEl); $('tet-who').classList.add('is-flip'); clearTimeout(flipT); flipT = setTimeout(() => { flipEl.remove(); $('tet-who').classList.remove('is-flip'); }, FLIP);
    const a = people.find(q => q.id === tet.id); if (a) { a.hopAt = performance.now(); const s = make('span', 'tag__splat'); s.innerHTML = STARS; a.tag.append(s); setTimeout(() => s.remove(), FLIP); kit.kick(); } if (mine()) kit.toast(`${name} 님한테 맞았어요!`);
  }
}
// 철퍽: 가장자리가 들쭉날쭉한 자국
function splat(seed) {
  const n = 22, r = i => { const v = sin(seed * 3.7 + i * 78.233) * 43758.5453; return v - floor(v); }, p = Array.from({ length: n }, (_, i) => { const a = i / n * PI * 2, d = i % 2 ? 31 + r(i) * 5 : 38 + r(i) * 11; return [50 + cos(a) * d, 50 + sin(a) * d]; }), mid = i => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2].map(v => v.toFixed(1));
  let d = 'M' + mid(n - 1); for (let i = 0; i < n; i++) d += `Q${p[i].map(v => v.toFixed(1))} ${mid(i)}`; const seeds = Array.from({ length: 9 }, (_, i) => { const a = r(i + 40) * 7, q = 9 + r(i + 50) * 17; return `<ellipse cx="${(50 + cos(a) * q).toFixed(1)}" cy="${(50 + sin(a) * q).toFixed(1)}" rx="1.600" ry="2.600"/>`; }).join('');
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#D9483B" d="${d}Z"/><g fill="#FFC65C">${seeds}</g><path fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round" d="M29 40q5-12 17-14"/></svg>`;
}
function moveTosses(now) {
  for (const f of flights) { const t = min(1, (now - f.t) / FLY), a = kit.toScreen(f.from[0], f.from[1], 2.4), b = f.to ? kit.toScreen(...f.to) : f.aim ? kit.toScreen(f.aim.x, f.aim.z, 2.6) : a, k = max(26, view.s * CELL * 1.1); f.el.style.width = f.el.style.height = k + 'px'; f.el.style.transform = `translate(${a[0] + (b[0] - a[0]) * t - k / 2}px, ${a[1] + (b[1] - a[1]) * t - sin(t * PI) * min(140, size.h * 0.2) - k / 2}px) rotate(${t * 720}deg)`; }
  return flights.length > 0 || people.some(a => now - (a.hopAt ?? -1e9) < HOP + 60);
}
const HOP = 320, hop = (a, now) => { const t = (now - (a.hopAt ?? -1e9)) / HOP; return t > 0 && t < 1 && !calm ? sin(t * PI) * 0.7 : 0; };        // 던지거나 맞으면 폴짝

pad.addEventListener('contextmenu', e => e.preventDefault());
const let_go = () => { if (sim) { clearTimeout(sim.hold); } };
pad.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b || !sim) return; e.preventDefault(); const k = b.dataset.act; act(k); clearTimeout(sim?.hold); if (sim && ['left', 'right', 'down'].includes(k)) { const again = () => { act(k); if (sim) sim.hold = setTimeout(again, 60); }; sim.hold = setTimeout(again, 220); } });
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, let_go);
pad.addEventListener('click', e => { if (!e.detail) { const b = e.target.closest('button'); if (b) act(b.dataset.act); } });       // 키보드로 누른 경우
$('tet-stop').addEventListener('click', () => { document.activeElement?.blur(); finish('stop'); });
// 하는 사람 소식이 끊기면 끝낸다
setInterval(() => { if (!tet || mine()) return; if (boss() && state() !== 'wait' && !kit.hasPage(tet.g)) finish('page'); else if (Date.now() - tet.heard > 9000) { if (state() === 'host') finish('gone'); else clear(); } }, 1000);

return {
  number, fromGuest: (id, m) => fromGuest(id, m), fromHost: m => fromHost(m), sync, fit, key, way, step, hideDice, toss, tossAt, inGrid, hop, frame(now) { const a = moveDice(now), b = moveTosses(now); return a || b; },
  // 사람이 들어오거나 옮겨 오면 머리 위 그림을 다시 단다
  crowd() { if (tet) { if (on) $('tet-who').textContent = mine() ? '내 차례' : `${nameOf(tet.id)} 님`; badges(); } },
  left(id) { if (tet?.id !== id || id === NET) return; if (state() === 'host') finish('gone'); else clear(); },
  // 늦게 들어온 사람에게 지금 판을 보낸다 (방장)
  greet(id) { if (tet) kit.send(id, { t: 'game', k: 'tet', id: tet.id, r: tet.r, g: tet.g, s: tet.s, p: tet.p, n: tet.n, c: tet.c, l: tet.l, z: tet.z }); },
  playing: id => tet?.g === id,
  get on() { return on; }, get mine() { return on && mine(); }, get tet() { return tet; }, get roll() { return roll; }, act,
  deny() { if (!on) return false; kit.toast('테트리스가 끝나면 다시 쓸 수 있어요'); return true; },
};
};
