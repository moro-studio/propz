/* 프롭즈 모임방 · 여러 명이 한 보드를 같이 쓴다
   바닥이 곧 보드다. 보드는 HTML이라 글씨가 또렷하고 한글이 잘 써지고, 캐릭터는 그 위에 투명한 3D로 겹친다.
   두 층이 어긋나지 않게 카메라를 원근 없이(직교) 두고, 같은 값(view)으로 함께 움직인다.
   같은 채널(주소의 ?ch, ?room)에 있는 사람끼리 만난다. 연결은 마을과 같은 net.js가 하고, 주고받는 내용은 '함께 쓰기'에 있다.
   서버에는 아무것도 저장하지 않는다. 보드는 들어왔던 사람의 브라우저마다 한 부씩 남는다                    */
(async () => {
'use strict';
// 맨 위에 import를 쓰면 파일을 더블클릭해서 열었을 때 브라우저가 막는다. 여기서 불러오면 어디서 열어도 된다
const [THREE, { RoundedBoxGeometry }, { mergeGeometries, toCreasedNormals }, { RoomEnvironment }] = await Promise.all([import('three'), import('three/addons/geometries/RoundedBoxGeometry.js'), import('three/addons/utils/BufferGeometryUtils.js'), import('three/addons/environments/RoomEnvironment.js')]);

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id), { hypot, atan2, sin, cos, min, max, abs, PI, random } = Math;

/* ---------- 규칙 ---------- */
const REST = {
  sit: 3 * 60,        // 이만큼 제자리에 있으면 의자에 앉는다 (초). 글을 쓰고 있어도 앉아서 쓴다
  lie: 10 * 60,       // 이만큼 제자리에 있고 마우스와 키보드도 안 쓰면 눕는다 (초)
};
const UNIT = 40, BOARD = { w: 68, h: 42 };              // 1칸 = 보드 40px. style.css의 .board 크기와 맞춘다
const VIEW = { min: 14, max: 96, tilt: 58 * PI / 180, flat: 0.93 };       // flat: 보드가 위아래로 눌려 보이는 정도 (1이면 안 눌림)
const QUIET = 40000;        // 이만큼 아무것도 안 만지면 숨쉬기까지 멈추고 화면을 다시 그리지 않는다 (ms)
const RUN = 1.7, FAR = 12, SPEED = 7.5, SIZE = 0.78, LEAN = 0.42;          // LEAN: 위에서 내려다봐도 얼굴이 보이게 몸을 뒤로 살짝 젖힌다
const NOTE = ['#FFE08A', '#FFC2D1', '#BFE8D4', '#C5D6FA', '#E0CDF7', '#FFFFFF'], INK = ['#2B2F5A', '#C42B60', '#1F7A5C', '#2F62C4', '#8A4FC0', '#B35A00'];
/* 어느 방인지. ?ch=1 은 마을의 공개 1번 채널, ?room=코드 는 비공개 채널이나 초대 링크. 둘 다 없으면 내 방을 연다 (초대 링크를 보내면 거기로 모인다) */
const MOST = 14, WORDS = s => String(s ?? '').normalize('NFC').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
const ID = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => (b % 36).toString(36)).join(''), keepId = (key, n) => { let v = null; try { v = localStorage.getItem(key); } catch { /* 저장소가 막힌 곳 */ } if (!new RegExp(`^[a-z0-9]{${n}}$`).test(v)) { v = ID(n); try { localStorage.setItem(key, v); } catch { /* 저장소가 막힌 곳 */ } } return v; };
const WHO = keepId('propz-who', 10), LOCAL = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname), SPOT = (() => {
  const q = new URLSearchParams(location.search), ch = q.get('ch'), code = WORDS(q.get('room')).slice(0, 20), mine = keepId('propz-meeting-mine', 12);
  if (/^[1-3]$/.test(ch)) return { key: (LOCAL ? '연습 ' : '') + ch + '번 마을', name: ch + '번 마을', back: '' };
  const own = !code || code === mine, room = code || mine, name = WORDS(q.get('name')).slice(0, 12) || (own ? '내 모임방' : '우리끼리 모임방');
  if (!code) { q.set('room', room); try { history.replaceState(null, '', location.pathname + '?' + q + location.hash); } catch { /* 파일로 열면 주소를 못 바꾸는 브라우저가 있다 */ } }
  return { key: (LOCAL && !room.startsWith('local') ? 'local' : '') + room, name, own, back: '?' + new URLSearchParams({ room, name: q.get('name') ? name : '우리끼리 마을' }) };
})();
const STORE = 'propz-meeting-1' + (SPOT.own ? '' : ':' + SPOT.key);        // 내 방은 예전에 혼자 쓰던 보드를 그대로 이어서 쓴다
const WEAR = {   // 이름, 부위, 머리 위 높이, 같은 종류, 손. newyear/game.js의 GIFTS와 같은 것
    hanbokM: ['파란 누빔 한복', 'body', 0.2, ''],
    hanbokF: ['하얀 누빔 한복', 'body', 0.2, ''],
    gat: ['갓', 'head', 1.4, ''],
    tteokguk: ['떡국 한 그릇', 'head', 1.2, ''],
    okchun: ['저승캔디', 'head', 1.2, ''],
    yakgwa: ['약과 몸통', 'body', 0, ''],
    tiger: ['호랑이 옷', 'set', 0.6, ''],
    magpie: ['까치 옷', 'set', 0.4, ''],
    longBlack: ['롱패딩', 'body', 0.35, ''],
    shortPad: ['크림색 숏패딩', 'body', 0, 'short'],
    shortBlue: ['파란 숏패딩', 'body', 0, 'short'],
    shortOrange: ['주황 숏패딩', 'body', 0, 'short'],
    tracksuit: ['파란 츄리닝', 'body', 0, ''],
    gimbap: ['김밥 한 조각', 'head', 1.1, ''],
    bungeo: ['붕어빵 탈', 'mask', 1.2, ''],
    bear: ['곰 옷', 'set', 0.7, ''],
    rabbit: ['왕토끼 인형 옷', 'set', 1.9, ''],
    pajamaPink: ['분홍 체크 파자마', 'body', 0.1, ''],
    pajamaYellow: ['노란 체크 파자마', 'body', 0, ''],
    cabbage: ['생배추 탈', 'mask', 1.4, ''],
    jar: ['김장독 옷', 'set', 1, ''],
    sirutteok: ['시루떡', 'head', 1.7, ''],
    yakgwaTop: ['약과 하나', 'head', 1, ''],
    persimmon: ['단감', 'head', 1.7, ''],
    persimmonMask: ['단감 탈', 'mask', 1.1, ''],
    chestnutMask: ['알밤 탈', 'mask', 1.3, ''],
    acornMask: ['도토리 탈', 'mask', 1.6, ''],
    apple: ['한입 먹은 사과', 'mask', 1.4, ''],
    // tomato: ['토마토 탈', 'mask', 1.3, ''],
    // suit: ['양복', 'body', 0, ''],
    cherry: ['체리 한 쌍', 'mask', 2, ''],
    duvet: ['두꺼운 솜이불', 'set', 0.7, ''],
    jjinppang: ['찐빵 탈', 'mask', 1.4, ''],
    pom1: ['파란 지그재그 방울모자', 'head', 1.4, 'pom'],
    pom2: ['노란 눈송이 방울모자', 'head', 1.4, 'pom'],
    pom3: ['분홍 줄무늬 방울모자', 'head', 1.4, 'pom'],
    pom4: ['주황 단풍 방울모자', 'head', 1.4, 'pom'],
    pom5: ['빨간 땡땡이 방울모자', 'head', 1.4, 'pom'],
    pom6: ['초록 체크 방울모자', 'head', 1.4, 'pom'],
    pom7: ['노을 줄무늬 방울모자', 'head', 1.4, 'pom'],
    pom8: ['민트 땡땡이 방울모자', 'head', 1.4, 'pom'],
    pom9: ['청록 지그재그 방울모자', 'head', 1.4, 'pom'],
    pom10: ['분홍 뜨개 방울모자', 'head', 1.4, 'pom'],
    pom11: ['하늘 줄무늬 방울모자', 'head', 1.4, 'pom'],
    pom12: ['회색 줄무늬 방울모자', 'head', 1.4, 'pom'],
    pom13: ['초록 땡땡이 방울모자', 'head', 1.4, 'pom'],
    pom14: ['파란 체크 방울모자', 'head', 1.4, 'pom'],
    pom15: ['바다 줄무늬 방울모자', 'head', 1.4, 'pom'],
    pom16: ['보라 땡땡이 방울모자', 'head', 1.4, 'pom'],
    earmuffs: ['분홍 귀마개', 'head', 0.3, ''],
    mug: ['코코아 컵', 'head', 1.05, ''],
    galbi: ['갈비찜', 'head', 1.5, ''],
    fish: ['생선구이', 'head', 0.9, ''],
    tangerines: ['귤 바구니', 'head', 2, ''],
    books: ['책더미', 'head', 2, ''],
    samgyetang: ['삼계탕', 'head', 1.7, ''],
    swirl: ['뱅글뱅글 안경', 'eye', 0, ''],
    cleaner: ['앞치마와 고무장갑', 'body', 0, ''],
    swatter: ['파리채', 'hand', 0, '', 'R'],
    scratcher: ['효자손', 'hand', 0, '', 'R'],
    pillowRed: ['빨간 체크 베개', 'hand', 0, 'pillow', 'L'],
    pillowYellow: ['노란 체크 베개', 'hand', 0, 'pillow', 'L'],
    crawl: ['기는 애기', 'set', 0, ''],
    toddle: ['걸음마 애기', 'set', 0, ''],
    eunuch: ['내시 옷', 'set', 1, ''],
    lady: ['당의와 가체', 'set', 0.6, ''],
    beggar: ['거지 옷', 'set', 0.3, ''],
    cat: ['머리 위 고양이', 'head', 1.7, ''],
    bin: ['쓰레기통 모자', 'head', 1.9, ''],
    fedora: ['중절모', 'head', 0.8, ''],
    perm: ['뽀글 파마', 'head', 0.45, ''],
    toilet: ['변기', 'head', 2.6, ''],
    vest: ['할매 조끼', 'body', 0, ''],
    dress: ['공주 옷', 'body', 0.75, ''],
    snowman: ['눈사람 옷', 'set', 1, ''],
    bald: ['가운데만 빈 머리', 'head', 0, ''],
    ribbon: ['왕리본', 'head', 1.2, ''],
    nest: ['새 둥지', 'head', 1.3, ''],
    plant: ['화분', 'head', 2.5, ''],
    popcorn: ['팝콘통', 'body', 0, ''],
    rice: ['고봉밥', 'head', 1.9, ''],
    egg: ['계란후라이', 'head', 0.45, ''],
    noodle: ['컵라면', 'hand', 0, '', 'F'],
    files: ['서류박스', 'hand', 0, '', 'F'],
    socks: ['왕양말', 'body', 0, ''],
    blanket: ['체크무늬 담요', 'back', 0, ''],
    skeleton: ['해골 옷', 'set', 0.2, ''],
    sheep: ['양 옷', 'set', 0.4, ''],
    glasses: ['3D 안경', 'eye', 0, ''],
    shades: ['외계인 안경', 'eye', 0, ''],
    // 크리스마스 마을에서만 나오는 옷 (game.js의 GIFTS)
    carrot: ['당근 코', 'face', 0, ''],
    rudolph: ['루돌프 뿔과 빨간 코', 'face', 1.4, ''],
    wreath: ['크리스마스 리스', 'ring', 0.7, ''],
    cane: ['지팡이 사탕', 'hand', 0, '', 'R'],
    box: ['선물상자 몸통', 'body', 0, ''],
    lights: ['칭칭 감긴 전구', 'body', 0, ''],
    santa: ['산타 옷', 'body', 0, ''],
    fairy: ['꽃잎 요정 옷', 'set', 0.95, ''],
    elf: ['초록 요정 옷', 'body', 1.1, ''],
    santahat: ['산타 모자', 'head', 1.05, ''],
    berrycake: ['딸기 생크림 케이크', 'mask', 2, 'cake'],
    berrychoco: ['딸기 초코 케이크', 'mask', 2, 'cake'],
    candlecake: ['촛불 생크림 케이크', 'mask', 2.8, 'cake'],
    candlechoco: ['촛불 초코 케이크', 'mask', 2.8, 'cake'],
    basket: ['피크닉 바구니', 'hand', 0, '', 'L'],
    tree: ['트리 옷', 'set', 1.7, ''],
    ginger: ['진저쿠키 옷', 'set', 0.25, ''],
    angel: ['천사 옷', 'body', 0.7, ''],
    alien: ['외계인', 'set', 1.5, ''],
    ghost: ['유령', 'set', 0.45, ''],
    udon: ['컵우동', 'head', 1.7, ''],
};
const SKIP = ['cherry', 'crawl', 'toddle'];             // 짝이 있어야 하거나 자세가 달라서 모임방에서는 안 나온다
const PART = { set: 'all', head: 'head', face: 'head', ring: 'head', mask: 'head', body: 'body', hand: 'hold', foot: 'body', back: 'body', eye: 'eyes' }, part = k => PART[WEAR[k][1]];
const BLIND = ['skeleton', 'ghost', 'vest'], NOHAND = ['duvet', 'jar', 'magpie'], BULKY = ['rabbit', 'snowman', 'yakgwa', 'popcorn'];
const clash = (h, o) => part(h) === 'hold' && (NOHAND.includes(o) || WEAR[h][4] === 'F' && BULKY.includes(o)) || part(h) === 'eyes' && BLIND.includes(o);
const bumps = (k, o) => { const p = part(k), q = part(o); return p === q || [k, o].includes('gat') && [k, o].includes('longBlack') || [p, q].includes('all') && [p, q].some(v => v === 'body' || v === 'head') || clash(k, o) || clash(o, k); };

/* ---------- 저장. 이 브라우저에만 남는다 ---------- */
const BAD = ['시발(?!점|역|택시)', '씨발', '씨빨', '시빨', '쓰발', '병신', '븅신', '개새끼', '개색기', '새끼야', '좆', '지랄', '미친놈', '미친년', '썅', 'ㅅㅂ', 'ㅆㅂ', 'ㅂㅅ', 'ㅈㄹ', 'fuck', 'shit', 'bitch']
  .map(w => new RegExp(w.replace(/^([^(]+)/, s => [...s].join('[0-9.,~!@*_^-]*')), 'gi'));
const clean = s => BAD.reduce((t, re) => t.replace(re, m => '♥'.repeat(min([...m].length, 4))), s);
const uid = () => Date.now().toString(36) + random().toString(36).slice(2, 7), ago = m => Date.now() - m * 60000;
const SAMPLE = () => ({ title: '', me: { name: '', items: [] }, items: [] }), OLD = { jiwoo: '지우', haneul: '하늘', minjun: '민준' };       // OLD: 예전 시험판에 있던 연습용 친구. 남아 있는 글의 이름표에만 쓴다
// 예전 포스트잇은 배경색 있는 글로 바꾼다. 크기와 자리는 그대로 둔다
const asText = o => o.type === 'note' ? { ...o, type: 'text', bg: o.color, color: INK[0], size: 20, w: 200 } : o;
let data; try { data = JSON.parse(localStorage.getItem(STORE)); } catch { /* 저장소가 막힌 곳 */ }
if (!data || !(Array.isArray(data.items) || data.pages?.length) || !data.me) data = SAMPLE();
/* 채널이 비면 보드도 비운다. 보드는 각자 브라우저에 있어서, 채널에 머문 번호(propz-stay, travel.js도 같이 적는다)를 보드에 함께 적어 둔다
   새로고침하거나 마을에 다녀온 것은 번호가 이어져서 그대로고, 채널을 떠났다 오면 번호가 달라 빈 보드로 시작한다. 남아 있는 사람이 있으면 그 사람의 보드를 받는다. 채널이 아닌 내 모임방은 비우지 않는다 */
if (!SPOT.own) {
  const KEY = 'propz-stay', key = SPOT.key.replace(/^local/, ''); let id = ''; try { const m = JSON.parse(sessionStorage.getItem(KEY)); if (m?.key === key && Date.now() - m.at < 180000 && /^[a-z0-9]{10}$/.test(m.id)) id = m.id; } catch { /* 저장소가 막힌 곳 */ }
  if (!id || data.stay !== id) { data = { ...SAMPLE(), me: data.me, theme: data.theme }; try { localStorage.removeItem(STORE); } catch { /* 저장소가 막힌 곳 */ } }
  data.stay = id ||= ID(10); const stay = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ key, id, at: Date.now() })); } catch { /* 저장소가 막힌 곳 */ } }; stay(); setInterval(stay, 2000); addEventListener('pagehide', stay);
}
// 페이지마다 보드가 하나씩 있다. 전에 쓰던 저장(items 하나)은 1페이지로 옮긴다. data.items는 언제나 지금 페이지의 것
function paged(d) { if (!d.pages) { d.pages = [{ id: uid(), name: '1페이지', items: d.items }]; d.at = d.pages[0].id; } for (const p of d.pages) { p.items = p.items.map(asText); for (const o of p.items) if (o.by === 'me') o.by = WHO; } d.names ??= {}; d.stamp ??= d.pages.some(p => p.items.length) ? 1 : 0; delete d.items; const now = () => d.pages.find(p => p.id === d.at) ?? d.pages[0]; Object.defineProperty(d, 'page', { get: now }); Object.defineProperty(d, 'items', { get: () => now().items, set: v => { now().items = v; } }); return d; }
paged(data); const MAXPAGE = 20;
let saveT = 0, flushT = 0; const store = () => { clearTimeout(saveT); saveT = 0; flush(); try { localStorage.setItem(STORE, JSON.stringify(data)); } catch { /* 저장 못 해도 회의는 계속 */ } }, save = () => { share(); clearTimeout(saveT); saveT = setTimeout(store, 400); };
const share = () => { flushT ||= setTimeout(flush, 120); };       // 바뀐 것을 모아서 다른 사람에게 보낸다. 아래 '함께 쓰기'
addEventListener('pagehide', () => { if (saveT) store(); });
/* 되돌리기는 페이지마다 따로, 내가 한 일만 되돌린다. keep()으로 한 묶음을 열면 그 뒤로 바뀐 것의 예전 모습(글 번호 → 예전 내용, 없었으면 null)이 flush에서 담긴다 */
const pasts = new Map(), pastOf = () => pasts.get(data.page.id) ?? pasts.set(data.page.id, []).get(data.page.id), keep = () => { flush(); const past = pastOf(); past.push(new Map()); if (past.length > 60) past.shift(); $('undo').disabled = false; };
function undo() {
  stopEdit(); flush(); const past = pastOf(); let p; do p = past.pop(); while (p && !p.size); $('undo').disabled = !past.length; if (!p) return; select(null);
  for (const [id, was] of p) { const i = data.items.findIndex(o => o.id === id); if (was === null) { if (i >= 0) data.items.splice(i, 1); } else if (i >= 0) data.items[i] = JSON.parse(was); else data.items.push(JSON.parse(was)); }
  flush(false); drawItems(); save(); refreshCard();
}

/* ---------- 사진 보관함 ----------
   사진은 용량이 크니 글과 따로 이 브라우저의 IndexedDB에 둔다. 보드에는 번호(src)만 적는다 */
const photos = new Map();                               // 번호 → { url, img }
const shelf = new Promise(ok => { try { const q = indexedDB.open('propz-meeting', 1); q.onupgradeneeded = () => q.result.createObjectStore('photos'); q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null); } catch { ok(null); } });
const onShelf = async (mode, f) => { const db = await shelf; if (!db) return null; return new Promise(ok => { try { const t = db.transaction('photos', mode), q = f(t.objectStore('photos')); t.oncomplete = () => ok(q?.result ?? true); t.onerror = t.onabort = () => ok(null); } catch { ok(null); } }); };
const openPhoto = async (id, blob) => { const url = URL.createObjectURL(blob), img = new Image(); img.src = url; await img.decode(); photos.set(id, { url, img, blob }); return img; };
async function getPhoto(id) { if (photos.has(id)) return photos.get(id); const b = await onShelf('readonly', t => t.get(id)); if (!(b instanceof Blob)) return null; try { await openPhoto(id, b); } catch { return null; } return photos.get(id); }
// 보드에서 완전히 사라진 사진은 다음에 열 때 치운다
async function tidyShelf() { const used = new Set(), see = d => (d?.pages ?? []).forEach(p => p.items.forEach(o => { if (o.type === 'photo') used.add(o.src); })); see(data); try { for (const k of Object.keys(localStorage)) if (k.startsWith('propz-meeting-1')) see(JSON.parse(localStorage.getItem(k))); } catch { return; } const all = await onShelf('readonly', t => t.getAllKeys()); if (Array.isArray(all)) for (const k of all) if (!used.has(k)) await onShelf('readwrite', t => t.delete(k)); }

