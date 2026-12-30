/* 옷장. 두 마을과 모임방이 같이 쓴다
   옷을 뽑지 않고 골라 입는다. 옷은 모두 있고 누구나 입을 수 있다. 여기서는 목록과 화면만 맡고, 실제로 입히는 일은 부르는 쪽(game.js, meeting.js)이 한다
   옷을 새로 만들면: LIST에 한 줄 더하고 closet/이름.webp (160 x 160, 바탕 투명)를 넣는다. 그림이 없으면 이름만 보인다
   새 테마를 만들면: THEMES에 한 줄 더하고, 그 테마 옷은 LIST의 '있는 곳'에 같은 글자를 쓴다
   LIST에 없는 옷: 거지 옷(파산했을 때만), 체리(둘이 짝이 돼야 해서) */
window.Closet = (() => {
  'use strict';
  const HOME = new URL('closet/', document.currentScript.src).href, KEEP = 'propz-closet';
  // [부위, 있는 곳(n 새해 마을만, c 크리스마스 마을만, 비었으면 둘 다), '이름표:이름|…']
  const LIST = [
    ['all', '', 'snowman:눈사람 옷|skeleton:해골 옷|sheep:양 옷'],
    ['all', 'n', 'tiger:호랑이 옷|magpie:까치 옷|bear:곰 옷|rabbit:왕토끼 인형 옷|jar:김장독 옷|duvet:두꺼운 솜이불|crawl:기는 애기|toddle:걸음마 애기|eunuch:내시 옷|lady:당의와 가체'],
    ['all', 'c', 'fairy:꽃잎 요정 옷|tree:트리 옷|ginger:진저쿠키 옷|alien:외계인|ghost:유령'],
    ['head', '', 'bungeo:붕어빵 탈|apple:한입 먹은 사과|mug:코코아 컵|cat:머리 위 고양이|bin:쓰레기통 모자|fedora:중절모|perm:뽀글 파마|toilet:변기|bald:가운데만 빈 머리|ribbon:왕리본|nest:새 둥지|plant:화분|rice:고봉밥|egg:계란후라이|pom1:파란 지그재그 방울모자|pom2:노란 눈송이 방울모자|pom3:분홍 줄무늬 방울모자|pom4:주황 단풍 방울모자|pom5:빨간 땡땡이 방울모자|pom6:초록 체크 방울모자|pom7:노을 줄무늬 방울모자|pom8:민트 땡땡이 방울모자|pom9:청록 지그재그 방울모자|pom10:분홍 뜨개 방울모자|pom11:하늘 줄무늬 방울모자|pom12:회색 줄무늬 방울모자|pom13:초록 땡땡이 방울모자|pom14:파란 체크 방울모자|pom15:바다 줄무늬 방울모자|pom16:보라 땡땡이 방울모자'],
    ['head', 'n', 'gat:갓|tteokguk:떡국 한 그릇|okchun:저승캔디|gimbap:김밥 한 조각|cabbage:생배추 탈|sirutteok:시루떡|yakgwaTop:약과 하나|persimmon:단감|persimmonMask:단감 탈|chestnutMask:알밤 탈|acornMask:도토리 탈|jjinppang:찐빵 탈|earmuffs:분홍 귀마개|galbi:갈비찜|fish:생선구이|tangerines:귤 바구니|books:책더미|samgyetang:삼계탕'],
    ['head', 'c', 'carrot:당근 코|rudolph:루돌프 뿔과 빨간 코|wreath:크리스마스 리스|santahat:산타 모자|berrycake:딸기 생크림 케이크|berrychoco:딸기 초코 케이크|candlecake:촛불 생크림 케이크|candlechoco:촛불 초코 케이크|udon:컵우동'],
    ['body', '', 'longBlack:롱패딩|pajamaPink:분홍 체크 파자마|pajamaYellow:노란 체크 파자마|vest:할매 조끼|dress:공주 옷|popcorn:팝콘통|blanket:체크무늬 담요'],
    // 뺀 옷: tomato:토마토 탈(머리), suit:양복(옷). 다시 쓰려면 위 두 부위에 더하고, 두 마을 game.js의 off: 'out'을 지우고, meeting.js의 WEAR 주석을 푼다
    ['body', 'n', 'hanbokM:파란 누빔 한복|hanbokF:하얀 누빔 한복|yakgwa:약과 몸통|shortPad:크림색 숏패딩|shortBlue:파란 숏패딩|shortOrange:주황 숏패딩|tracksuit:파란 츄리닝|cleaner:앞치마와 고무장갑'],
    ['body', 'c', 'box:선물상자 몸통|lights:칭칭 감긴 전구|santa:산타 옷|elf:초록 요정 옷|socks:왕양말|angel:천사 옷'],
    ['eyes', '', 'swirl:뱅글뱅글 안경|glasses:3D 안경|shades:외계인 안경'],
    ['hold', '', 'swatter:파리채|scratcher:효자손|pillowRed:빨간 체크 베개|pillowYellow:노란 체크 베개|noodle:컵라면|files:서류박스'],
    ['hold', 'c', 'cane:지팡이 사탕|basket:피크닉 바구니'],
  ].flatMap(([part, at, l]) => l.split('|').map(s => { const [k, name] = s.split(':'); return { k, name, part, at }; })), NAME = Object.fromEntries(LIST.map(o => [o.k, o.name]));
  const TABS = [['', '전체'], ['head', '머리'], ['body', '옷'], ['all', '온몸'], ['eyes', '안경'], ['hold', '손']];
  // 테마 → 종류 순서로 좁혀 본다. '-'는 테마가 없는 옷
  const THEMES = [['', '모든 테마'], ['c', '크리스마스'], ['n', '새해'], ['-', '기본']], inTheme = (c, t) => !t || (c.at || '-') === t;
  const ICON = {
    open: '<path d="M8.500 4 3 7l2 4.500 2.500-1V20h9v-9.500l2.500 1L21 7l-5.500-3a3.500 3.500 0 0 1-7 0Z"/>',
    shot: '<path d="M4.500 8H8l1.500-2.500h5L16 8h3.500A1.500 1.500 0 0 1 21 9.500v8a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500v-8A1.500 1.500 0 0 1 4.500 8Z"/><circle cx="12" cy="13.200" r="3.200"/>',
    reset: '<path d="M19.500 12a7.500 7.500 0 1 1-2.200-5.300L20 9.300M20 4v5.300h-5.300"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, label, icon) => { const b = el('button', cls); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICON[icon]}</svg>`; return b; };
  /* o: items() 지금 입은 옷, can(k) 여기서 입을 수 있는지, bumps(k, o) 같이 못 입는지, wear(list) 이대로 갈아입히기,
        toggled(열렸는지). 내 모습 캡처는 마을에만 있다: photo() 내 캐릭터를 찍은 캔버스, shotAt(버튼) 버튼 놓을 곳, flash() 번쩍, say(글) */
  let o = null, box, grid, wornEl, noteEl, opener, themeB, menu, tabs, countEl, theme = '', tab = '', shown = '', noteT = 0, timer = 0;
  const tiles = new Map();

  function setup(opts, slot) {
    o = opts; opener = button(opts.cls ?? 'icon-button', '옷장', 'open'); opener.id = 'closet-open'; opener.setAttribute('aria-expanded', 'false'); opener.setAttribute('aria-controls', 'closet'); opener.addEventListener('click', () => { opener.blur(); toggle(); }); slot(opener);
    if (o.photo) { const b = button('icon-button', '내 모습 캡처', 'shot'); b.id = 'closet-shot'; b.addEventListener('click', () => { b.blur(); capture(b); }); o.shotAt(b); }
  }
  function build() {
    box = el('section', 'closet'); box.id = 'closet'; box.hidden = true; box.setAttribute('aria-label', '옷장'); box.tabIndex = -1;
    const head = el('header', 'closet__head'), title = el('h2', 'closet__title', '옷장'), worn = el('div', 'closet__worn'); tabs = el('div', 'closet__tabs'); countEl = el('span', 'closet__count');
    const reset = button('closet__icon closet__reset', '처음 모습으로', 'reset'), x = button('closet__icon', '옷장 닫기', 'close');
    reset.addEventListener('click', () => { if (current().length) wear([]); }); x.addEventListener('click', () => toggle(false));
    themeB = el('button', 'closet__theme'); themeB.type = 'button'; themeB.setAttribute('aria-expanded', 'false'); themeB.setAttribute('aria-controls', 'closet-themes'); themeB.append(el('span'), el('i')); themeB.addEventListener('click', () => openMenu(menu.hidden));
    menu = el('div', 'closet__menu'); menu.id = 'closet-themes'; menu.hidden = true; menu.setAttribute('role', 'group'); menu.setAttribute('aria-label', '테마 고르기');
    for (const [t, name] of THEMES) { const b = el('button', 'closet__pick'); b.type = 'button'; b.dataset.theme = t; b.append(el('span', '', name), el('small', '', `${LIST.filter(c => inTheme(c, t)).length}벌`)); b.addEventListener('click', () => { theme = t; tab = ''; show(); openMenu(false); themeB.focus({ preventScroll: true }); }); menu.append(b); }
    head.append(title, countEl, themeB, reset, x, menu); wornEl = el('p', 'closet__now'); worn.append(wornEl); noteEl = el('p', 'closet__note'); noteEl.setAttribute('role', 'status'); noteEl.hidden = true;
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', '옷 종류');
    for (const [part, name] of TABS) { const b = el('button', 'closet__tab', name); b.type = 'button'; b.dataset.part = part; b.addEventListener('click', () => { tab = part; show(); }); tabs.append(b); }
    // 유료 옷이 생기면 여기를 '내 옷'으로 바꾸고 누를 수 있게 한다
    const soon = el('button', 'closet__tab closet__tab--soon', '준비 중'); soon.type = 'button'; soon.disabled = true; tabs.append(soon);
    grid = el('div', 'closet__grid');
    // 여기서 못 입는 옷은 뒤로 보낸다
    for (const c of [...LIST].sort((a, b) => o.can(b.k) - o.can(a.k))) {
      const b = el('button', 'closet__item'), im = el('img', 'closet__img'), tag = el('span', 'closet__tag'), here = o.can(c.k); b.type = 'button'; im.src = HOME + c.k + '.webp'; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.width = im.height = 72; im.addEventListener('error', () => { im.style.visibility = 'hidden'; });
      if (!here) { b.classList.add('is-away'); tag.textContent = c.at === 'c' ? '크리스마스 옷' : '새해 옷'; } b.append(im, el('span', 'closet__name', c.name), tag); b.addEventListener('click', () => pick(c, here)); tiles.set(c.k, b); grid.append(b);
    }
    box.append(head, worn, noteEl, tabs, grid); document.body.append(box);
    box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); if (!menu.hidden) { openMenu(false); themeB.focus(); return; } toggle(false); opener.focus(); } });
    box.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !themeB.contains(e.target)) openMenu(false); }); show();
    for (const t of ['pointerdown', 'wheel', 'touchmove']) box.addEventListener(t, e => e.stopPropagation(), { passive: true });
  }
  function openMenu(on) { menu.hidden = !on; themeB.setAttribute('aria-expanded', on); if (on) menu.querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); }
  // 고른 테마와 종류에 맞는 옷만 보인다. 그 테마에 없는 종류는 못 누르게 흐려진다
  function show() {
    const inside = LIST.filter(c => inTheme(c, theme)), name = THEMES.find(([t]) => t === theme)[1]; for (const c of LIST) tiles.get(c.k).hidden = !inTheme(c, theme) || !!tab && c.part !== tab;
    themeB.firstChild.textContent = name; countEl.textContent = `${inside.length}벌`; grid.scrollTop = 0;
    for (const b of menu.children) b.setAttribute('aria-pressed', b.dataset.theme === theme);
    for (const b of tabs.querySelectorAll('[data-part]')) { const p = b.dataset.part; b.setAttribute('aria-pressed', p === tab); b.disabled = !!p && !inside.some(c => c.part === p); }
  }
  // 손님은 방장이 입혀줄 때까지 잠깐 걸린다. 그 사이에 또 눌러도 앞에 고른 것이 빠지지 않게, 부탁한 옷(ask)을 입은 것으로 친다. 2.5초 안에 안 입혀지면 없던 일로 한다
  let ask = null, askT = 0; const same = (a, b) => a.length === b.length && a.every(k => b.includes(k));
  const current = () => { const on = o.items(); if (ask && (performance.now() > askT || same(ask, on))) ask = null; return ask ?? on; };
  const wear = list => { ask = list; askT = performance.now() + 2500; o.wear(list); draw(); };
  function note(s) { noteEl.textContent = s; noteEl.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { noteEl.hidden = true; }, 3500); }
  function pick(c, here) {
    if (!here) { note(c.at === 'c' ? '크리스마스 마을과 모임방에서 입을 수 있어요' : '새해 마을과 모임방에서 입을 수 있어요'); return; }
    const now = current(); noteEl.hidden = true; wear(now.includes(c.k) ? now.filter(k => k !== c.k) : [...now.filter(k => !o.bumps(c.k, k)), c.k]);
  }
  // 입은 옷은 방장이 정해서 조금 뒤에 바뀔 수도 있고, 뽑기로 바뀔 수도 있다. 열려 있는 동안 지켜본다
  function draw() {
    const now = current(), key = now.join(); if (key === shown) return; shown = key;
    for (const [k, b] of tiles) { const on = now.includes(k); b.setAttribute('aria-pressed', on); if (!b.classList.contains('is-away')) b.lastChild.textContent = on ? '입는 중' : ''; }
    const names = now.map(k => NAME[k]).filter(Boolean); wornEl.replaceChildren(el('b', '', '입은 옷')); if (!names.length) wornEl.append(' ', el('span', '', '없음')); names.forEach((n, i) => wornEl.append(i ? ', ' : ' ', el('span', '', n)));
  }
  function toggle(on = !box || box.hidden) {
    if (!o || on === !!box && on === !box?.hidden) return; if (!on && !box) return; if (!box) build(); box.hidden = !on; opener.setAttribute('aria-expanded', on); document.body.classList.toggle('is-closet', on); clearInterval(timer);
    ask = null; openMenu(false); if (on) { shown = ' '; draw(); timer = setInterval(draw, 150); box.focus({ preventScroll: true }); } else if (box.contains(document.activeElement)) document.activeElement.blur(); o.toggled(on);
  }
  // 내 캐릭터를 마을과 함께 크게 찍어서 흰 테두리와 이름을 넣은 한 장으로 저장한다
  async function capture(b) {
    if (b.disabled) return; b.disabled = true; o.flash(); await new Promise(ok => setTimeout(ok, 60));       // 번쩍임이 먼저 보이게
    try {
      const shot = o.photo(), c = el('canvas'), g = c.getContext('2d'), d = new Date(), day = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')], font = getComputedStyle(document.body).fontFamily;
      c.width = 1080; c.height = 1200; g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 1080, 1200); const s = g.createLinearGradient(0, 40, 0, 1040); s.addColorStop(0, '#B9C3EC'); s.addColorStop(1, '#E9E2F0'); g.fillStyle = s; g.fillRect(40, 40, 1000, 1000); g.imageSmoothingQuality = 'high'; g.drawImage(shot, 40, 40, 1000, 1000);
      g.fillStyle = '#2B2F5A'; g.textBaseline = 'middle'; g.font = `700 46px ${font}`; g.fillText('프롭즈', 48, 1120); g.font = `400 36px ${font}`; g.textAlign = 'right'; g.fillText(day.join('.'), 1032, 1120);
      const blob = await new Promise(ok => c.toBlob(ok, 'image/png')); if (!blob) throw 0; const name = `프롭즈 내 모습 ${day.join('-')}.png`;
      const a = el('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
      o.say('사진을 저장했어요');
    } catch { o.say('저장하지 못했어요. 다시 눌러주세요'); }
    b.disabled = false;
  }
  // 마지막에 입은 옷. 이 브라우저에만 남고, 다음에 들어오면 그대로 입고 있다
  let kept = null;
  function keep(items) { const s = JSON.stringify(items.filter(k => k in NAME)); if (s === kept) return; kept = s; try { localStorage.setItem(KEEP, s); } catch { /* 저장소가 막힌 곳 */ } }
  function last() { try { const l = JSON.parse(localStorage.getItem(KEEP)); return Array.isArray(l) ? l.filter(k => k in NAME).slice(0, 8) : null; } catch { return null; } }
  return { setup, close: () => toggle(false), get isOpen() { return !!box && !box.hidden; }, keep, last, sheet: matchMedia('(max-width: 767px) and (min-height: 501px)') };
})();