/* ---------- 3D 준비 ---------- */
const room = $('room'), board = $('board'), stage = $('stage'), loading = $('loading');
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: stage, alpha: true, antialias: true }); } catch { loading.textContent = '이 브라우저에서는 3D를 볼 수 없어요. 크롬이나 엣지로 열어주세요.'; throw new Error('WebGL 없음'); }
renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;       // 그림자는 누가 움직일 때만 다시 그린다
const scene = new THREE.Scene(), world = new THREE.Group(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200); scene.add(world);
const lights = s => { const sun = new THREE.DirectionalLight('#FFE6CB', 2.1), sky = new THREE.HemisphereLight('#D3DCFF', '#E3BFD2', 1.25); s.add(sun, sun.target, sky); s.environment = env; s.environmentIntensity = 0.35; return sun; };
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture, sun = lights(scene);
sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w + 26, BOARD.h + 24), new THREE.ShadowMaterial({ color: '#3A3F78', opacity: 0.26 })); ground.rotation.x = -PI / 2; ground.position.set(BOARD.w / 2, 0, BOARD.h / 2); ground.receiveShadow = true; scene.add(ground);
const C = window.makeCast({ THREE, RoundedBoxGeometry, mergeGeometries, toCreasedNormals }, world);
C.hats(k => k === 'perm' || k === 'bald' ? 1.5 : ({ head: 1, ring: 2, mask: 2 })[WEAR[k]?.[1]] ?? 0);

// 의자: 앉을 때 제자리에 생긴다
const chairOf = (color, big) => {       // big: 등이 많이 나온 옷(ROOMY)은 넓고 깊은 의자에 앉는다. 등받이(back)를 몸 뒤로 물려서 옷이 뚫고 나오지 않게 한다
  const g = new THREE.Group(), m = C.clay(color, { roughness: 0.55 }), wood = C.clay('#B9814F', { roughness: 0.6 }), w = big ? 3.1 : 2.5, front = big ? 1.25 : 1.05, back = big ? 1.92 : 1.42, thick = 0.44, leg = w / 2 - 0.3;
  C.put(g, C.rbox(w, 0.36, front + back + 0.1, 0.17), m, 0, 0.94, (front - back - 0.1) / 2); for (const x of [-leg, leg]) for (const z of [-back + 0.2, front - 0.3]) C.put(g, C.pill(0.14, 0.75), wood, x, 0.46, z);
  for (const x of [-leg, leg]) C.put(g, C.pill(0.14, 1.5), wood, x, 1.75, -back); C.put(g, C.rbox(w + 0.1, big ? 1.15 : 1, thick, 0.2), m, 0, big ? 2.4 : 2.32, -back); return C.bake(g);
};
const ROOMY = ['rabbit', 'jar', 'duvet', 'magpie', 'tiger', 'ghost', 'berrycake', 'berrychoco', 'candlecake', 'candlechoco'], roomyChair = a => a.items.some(k => ROOMY.includes(k));       // 등이 1.6칸 넘게 나온 옷. 새 옷을 더할 때 등받이를 뚫으면 여기에 넣는다
// 이불: 가운데가 몸 모양으로 볼록하고 가장자리는 바닥에 닿는다
const blanketOf = color => {
  const g = new THREE.Group(), cloth = C.gingham(color, 5, 4.4); cloth.side = THREE.DoubleSide; const q = new THREE.PlaneGeometry(4, 3.3, 40, 32); q.rotateX(-PI / 2); const p = q.attributes.position, rise = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), u = 1 - rise(0.75, 1.95, abs(x)), v = 1 - rise(1.25, 1.65, z); p.setY(i, 0.1 + 2.75 * u * v + 0.05 * sin(x * 5 + z * 2) * (1 - u * 0.6)); p.setX(i, x + 0.06 * sin(z * 4)); } q.computeVertexNormals(); C.put(g, q, cloth);
  const hem = []; for (let i = 0; i <= 24; i++) { const x = -1.98 + i / 24 * 3.96, u = 1 - rise(0.75, 1.95, abs(x)); hem.push(new THREE.Vector3(x, 0.16 + 2.75 * u, -1.6)); } C.put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hem), 60, 0.2, 10), C.clay('#FFFDF8', { roughness: 0.9 })); return C.bake(g);
};
const pillow = (() => { const g = new THREE.Group(); C.put(g, C.rbox(3.3, 0.6, 1.9, 0.3), C.clay('#FFFDF8', { roughness: 0.9 }), 0, 0.3, 0); return C.bake(g); })();

/* ---------- 사람 ---------- */
const people = [], tags = $('tags'), SHIRT = ['#FFFFFF', '#3F8F7A', '#A9D3F5', '#D9483B', '#F3C14B', '#8E7CC3', '#F2A2B8'], HAIR = ['#8C5A48', '#4A3350', '#2F2A3A', '#B5763F'], FACE = ['dot', 'smile', 'flat'], TINT = ['#C42B60', '#3F8F7A', '#4D8FE0', '#F79A5B', '#8A6FD1', '#E2A22E'];
const numOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };        // 사람마다 정해진 색. 누구 화면에서나 같다
// 마을에서 온 사람은 마을에서 보이던 얼굴, 머리, 상의 그대로다 (look). 바로 온 사람은 번호로 정한다
function lookOf(l) { const hex = c => /^#[0-9a-f]{6}$/i.test(c); return l && hex(l.shirt) && hex(l.hair) && FACE.includes(l.face) ? { shirt: l.shirt, hair: l.hair, face: l.face } : null; }
function addPerson(id, who, name, x, z, items, seen) {
  const n = numOf(who), looked = lookOf(seen) ?? { shirt: SHIRT[n % SHIRT.length], hair: HAIR[(n >>> 4) % HAIR.length], face: FACE[(n >>> 8) % FACE.length] }, a = C.makeActor(looked), tag = document.createElement('div'), label = document.createElement('span'), say = document.createElement('span'), color = TINT[(n >>> 12) % TINT.length]; tag.className = 'tag' + (id === NET ? ' is-me' : ''); say.className = 'tag__say'; say.hidden = true; label.textContent = name; tag.append(label, say); tags.append(tag); a.label = label; a.say = say; a.who = who;
  Object.assign(a, { id, name, looked, x, z, dir: 0, goal: null, items: [], tag, color, walk: 0, go: 0, still: performance.now(), idle: performance.now(), pose: 'stand', want: 'stand', k: { sit: 0, lie: 0, blanket: 0, on: 0 }, seat: null, toSeat: null, perch: null, chair: null, bed: null, faint: false });
  a.root.scale.setScalar(SIZE); a.root.visible = true; items.forEach(k => { a.wear(k); a.items.push(k); }); for (let i = 0; i < 12; i++) a.grow(0.1); people.push(a); return a;
}
function pick(a) {   // 옷 뽑기: 겹치는 부위만 바뀐다
  const can = Object.keys(WEAR).filter(k => !SKIP.includes(k) && !a.items.includes(k) && !(['hold', 'eyes'].includes(part(k)) && a.items.some(o => part(o) !== part(k) && bumps(k, o)))), kinds = [...new Set(can.map(k => WEAR[k][3] || k))], one = kinds[random() * kinds.length | 0], same = can.filter(k => (WEAR[k][3] || k) === one), k = same[random() * same.length | 0];
  a.items.filter(o => bumps(k, o)).forEach(o => a.takeOff(o)); a.items = a.items.filter(o => !bumps(k, o)); a.wear(k); a.items.push(k); a.fresh = performance.now() + 700; return k;
}
// 마을에서 왔으면 거기서 입던 옷 그대로 (travel.js가 이 탭에 남긴다). 새로 열었으면 기본 의상
let bag = null; try { bag = JSON.parse(sessionStorage.getItem('propz-wear') ?? (location.hash.startsWith('#wear=') ? decodeURIComponent(location.hash.slice(6)) : 'null')); sessionStorage.removeItem('propz-wear'); } catch { /* 저장소가 막힌 곳 */ } if (location.hash.startsWith('#wear=')) try { history.replaceState(null, '', location.pathname + location.search); } catch { /* 파일로 열면 못 바꾸는 브라우저가 있다 */ }
const fromVillage = Array.isArray(bag?.items ?? bag), own = [...new Set(fromVillage ? bag.items ?? bag : [])].filter(k => typeof k === 'string' && Object.hasOwn(WEAR, k)).filter((k, i, l) => !(k === 'gat' && l.includes('longBlack'))).slice(0, 8), first = own; if (fromVillage) data.me.look = lookOf(bag.look);
const NET = window.Net?.id ?? 'me', nickOf = s => clean(WORDS(s)).slice(0, 8); let nick = data.me.name === '나' ? '' : nickOf(data.me.name); try { nick ||= nickOf(localStorage.getItem('propz-nick')); nick = nickOf(JSON.parse(sessionStorage.getItem('village-note'))?.name) || nick; } catch { /* 저장소가 막힌 곳 */ }       // 마을에서 쓰던 닉네임으로 들어온다
const me = addPerson(NET, WHO, nick || '나', (innerWidth > 767 ? 34 : 36) + (random() - 0.5) * (innerWidth > 767 ? 16 : 5), 15 + random() * 3, first, data.me.look);
const byId = id => people.find(a => a.id === id), here = a => a === me || a.page === data.page.id;       // 다른 페이지를 보는 사람은 안 보인다
data.me.items = [...me.items];

// 제자리에 있은 시간으로 자세를 정한다. idle은 마지막으로 뭔가 만진 때
function restOf(a, now) { if (a.seat) return 'sit'; if (a.net) return a.net.pose; const s = (now - a.still) / 1000, q = (now - a.idle) / 1000; return s >= REST.lie && q >= REST.lie ? 'lie' : s >= REST.sit ? 'sit' : 'stand'; }
function setPose(a, p) {
  if (a.pose === p) return; a.pose = p; a.tag.classList.toggle('is-asleep', p === 'lie');
  if (p === 'sit' && !a.seat) { const big = roomyChair(a); if (a.chair && a.chairBig !== big) { a.chair.removeFromParent(); a.chair = null; } if (!a.chair) { a.chair = chairOf(a.color, big); a.chairBig = big; a.root.add(a.chair); } }
  if (p === 'lie') { if (!a.bed) { const b = a.bed = { pillow: pillow.clone(), blanket: blanketOf(a.color) }; b.pillow.position.set(0, 0, -1.35); b.blanket.position.set(0, 0, 1.4); a.root.add(b.pillow, b.blanket); } }
}
const ease = (v, to, dt, r = 7) => abs(to - v) < 0.002 ? to : v + (to - v) * (1 - Math.exp(-r * dt));
const MESS = [['popcorn', C.popcornMess], ['tomato', C.splat]];
function wake(a) { a.still = a.idle = performance.now(); }
function movePerson(a, dt, now) {
  let vx = 0, vz = 0;
  if (a === me && (keys.x || keys.z)) { const d = hypot(keys.x, keys.z); vx = keys.x / d; vz = keys.z / d; a.goal = a.toSeat = a.then = null; }
  else if (a.goal) { const to = a === me ? games.way(a, a.goal) : a.goal, dx = to[0] - a.x, dz = to[1] - a.z, d = hypot(dx, dz); if (d < 0.12 && to === a.goal) { a.goal = null; const then = a.then; a.then = null; then?.(); } else { const k = min(1, d / 0.8 + 0.25); vx = dx / d * k; vz = dz / d * k; } }
  if (a.net && !a.seat && !a.perch) { const dx = a.net.x - a.x, dz = a.net.z - a.z, d = hypot(dx, dz); if (d > 14) { a.x = a.net.x; a.z = a.net.z; } else if (d > 0.06) { const k = min(2, d / 0.9 + 0.12); vx = dx / d * k; vz = dz / d * k; } else a.face = a.net.face; }        // 다른 사람: 받은 자리로 걸어간다. 멀어지면 조금 빨리
  if (a === me && (keys.run || a.goal && a.rush)) { vx *= RUN; vz *= RUN; }
  const pace = hypot(vx, vz), moving = pace > 0.01; if (moving) { wake(a); a.seat = null; }
  setPose(a, restOf(a, now));
  const K = a.k; if (a.perch) {       // 소파에 올라가고 내려오기
    const q = a.perch, up = !!a.seat, to = up ? [q.x, q.z] : q.front; K.on = ease(K.on, up ? 1 : 0, dt, 9); a.x = ease(a.x, to[0], dt, 9); a.z = ease(a.z, to[1], dt, 9); if (!up && K.on < 0.06) { K.on = 0; a.perch = null; }
  }
  K.sit = ease(K.sit, a.pose === 'sit' ? 1 : 0, dt); K.lie = ease(K.lie, a.pose === 'lie' ? 1 : 0, dt, 5); K.blanket = ease(K.blanket, a.pose === 'lie' ? 1 : 0, dt);
  if (a.net && !moving && !a.perch) a.go = ease(a.go, 0, dt, 12);
  if (moving && K.lie < 0.35 && K.sit < 0.5 && !a.perch) {
    // 러그 안에서만 걷는다. 소파로 갈 때만 밖으로 나가고, 나와 있으면 안쪽으로만 걸어 들어온다
    const free = !!a.toSeat || !!a.net, [nx, nz] = games.step(a, a.x + vx * SPEED * dt, a.z + vz * SPEED * dt); a.x = free ? nx : min(max(BOARD.w - 1, a.x), max(min(1, a.x), nx)); a.z = free ? nz : min(max(BOARD.h - 0.6, a.z), max(min(1.4, a.z), nz)); a.face = atan2(vx, vz); a.go = ease(a.go, 1, dt, 14); a.walk += dt * 11 * max(1, min(1.45, pace)); stepOn(a);
  } else a.go = ease(a.go, 0, dt, 12);
  // 앉거나 누워도 방향은 돌리지 않는다. 서 있던 쪽을 그대로 보고 앉고, 그쪽으로 발을 뻗고 눕는다
  let turn = (a.face ?? 0) - a.dir; turn = atan2(sin(turn), cos(turn)); a.dir += turn * (1 - Math.exp(-12 * dt));
  a.root.position.set(a.x, a.perch ? a.perch.y * K.on + 0.7 * sin(PI * K.on) : 0, a.z); a.root.rotation.set(-LEAN * (1 - K.lie), a.dir, 0);
  const b = a.body, hop = abs(sin(a.walk)) * 0.34 * a.go + games.hop(a, now), breath = calm || now - me.idle > QUIET ? 0 : sin(now / 1000 * 1.7 + a.x) * 0.012;
  b.rotation.set(-PI / 2 * K.lie, 0, sin(a.walk) * 0.1 * a.go); b.position.set(0, hop + 0.36 * K.sit + 1.42 * K.lie, 2.0 * K.lie); b.scale.set(1, 1 + breath, 1);
  const baby = a.items.find(k => k === 'crawl' || k === 'toddle'); if (baby) { b.position.y = 0.36 * K.sit + 1.42 * K.lie; if (baby === 'crawl') b.rotation.x = 0; a.crawl(a.walk, a.go, now / 1000 + a.x); } else if (a.items.includes('ghost')) b.position.y += (0.5 + (calm ? 0 : sin(now / 1000 * 1.9) * 0.17)) * (1 - max(K.sit, K.lie));       // 애기는 팔다리로 기고, 유령은 떠 있는다
  if (K.sit !== a.sitWas) { a.sitWas = K.sit; b.traverse(m => { const f = m.morphTargetInfluences; if (f?.length) f[0] = K.sit; }); }
  if (a.chair) { a.chair.visible = K.sit > 0.03 && !a.perch; a.chair.scale.setScalar(max(0.01, K.sit)); }
  if (a.bed) { a.bed.pillow.visible = K.lie > 0.05; a.bed.pillow.scale.setScalar(max(0.01, K.lie)); a.bed.blanket.visible = K.blanket > 0.05; const fat = a.items.some(k => part(k) === 'all' || BULKY.includes(k)) ? 1.32 : 1; a.bed.blanket.scale.set(fat, max(0.02, K.blanket) * fat, max(0.02, K.blanket)); }
  // 자는 동안: 팝콘통은 팝콘이 쏟아져 있고, 토마토 탈은 베개에 뭉개진다. 일어나면 사라진다
  for (const [k, make] of MESS) { const on = K.lie > 0.05 && a.items.includes(k); let m = a.mess?.[k]; if (!on && !m) continue; if (!m) { m = (a.mess ??= {})[k] = make(); m.position.z = -1.35; a.root.add(m); } m.visible = on; m.scale.setScalar(max(0.01, K.lie)); }
  if (K.lie !== a.lieWas) { a.lieWas = K.lie; for (const g of b.children) if (g.userData.kind === 'tomato') g.traverse(m => { if (m.morphTargetInfluences?.length) m.morphTargetInfluences[1] = K.lie; }); }
  a.grow(dt);
  a.busy = moving || a.go > 0.004 || abs(turn) > 0.004 || now < (a.fresh ?? 0) || !!a.perch && (!a.seat || K.on < 1) || [['sit', 'sit'], ['lie', 'lie']].some(([k, p]) => abs(K[k] - (a.pose === p ? 1 : 0)) > 0.001) || abs(K.blanket - (a.pose === 'lie' ? 1 : 0)) > 0.001;
}
// 서 있는 사람이 화면에서 차지하는 높이 (보드 칸). 모자가 높으면 더 크다
const tallOf = a => (4.75 + max(0, ...a.items.map(k => WEAR[k][2]))) * SIZE * (cos(LEAN) * LIFT / VIEW.flat + sin(LEAN));
const boxOf = o => { const e = o.el; return [o.x / UNIT, o.y / UNIT, (e?.offsetWidth || 200) / UNIT, (e?.offsetHeight || 200) / UNIT]; };
// 글을 가리지 않게 그 아래쪽에 선다
function freeSpot(o, a) { const [x, y, w, h] = boxOf(o); return [min(BOARD.w - 1, x + w / 2 + (random() - 0.5) * 2), min(BOARD.h - 0.6, y + h + tallOf(a) + 0.2)]; }

/* ---------- 배경 ----------
   보드 바닥(field)과 둘레의 3D 소품만 바뀌고, 보드에 쓴 것과 캐릭터는 그대로다. 새 배경은 THEMES에 한 덩어리를 더하고 index.html의 설정 메뉴에 단추를 하나 넣는다. 지금은 배경이 거실 하나라 설정 단추를 숨겨 뒀다
     paint 보드 바닥 그림 · build 둘레 소품 (처음 고를 때 한 번만 만든다) · home 처음 보는 자리 · shade 그림자 색 · step 걸은 자국 [색, 진하기, 밝은 테두리, 사라지는 시간(초)] */
const HALF = 0.5, field = $('snow'), tread = $('tread'), prints = []; for (const c of [field, tread]) { c.width = BOARD.w * UNIT * HALF; c.height = BOARD.h * UNIT * HALF; }
const dice = i => { const v = sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
const THEMES = {
  wood: {
    shade: ['#6A3A2C', 0.3], step: ['168,124,84', 0.2, 0, 14],
    home: () => ({ x: 34, z: 11.2, s: min(44, max(20, size.h / 37)) }),
    paint(x, W, H) {
      // 러그: 가운데는 무지 크림색이라 글씨가 잘 읽힌다. 무늬는 가장자리에만 둔다
      x.fillStyle = '#FFF9EE'; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 5200; i++) { x.fillStyle = i % 2 ? 'rgba(214,184,146,.2)' : 'rgba(255,255,255,.8)'; x.fillRect(dice(i) * W, dice(i + 7000) * H, 1 + dice(i + 90) * 3, 1); }
      const line = (d, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.roundRect(d, d, W - d * 2, H - d * 2, 45 - d * 0.6); x.stroke(); }; line(13, 5, '#E9A79A'); line(21, 2, '#F0C98C');
    },
    build(g) { const p = C.detail(0.52, livingRoom); g.add(p); },
  },
};
// 거실: 위쪽 벽에 눈 오는 창과 벽난로, 러그 둘레에 소파와 화분. 색이 같은 것끼리 합쳐서 가볍게 그린다
function livingRoom() {
  const all = new THREE.Group(), soft = c => C.clay(c, { roughness: 0.9 }), WALL = -5.4, L = -12, R = BOARD.w + 12;
  const cream = soft('#F7E7D2'), trim = soft('#FFF8EC'), wood = C.clay('#A9693F', { roughness: 0.6 }), dark = C.clay('#7C4A30', { roughness: 0.65 }), coral = soft('#CF6F61'), coralD = soft('#B95B50'), must = soft('#EDB857'), mustD = soft('#D9A041'), milk = soft('#FFF6E8'), sage = soft('#86AE93'), leaf = soft('#5F9A6C'), leafD = soft('#4A8059'), pot = soft('#D98A62'), gold = C.clay('#E9B44C', { roughness: 0.4 });
  const box = (g, m, x, y, z, w, h, d, r = 0.12, o) => C.put(g, C.rbox(w, h, d, r), m, x, y, z, o);
  const at = (make, x, z, turn = 0, k = 1) => { const g = new THREE.Group(); make(g); g.position.set(x, 0, z); g.rotation.y = turn; g.scale.setScalar(k); all.add(g); };
  // 벽
  box(all, cream, (L + R) / 2, 5, WALL - 0.5, R - L, 10, 1, 0.1); box(all, trim, (L + R) / 2, 0.45, WALL + 0.12, R - L, 0.9, 0.5, 0.1); box(all, wood, (L + R) / 2, 10.1, WALL - 0.4, R - L + 0.6, 0.5, 1.5, 0.15);
  // 창: 바깥은 눈 오는 밤. 그림 한 장을 창마다 같이 쓴다
  const night = document.createElement('canvas'); night.width = 512; night.height = 256; { const x = night.getContext('2d'), s = x.createLinearGradient(0, 0, 0, 256); s.addColorStop(0, '#2E3C7E'); s.addColorStop(1, '#7E8FCB'); x.fillStyle = s; x.fillRect(0, 0, 512, 256); x.fillStyle = '#FFF3CF'; x.beginPath(); x.arc(400, 62, 25, 0, 7); x.fill(); x.fillStyle = '#5F70B0'; x.beginPath(); x.ellipse(120, 262, 190, 74, 0, 0, 7); x.ellipse(420, 272, 200, 70, 0, 0, 7); x.fill(); x.fillStyle = '#3F6E68'; for (const [a, b, k] of [[70, 222, 1], [150, 232, 0.8], [350, 230, 0.9], [452, 226, 1.1]]) for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(a, b - (78 - i * 20) * k); x.lineTo(a - (18 + i * 8) * k, b - (40 - i * 20) * k); x.lineTo(a + (18 + i * 8) * k, b - (40 - i * 20) * k); x.fill(); } x.fillStyle = '#F4F7FF'; x.beginPath(); x.ellipse(256, 272, 330, 46, 0, 0, 7); x.fill(); for (let i = 0; i < 90; i++) { x.beginPath(); x.arc(dice(i + 40) * 512, dice(i + 340) * 236, 1.2 + dice(i + 9) * 2.4, 0, 7); x.fill(); } }
  const map = new THREE.CanvasTexture(night); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const sky = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  for (const x of [-3, 15.5, 52.5, 71]) {
    const w = 12, y = 5.3, h = 6.2, pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), sky); pane.position.set(x, y, WALL + 0.06); all.add(pane);
    for (const s of [-1, 1]) { box(all, trim, x + s * w / 2, y, WALL + 0.15, 0.55, h + 0.5, 0.45); box(all, trim, x, y + s * h / 2, WALL + 0.15, w + 0.5, 0.55, 0.45); box(all, trim, x + s * w / 6, y, WALL + 0.12, 0.22, h, 0.25, 0.05); } box(all, trim, x, y + 0.6, WALL + 0.12, w, 0.22, 0.25, 0.05); box(all, wood, x, y - h / 2 - 0.35, WALL + 0.4, w + 1.4, 0.35, 1.1);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) C.put(all, C.pill(0.36, 6.4), i % 2 ? coral : coralD, x + s * (w / 2 + 0.1 + i * 0.5), 5.1, WALL + 0.62); C.put(all, C.pill(0.13, w + 4), gold, x, 8.95, WALL + 0.62, { r: [0, 0, PI / 2] });
  }
  // 벽난로
  at(g => {
    const brick = soft('#C97A62'), brickD = soft('#B4664F'), pit = new THREE.MeshBasicMaterial({ color: '#3A2220' }); box(g, brick, 0, 3.4, 0, 8.4, 6.8, 2, 0.15); box(g, dark, 0, 6.9, 0.25, 9.6, 0.55, 2.8); box(g, brick, 0, 8.6, -0.3, 5.6, 3.2, 1.2);
    for (let r = 0; r < 6; r++) for (let i = 0; i < 6; i++) if ((r + i) % 3 === 0 && !(r < 4 && i > 0 && i < 5)) box(g, brickD, -3.5 + i * 1.4, 0.75 + r * 1.05, 1.0, 1.2, 0.8, 0.1, 0.04);
    box(g, trim, 0, 2.45, 0.98, 5.4, 4.7, 0.16, 0.08); const hole = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.1), pit); hole.position.set(0, 2.25, 1.08); g.add(hole);
    for (const [x, y, r] of [[-0.75, 0.62, 0.12], [0.7, 0.62, -0.1], [0, 1.02, 0.35]]) C.put(g, C.pill(0.27, 2.1), dark, x, y, 1.35, { r: [0, 0, PI / 2 + r] });
    for (const [c, p, k] of [['#FF8A3C', 1.1, 1], ['#FFC24A', 1.2, 0.68], ['#FFF0B0', 1.3, 0.36]]) for (const [x, y, z] of [[-0.8, 1.7, 0], [0.75, 1.75, 0], [0, 2.1, 0]]) C.put(g, C.ball(0.72 * k, 16), C.light(c, p), x, y - (1 - k) * 0.55, 1.25 + (1 - k) * 0.5, { s: [0.8, 1.55, 0.4] });
    box(g, brickD, 0, 0.18, 1.9, 9, 0.36, 2.6); for (const [x, m] of [[-3.3, milk], [-2.6, coral], [3, must]]) C.put(g, C.pill(0.22, 0.7), m, x, 7.6, 0.6); C.put(g, C.ball(0.55, 16), pot, 2, 7.6, 0.5); for (let i = 0; i < 5; i++) C.put(g, C.ball(0.36, 12), i % 2 ? leaf : leafD, 2 + cos(i * 1.26) * 0.42, 8.25 + (i % 2) * 0.25, 0.5 + sin(i * 1.26) * 0.3);
  }, 34, WALL + 0.9);
  const seat = (m, d, n) => g => { const w = n * 2.7; box(g, d, 0, 0.75, 0, w + 1.5, 1.1, 3.6, 0.4); box(g, m, 0, 2.05, -1.55, w + 1.5, 2.9, 1.0, 0.45); for (const s of [-1, 1]) { box(g, m, s * (w / 2 + 0.35), 1.35, 0.1, 1.0, 1.9, 3.7, 0.45); for (const z of [-1.3, 1.4]) C.put(g, C.pill(0.17, 0.2), dark, s * (w / 2 + 0.2), 0.18, z); } for (let i = 0; i < n; i++) box(g, m, (i - (n - 1) / 2) * 2.7, 1.45, 0.3, 2.62, 0.75, 2.9, 0.34); };
  const cushion = (m, x, turn = 0) => g => box(g, m, x, 2.45, -0.72, 1.6, 1.5, 0.6, 0.3, { r: [-0.25, 0, turn] });
  const plant = g => { C.put(g, new THREE.CylinderGeometry(0.95, 0.7, 1.5, 18), pot, 0, 0.75, 0); C.put(g, C.donut(0.95, 0.13), pot, 0, 1.5, 0, { r: [PI / 2, 0, 0] }); for (let i = 0; i < 11; i++) { const a = i * 2.4, k = i / 11; C.put(g, C.ball(0.8, 12), i % 2 ? leaf : leafD, cos(a) * (1.15 - k * 0.7), 2.1 + k * 2.3, sin(a) * (1.15 - k * 0.7), { s: [0.55, 1.1, 0.24], r: [0.5 * sin(a), -a + PI / 2, -0.6 * cos(a)] }); } };
  const lamp = g => { C.put(g, new THREE.CylinderGeometry(0.8, 0.9, 0.2, 20), dark, 0, 0.1, 0); C.put(g, C.pill(0.09, 5), gold, 0, 2.7, 0); C.put(g, new THREE.CylinderGeometry(0.75, 1.25, 1.6, 22), C.light('#FFDF9E', 0.95), 0, 5.7, 0); };
  const table = g => { C.put(g, new THREE.CylinderGeometry(1.35, 1.35, 0.25, 28), wood, 0, 1.35, 0); for (let i = 0; i < 3; i++) C.put(g, C.pill(0.12, 0.95), dark, cos(i * 2.1) * 0.8, 0.65, sin(i * 2.1) * 0.8); C.put(g, new THREE.CylinderGeometry(0.32, 0.26, 0.55, 16), milk, -0.4, 1.75, 0.2); C.put(g, C.donut(0.18, 0.05), milk, -0.75, 1.75, 0.2); C.put(g, C.ball(0.3, 14), C.clay('#F29A3E'), 0.45, 1.75, 0.1); C.put(g, C.ball(0.3, 14), C.clay('#F29A3E'), 0.15, 1.75, -0.4); };
  const pouf = m => g => { C.put(g, C.ball(1.25, 22), m, 0, 0.7, 0, { s: [1, 0.62, 1] }); C.put(g, C.ball(0.16, 10), milk, 0, 1.45, 0); };
  const both = (...f) => g => f.forEach(q => q(g));
  // 위: 벽난로를 사이에 두고 마주한 자리
  at(both(seat(coral, coralD, 3), cushion(milk, -3.1, 0.12), cushion(must, 2.9, -0.15)), 17.5, -1.2); at(lamp, 25.4, -2.6); at(both(seat(must, mustD, 1), cushion(milk, 0)), 46.4, -1.2, -0.12); at(table, 50.6, -1.4); at(both(seat(must, mustD, 1), cushion(coral, 0)), 54.8, -1.2, 0.12); at(plant, 60.8, -2.8, 0, 1.15); at(plant, 9.2, -2.8, 1, 1.15);
  // 양옆과 아래
  at(both(seat(sage, soft('#6F9A7E'), 3), cushion(milk, -3), cushion(coral, 3, 0.1)), -3.6, 14, PI / 2); at(plant, -4, 22.6, 2); at(both(seat(coral, coralD, 1), cushion(milk, 0)), -3.6, 30, PI / 2); at(both(seat(must, mustD, 1), cushion(milk, 0)), BOARD.w + 3.6, 11, -PI / 2); at(table, BOARD.w + 3.8, 15.4); at(both(seat(sage, soft('#6F9A7E'), 1), cushion(must, 0)), BOARD.w + 3.6, 19.8, -PI / 2); at(lamp, BOARD.w + 4.4, 26); at(plant, BOARD.w + 4, 33, 3, 1.1);
  for (const [x, m] of [[17, sage], [21, coral], [47, must], [51, sage]]) at(pouf(m), x, BOARD.h + 3.4);
  return C.bake(all);
}
/* 앉을 수 있는 자리 [x, z, 보는 방향, 앉는 높이]. livingRoom의 소파, 의자, 방석과 같은 자리다. front는 앉기 전에 걸어가서 서는 곳 */
THEMES.wood.seats = [[17.5, -1.2, 0, 3], [46.4, -1.2, -0.12, 1], [54.8, -1.2, 0.12, 1], [-3.6, 14, PI / 2, 3], [-3.6, 30, PI / 2, 1], [BOARD.w + 3.6, 11, -PI / 2, 1], [BOARD.w + 3.6, 19.8, -PI / 2, 1]].flatMap(([x, z, t, n]) => Array.from({ length: n }, (_, i) => { const u = (i - (n - 1) / 2) * 2.7, v = 0.45; return { x: x + u * cos(t) + v * sin(t), z: z - u * sin(t) + v * cos(t), dir: t, y: 0.95 }; }))
  .concat([17, 21, 47, 51].map(x => ({ x, z: BOARD.h + 3.4, dir: 0, y: 0.6, up: true })));
for (const q of THEMES.wood.seats) q.front = q.up ? [q.x, q.z - 2] : [q.x + 1.9 * sin(q.dir), q.z + 1.9 * cos(q.dir)];
const seatOwner = q => people.find(a => a.seat === q || a.toSeat === q);
// 누른 곳에서 가장 가까운 자리. 앉는 면은 바닥보다 위로 떠 보이니 그만큼 올려서 찾는다
function seatAt(px, py) { const [x, z] = toBoard(px, py); let best = null, near = 1; for (const q of look().seats ?? []) { const d = hypot((x - q.x) / 1.7, (z - (q.z - (q.up ? 0.5 : 0.9))) / (q.up ? 1.3 : 2)); if (d < near && (!best || !seatOwner(q) || seatOwner(best))) { near = d; best = q; } } return best; }
function sitOn(a, q) { const who = seatOwner(q); if (who === a) return; if (who) { toast(`${who.name} 님이 앉아 있어요`); return; } a.goal = [...q.front]; a.toSeat = q; a.then = () => { if (a.toSeat !== q) return; a.toSeat = null; if (look().seats?.includes(q)) { a.seat = a.perch = q; a.face = q.dir; } }; if (a === me) view.follow = true; }
let theme = Object.hasOwn(THEMES, data.theme) ? data.theme : 'wood'; const sets = {}, look = () => THEMES[theme];
function setTheme(name, first = false) {
  theme = name; room.dataset.theme = document.body.dataset.theme = name; const t = look(); field.getContext('2d').clearRect(0, 0, field.width, field.height); t.paint(field.getContext('2d'), field.width, field.height);
  if (!sets[name]) { sets[name] = new THREE.Group(); t.build(sets[name]); world.add(sets[name]); } for (const k in sets) sets[k].visible = k === name;
  for (const a of people) { a.seat = a.toSeat = null; if (!first && a.perch) { a.x = min(BOARD.w - 1, max(1, a.perch.front[0])); a.z = min(BOARD.h - 0.6, max(1.4, a.perch.front[1])); a.perch = null; a.k.on = 0; wake(a); } }
  ground.material.color.set(t.shade[0]); ground.material.opacity = t.shade[1]; prints.length = 0; tread.getContext('2d').clearRect(0, 0, tread.width, tread.height);
  document.querySelectorAll('[data-theme-pick]').forEach(b => b.setAttribute('aria-pressed', b.dataset.themePick === name));
  if (first) return; data.theme = name; save(); view.follow = false; glide = null; Object.assign(view, t.home()); games.fit(); aimed = ''; drawn = 0; renderer.shadowMap.needsUpdate = true; kick();
}
function stepOn(a) { if (!here(a)) return; const n = Math.floor(a.walk / PI); if (n === a.stepN) return; a.stepN = n; const s = n % 2 ? 1 : -1; prints.push({ x: a.x + cos(a.dir) * 0.34 * s, z: a.z - sin(a.dir) * 0.34 * s, r: a.dir, t: performance.now() }); if (prints.length > 400) prints.shift(); }
let treadT = 0; function treadSnow(now) {
  if (!prints.length && !treadT || now - treadT < (now - (prints.at(-1)?.t ?? 0) < 600 ? 90 : 1000)) return; treadT = now; const x = tread.getContext('2d'), k = UNIT * HALF; x.clearRect(0, 0, tread.width, tread.height); while (prints.length && now - prints[0].t > look().step[3] * 1000) prints.shift(); if (!prints.length) treadT = 0;
  for (const p of prints) { const f = min(1, (look().step[3] - (now - p.t) / 1000) / 12); x.save(); x.translate(p.x * k, p.z * k); x.rotate(-p.r); x.fillStyle = `rgba(${look().step[0]},${look().step[1] * f})`; x.beginPath(); x.ellipse(0, 0, 0.2 * k, 0.3 * k, 0, 0, 7); x.fill(); if (look().step[2]) { x.fillStyle = `rgba(255,255,255,${look().step[2] * f})`; x.beginPath(); x.ellipse(0, 0.09 * k, 0.17 * k, 0.24 * k, 0, 0, 7); x.fill(); } x.restore(); }
}

/* ---------- 보는 자리. 보드와 3D가 같은 값을 쓴다 ---------- */
const view = { x: 34, z: 20.7, s: 0, follow: false }, size = { w: 0, h: 0 }, STRETCH = VIEW.flat / sin(VIEW.tilt), LIFT = STRETCH * cos(VIEW.tilt);
const least = () => games.on ? 5 : VIEW.min;       // 테트리스 판은 폰에서도 다 보여야 해서 더 작게까지 줄인다
function resize() { size.w = room.clientWidth; size.h = room.clientHeight; renderer.setPixelRatio(min(devicePixelRatio || 1, 1.5)); kick(); renderer.setSize(size.w, size.h, false); if (!view.s) Object.assign(view, look().home()); games.fit(); }
let aimed = ''; function aim() {        // 화면이 달라졌으면 true
  view.s = min(VIEW.max, max(least(), view.s)); view.x = min(BOARD.w, max(0, view.x)); view.z = min(BOARD.h, max(0, view.z));
  const key = [view.x.toFixed(3), view.z.toFixed(3), view.s.toFixed(3), size.w, size.h].join(); if (key === aimed) return false; aimed = key;
  const { x, z, s } = view, w = size.w / 2 / s, h = size.h / 2 / s / STRETCH; cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h; cam.near = 1; cam.far = 220; cam.position.set(x, 100 * sin(VIEW.tilt), z + 100 * cos(VIEW.tilt)); cam.lookAt(x, 0, z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const k = s / UNIT; board.style.setProperty('--k', (1 / k).toFixed(3)); board.style.transform = `matrix(${k}, 0, 0, ${k * VIEW.flat}, ${size.w / 2 - x * s}, ${size.h / 2 - z * s * VIEW.flat})`;
  // 그림자를 비추는 자리는 4칸씩 건너뛰며 따라온다. 화면을 조금 옮길 때마다 다시 그리지 않게
  const c = sun.shadow.camera, r = Math.ceil((max(w, h * 1.2) + 6) / 4) * 4, sx = Math.round(x / 4) * 4, sz = Math.round(z / 4) * 4;
  if (c.right !== r || sun.target.position.x !== sx || sun.target.position.z !== sz) { sun.target.position.set(sx, 0, sz); sun.position.set(sx - 14, 34, sz + 13); c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 110; c.updateProjectionMatrix(); renderer.shadowMap.needsUpdate = true; }
  return true;
}
const toBoard = (px, py) => [view.x + (px - size.w / 2) / view.s, view.z + (py - size.h / 2) / view.s / VIEW.flat];
const toScreen = (x, z, y = 0) => [size.w / 2 + (x - view.x) * view.s, size.h / 2 + (z - view.z) * view.s * VIEW.flat - y * view.s * LIFT];
function zoom(px, py, k) { const [x, z] = toBoard(px, py); view.s = min(VIEW.max, max(least(), view.s * k)); const [a, b] = toBoard(px, py); view.x += x - a; view.z += z - b; view.follow = false; }

/* ---------- 보드 위의 것 ---------- */
const itemsEl = $('items'), ink = $('ink'), NS = 'http://www.w3.org/2000/svg'; let tool = 'move', textBg = '', textInk = INK[0], textFat = 700, penFat = 6, inkColor = INK[0], picked = null, editing = null;
const itemOf = el => { const e = el?.closest?.('[data-id]'); return e ? data.items.find(o => o.id === e.dataset.id) : null; };
const elOf = o => document.querySelector(`[data-id="${o.id}"]`);
const nameOf = who => who === WHO ? me.name : people.find(a => a.who === who)?.name ?? (Object.hasOwn(data.names, who) ? data.names[who] : OLD[who]) ?? '친구';
const pathOf = p => p.length < 2 ? `M${p[0]}l.1 0` : 'M' + p[0] + p.slice(1, -1).map((q, i) => `Q${q} ${(q[0] + p[i + 2][0]) / 2},${(q[1] + p[i + 2][1]) / 2}`).join('') + 'L' + p.at(-1);
const boldOf = o => o.fw ?? (o.w ? 400 : 700), PEN = { min: 2, max: 20 }, fatOf = o => o.lw ?? 6;        // 글씨 굵기 400/700, 펜 굵기 (보드 px). 값이 없는 것은 예전에 쓴 것
// z는 모서리를 끌어 키운 배율. 여백과 줄 너비도 같이 커져서 줄이 바뀌는 자리가 그대로다. 안 키운 글에는 없다
const TEXT = 24, ZOOM = { min: 0.5, max: 12 }, zOf = o => o.z ?? 1, sizeOf = o => (o.size ?? 32) * zOf(o);        // 새로 쓰는 글의 크기 (보드 px). size가 없는 것은 예전에 쓴 텍스트
function drawItem(o) {
  let e = elOf(o);
  if (o.type === 'photo') {
    if (!e) { e = document.createElement('div'); e.dataset.id = o.id; e.className = 'photo'; const m = document.createElement('img'), g = document.createElement('i'); m.alt = o.name || '이미지'; m.draggable = false; g.className = 'photo__grip'; e.append(m, g); itemsEl.append(e); getPhoto(o.src).then(p => { if (p) m.src = p.url; else { e.classList.add('is-lost'); want(o.src); } }); }
    e.style.left = o.x + 'px'; e.style.top = o.y + 'px'; e.style.width = o.w + 'px'; e.style.height = o.h + 'px'; Object.defineProperty(o, 'el', { value: e, enumerable: false, configurable: true }); e.classList.toggle('is-on', picked === o); return e;
  }
  if (o.type === 'draw') { if (!e) { e = document.createElementNS(NS, 'path'); e.dataset.id = o.id; ink.append(e); } e.setAttribute('d', pathOf(o.pts)); e.setAttribute('stroke', o.color); e.style.strokeWidth = fatOf(o); e.setAttribute('transform', `translate(${o.x} ${o.y})`); }
  else {
    if (!e) { e = document.createElement('div'); e.dataset.id = o.id; e.className = 'words'; const t = document.createElement('div'), by = document.createElement('div'); t.className = 'words__text'; by.className = 'words__by'; e.append(t, by, make('i', 'photo__grip')); itemsEl.append(e); }
    e.style.left = o.x + 'px'; e.style.top = o.y + 'px'; e.style.setProperty('--c', o.color); e.style.setProperty('--b', o.bg || 'transparent'); e.style.setProperty('--s', sizeOf(o) + 'px'); e.style.setProperty('--z', zOf(o)); e.style.fontWeight = boldOf(o); e.style.width = o.w ? o.w * zOf(o) + 'px' : ''; e.classList.toggle('is-bg', !!o.bg); e.classList.toggle('is-memo', !!o.w); if (editing !== o) e.firstChild.textContent = o.text; e.children[1].textContent = nameOf(o.by);
  }
  Object.defineProperty(o, 'el', { value: e, enumerable: false, configurable: true }); e.classList.toggle('is-on', picked === o); return e;
}
function drawItems() { itemsEl.replaceChildren(); ink.replaceChildren(); data.items.forEach(drawItem); }
function select(o) { const was = picked; picked = o; was && was.el?.classList.remove('is-on'); o?.el?.classList.add('is-on'); drawPop(); }
function add(o) { keep(); const it = { id: uid(), by: WHO, at: Date.now(), ...o }; data.items.push(it); drawItem(it); save(); return it; }
function remove(o) { keep(); data.items = data.items.filter(q => q !== o); elOf(o)?.remove(); if (picked === o) select(null); save(); refreshCard(); toast('지웠어요. 되돌리기로 살릴 수 있어요'); }
function edit(o, fresh = false) {
  if (o.type === 'draw' || o.type === 'photo' || editing === o) return; stopEdit(); editing = o; select(o); const e = o.el, box = e.firstChild, t = document.createElement('textarea'); t.value = o.text; t.rows = 1; t.maxLength = 500; t.setAttribute('aria-label', '글 내용'); t.placeholder = '글을 적어보세요';
  if (zOf(o) !== 1) { const most = (o.bg ? 344 : 624) * zOf(o); t.cols = 1; t.style.minWidth = min(most, max(o.bg ? 240 : 320, box.offsetWidth + sizeOf(o))) + 'px'; }        // 키운 글은 입력칸이 글자 크기만큼 넓어져 화면을 벗어난다. 지금 글 너비에 맞춘다
  const fit = () => { t.style.height = '0'; t.style.height = t.scrollHeight + 'px'; drawPop(); }; edit.fit = fit; box.replaceChildren(t); t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); fit();
  const before = o.text; if (!fresh) keep(); t.addEventListener('input', () => { o.text = t.value; fit(); save(); }); t.addEventListener('keydown', ev => { if (ev.isComposing) return; if (ev.key === 'Escape' || ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); stopEdit(); } }); t.addEventListener('blur', ev => { if (editing === o && !pop.contains(ev.relatedTarget)) stopEdit(); });
  o.before = undefined; delete o.before; edit.done = () => { o.text = t.value.trimEnd(); if (!fresh && o.text === before) { const past = pastOf(); past.pop(); $('undo').disabled = !past.length; } };
}
function stopEdit() { if (!editing) return; const o = editing; edit.done?.(); editing = null; if (!o.text.trim()) { data.items = data.items.filter(q => q !== o); elOf(o)?.remove(); if (picked === o) select(null); } else drawItem(o); save(); refreshCard(); }
const pop = $('pop'); pop.addEventListener('mousedown', e => { if (e.target.type !== 'range') e.preventDefault(); });       // 글을 쓰는 중에 색을 골라도 글쓰기가 끝나지 않게
// 색 줄의 머리 그림. 같은 검정을 하나는 글자에, 하나는 배경에 써서 무엇이 바뀌는지 보여준다. 고른 색에 따라 바뀌지 않는다
function headOf(what) {
  const b = document.createElement('b'), T = c => `<path fill="${c}" d="M5 5h14v3.200h-5.400V20h-3.200V8.200H5z"/>`; b.className = 'mark'; b.title = what + '색'; b.setAttribute('role', 'img'); b.setAttribute('aria-label', b.title);
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${what === '글자' ? T('#111111') : `<rect x="1" y="1" width="22" height="22" rx="5" fill="#111111"/><g transform="translate(2.400 2.100) scale(.8)">${T('#FFFFFF')}</g>`}</svg>`; return b;
}
function swatches(host, list, now, pickIt, what = '색') { host.replaceChildren(...(what === '색' ? [] : [headOf(what)]), ...list.map((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = c ? 'swatch' : 'swatch swatch--none'; if (c) b.style.setProperty('--c', c); b.setAttribute('aria-pressed', c === (now ?? '')); b.setAttribute('aria-label', c ? `${what} ${list[0] ? i + 1 : i}` : '배경 없음'); if (!c) b.title = '배경 없음'; b.addEventListener('click', () => pickIt(c)); return b; })); }
/* 굵기 막대: 위로 올리면 가늘게(레귤러), 아래로 내리면 굵게(볼드). 글씨는 두 단계, 펜은 이어서 바뀐다 */
function fatBar(kind, now, move, done) {
  const box = make('div', 'fat fat--' + kind), bar = make('input'), pen = kind === 'pen', put = () => { bar.setAttribute('aria-valuetext', pen ? `${bar.value}px` : +bar.value ? '볼드' : '레귤러'); }; bar.type = 'range'; bar.min = pen ? PEN.min : 0; bar.max = pen ? PEN.max : 1; bar.step = 1; bar.value = pen ? now : +(now > 400); bar.setAttribute('aria-label', pen ? '펜 굵기' : '글씨 굵기'); bar.setAttribute('aria-orientation', 'vertical'); put();
  bar.addEventListener('input', () => { put(); move(pen ? +bar.value : +bar.value ? 700 : 400); }); bar.addEventListener('pointerup', () => { bar.blur(); done?.(); }); const ends = pen ? [make('i', 'fat__dot'), make('i', 'fat__dot is-bold')] : [make('i', 'fat__t', 'T'), make('i', 'fat__t is-bold', 'T')]; ends.forEach(e => e.setAttribute('aria-hidden', true)); box.title = pen ? '펜 굵기' : '글씨 굵기: 위 레귤러, 아래 볼드'; box.append(ends[0], bar, ends[1]); return box;
}
function drawPop() {
  const o = picked; pop.hidden = !o || drag?.kind === 'item'; if (!o) return; const key = [o.id, o.color, o.bg].join(); if (pop.dataset.key !== key) { pop.dataset.key = key; const set = (k, c) => { keep(); o[k] = c; drawItem(o); if (editing === o) edit.fit?.(); drawPop(); save(); refreshCard(); }, d = document.createElement('button'); d.type = 'button'; d.className = 'pop__del'; d.textContent = '지우기'; d.addEventListener('click', () => { editing = null; remove(o); }); pop.classList.toggle('is-text', o.type === 'text'); let held = false; const side = make('div', 'pop__side'), fat = (k, v) => { if (!held) { keep(); held = true; } o[k] = v; drawItem(o); if (editing === o) edit.fit?.(); else drawPop(); save(); }, free = () => { held = false; if (editing === o) o.el.querySelector('textarea')?.focus({ preventScroll: true }); };
    if (o.type === 'text') { const a = document.createElement('div'), b = document.createElement('div'); a.className = b.className = 'pop__row'; swatches(a, INK, o.color, c => set('color', c), '글자'); swatches(b, ['', ...NOTE], o.bg, c => set('bg', c), '배경'); side.append(a, b, d); pop.replaceChildren(side, fatBar('text', boldOf(o), v => fat('fw', v), free)); }
    else if (o.type === 'draw') { const a = make('div', 'pop__row'); swatches(a, INK, o.color, c => set('color', c)); side.append(a, d); pop.replaceChildren(side, fatBar('pen', fatOf(o), v => fat('lw', v), free)); }
    else pop.replaceChildren(d); }
  const r = o.el.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight; pop.style.transform = `translate(${min(size.w - w - 8, max(8, r.left + r.width / 2 - w / 2))}px, ${max(70, r.top - h - 12)}px)`;
}
// 도구 줄: 아이콘을 누르면 그 도구를 쓰고 옆에 상세 칸(색, 굵기, 지우기)이 열린다. 같은 아이콘을 또 누르면 상세 칸만 닫히고 도구는 계속 쓴다. 한 번 더 누르면 다시 열린다
function setTray(on) { room.dataset.tray = on ? 'on' : 'off'; document.querySelectorAll('.dock [data-tool]').forEach(b => { if (b.dataset.tool !== 'move') b.setAttribute('aria-expanded', on && b.dataset.tool === tool); }); }
function setTool(t) { stopEdit(); tool = t; room.dataset.tool = t; setTray(true); rubber.hidden = true; if (t !== 'move') select(null); document.querySelectorAll('.dock [data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t)); drawColors(); }
function drawColors() {
  const box = $('colors'); box.classList.toggle('is-wipe', tool === 'erase');
  if (tool === 'erase') { box.setAttribute('aria-label', '전체 지우기'); box.replaceChildren(...[['낙서 전체 지우기', () => wipe('draw')], ['화면 전체 지우기', () => wipe('all')]].map(([t, f]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'wipe'; b.textContent = t; b.addEventListener('click', f); return b; })); return; }
  if (tool === 'text') {        // 쓰기 전에 글자색과 배경색을 둘 다 고른다. 쓴 뒤에는 글을 눌러서 바꾼다 (drawPop)
    box.setAttribute('aria-label', '글자색, 배경색, 글씨 굵기'); const sets = make('div', 'dock__sets'), a = make('div', 'dock__set'), b = make('div', 'dock__set'); swatches(a, INK, textInk, c => { textInk = c; drawColors(); }, '글자'); swatches(b, ['', ...NOTE], textBg, c => { textBg = c; drawColors(); }, '배경'); sets.append(a, b); box.replaceChildren(sets, fatBar('text', textFat, v => { textFat = v; })); return;
  }
  box.setAttribute('aria-label', '펜 색과 굵기'); const sets = make('div', 'dock__sets'), a = make('div', 'dock__set'); swatches(a, INK, inkColor, c => { inkColor = c; drawColors(); }); sets.append(a); box.replaceChildren(sets, fatBar('pen', penFat, v => { penFat = v; }));
}
/* 지우개: 펜으로 그린 것만, 문지른 부분만 지운다. 가운데를 지우면 선이 둘로 나뉜다 */
// 화면에 그려진 곡선(pathOf)을 따라 6px 간격으로 점을 뽑는다
function curveOf(p) {
  const out = [p[0]], put = (x, y) => { const q = [Math.round(x), Math.round(y)], l = out.at(-1); if (q[0] !== l[0] || q[1] !== l[1]) out.push(q); }; let a = p[0];
  for (let i = 1; i < p.length - 1; i++) { const c = p[i], b = [(c[0] + p[i + 1][0]) / 2, (c[1] + p[i + 1][1]) / 2], n = Math.ceil((hypot(c[0] - a[0], c[1] - a[1]) + hypot(b[0] - c[0], b[1] - c[1])) / 6) || 1; for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; put(u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]); } a = b; }
  if (p.length > 1) { const b = p.at(-1), n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 6) || 1; for (let k = 1; k <= n; k++) put(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); } return out;
}
const RUB = 16;                                         // 지우개 반지름 (화면 px)
function rub(ax, ay, bx, by) {
  let R = 0; const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, near = (x, y) => { const t = L ? min(1, max(0, ((x - ax) * dx + (y - ay) * dy) / L)) : 0; return hypot(x - ax - dx * t, y - ay - dy * t) < R; }; let any = false; const next = [];
  for (const o of data.items) {
    if (o.type !== 'draw') { next.push(o); continue; }
    // 점 사이가 넓으면 촘촘히 나눈 다음, 지우개에 닿은 점만 뺀다
    R = RUB / view.s * UNIT + fatOf(o) / 2; const fine = curveOf(o.pts); let hit = false;
    const parts = [[]]; for (const p of fine) { if (near(p[0] + o.x, p[1] + o.y)) { hit = true; if (parts.at(-1).length) parts.push([]); } else parts.at(-1).push(p); }
    if (!hit) { next.push(o); continue; } any = true; elOf(o)?.remove(); for (const pts of parts) if (pts.length > 1) next.push({ ...o, id: uid(), pts });
  }
  if (any) { const old = new Set(data.items); data.items = next; for (const o of next) if (!old.has(o)) drawItem(o); } return any;
}
function wipe(what) {
  const left = what === 'all' ? [] : data.items.filter(o => o.type !== 'draw'); if (left.length === data.items.length) { if (what === 'all') toast('이 페이지는 이미 비어 있어요'); return; }
  stopEdit(); select(null); keep(); data.items = left; drawItems(); save(); refreshCard(); if (what === 'all') toast('이 페이지를 비웠어요. 되돌리기로 살릴 수 있어요');
}
const rubber = $('rubber'); function moveRubber(px, py) { rubber.style.transform = `translate(${px - RUB}px, ${py - RUB}px)`; }

/* ---------- 손: 클릭, 끌기, 확대 ---------- */
const touches = new Map(); let drag = null, pinch = 0, lastTap = { t: 0, id: '' };
// 캐릭터가 화면에서 차지하는 네모로 찾는다. 겹치면 앞(아래쪽)에 있는 사람
function hitPerson(px, py) {
  const [x, z] = toBoard(px, py); let best = null;
  for (const a of people) { if (!here(a)) continue; const lie = a.pose === 'lie', sx = abs(sin(a.dir)), cz = abs(cos(a.dir)), cx = a.x + (lie ? 0.4 * sin(a.dir) * SIZE : 0), hit = lie ? abs(x - cx) < (1.5 + 1.2 * sx) * SIZE && z > a.z - (2 + 1.2 * cz) * SIZE && z < a.z + (1.3 + 1.2 * cz) * SIZE : abs(x - cx) < 1.35 * SIZE && z < a.z + 0.5 * SIZE && z > a.z - tallOf(a); if (hit && (!best || a.z > best.z)) best = a; }
  return best;
}
const gap = () => { const [a, b] = [...touches.values()]; return [hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
room.addEventListener('pointerdown', e => {
  if (e.target.closest('.pop, textarea')) return; closeMenus(); touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { if (drag?.kind === 'erase') save(); drag = null; pinch = gap(); return; } if (touches.size > 2) return;
  if (e.button === 2) return; const px = e.clientX, py = e.clientY, [x, z] = toBoard(px, py), ended = !!editing; if (editing) { stopEdit(); } document.activeElement?.blur?.();
  const who = tool === 'move' && e.button === 0 ? hitPerson(px, py) : null, o = tool === 'move' && !who && e.button === 0 ? itemOf(e.target) : null;
  room.setPointerCapture(e.pointerId);
  if (who) drag = { kind: 'person', who, px, py };
  else if (o?.type === 'text' && e.target.classList.contains('photo__grip')) { const w = o.el.offsetWidth, h = o.el.offsetHeight; drag = { kind: 'scale', o, px, py, w, h, z: zOf(o), most: max(1, min((BOARD.w * UNIT - o.x) / w, (BOARD.h * UNIT - o.y) / h)) }; }
  else if (o && e.target.classList.contains('photo__grip')) { keep(); drag = { kind: 'size', o, px, w: o.w, k: o.h / o.w }; }
  else if (o) { drag = { kind: 'press', o, px, py, ox: o.x, oy: o.y }; }
  else if (tool === 'pen' && e.button === 0) { const it = { type: 'draw', x: 0, y: 0, color: inkColor, lw: penFat, pts: [[Math.round(x * UNIT), Math.round(z * UNIT)]] }; drag = { kind: 'pen', it: add(it) }; }
  else if (tool === 'erase' && e.button === 0) { keep(); drag = { kind: 'erase', at: [x * UNIT, z * UNIT], any: rub(x * UNIT, z * UNIT, x * UNIT, z * UNIT) }; rubber.hidden = false; moveRubber(px, py); }
  else drag = { kind: 'floor', px, py, vx: view.x, vz: view.z, far: false, ended };
  e.preventDefault();
});
room.addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2 && pinch) { const g = gap(); zoom(g[1], g[2], g[0] / pinch[0]); view.x -= (g[1] - pinch[1]) / view.s; view.z -= (g[2] - pinch[2]) / view.s / VIEW.flat; pinch = g; return; }
  const px = e.clientX, py = e.clientY; if (tool === 'erase') { rubber.hidden = e.pointerType !== 'mouse' && !drag; moveRubber(px, py); }
  if (!drag) { if (games.mine) return; if (e.pointerType === 'mouse' && tool === 'move') { const a = hitPerson(px, py); room.style.cursor = a || games.inGrid(...toBoard(px, py)) || seatAt(px, py) ? 'pointer' : ''; under(a ? null : itemOf(document.elementFromPoint(px, py))); } return; }
  const far = hypot(px - (drag.px ?? px), py - (drag.py ?? py)) > 5;
  if (drag.kind === 'press' && far) { keep(); drag.kind = 'item'; select(drag.o); }
  if (drag.kind === 'item') { drag.o.x = Math.round(drag.ox + (px - drag.px) / view.s * UNIT); drag.o.y = Math.round(drag.oy + (py - drag.py) / view.s / VIEW.flat * UNIT); drawItem(drag.o); live(); }
  else if (drag.kind === 'size') { const w = min(1600, max(80, drag.w + (px - drag.px) / view.s * UNIT)); drag.o.w = Math.round(w); drag.o.h = Math.round(w * drag.k); drawItem(drag.o); live(); drawPop(); }
  else if (drag.kind === 'scale' && (drag.any || far)) {        // 대각선으로 끈 만큼 글자까지 통째로. 보드 밖으로는 못 키운다
    if (!drag.any) { keep(); drag.any = true; select(drag.o); } const { w, h } = drag, k = 1 + ((px - drag.px) * w + (py - drag.py) / VIEW.flat * h) / view.s * UNIT / (w * w + h * h);
    const z = Math.round(min(ZOOM.max, drag.z * drag.most, max(ZOOM.min, drag.z * k)) * 100) / 100; if (z === 1) delete drag.o.z; else drag.o.z = z; drawItem(drag.o); live(); drawPop();
  }
  else if (drag.kind === 'floor' && (drag.far ||= far)) { room.classList.add('is-panning'); view.x = drag.vx - (px - drag.px) / view.s; view.z = drag.vz - (py - drag.py) / view.s / VIEW.flat; view.follow = false; }
  else if (drag.kind === 'erase') { const [x, z] = toBoard(px, py), b = [x * UNIT, z * UNIT]; drag.any = rub(...drag.at, ...b) || drag.any; drag.at = b; }
  else if (drag.kind === 'pen') { const [x, z] = toBoard(px, py), p = drag.it.pts, q = [Math.round(x * UNIT), Math.round(z * UNIT)], l = p.at(-1); if (hypot(q[0] - l[0], q[1] - l[1]) > 3 && p.length < 3000) { p.push(q); drawItem(drag.it); if (p.length < 300) live(); } }
});
function endPointer(e) {
  touches.delete(e.pointerId); if (touches.size < 2) pinch = 0; const d = drag; drag = null; room.classList.remove('is-panning'); if (d?.kind === 'erase') { if (e.pointerType !== 'mouse') rubber.hidden = true; if (d.any) save(); else { pastOf().pop(); $('undo').disabled = !pastOf().length; } return; } if (d?.kind === 'scale') { if (d.any) { save(); stepAside(d.o); } else select(d.o); drawPop(); return; } if (!d || e.type === 'pointercancel') { drawPop(); return; }
  const [x, z] = toBoard(e.clientX, e.clientY);
  if (d.kind === 'person') { if (!games.tossAt(d.who)) openCard(d.who); }
  else if (d.kind === 'press') { const now = performance.now(), again = lastTap.id === d.o.id && now - lastTap.t < 420; lastTap = { t: now, id: d.o.id }; select(d.o); if (again) edit(d.o); }
  else if (d.kind === 'item') { const [, , w, h] = boxOf(d.o); d.o.x = min(BOARD.w * UNIT - w * UNIT, max(0, d.o.x)); d.o.y = min(BOARD.h * UNIT - h * UNIT, max(0, d.o.y)); drawItem(d.o); drawPop(); save(); stepAside(d.o); }
  else if (d.kind === 'pen' || d.kind === 'size') { save(); }
  else if (d.kind === 'floor' && !d.far) {
    if (d.ended) { select(null); return; }       // 글쓰기를 끝내려고 누른 것이다. 캐릭터는 다음에 누를 때부터 움직인다
    if (games.toss(x, z)) return;
    if (tool === 'text') {
      if (x < 0 || z < 0 || x > BOARD.w || z > BOARD.h) return; const o = add({ type: 'text', x: Math.round(min(BOARD.w * UNIT - 200, max(0, x * UNIT - 18))), y: Math.round(min(BOARD.h * UNIT - 200, max(0, z * UNIT - 28))), text: '', color: textInk, fw: textFat, bg: textBg, size: TEXT }); setTool('move'); edit(o, true); stepAside(o);
    } else if (!games.mine) { select(null); const q = tool === 'move' && seatAt(e.clientX, e.clientY); if (q) sitOn(me, q); else { walkTo(x, z); me.rush = e.pointerType !== 'mouse' && hypot(me.goal[0] - me.x, me.goal[1] - me.z) > FAR; } }
  }
}
room.addEventListener('pointerup', endPointer); room.addEventListener('pointercancel', endPointer); room.addEventListener('contextmenu', e => { if (!e.target.closest('textarea')) e.preventDefault(); });
room.addEventListener('wheel', e => { e.preventDefault(); zoom(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); }, { passive: false });
function walkTo(x, z) { me.then = me.toSeat = null; me.rush = false; me.goal = [min(BOARD.w - 1, max(1, x)), min(BOARD.h - 0.6, max(1.4, z))]; view.follow = true; }
// 내 캐릭터가 방금 쓴 글을 가리면 아래로 비킨다
const covers = (a, o) => { const [x, y, w, h] = boxOf(o); const lie = a.pose === 'lie', side = lie ? 2.2 : 1; return a.x > x - side && a.x < x + w + side && a.z > y - (lie ? 1.5 : 0.2) && a.z < y + h + (lie ? 2.6 : tallOf(a) - 0.2); };
function stepAside(o) { if (o.type !== 'draw' && covers(me, o) && !me.seat && !me.toSeat) me.goal = freeSpot(o, me); }
// 읽으려는 글 위에 서 있는 사람은 잠깐 비친다
let seen = null; function under(o) { if (o === seen) return; seen = o; people.forEach(a => { const f = !!o && o.type !== 'draw' && covers(a, o); if (f !== a.faint) { a.faint = f; a.see(f); } }); }

/* ---------- 키보드 ---------- */
const keys = { x: 0, z: 0, run: false, down: new Set() }, MOVE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? ''), steer = () => { keys.x = keys.z = 0; for (const c of keys.down) { keys.x += MOVE[c][0]; keys.z += MOVE[c][1]; } };
addEventListener('keydown', e => {
  if ($('shot').open) return; if (typing() || e.isComposing || document.querySelector('dialog[open]')) return; if (!e.ctrlKey && !e.metaKey && !e.altKey && games.key(e)) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); if (!games.deny()) undo(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (MOVE[e.code]) { e.preventDefault(); keys.down.add(e.code); steer(); view.follow = true; }
  else if (/^Digit[1-4]$/.test(e.code)) sendEmo(e.code.at(-1) - 1); else if (e.code === 'KeyM') { if (!e.repeat) pressMic(); } else if (e.code === 'KeyV') setTool('move'); else if (e.code === 'KeyT') { e.preventDefault(); setTool('text'); } else if (e.code === 'KeyP') setTool('pen'); else if (e.code === 'KeyE') setTool('erase');
  else if ((e.key === 'Delete' || e.key === 'Backspace') && picked) { e.preventDefault(); remove(picked); } else if (e.key === 'Enter' && e.target === document.body) { e.preventDefault(); if (picked) edit(picked); else sayBox.focus(); }
  else if (e.key === 'Escape') { window.Closet?.close(); closeMenus(); select(null); closeCard(); openEmoji(false); setTool('move'); }
});
room.addEventListener('pointerleave', () => { if (!drag) rubber.hidden = true; });
addEventListener('keyup', e => { if (keys.down.delete(e.code)) steer(); }); addEventListener('blur', () => { keys.down.clear(); steer(); keys.run = false; });
// 달리기: Shift를 누르고 움직이기. 폰에서는 먼 곳(FAR 칸)을 누르면 달려간다
for (const t of ['keydown', 'keyup']) addEventListener(t, e => { keys.run = e.shiftKey && !typing(); }, true);
// 뭔가 하고 있으면 눕지 않는다. 누워 있었다면 의자로 일어난다
let preview = false; for (const t of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(t, () => { if (preview) return; me.idle = performance.now(); }, { passive: true, capture: true });

/* ---------- 프로필 카드: 그 사람이 이 회의에서 남긴 글 ---------- */
const card = $('card'); let shown = null, port = null;
function portrait(a, big = 0) {
  if (!port) { const r = new THREE.WebGLRenderer({ alpha: true, antialias: true }); r.setPixelRatio(2); r.setSize(176, 176, false); r.toneMapping = THREE.NeutralToneMapping; const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(20, 1, 1, 60); lights(s).position.set(-5, 9, 10); s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; port = { r, s, c }; }
  const g = a.body.clone(); g.position.set(0, 0, 0); g.rotation.set(0, 0.12, 0); g.traverse(m => { if (m.isMesh) { m.morphTargetInfluences = m.morphTargetInfluences?.map(() => 0); if (m.userData.solid) m.material = m.userData.solid; } }); for (const o of g.children) o.scale.setScalar(1);
  port.s.add(g); const top = max(4.6, new THREE.Box3().setFromObject(g).max.y + 0.2), d = top * 3.05; port.c.position.set(1.2, top * 0.62, d); port.c.lookAt(0, top * 0.5, 0); if (big) { port.r.setPixelRatio(1); port.r.setSize(big * 2, big * 2, false); } port.r.render(port.s, port.c); port.s.remove(g); if (!big) return port.r.domElement;
  const cv = make('canvas'), x = cv.getContext('2d'); cv.width = cv.height = big; x.imageSmoothingQuality = 'high'; x.drawImage(port.r.domElement, 0, 0, big, big); port.r.setPixelRatio(2); port.r.setSize(176, 176, false); return cv;
}
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
function openCard(a) { window.Closet?.close(); shown = a; card.hidden = false; refreshCard(); }
function closeCard() { shown = null; card.hidden = true; }
function refreshCard() {
  const a = shown; if (!a) return; if (card.contains(document.activeElement) && document.activeElement.matches('input')) { fillLog(card.querySelector('.card__log'), a); return; }
  const face = make('div', 'card__face'), x = make('button', 'card__close', '×'), who = make('div', 'card__who'), log = make('div', 'card__log'); x.type = 'button'; x.setAttribute('aria-label', '카드 닫기'); x.addEventListener('click', closeCard); face.append(portrait(a), x);
  if (a === me) { const n = make('input', 'card__name'); n.value = a.name; n.maxLength = 8; n.setAttribute('aria-label', '내 이름'); n.addEventListener('input', () => { a.name = nickOf(n.value) || '나'; a.label.textContent = a.name; data.me.name = a.name; tellMe(); data.items.filter(o => o.by === WHO && o.type === 'text').forEach(drawItem); save(); }); n.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) n.blur(); }); who.append(n); } else who.append(make('p', 'card__name', a.name));
  who.append(make('p', 'card__wear', a.items.map(k => WEAR[k][0]).join(', ')));
  fillLog(log, a); card.replaceChildren(face, who, log);
}
function fillLog(log, a) {
  const list = data.pages.flatMap(g => g.items.filter(o => o.by === a.who && o.type !== 'draw' && o.type !== 'photo' && o.text.trim()).map(o => ({ o, g }))).sort((p, q) => p.o.at - q.o.at), ul = make('ul'); log.replaceChildren(make('h2', '', '이 회의에서 남긴 글'));
  if (!list.length) { log.append(make('p', 'card__empty', a === me ? '아직 없어요. 보드에 글을 쓰면 여기에 모여요.' : '아직 남긴 글이 없어요.')); return; }
  for (const { o, g } of list) { const li = make('li'), b = make('button'), t = make('time', '', (data.pages.length > 1 ? g.name + ', ' : '') + new Date(o.at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })); b.type = 'button'; if (o.bg) b.style.setProperty('--c', o.bg); b.append(document.createTextNode(o.text), t); b.addEventListener('click', () => { if (g !== data.page) goPage(g); show(o); }); li.append(b); ul.append(li); } log.append(ul);
}
let glide = null; function show(o) { const [x, y, w, h] = boxOf(o); view.follow = false; const off = size.w > 767 ? 168 / view.s : 0, up = size.w > 767 ? 0 : size.h * 0.2 / view.s; glide = { x: x + w / 2 + off, z: y + h / 2 + up }; o.el.classList.remove('is-flash'); void o.el.offsetWidth; o.el.classList.add('is-flash'); setTimeout(() => o.el?.classList.remove('is-flash'), 2500); }

/* ---------- 단추 ---------- */
// 옷장 (closet.js): 모임방에는 두 마을의 옷이 다 있다
function dress(list) {
  const want = []; for (const k of wearOf(list)) if (!want.some(q => bumps(k, q))) want.push(k); me.items.filter(k => !want.includes(k)).forEach(k => me.takeOff(k)); want.filter(k => !me.items.includes(k)).forEach(k => me.wear(k));
  me.items = want; me.fresh = performance.now() + 700; data.me.items = [...want]; tellMe(); save(); refreshCard(); kick();
}
window.Closet?.setup({ cls: 'btn btn--icon', items: () => me.items, can: k => Object.hasOwn(WEAR, k), bumps, wear: dress,
  toggled(on) { document.getElementById('closet').classList.add('closet--light'); if (!on) { kick(); return; } closeMenus(); closeCard(); me.goal = null; if (window.Closet.sheet.matches) { view.follow = false; glide = { x: me.x, z: me.z - 3 + size.h * 0.24 / view.s }; } else view.follow = true; kick(); },
}, b => document.querySelector('.crowd').after(b));
let toastT = 0; function toast(s) { const t = $('toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2400); }
const menus = [['setup', 'setup-menu'], ['page-more', 'page-menu']]; function closeMenus(keep) { menus.forEach(([b, m]) => { if (b === keep) return; $(m).hidden = true; $(b).setAttribute('aria-expanded', false); if (b === 'page-more') $('page-now').setAttribute('aria-expanded', false); }); }
menus.forEach(([b, m]) => $(b).addEventListener('click', () => { const on = $(m).hidden; closeMenus(); $(m).hidden = !on; $(b).setAttribute('aria-expanded', on); }));
const near = /\/meeting\/(index\.html)?$/.test(location.pathname), file = location.protocol === 'file:' ? 'index.html' : '', home = near ? '../' : 'https://moro-studio.github.io/propz/';
const back = SPOT.back;       // 비공개 채널이나 초대 링크로 왔으면 마을에서도 같은 채널로 간다
/* 밖에서 놀기: 고르지 않고 이 채널이 있던 마을로 간다. 그래야 다 같이 나가도 같은 마을에서 만난다
   내가 떠나온 마을(travel.js가 남긴다)에서 시작해, 방장이 정한 마을로 모두 맞춘다. 마을에 남은 친구가 마을을 바꾸면 방장이 알아채고 따라 바꾼다 (tellDesk) */
const VILLAGE = 'propz-village', NAMES = { newyear: '새해 마을', christmas: '크리스마스 마을' }; let village = (() => { try { const v = sessionStorage.getItem(VILLAGE); return Object.hasOwn(NAMES, v) ? v : 'newyear'; } catch { return 'newyear'; } })();
function setHome(v) { if (!Object.hasOwn(NAMES, v)) return; village = v; try { sessionStorage.setItem(VILLAGE, v); } catch { /* 저장소가 막힌 곳 */ } $('outside').title = `${NAMES[v]}에서 놀기`; }
setHome(village);
// 모임방이 마을과 같은 주소에 있으면 이 화면에서 바로 옮겨 가고, 마을에 '모임방으로' 단추가 뜬다 (travel.js). 다른 곳에서 열었으면 새 창으로 연다
// 마을끼리 옮길 때와 같은 짐(travel.js의 village-travel)을 남기면 입장 화면 없이 바로 같은 채널로 들어간다. 그 채널이 다른 마을에 있으면 game.js가 그쪽으로 데려간다
$('outside').addEventListener('click', () => {
  const to = village, u = new URL(home + (to === 'newyear' ? 'newyear/' : '') + (near ? file : '') + back, location.href); closeMenus();
  if (!near) { if (to === 'christmas') u.hash = 'start=christmas'; window.open(u.href, '_blank', 'noopener'); return; } stopEdit(); store();
  const bag = JSON.stringify({ to, at: Date.now(), room: back ? '' : SPOT.key, name: me.name, items: me.items, look: me.looked, cast: [{ n: me.name }], sound: false, hop: 0 });
  try { sessionStorage.setItem('propz-from-meeting', '1'); sessionStorage.setItem('village-travel', bag); } catch { /* 저장소가 막힌 곳 */ } if (file) u.hash = 'go=' + encodeURIComponent(bag); location.href = u.href;
});
// 나가기: 한 번 물어보고 입장 화면으로 간다. 닉네임은 적어 둔 채로 연다 (travel.js의 village-note)
$('rest').addEventListener('click', () => { $('rest').blur(); closeMenus(); closeCard(); $('leave').showModal(); $('leave').focus(); }); $('leave-no').addEventListener('click', () => $('leave').close());
$('leave-yes').addEventListener('click', () => { $('leave').close(); stopEdit(); store(); try { sessionStorage.setItem('village-note', JSON.stringify({ name: me.name })); } catch { /* 저장소가 막힌 곳 */ } location.href = home + 'newyear/' + file; });
$('title').value = data.title ?? ''; $('title').addEventListener('input', e => { data.title = e.target.value; save(); }); $('title').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); });
document.querySelectorAll('[data-theme-pick]').forEach(b => b.addEventListener('click', () => { if (b.dataset.themePick !== theme) setTheme(b.dataset.themePick); }));
$('undo').addEventListener('click', undo); document.querySelectorAll('.dock [data-tool]').forEach(b => b.addEventListener('click', () => { const t = b.dataset.tool; if (t === tool && t !== 'move') setTray(room.dataset.tray === 'off'); else setTool(t); b.blur(); }));
document.querySelectorAll('[data-try]').forEach(b => b.addEventListener('click', () => { const t = b.dataset.try, now = performance.now(), lie = t !== 'sit'; closeMenus(); closeCard(); me.goal = me.toSeat = me.then = null; me.seat = null; if (games.mine) return; me.still = now - (lie ? REST.lie : REST.sit) * 1000; me.idle = me.still; if (lie) { preview = true; setTimeout(() => { preview = false; }, 6000); } view.follow = true; }));
let sure = 0; $('reset').addEventListener('click', e => { if (games.tet) { toast('테트리스가 끝나면 지울 수 있어요'); return; } const now = Date.now(); if (now - sure > 4000) { sure = now; e.target.textContent = '한 번 더 누르면 모두의 보드가 지워져요'; setTimeout(() => { e.target.textContent = '모든 페이지 지우기'; }, 4000); return; } sure = 0; e.target.textContent = '모든 페이지 지우기'; stopEdit(); select(null); const s = paged(SAMPLE()); data.pages = s.pages; data.at = s.at; data.title = s.title; $('title').value = s.title; pasts.clear(); goPage(data.pages[0], true); closeMenus(); toast('모든 페이지를 지웠어요'); });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.menu')) closeMenus(); });

/* ---------- 사진 올리기: 끌어다 놓기, 붙여넣기, 사진 단추 ---------- */
const BIG = 1400, ATONCE = 10;                          // 긴 쪽을 이만큼으로 줄여서 둔다 (px). 한 번에 올리는 장수
async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url; try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('못 여는 사진'); }
  const W = img.naturalWidth || 600, H = img.naturalHeight || 400, k = min(1, BIG / max(W, H)), cv = document.createElement('canvas'); cv.width = max(1, Math.round(W * k)); cv.height = max(1, Math.round(H * k)); const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
  let blob = await new Promise(ok => cv.toBlob(ok, 'image/webp', 0.86)); if (blob && blob.type !== 'image/webp' && blob.size > 6e5) { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, cv.width, cv.height); blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.86)); }       // 사파리는 webp로 못 줄인다
  if (!blob) throw new Error('못 줄인 사진'); return { blob, w: cv.width, h: cv.height };
}
async function addPhotos(files, at) {
  if (games.deny()) return;
  const list = [...files].filter(f => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic)$/i.test(f.name)); if (!list.length) { toast('이미지 파일만 올릴 수 있어요'); return; }
  const page = data.page; let n = 0, bad = 0, lost = false; setTool('move'); if (list.length > 1) toast('이미지 올리는 중…'); keep();
  for (const f of list.slice(0, ATONCE)) {
    try {
      const { blob, w, h } = await shrink(f), src = uid(); await openPhoto(src, blob); if (!await onShelf('readwrite', t => t.put(blob, src))) lost = true; if (data.page !== page) goPage(page);
      const k = min(1, 420 / w, 420 / h), pw = Math.round(w * k), ph = Math.round(h * k), it = { id: uid(), type: 'photo', by: WHO, at: Date.now(), src, name: f.name.slice(0, 80), w: pw, h: ph, x: Math.round(min(BOARD.w * UNIT - pw, max(0, at[0] * UNIT - pw / 2 + n * 46))), y: Math.round(min(BOARD.h * UNIT - ph, max(0, at[1] * UNIT - ph / 2 + n * 46))) };
      data.items.push(it); drawItem(it); select(it); stepAside(it); flush(); sendPhoto(src, blob); n++;
    } catch { bad++; }
  }
  if (!n) { pastOf().pop(); $('undo').disabled = !pastOf().length; } save(); kick();
  toast(bad ? (n ? `${n}장 올렸어요. ${bad}장은 열 수 없는 형식이에요` : '열 수 없는 형식이에요. PNG나 JPG로 바꿔서 올려주세요') : lost ? '올렸지만 저장 공간이 막혀 있어요. 창을 닫으면 이미지가 사라져요' : list.length > ATONCE ? `한 번에 ${ATONCE}장까지 올릴 수 있어요` : n > 1 ? `이미지 ${n}장을 올렸어요` : '이미지를 올렸어요');
}
const middle = () => [view.x, view.z - 1]; let over = 0; const dropOn = on => { room.classList.toggle('is-drop', on); $('drop').hidden = !on; }, carries = e => [...(e.dataTransfer?.types ?? [])].includes('Files');
addEventListener('dragenter', e => { if (carries(e)) { e.preventDefault(); over++; if (!shotBox.open) dropOn(true); } }); addEventListener('dragleave', e => { if (carries(e) && --over <= 0) { over = 0; dropOn(false); } });
addEventListener('dragover', e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = carries(e) ? 'copy' : 'none'; });
addEventListener('drop', e => { e.preventDefault(); over = 0; dropOn(false); if (shotBox.open) return; closeMenus(); if (e.dataTransfer?.files?.length) addPhotos(e.dataTransfer.files, toBoard(e.clientX, e.clientY)); else toast('컴퓨터에 저장한 이미지를 끌어다 놓아주세요'); });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files ?? [])].filter(f => f.type.startsWith('image/')); if (!f.length || shotBox.open) return; e.preventDefault(); stopEdit(); addPhotos(f, middle()); });
$('add-photo').addEventListener('click', () => { stopEdit(); $('photo-file').click(); }); $('photo-file').addEventListener('change', e => { if (e.target.files.length) addPhotos(e.target.files, middle()); e.target.value = ''; });

/* ---------- 페이지 ---------- */
function drawPages() {
  const crowd = p => people.filter(a => a !== me && a.page === p.id).length;
  const box = $('tabs'); box.replaceChildren(...data.pages.map(p => { const b = make('button', 'tab', p.name), on = p === data.page; b.type = 'button'; b.setAttribute('aria-current', on ? 'page' : 'false'); b.addEventListener('click', () => { closeMenus(); if (p !== data.page) goPage(p); }); const n = on ? 0 : crowd(p); if (n) { const i = make('i', 'tab__n', n); i.title = `${n}명이 보고 있어요`; b.append(i); } if (!on && games.playing(p.id)) b.append(make('i', 'tab__n', '게임 중')); return b; }));
  $('page-now').textContent = data.page.name; { const far = data.pages.some(p => p !== data.page && (crowd(p) || games.playing(p.id))), m = $('page-more'); m.classList.toggle('has-far', far); m.title = far ? '모든 페이지 (다른 페이지에 친구가 있어요)' : '모든 페이지'; }
  box.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (document.activeElement !== $('page-name')) $('page-name').value = data.page.name; $('page-del').disabled = data.pages.length < 2; $('page-add').disabled = data.pages.length >= MAXPAGE;
}
function goPage(p, fresh = false) { stopEdit(); flush(); select(null); under(null); data.at = p.id; prints.length = 0; tread.getContext('2d').clearRect(0, 0, tread.width, tread.height); drawItems(); $('undo').disabled = !pastOf().length; drawPages(); save(); refreshCard(); if (fresh) { me.goal = null; glide = { x: me.x, z: me.z - 4.9 }; } games.hideDice(); games.sync(); aimed = ''; kick(); }
// 지금 페이지 이름을 눌러도 목록이 펼쳐진다. 페이지가 많으면 지금 페이지가 보이는 곳부터
$('page-now').addEventListener('click', () => $('page-more').click()); $('page-more').addEventListener('click', () => { $('page-now').setAttribute('aria-expanded', !$('page-menu').hidden); $('tabs').querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }); });
$('page-add').addEventListener('click', () => { if (data.pages.length >= MAXPAGE) return; stopEdit(); let n = data.pages.length + 1; while (data.pages.some(p => p.name === n + '페이지')) n++; const p = { id: uid(), name: n + '페이지', items: [] }; data.pages.splice(data.pages.indexOf(data.page) + 1, 0, p); goPage(p, true); });
$('page-name').addEventListener('input', e => { data.page.name = e.target.value.trim() || '이름 없음'; const t = $('tabs').querySelector('[aria-current="page"]'); if (t) t.firstChild.data = data.page.name; $('page-now').textContent = data.page.name; save(); }); $('page-name').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) closeMenus(); });
let sureDel = 0; $('page-del').addEventListener('click', e => { if (data.pages.length < 2 || games.deny()) return; if (Date.now() - sureDel > 4000) { sureDel = Date.now(); e.target.textContent = '한 번 더 누르면 지워져요'; setTimeout(() => { e.target.textContent = '이 페이지 지우기'; }, 4000); return; } sureDel = 0; e.target.textContent = '이 페이지 지우기'; stopEdit(); const i = data.pages.indexOf(data.page); pasts.delete(data.page.id); data.pages.splice(i, 1); closeMenus(); goPage(data.pages[min(i, data.pages.length - 1)]); toast('페이지를 지웠어요'); });

/* ---------- 캡처: 지금 페이지 전체를 그림 한 장으로 ----------
   글은 화면에 보이는 줄바꿈 그대로 옮겨 그리고, 캐릭터는 보드 전체가 보이게 한 번 크게 그려서 겹친다 */
const shotBox = $('shot'), rounded = (x, a, b, w, h, q) => { x.beginPath(); x.roundRect(a, b, w, h, q); };
function linesOf(el) { const t = el.firstChild, out = ['']; if (!t || t.nodeType !== 3) return out; const g = document.createRange(), txt = t.data; let top = null; for (let i = 0; i < txt.length; i++) { if (txt[i] === '\n') { out.push(''); top = null; continue; } g.setStart(t, i); g.setEnd(t, i + 1); const q = g.getClientRects()[0]; if (q && q.width > 0) { if (top !== null && q.top - top > q.height * 0.5) out.push(''); top = q.top; } out[out.length - 1] += txt[i]; } return out; }
function snapPage() {
  stopEdit(); select(null); under(null); const W = BOARD.w * UNIT, H = BOARD.h * UNIT, cv = document.createElement('canvas'); cv.width = W; cv.height = Math.round(H * VIEW.flat); const x = cv.getContext('2d'), hand = getComputedStyle(document.documentElement).getPropertyValue('--hand');
  x.scale(1, VIEW.flat);                                 // 화면에서 보이는 비율 그대로
  x.drawImage(field, 0, 0, W, H); if (!bare) x.drawImage(tread, 0, 0, W, H); x.textBaseline = 'alphabetic';
  const say = (el, X, Y, size, lead, weight, color) => { x.font = `${weight} ${size}px ${hand}`; x.fillStyle = color; linesOf(el).forEach((l, i) => x.fillText(l.trimEnd(), X, Y + i * lead + lead / 2 + size * 0.36)); };
  for (const o of data.items) if (o.type === 'photo') { const p = photos.get(o.src); if (p) { x.save(); rounded(x, o.x, o.y, o.w, o.h, 8); x.clip(); x.drawImage(p.img, o.x, o.y, o.w, o.h); x.restore(); } }
  for (const o of data.items) if (o.type === 'text') { const w = o.el.offsetWidth, h = o.el.offsetHeight, q = sizeOf(o), k = zOf(o), px = (o.bg ? 18 : 8) * k, py = (o.bg ? 14 : 4) * k; if (o.bg) { x.save(); x.shadowColor = 'rgba(43,47,90,.22)'; x.shadowBlur = 18; x.shadowOffsetY = 8; x.fillStyle = o.bg; rounded(x, o.x, o.y, w, h, [6 * k, 6 * k, 20 * k, 6 * k]); x.fill(); x.restore(); x.font = `700 ${14 * k}px ${hand}`; x.fillStyle = 'rgba(38,41,77,.72)'; x.fillText(nameOf(o.by), o.x + 18 * k, o.y + h - 14 * k); } say(o.el.firstChild, o.x + px, o.y + py, q, q * 1.3, boldOf(o), o.color); }
  x.lineCap = x.lineJoin = 'round'; for (const o of data.items) if (o.type === 'draw') { x.save(); x.lineWidth = fatOf(o); x.translate(o.x, o.y); x.strokeStyle = o.color; x.stroke(new Path2D(pathOf(o.pts))); x.restore(); }
  // 캐릭터
  sets[theme].visible = false;                           // 가장자리에 걸친 가구와 눈사람은 잘려 보이니 그림에는 안 넣는다
  for (const a of people) a.root.visible = !bare && here(a);
  const was = { ...view }, sz = { ...size }; Object.assign(view, { x: BOARD.w / 2, z: BOARD.h / 2, s: UNIT }); size.w = W; size.h = Math.round(H * VIEW.flat); renderer.setPixelRatio(1); renderer.setSize(size.w, size.h, false); aimed = ''; aim(); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(stage, 0, 0);
  x.textAlign = 'center'; drawTags(0); if (!bare) for (const a of people) if (here(a)) { const [p, y] = a.tagPos, t = a.name; x.font = `700 15px ${hand}`; const w = x.measureText(t).width + 20; x.fillStyle = a === me ? '#C42B60' : 'rgba(43,47,90,.9)'; rounded(x, p - w / 2, y, w, 25, 13); x.fill(); x.fillStyle = '#FFFFFF'; x.fillText(t, p, y + 18); }
  sets[theme].visible = true; for (const a of people) a.root.visible = here(a); Object.assign(view, was); Object.assign(size, sz); aimed = ''; people.forEach(a => { a.tagAt = ''; }); resize(); aim(); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam); drawTags(0); drawn = 0; kick(); return cv;
}
let bare = false;                                       // 캡처에서 캐릭터를 숨길지
const blobOf = cv => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('그림을 만들지 못함')), 'image/png'));
const plain = t => t.replace(/[^\p{L}\p{N} ._-]/gu, '').trim(), fileOf = p => `${plain(data.title || '') || '프롭즈 회의'} ${plain(p.name) || '페이지'}.png`;
// 클로드 안에서 열면 저장 창을 클로드가 띄우고, 우리 주소에서 열면 바로 내려받는다
async function saveFile(blob, filename) { if (window.InApp) { const r = await window.InApp.save(blob, filename); if (!r.ok) throw new Error(r.say || 'cancel'); return; } if (window.claude?.use) { const d = await window.claude.use('downloads'); if (!d) throw new Error('저장을 쓸 수 없는 곳'); await d.save({ filename, data: blob }); return; } const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 20000); }
const ready = p => Promise.all(p.items.filter(o => o.type === 'photo').map(o => getPhoto(o.src)));
let shot = null; async function takeShot() {
  try { await ready(data.page); shot = { blob: await blobOf(snapPage()), page: data.page }; } catch { toast('캡처하지 못했어요. 한 번 더 눌러주세요'); return false; }
  const img = $('shot-img'); URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(shot.blob); img.alt = `${shot.page.name} 그림`; $('shot-note').textContent = ''; $('shot-bare').textContent = bare ? '캐릭터 보이기' : '캐릭터 숨기기'; return true;
}
$('capture').addEventListener('click', async () => { if (games.deny()) return; closeMenus(); closeCard(); await document.fonts.ready; if (!await takeShot()) return; $('shot-all').hidden = data.pages.length < 2; $('shot-all').textContent = `모든 페이지 저장 (${data.pages.length}장)`; shotBox.showModal(); });
$('shot-bare').addEventListener('click', () => { bare = !bare; takeShot(); });
const failed = e => { $('shot-note').textContent = /declin|cancel|denied/i.test(`${e?.code} ${e?.message}`) ? '저장을 취소했어요.' : '저장하지 못했어요. 그림을 길게 누르거나 오른쪽 클릭해서 저장해 주세요.'; };
$('shot-one').addEventListener('click', async () => { try { await saveFile(shot.blob, fileOf(shot.page)); shotBox.close(); toast('저장했어요'); } catch (e) { failed(e); } });
$('shot-all').addEventListener('click', async () => { const back = data.page, b = $('shot-all'); b.disabled = true; try { const list = []; for (const p of data.pages) { goPage(p); await ready(p); for (const a of people) { a.root.visible = here(a); } list.push([await blobOf(snapPage()), fileOf(p)]); } goPage(back); for (const [blob, name] of list) { await saveFile(blob, name); await new Promise(ok => setTimeout(ok, 350)); } shotBox.close(); toast(`${list.length}장을 저장했어요`); } catch (e) { goPage(back); failed(e); } b.disabled = false; });
$('shot-close').addEventListener('click', () => shotBox.close()); shotBox.addEventListener('click', e => { if (e.target === shotBox) shotBox.close(); });

/* ---------- 함께 쓰기 ----------
   net.js가 정한 방장 한 명에게 모두가 이어진다. 방장이 나가면 다음 사람이 이어받고, 보드는 모두가 한 부씩 갖고 있어서 그대로 이어진다.
   save()를 부르면 flush()가 마지막으로 맞춘 모습(sh)과 지금(data)을 비교해서 달라진 것만 보낸다. 고칠 때마다 따로 보낼 필요가 없다
     ops  ['i', 페이지, 것] 넣거나 고침 · ['x', 페이지, 번호] 지움 · ['p', 번호, 이름, 앞 페이지] · ['q', 번호] 페이지 지움 · ['title', 글] · ['theme', 이름]
   같은 것을 둘이 동시에 고치면 방장에게 나중에 닿은 쪽이 남는다. 내가 보낸 것이 아직 방장에게 닿지 않았으면(wait) 그 사이 온 옛 소식은 건너뛴다 */
const sh = { title: '', theme: '', pages: new Map(), items: new Map() }, wait = new Map(), mates = new Map(); let seq = 0, state = 'wait', lines = [];       // mates: 방장만 쓴다. 들어온 사람 id → 정보
const SAFE = /^[a-z0-9]{1,24}$/, HEX = /^#[0-9a-f]{6}$/i, str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '', num = (v, a, b) => Number.isFinite(v) ? min(b, max(a, v)) : a, wearOf = l => Array.isArray(l) ? [...new Set(l)].filter(k => typeof k === 'string' && Object.hasOwn(WEAR, k)).slice(0, 8) : [];
const keyOf = o => o[0] === 'i' ? `i|${o[1]}|${o[2].id}` : o[0] === 'x' ? `i|${o[1]}|${o[2]}` : o[0] === 'p' || o[0] === 'q' ? `p|${o[1]}` : o[0];
// 다른 사람이 보낸 것은 모양과 크기를 확인하고 쓴다
function safeItem(o) {
  if (!o || !SAFE.test(o.id) || !['text', 'photo', 'draw'].includes(o.type)) return null; const it = { id: o.id, by: SAFE.test(o.by) ? o.by : 'x', at: num(o.at, 0, 9e15), type: o.type, x: Math.round(num(o.x, -4000, 8000)), y: Math.round(num(o.y, -4000, 8000)) };
  if (o.type === 'draw') { if (!Array.isArray(o.pts) || !o.pts.length) return null; it.color = HEX.test(o.color) ? o.color : INK[0]; if (o.lw) it.lw = num(o.lw, PEN.min, PEN.max); it.pts = o.pts.slice(0, 3200).filter(Array.isArray).map(p => [Math.round(num(p[0], -4000, 8000)), Math.round(num(p[1], -4000, 8000))]); return it.pts.length ? it : null; }
  if (o.type === 'photo') { if (!SAFE.test(o.src)) return null; return { ...it, src: o.src, name: str(o.name, 80), w: Math.round(num(o.w, 40, 1700)), h: Math.round(num(o.h, 20, 4000)) }; }
  it.text = str(o.text, 500); it.color = HEX.test(o.color) ? o.color : INK[0]; it.bg = HEX.test(o.bg) ? o.bg : ''; if (o.fw) it.fw = o.fw > 400 ? 700 : 400; if (o.size) it.size = num(o.size, 12, 80); if (o.z) it.z = num(o.z, ZOOM.min, ZOOM.max); if (o.w) it.w = num(o.w, 60, 1600); return it;
}
function safeOp(o) {
  if (!Array.isArray(o)) return null; const [k, a, b, c] = o;
  if (k === 'title') return [k, str(a, 40)]; if (k === 'theme') return Object.hasOwn(THEMES, a) ? [k, a] : null; if (!SAFE.test(a)) return null;
  if (k === 'i') { const it = safeItem(b); return it && [k, a, it]; } if (k === 'x') return SAFE.test(b) ? [k, a, b] : null; if (k === 'p') return [k, a, str(b, 16) || '이름 없음', SAFE.test(c) ? c : '']; return k === 'q' ? [k, a] : null;
}
// 지금 모습을 '맞춘 모습'으로 삼는다
function settle() { sh.title = data.title ?? ''; sh.theme = theme; sh.pages.clear(); sh.items.clear(); for (const p of data.pages) { sh.pages.set(p.id, p.name); sh.items.set(p.id, new Map(p.items.map(o => [o.id, JSON.stringify(o)]))); } }
function flush(record = true) {
  clearTimeout(flushT); flushT = 0; const ops = [], title = data.title ?? ''; if (title !== sh.title) { ops.push(['title', title]); sh.title = title; } if (theme !== sh.theme) { ops.push(['theme', theme]); sh.theme = theme; }
  data.pages.forEach((p, i) => { if (sh.pages.get(p.id) !== p.name) { ops.push(['p', p.id, p.name, data.pages[i - 1]?.id ?? '']); sh.pages.set(p.id, p.name); } });
  for (const id of [...sh.pages.keys()]) if (!data.pages.some(p => p.id === id)) { ops.push(['q', id]); sh.pages.delete(id); sh.items.delete(id); }
  for (const p of data.pages) {
    if (p !== data.page && sh.items.has(p.id)) continue; const old = sh.items.get(p.id) ?? new Map(), now = new Map(), log = record && pasts.get(p.id)?.at(-1), was = (id, v) => { if (log && !log.has(id)) log.set(id, v); };
    for (const o of p.items) { const j = JSON.stringify(o); now.set(o.id, j); if (old.get(o.id) !== j) { ops.push(['i', p.id, JSON.parse(j)]); was(o.id, old.get(o.id) ?? null); } }
    for (const [id, j] of old) if (!now.has(id)) { ops.push(['x', p.id, id]); was(id, j); } sh.items.set(p.id, now);
  }
  if (!ops.length) return; data.stamp = Date.now(); send(ops);
}
function send(ops) {
  if (state === 'host') { if (mates.size) { all({ t: 'b', ops }); return; } }        // 혼자 있는 동안 고친 것은 표시해 둔다. 방장이 둘이었다가 합쳐질 때 다시 보낸다
  const n = ++seq; for (const o of ops) wait.set(keyOf(o), n); if (state === 'guest') line('host', { t: 'b', n, ops });
}
// 받은 것을 내 보드에 옮긴다. mark: 맞춘 모습에도 적는다 (내 것을 다시 얹을 때는 false라서 flush가 보내 준다)
function apply(ops, mark = true) {
  let pages = false, gone = false;
  for (const o of ops) {
    const [k, a, b, c] = o; if (mark && wait.has(keyOf(o))) continue;
    if (k === 'title') { data.title = a; if (mark) sh.title = a; if (document.activeElement !== $('title')) $('title').value = a; continue; }
    if (k === 'theme') { if (a !== theme) setTheme(a); if (mark) sh.theme = a; continue; }
    const p = data.pages.find(q => q.id === a);
    if (k === 'p') { if (p) p.name = b; else if (data.pages.length < MAXPAGE + 10) { data.pages.splice(data.pages.findIndex(q => q.id === c) + 1, 0, { id: a, name: b, items: [] }); if (mark) sh.items.set(a, new Map()); } if (mark) sh.pages.set(a, b); pages = true; continue; }
    if (k === 'q') { if (mark) { sh.pages.delete(a); sh.items.delete(a); } if (!p || data.pages.length < 2) continue; if (p === data.page) { gone = true; if (editing) { editing = null; } picked = null; } const i = data.pages.indexOf(p); data.pages.splice(i, 1); if (gone) data.at = data.pages[min(i, data.pages.length - 1)].id; pasts.delete(a); pages = true; continue; }
    if (!p) continue; const id = k === 'i' ? b.id : b, i = p.items.findIndex(q => q.id === id), was = p.items[i], busy = was && (was === editing || drag?.o === was || drag?.it === was), now = p === data.page, book = sh.items.get(a);
    if (k === 'x') { if (mark) book?.delete(id); if (busy || !was) continue; p.items.splice(i, 1); if (now) { elOf(was)?.remove(); if (picked === was) select(null); } continue; }
    if (busy) { if (mark) book?.set(id, JSON.stringify(b)); continue; }        // 내가 쓰고 있는 글은 그대로 두고, 다 쓰면 내 것을 보낸다
    let it = was; if (was) { for (const q of Object.keys(was)) if (!(q in b)) delete was[q]; Object.assign(was, b); } else p.items.push(it = b);
    if (mark) book?.set(id, JSON.stringify(it)); if (now) { drawItem(it); if (picked === it) drawPop(); }
  }
  if (gone) { goPage(data.page); toast('보고 있던 페이지를 다른 사람이 지웠어요'); } else if (pages) drawPages(); refreshCard(); clearTimeout(saveT); saveT = setTimeout(store, 400); kick();
}
const live = () => { if (!window.Net?.relayed) share(); };        // 끌거나 그리는 중에도 보여준다. 중계로 이어진 사람이 있으면 다 그린 뒤에 보낸다

/* 보내는 줄: 긴 것은 잘라서 차례로 보낸다. 사진(low)은 다른 소식 사이에 끼워 천천히 보낸다 */
const CUT = 15000, queues = new Map(), pieces = new Map();
const cut = m => { const s = JSON.stringify(m); if (s.length <= CUT) return [m]; const k = uid(), n = Math.ceil(s.length / CUT); return Array.from({ length: n }, (_, i) => ({ t: 'part', k, i, n, s: s.slice(i * CUT, (i + 1) * CUT) })); };
function line(to, m, low = false) { const q = queues.get(to) ?? queues.set(to, { main: [], low: [], t: 0 }).get(to); q[low ? 'low' : 'main'].push(...cut(m)); if (!q.t) pump(to); }
function pump(to) {
  const q = queues.get(to); if (!q) return; q.t = 0; const far = Net.relayTo(to); let left = document.hidden && !far ? 30 : 1;       // 가려진 탭은 1초에 한 번만 깨어나서 한꺼번에 보낸다
  for (;;) { const m = q.main.shift() ?? q.low.shift(); if (!m) { return; } if (to === 'host') Net.toHost(m); else Net.send(to, m); if (m.t === 'part' && --left <= 0) break; }
  q.t = setTimeout(pump, far ? 450 : 25, to);
}
const all = (m, but = null, low = false) => { for (const id of mates.keys()) if (id !== but) line(id, m, low); };
function join(from, m) {        // 잘린 것을 모은다. 다 모이면 원래 것을 돌려준다
  if (!SAFE.test(m.k) || !(m.n > 1 && m.n < 500) || !(m.i >= 0 && m.i < m.n) || typeof m.s !== 'string') return null; const key = from + m.k; let p = pieces.get(key); if (!p) { if (pieces.size > 80) pieces.clear(); pieces.set(key, p = { n: m.n, left: m.n, s: [] }); } if (p.s[m.i] === undefined) { p.s[m.i] = m.s; p.left--; } if (p.left) return null; pieces.delete(key); try { return JSON.parse(p.s.join('')); } catch { return null; }
}

/* 사진: 올린 사람이 방장에게, 방장이 모두에게 보낸다. 늦게 온 사람은 없는 사진만 달라고 한다(want) */
const asked = new Map();        // 달라고 한 사진 → 그 시각 (1: 곧 올 수 있으니 기다리는 중)
async function blobOfPhoto(src) { return photos.get(src)?.blob ?? await onShelf('readonly', t => t.get(src)).then(b => b instanceof Blob ? b : null); }
async function sendPhoto(src, blob, to = null) { if (state === 'host' ? !mates.size : state !== 'guest') return; const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); const m = { t: 'pic', src, d: btoa(s) }; if (state === 'guest') line('host', m, true); else if (to) line(to, m, true); else all(m, null, true); }
function want(src, now = false) { const t = asked.get(src); if (t && Date.now() - t < (now ? 2000 : 20000) && !(now && t === 1)) return; asked.set(src, now ? Date.now() : 1); setTimeout(() => { if (photos.has(src)) return; if (!now) asked.set(src, Date.now()); if (state === 'guest') line('host', { t: 'want', src }); else if (state === 'host') all({ t: 'want', src }); }, now ? 0 : 5000); }
async function gotPhoto(from, m) {
  if (!SAFE.test(m.src) || typeof m.d !== 'string' || m.d.length > 7e6 || !data.pages.some(p => p.items.some(o => o.src === m.src))) return; if (state === 'host') all(m, from, true); if (photos.has(m.src)) return;
  try { const s = atob(m.d), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const blob = new Blob([u], { type: u[0] === 0x89 ? 'image/png' : u[0] === 0xFF ? 'image/jpeg' : 'image/webp' }); await openPhoto(m.src, blob); await onShelf('readwrite', t => t.put(blob, m.src)); } catch { return; }
  for (const o of data.items) if (o.src === m.src && o.el) { o.el.classList.remove('is-lost'); o.el.firstChild.src = photos.get(m.src).url; }
}
const fetchPhotos = () => { for (const p of data.pages) for (const o of p.items) if (o.type === 'photo') getPhoto(o.src).then(q => { if (!q) want(o.src, true); }); };

/* 사람 */
const spotNow = () => ({ x: +me.x.toFixed(2), z: +me.z.toFixed(2), f: +(me.face ?? me.dir).toFixed(2), po: me.pose, s: me.seat ? look().seats.indexOf(me.seat) : -1, g: data.page.id, ...(me.num ? { n: me.num } : {}) }), card0 = () => ({ id: NET, who: WHO, name: me.name, items: [...me.items], look: lookOf(data.me.look), at: spotNow() });
let told = '', toldAt = 0, crowdT = 0; function tellSpot(now, force = false) { if (state !== 'guest' && state !== 'host' || !force && now - toldAt < 120) return; const at = spotNow(), k = JSON.stringify(at); if (k === told && !force) return; told = k; toldAt = now; if (state === 'guest') Net.toHost({ t: 'p', at }); else tellAll(); }
function tellAll() { if (!crowdT && mates.size) crowdT = setTimeout(() => { crowdT = 0; if (state === 'host') Net.all({ t: 's', v: villageN, h: village, a: [[NET, spotNow()], ...[...mates].map(([id, m]) => [id, m.at])] }); }, 100); }
setInterval(() => { if (state === 'host') tellAll(); else if (state === 'guest') tellSpot(performance.now(), true); }, 4000);
const safeSpot = s => ({ x: num(s?.x, -8, BOARD.w + 8), z: num(s?.z, -4, BOARD.h + 6), f: num(s?.f, -7, 7), po: ['sit', 'lie'].includes(s?.po) ? s.po : 'stand', s: Number.isInteger(s?.s) ? s.s : -1, g: SAFE.test(s?.g) ? s.g : '', ...(/^(-|\d{1,3})$/.test(s?.n) ? { n: String(s.n) } : {}) });       // n: 번호표. '-'는 아직 안 적은 것
const safeMate = (m, id = m?.id) => ({ id, who: SAFE.test(m?.who) ? m.who : 'x', name: nickOf(m?.name) || '손님', items: wearOf(m?.items), look: lookOf(m?.look), at: safeSpot(m?.at) });
function put(m, quiet) {
  if (m.id === NET || typeof m.id !== 'string') return; let a = byId(m.id), fresh = !a; if (!a) { if (people.length > MOST + 2) return; a = addPerson(m.id, m.who, m.name, m.at.x, m.at.z, m.items, m.look); a.dir = a.face = m.at.f; }
  if (!fresh) { a.items.filter(k => !m.items.includes(k)).forEach(k => a.takeOff(k)); m.items.filter(k => !a.items.includes(k)).forEach(k => a.wear(k)); a.items = [...m.items]; a.fresh = performance.now() + 700; }
  if (a.name !== m.name || fresh) { a.name = m.name; a.label.textContent = m.name; for (const o of data.items) if (o.by === a.who && o.type === 'text' && o.el) drawItem(o); } data.names[a.who] = m.name; a.stale = false; place(a, m.at);
  if (fresh && !quiet) news(`${a.name} 님이 들어왔어요`); if (shown === a) refreshCard(); drawMates(); games.crowd(); kick();
}
function place(a, at) {
  if ((a.num ?? '') !== (at.n ?? '')) games.number(a, at.n ?? '');
  const page = a.page; a.page = at.g; a.net = { x: at.x, z: at.z, face: at.f, pose: at.po }; const q = look().seats?.[at.s] ?? null;
  if (q && a.seat !== q) { a.seat = a.perch = q; a.face = q.dir; if (me.seat === q && a.id < NET) { me.seat = null; walkTo(...q.front); toast(`${a.name} 님이 먼저 앉았어요`); } } else if (!q && a.seat) a.seat = null; if (page !== a.page) { drawPages(); games.crowd(); } if (here(a)) kick();
}
function drop(id, quiet) { const a = byId(id); if (!a || a === me) return; a.tag.remove(); a.root.removeFromParent(); people.splice(people.indexOf(a), 1); if (shown === a) closeCard(); games.left(id); if (!quiet) news(`${a.name} 님이 나갔어요`); drawMates(); drawPages(); drawn = 0; renderer.shadowMap.needsUpdate = true; kick(); }
function tellMe() { try { localStorage.setItem('propz-nick', me.name === '나' ? '' : me.name); } catch { /* 저장소가 막힌 곳 */ } data.names[WHO] = me.name; drawMates(); const m = { t: 'me', ...card0() }; if (state === 'guest') line('host', m); else if (state === 'host') all({ ...m, t: 'mate' }); }

/* 주고받기 */
const boardNow = () => ({ title: data.title ?? '', theme, stamp: data.stamp, names: data.names, pages: data.pages.map(p => ({ id: p.id, name: p.name, items: p.items })) });
function takeBoard(d) {
  const pages = (Array.isArray(d?.pages) ? d.pages : []).filter(p => SAFE.test(p?.id)).slice(0, MAXPAGE + 10).map(p => ({ id: p.id, name: str(p.name, 16) || '이름 없음', items: (Array.isArray(p.items) ? p.items : []).map(safeItem).filter(Boolean) })); if (!pages.length) return;
  stopEdit(); flush(); select(null); const mine = [];        // 이어지기 전에 내가 고친 것은 받은 보드 위에 다시 얹는다
  for (const k of wait.keys()) { const [t, a, b] = k.split('|'), p = data.pages.find(q => q.id === a); if (t === 'title') mine.push(['title', data.title]); else if (t === 'theme') mine.push(['theme', theme]); else if (t === 'p') { if (p) mine.unshift(['p', a, p.name, data.pages[data.pages.indexOf(p) - 1]?.id ?? '']); else mine.push(['q', a]); } else if (p) { const o = p.items.find(q => q.id === b); mine.push(o ? ['i', a, JSON.parse(JSON.stringify(o))] : ['x', a, b]); } }
  wait.clear(); const at = data.at, first = data.page === data.pages[0], only = data.pages.length === 1 && !data.pages.some(p => pages.some(q => q.id === p.id)); data.pages = pages; data.at = pages.some(p => p.id === at) ? at : pages[0].id; data.title = str(d.title, 40); $('title').value = data.title; data.stamp = num(d.stamp, 0, 9e15);
  for (const [k, v] of Object.entries(d.names ?? {}).slice(0, 400)) if (SAFE.test(k) && k !== WHO) data.names[k] = nickOf(v) || '손님'; if (Object.hasOwn(THEMES, d.theme) && d.theme !== theme) setTheme(d.theme); settle(); goPage(data.page);
  if (only && first) for (const o of mine) if (o[0] === 'i' || o[0] === 'x') o[1] = pages[0].id;       // 빈 새 보드에 먼저 쓴 글은 받은 첫 페이지로
  if (mine.length) { apply(mine, false); flush(false); } fetchPhotos(); save();
}
const link = {
  host() { state = 'host'; queues.clear(); pieces.clear(); mates.clear(); if (people.length > 1) { people.forEach(a => { a.stale = a !== me; }); setTimeout(() => people.filter(a => a.stale).forEach(a => drop(a.id, true)), 15000); } drawMates(); },
  guest() { state = 'guest'; queues.clear(); pieces.clear(); mates.clear(); told = ''; line('host', { t: 'hi', ...card0(), stamp: data.stamp }); drawMates(); },
  lost(id) { if (id !== NET) drop(id, true); if (state !== 'off') state = 'wait'; queues.clear(); drawMates(); },
  gone(id) { mates.delete(id); queues.delete(id); if (byId(id)) { drop(id); all({ t: 'out', id }); } },
  message(from, m) {
    if (m.t === 'part') { m = join(from, m); if (!m) return; } if (m.t === 'bye') { Net.gone(from); return; }
    if (state === 'host') fromGuest(from, m); else fromHost(m);
  },
};
function fromGuest(id, m) {
  if (m.t === 'hi') {
    if (!mates.has(id) && mates.size >= MOST) return; const it = safeMate(m, id), again = mates.has(id); mates.set(id, it); wait.clear(); const old = byId(id);
    line(id, { t: 'all', give: !data.stamp && m.stamp > 0, board: boardNow(), folks: [card0(), ...[...mates.values()].filter(q => q.id !== id)], lines: lines.slice(-30) }); all({ t: 'mate', ...it, fresh: !again && !old }, id); put(it, !!old || again); games.greet(id); return;
  }
  const it = mates.get(id); if (!it) return;
  if (m.t === 'p') { it.at = safeSpot(m.at); const a = byId(id); if (a) place(a, it.at); tellAll(); }
  else if (m.t === 'game') games.fromGuest(id, m);
  else if (m.t === 'b' && Array.isArray(m.ops)) { const ops = m.ops.map(safeOp).filter(Boolean); data.stamp = Date.now(); apply(ops); all({ t: 'b', ops }, id); line(id, { t: 'ok', n: m.n }); }
  else if (m.t === 'say') { const s = clean(WORDS(m.s)).slice(0, 100); if (!s || Date.now() - (it.said ?? 0) < 250) return; it.said = Date.now(); Net.all({ t: 'say', id, name: it.name, s }); heard(id, it.name, s); toVillage(it.name, s); }
  else if (m.t === 'mic') setMics(id, m.on === 1);
  else if (m.t === 'voc') { if (m.d?.k === 'offer' && !mics.has(id)) return; if (m.to === NET) voice?.signal(id, m.d); else if (mates.has(m.to)) Net.send(m.to, { t: 'voc', from: id, d: m.d }); }
  else if (m.t === 'emo' && EMO[m.k]) { if (Date.now() - (it.felt ?? 0) < 250) return; it.felt = Date.now(); all({ t: 'emo', id, k: m.k }, id); felt(id, m.k); }
  else if (m.t === 'me') { Object.assign(it, { ...safeMate(m, id), at: it.at }); all({ t: 'mate', ...it }, id); put(it); }
  else if (m.t === 'want' && SAFE.test(m.src)) blobOfPhoto(m.src).then(b => { if (b) sendPhoto(m.src, b, id); else want(m.src, true); });
  else if (m.t === 'pic') gotPhoto(id, m);
  else if (m.t === 'give' && !data.stamp) { takeBoard(m.board); all({ t: 'board', board: boardNow() }, id); }
}
function fromHost(m) {
  if (m.t === 's' && Array.isArray(m.a)) { setVillage(num(m.v, 0, MOST) | 0); if (m.h !== village) setHome(m.h); for (const e of m.a) if (Array.isArray(e) && e[0] !== NET) { const a = byId(e[0]); if (a) place(a, safeSpot(e[1])); } }
  else if (m.t === 'game') games.fromHost(m);
  else if (m.t === 'b' && Array.isArray(m.ops)) { data.stamp = Date.now(); apply(m.ops.map(safeOp).filter(Boolean)); }
  else if (m.t === 'ok') { for (const [k, n] of wait) if (n <= m.n) wait.delete(k); }
  else if (m.t === 'all') {
    if (m.give) { stopEdit(); flush(); wait.clear(); line('host', { t: 'give', board: boardNow() }); fetchPhotos(); } else takeBoard(m.board);
    const folks = (Array.isArray(m.folks) ? m.folks : []).slice(0, MOST + 1).filter(f => typeof f?.id === 'string').map(f => safeMate(f)), quiet = lines.length > 0; for (const a of [...people]) if (a !== me && !folks.some(f => f.id === a.id)) drop(a.id, true); folks.forEach(f => put(f, true));
    if (!quiet && Array.isArray(m.lines)) { lines = m.lines.filter(l => typeof l?.s === 'string').map(l => ({ n: nickOf(l.n), s: str(l.s, 100), who: SAFE.test(l.who) ? l.who : '', far: l.far === 1 ? 1 : 0 })); drawLines(); }
  }
  else if (m.t === 'board') takeBoard(m.board);
  else if (m.t === 'mate' && typeof m.id === 'string') put(safeMate(m), !m.fresh); else if (m.t === 'out') drop(m.id);
  else if (m.t === 'say' && m.far === 1) farSay(nickOf(m.name), clean(str(m.s, 100)));
  else if (m.t === 'say') heard(m.id, nickOf(m.name), clean(str(m.s, 100)));
  else if (m.t === 'mics') { if (Array.isArray(m.l)) { mics = new Set(m.l.slice(0, MIC.most).map(String)); syncVoice(); } }
  else if (m.t === 'micfull') { if (voice?.on) micFull(); }
  else if (m.t === 'voc') { if (byId(m.from)) voice?.signal(m.from, m.d); }
  else if (m.t === 'emo') felt(m.id, m.k);
  else if (m.t === 'want' && SAFE.test(m.src)) blobOfPhoto(m.src).then(b => { if (b) sendPhoto(m.src, b); });
  else if (m.t === 'pic') gotPhoto('host', m);
}

/* 채팅: 마을과 같은 모양과 조작. 아래 가운데에 늘 보이고, 쓰는 동안에는 지난 말도 볼 수 있다 */
const logBox = $('log'), sayBox = $('say'), emojiBox = $('emoji'), EMO = [...emojiBox.children].map(b => b.textContent), linked = () => state === 'host' || state === 'guest';
function rowOf(l) { const li = make('li', l.news ? 'chat__note' : ''); if (!l.news) { if (l.far) li.append(make('span', 'chat__from', '마을')); li.append(make('b', l.who === WHO ? 'chat__name is-me' : 'chat__name', l.n)); } li.append(document.createTextNode(l.s)); return li; }
function drawLines() { logBox.replaceChildren(...lines.map(rowOf)); logBox.scrollTop = logBox.scrollHeight; }
function note(l) { lines.push(l); logBox.append(rowOf(l)); while (lines.length > 80) { lines.shift(); logBox.firstChild.remove(); } logBox.scrollTop = logBox.scrollHeight; }
function news(s) { note({ s, news: 1 }); }
function overHead(a, s, emo) { a.say.textContent = s; a.say.classList.toggle('is-emo', emo); a.say.hidden = false; a.tagAt = ''; clearTimeout(a.sayT); a.sayT = setTimeout(() => { a.say.hidden = true; }, emo ? 2000 : 5000); drawn = 0; kick(); }
function heard(id, name, s) { if (!s) return; const a = byId(id); note({ n: name, s, who: a?.who ?? '' }); if (a) overHead(a, s, false); }
// 같은 채널의 마을과 채팅을 잇는다. 방장끼리만 주고받는다 (net.js의 bridge). 여기에 없는 사람의 말은 말풍선 없이 채팅창에만 남는다
function farSay(name, s) { if (name && s) note({ n: name, s, who: '', far: 1 }); }
function villageSay(d) { const name = nickOf(str(d?.n, 12)), s = clean(WORDS(str(d?.s, 100))); if (state !== 'host' || !name || !s) return; Net.all({ t: 'say', far: 1, name, s }); farSay(name, s); }
const toVillage = (name, s) => { if (state === 'host' && villageN) Net.across(name, s); };
function felt(id, k) { const a = byId(id); if (a && EMO[k]) overHead(a, EMO[k], true); }
function sendEmo(k) { if (!EMO[k]) return; felt(NET, k); if (state === 'host') Net.all({ t: 'emo', id: NET, k }); else if (state === 'guest') Net.toHost({ t: 'emo', k }); }
/* 채널 하나에 마을과 모임방이 있다. 방장이 모임방 인원을 안내소에 적어서 입장 화면의 채널 인원에 합쳐지게 하고, 마을에 몇 명 있는지 읽어서 모두에게 알린다 */
let villageN = 0; const LOCK = (() => { try { const r = JSON.parse(localStorage.getItem('village-room')); return r?.lock && (r.code === SPOT.key || 'local' + r.code === SPOT.key) ? { lock: r.lock, name: r.name } : null; } catch { return null; } })(), OPEN = /^(연습 )?[1-3]번 마을$/.test(SPOT.key);
function setVillage(n) { if (n === villageN) return; villageN = n; drawMates(); }
function tellDesk() { if (state !== 'host' || !(OPEN || LOCK)) return; if (OPEN) Net.announce(SPOT.key, people.length, 'meet'); else Net.announceSecret({ ...LOCK, n: people.length, st: 'meet', d: LOCAL ? 1 : 0 }); setVillage(Net.beside(OPEN ? SPOT.key : LOCK.lock, false)); if (villageN) { Net.bridge(SPOT.key, villageSay); const v = Net.where(OPEN ? SPOT.key : LOCK.lock); if (v && v !== village) { setHome(v); tellAll(); } } }
setInterval(tellDesk, 500);
function drawMates() { $('people').textContent = state === 'wait' ? '연결 중…' : state === 'off' ? '혼자 쓰는 중' : `${people.length + villageN}/${MOST}명${villageN ? ` · 마을에 ${villageN}명` : ''}`; $('people').title = people.map(a => a.name).join(', '); sayBox.disabled = !linked(); sayBox.placeholder = state === 'wait' ? '연결하고 있어요…' : state === 'off' ? '연결되면 쓸 수 있어요' : '채팅을 입력하세요'; }
$('people-room').textContent = SPOT.name;
function openEmoji(on) { emojiBox.hidden = !on; $('emoji-open').setAttribute('aria-expanded', on); }
$('emoji-open').addEventListener('click', () => openEmoji(emojiBox.hidden)); [...emojiBox.children].forEach((b, k) => b.addEventListener('click', () => { sendEmo(k); openEmoji(false); b.blur(); }));
document.addEventListener('pointerdown', e => { if (!e.target.closest('.chat')) { openEmoji(false); if (document.activeElement === sayBox) sayBox.blur(); } });
sayBox.addEventListener('keydown', e => { if (e.key === 'Escape') sayBox.blur(); }); sayBox.addEventListener('focus', () => { logBox.scrollTop = logBox.scrollHeight; }); sayBox.addEventListener('blur', () => { logBox.scrollTop = logBox.scrollHeight; });
$('chat-form').addEventListener('submit', e => { e.preventDefault(); const s = clean(WORDS(sayBox.value)).slice(0, 100); if (!s) { sayBox.blur(); return; } if (!linked()) return; sayBox.value = ''; if (state === 'host') { Net.all({ t: 'say', id: NET, name: me.name, s }); heard(NET, me.name, s); toVillage(me.name, s); } else Net.toHost({ t: 'say', s }); });
/* 음성 채팅: 마을과 같은 voice.js를 쓴다. 목소리는 브라우저끼리 바로 가고 저장하지 않는다. 누가 켰는지(mics)는 방장이 정해서 알린다 */
const MIC = { most: 8, key: 'village-mic' }, voice = window.Voice?.({ send: (to, d) => { if (state === 'host') Net.send(to, { t: 'voc', from: NET, d }); else Net.toHost({ t: 'voc', to, d }); }, hushed: id => !!byId(id)?.muted });
let mics = new Set(), micAsking = false, micWarned = false, chips = '';
const micSaved = v => { try { if (v === undefined) return localStorage.getItem(MIC.key) === 'on'; localStorage.setItem(MIC.key, v ? 'on' : 'off'); } catch { /* 저장소가 막힌 곳 */ } return false; }, shareMics = () => Net.all({ t: 'mics', l: [...mics] });
function setMics(id, on) { if (on && !mics.has(id) && mics.size >= MIC.most) { if (id === NET) micFull(); else Net.send(id, { t: 'micfull' }); return; } if (on === mics.has(id)) return; if (on) mics.add(id); else mics.delete(id); shareMics(); syncVoice(); }       // 방장만
function micFull() { micOff(); toast(`마이크는 ${MIC.most}명까지 켤 수 있어요. 듣기는 돼요`); }
function tellMic() { if (!voice) return; if (state === 'host') setMics(NET, voice.on); else if (state === 'guest' && voice.on !== mics.has(NET)) Net.toHost({ t: 'mic', on: voice.on ? 1 : 0 }); }
function showMic() { const on = !!voice?.on, b = $('mic'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? '마이크 끄기' : '마이크 켜기'); }
async function micOn(auto) {
  if (!voice || micAsking || voice.on) return; if (!linked()) { if (!auto) toast('친구들과 연결되면 말할 수 있어요'); return; } micAsking = true; micWarned = false;
  try { if (!await voice.start()) return; voice.track.onended = () => { micOff(); toast('마이크 연결이 끊겼어요'); }; micSaved(true); tellMic(); toast(auto ? '마이크가 켜져 있어요. M을 누르면 꺼져요' : '마이크를 켰어요. 다음에도 저절로 켜져요'); }
  catch (e) { toast(e.name === 'NotAllowedError' ? '마이크가 막혀 있어요. 주소창 왼쪽에서 허용해 주세요' : e.name === 'NotFoundError' ? '마이크를 찾지 못했어요' : '여기서는 마이크를 쓸 수 없어요'); }
  finally { micAsking = false; showMic(); }
}
function micOff() { voice.stop(); showMic(); tellMic(); }
function pressMic() { if (voice?.on) { micOff(); micSaved(false); toast('마이크를 껐어요'); } else micOn(false); }
$('mic').addEventListener('click', () => { $('mic').blur(); pressMic(); });
function syncVoice() {
  if (!voice || !linked()) return; const ids = people.filter(a => a !== me).map(a => a.id); if (state === 'host') for (const id of [...mics]) if (id !== NET && !ids.includes(id)) mics.delete(id);
  voice.sync(ids, ids.filter(id => mics.has(id)), mics.has(NET)); if (voice.unreached && !micWarned) { micWarned = true; toast('인터넷 환경 때문에 목소리가 안 닿는 친구가 있어요'); }
}
// 말하는 사람은 이름표가 초록이 된다. 왼쪽 위에는 마이크를 켠 사람 이름이 나오고, 누르면 그 사람 말을 안 듣는다
function showTalk() {
  const list = people.filter(a => a !== me && mics.has(a.id)), on = a => a === me ? voice.on && voice.talking() : !a.muted && mics.has(a.id) && voice.talking(a.id); for (const a of people) a.tag.classList.toggle('is-talking', on(a)); duckTune(list.some(on));
  const key = list.map(a => [a.id, a.name, a.muted ? 1 : 0].join()).join('|'), box = $('voices');
  if (key !== chips) { chips = key; box.replaceChildren(...list.map(a => { const b = make('button', 'voices__chip', a.name); b.type = 'button'; b.dataset.who = a.id; b.setAttribute('aria-pressed', !!a.muted); b.title = a.muted ? '다시 듣기' : '이 사람 말 안 듣기'; b.setAttribute('aria-label', `${a.name}, ${b.title}`); b.addEventListener('click', () => { a.muted = !a.muted; showTalk(); }); return b; })); }
  for (const b of box.children) { const a = byId(b.dataset.who); b.classList.toggle('is-talking', !!a && on(a)); }
}
if (voice) { setInterval(() => { if (linked()) { voice.listen(); showTalk(); } }, 100); setInterval(() => { if (linked()) { tellMic(); syncVoice(); } }, 1000); setInterval(() => { if (state === 'host' && mics.size) shareMics(); }, 4000); } else $('mic').hidden = true;
$('share').addEventListener('click', async () => {
  if (location.protocol === 'file:') { toast('인터넷 주소로 열면 초대할 수 있어요'); return; } const u = new URL(location.href); u.hash = ''; try { await navigator.clipboard.writeText(u.href); } catch { const t = make('textarea'); t.value = u.href; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* 막힌 곳 */ } t.remove(); if (!ok) { prompt('이 주소를 복사해서 보내주세요', u.href); return; } } toast('모임방 링크를 복사했어요!');
});
if (window.visualViewport) visualViewport.addEventListener('resize', () => document.body.style.setProperty('--kb', max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + 'px'));

/* ---------- 배경음악 ----------
   마을에서 오면 그 마을 곡이 이어진다. 링크로 바로 들어오면 새해 마을 곡이다. 소리 크기는 두 곡이 비슷하게 들리게 맞췄다
   크기는 설정에서 고르고 마을과 같은 값을 쓴다 (settings.js의 Mix). 음악이 꺼져 있어도 친구들 목소리는 들린다. 다른 탭을 보는 동안과 누가 말하는 동안에는 줄인다 */
const SONGS = { newyear: ['Cozy-Winter-Simple.mp3', 0.3], christmas: ['Its_Snowtime_MP3.mp3', 0.22] }, MUSIC = 'village-sound'; let musicOn = false, firstTouch = true, ctx = null, tune = null, fetching = false, ducked = false;
const song = (() => { try { return SONGS[sessionStorage.getItem('propz-village')] ?? SONGS.newyear; } catch { return SONGS.newyear; } })();
try { if (localStorage.getItem(MUSIC) === 'off') firstTouch = false; } catch { /* 저장소가 막힌 곳 */ }
async function playTune(quick) {
  const want = () => musicOn && !document.hidden, loud = () => song[1] * Mix.gain('bgm') * (ducked ? 0.35 : 1), file = '../sounds/' + song[0];
  if (want() && Mix.gain('bgm') && !tune && !fetching) {
    fetching = true;
    try {
      const res = await fetch(file); if (!res.ok) throw new Error(res.status); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = await ctx.decodeAudioData(await res.arrayBuffer()); s.loop = true; g.gain.value = 0; s.connect(g).connect(ctx.destination); s.start();
      tune = q => g.gain.setTargetAtTime(want() ? loud() : 0, ctx.currentTime, q ? 0.05 : want() && !ducked ? 0.5 : 0.1);
    } catch { const s = new Audio(file); s.loop = true; tune = () => { s.volume = loud(); if (want()) s.play().catch(() => {}); else s.pause(); }; }       // 파일을 더블클릭해서 연 경우
    fetching = false;
  }
  tune?.(quick === true);
}
function setMusic(on) { firstTouch = false; musicOn = on; if (on) { Mix.wake(); ctx ||= new AudioContext(); ctx.resume(); } playTune(); Mix.show(); }
Mix.link({ on: () => musicOn, mic: () => true, set(on) { setMusic(on); try { localStorage.setItem(MUSIC, on ? 'on' : 'off'); } catch { /* 저장소가 막힌 곳 */ } }, changed(k) { if (k === 'bgm') playTune(true); else if (voice) voice.volume = Mix.gain('voice'); }, try() {} }); if (voice) voice.volume = Mix.gain('voice');
function duckTune(on) { if (on !== ducked) { ducked = on; tune?.(); } }
document.addEventListener('visibilitychange', playTune);
// 브라우저는 처음 누르기 전까지 소리를 막는다. 그래서 첫 클릭이나 첫 키에 켠다
for (const t of ['pointerup', 'keydown']) addEventListener(t, e => { if (firstTouch) setMusic(true); else if (musicOn && ctx?.state === 'suspended') { ctx.resume(); playTune(); } }, true);

/* 들어가기 */
let why = ''; async function connect() {
  if (!window.Net || !near && !LOCAL) { state = 'off'; why = '여기서는 다른 사람과 연결할 수 없어요.'; drawMates(); return; } state = 'wait'; drawMates();
  try { await Net.join('meet-' + SPOT.key, MOST, link); if (micSaved()) micOn(true); }
  catch (e) { state = 'off'; why = e.message === 'full' ? `지금 ${MOST}명이 꽉 찼어요. 자리가 나면 들어가요. 그동안 쓴 것도 들어갈 때 같이 올라가요.` : '연결하지 못했어요. 잠시 뒤 다시 해 볼게요. 그동안 쓴 것도 연결되면 같이 올라가요.'; drawMates(); if (told !== why) { told = why; toast(why); } setTimeout(connect, 15000); }
}
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
async function start() {
  settle(); drawMates(); if (!nick) { const h = $('hello'); h.showModal(); $('hello-name').focus(); await new Promise(ok => h.addEventListener('close', ok, { once: true })); nick = nickOf($('hello-name').value) || '손님'; }
  me.name = data.me.name = nick; me.label.textContent = nick; tellMe(); drawItems(); save(); connect();
}

/* ---------- 실내 게임 ----------
   주사위와 테트리스는 games.js에 있다. 여기서는 보드와 이어 주기만 한다 */
const games = window.makeGames({
  THREE, C, BOARD, UNIT, VIEW, TILT: VIEW.tilt, $, view, size, world, room, board, people, calm, me, NET, make, uid, toast, toScreen, typing, here, drawPages,
  data: () => data, state: () => state, hasPage: id => data.pages.some(p => p.id === id), kick: () => kick(), redraw() { drawn = 0; kick(); }, still() { view.follow = false; glide = null; aimed = ''; },
  settleHands() { if (tool !== 'move') setTool('move'); else stopEdit(); drag = null; select(null); closeMenus(); under(null); }, clearKeys() { keys.down.clear(); steer(); me.toSeat = me.then = null; },
  news(s, after) { if (after > 0) setTimeout(news, after, s); else if (!after) news(s); },
  all: (m, but) => { if (state === 'host') Net.all(m, but); }, send: (id, m) => Net.send(id, m), toHost: m => Net.toHost(m), far: () => state === 'guest' ? Net.relayTo('host') : !!window.Net?.relayed,
});

/* ---------- 매 순간 ----------
   발열을 줄이려고 필요할 때만 그린다.
   움직임이 있으면 1초에 60번까지, 가만히 있으면 숨쉬기만 1초에 12번, 40초 동안 안 만지면 멈춘다 */
const STEP = 1000 / 60 - 2; let last = 0, drawn = 0, timer = 0, ticking = false;
function kick() { if (ticking) return; clearTimeout(timer); ticking = true; requestAnimationFrame(frame); }
function rest(ms) { ticking = false; clearTimeout(timer); timer = setTimeout(kick, ms); }
function frame(now) {
  ticking = false; if (now - last < STEP) { kick(); return; } const dt = min(0.05, (now - last) / 1000 || 0.016); last = now;
  for (const a of people) { movePerson(a, dt, now); const on = here(a); if (a.root.visible !== on) { a.root.visible = on; a.tag.hidden = !on; drawn = 0; renderer.shadowMap.needsUpdate = true; } }
  if (drag || keys.x || keys.z) glide = null; if (glide) { view.x = ease(view.x, glide.x, dt, 6); view.z = ease(view.z, glide.z, dt, 6); if (hypot(view.x - glide.x, view.z - glide.z) < 0.02) glide = null; }
  // 내 캐릭터가 화면 가운데에서 많이 벗어날 때만 따라간다. 글 쓸 때 화면이 흔들리지 않게
  else if (view.follow && !drag && !games.on) { const mx = size.w * 0.2 / view.s, mz = size.h * 0.17 / view.s, dx = me.x - view.x, dz = me.z - 1 - view.z; view.x += (dx - min(mx, max(-mx, dx))) * (1 - Math.exp(-5 * dt)); view.z += (dz - min(mz, max(-mz, dz))) * (1 - Math.exp(-5 * dt)); }
  tellSpot(now); const moved = aim(), rolling = games.frame(now), busy = rolling || people.some(a => a.busy && here(a)), quiet = calm || now - me.idle > QUIET; if (busy) renderer.shadowMap.needsUpdate = true;
  if (moved || busy || now - drawn > (quiet ? Infinity : 80) || !drawn) { drawn = now; renderer.render(scene, cam); if (picked) drawPop(); drawTags(quiet ? 0 : now); }
  treadSnow(now); if (moved || busy || glide || drag) kick(); else rest(quiet ? 1000 : 83);
}
// 이름표는 발밑에 둔다. 모자와 탈을 가리지 않게
function drawTags(now) { for (const a of people) { const l = a.k.lie, f = cos(a.dir), [x, y] = toScreen(a.x + 0.5 * sin(a.dir) * l * SIZE, a.z + (0.75 + (1.45 + 0.5 * f + 1.1 * abs(f)) * l + 0.5 * a.k.sit) * SIZE), t = (a.tagPos = [x, y], `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`); if (t !== a.tagAt) a.tag.style.transform = a.tagAt = t; if (!a.say.hidden || a.badge || a.num) a.tag.style.setProperty('--up', ((l > 0.5 ? 3 : tallOf(a) + 0.75 * SIZE) * view.s * VIEW.flat).toFixed(0) + 'px'); if (a.pose === 'lie') a.tag.style.setProperty('--z', now ? (-1.5 + 1.5 * sin(now / 400)).toFixed(1) + 'px' : '0px'); } }
for (const t of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'keyup', 'click', 'input']) addEventListener(t, kick, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { drawn = 0; kick(); } });
setTheme(theme, true); addEventListener('resize', resize); resize(); drawItems(); drawPages(); drawColors(); loading.hidden = true; kick(); setTimeout(tidyShelf, 3000); start();
// 화면 설명(../guide.js)이 물어보는 자리: 맨 왼쪽 소파와 보드판. 화면 밖이면 없는 것으로 친다
window.GuideSpots = {
  seat() { const l = look().seats?.slice(0, 3); if (!l?.length) return null; const p = l.map(q => toScreen(q.x, q.z, q.y)), k = view.s * 1.5, x = min(...p.map(v => v[0])) - k, w = max(...p.map(v => v[0])) + k - x, y = p[0][1] - k, h = k * 2.2; return x < 8 || y < 60 || x + w > size.w - 8 || y + h > size.h - 80 ? null : { x, y, w, h }; },
  board() { const r = $('board').getBoundingClientRect(), x = max(0, r.x), y = max(0, r.y), w = min(size.w, r.right) - x, h = min(size.h, r.bottom) - y; return w > 200 && h > 120 ? { x, y, w, h } : null; },
};
if (new URLSearchParams(location.search).has('test')) window.__room = { games, people, me, view, data, REST, toScreen, toBoard, setTool, openCard, WEAR, pick, world, kick, setTheme, renderer, THEMES, flush, undo, add, remove, edit, stopEdit, goPage, addPhotos, photos, sitOn, INK, NOTE, get state() { return state; } };
})().catch(e => { console.error(e); const t = document.getElementById('loading'); if (!t.hidden && !t.textContent.includes('3D')) t.textContent = '모임방을 열지 못했어요. 인터넷을 확인하고 새로고침해 주세요.'; });
