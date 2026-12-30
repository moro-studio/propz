/* 화면 설명 (두 마을과 모임방 공통): 위쪽 ? 단추를 누르면 지금 화면의 버튼마다 설명이 뜬다. 아무 데나 누르면 닫힌다
   설명은 그림이 아니라 버튼의 실제 자리에 붙는다. 버튼을 옮겨도 따라가고, 안 보이는 버튼은 설명도 안 뜬다
   폰처럼 좁은 화면에서는 선이 엉켜서, 버튼에 번호를 붙이고 가운데에 목록으로 보여준다
   설명을 고치거나 더하려면 아래 목록만 고친다: [버튼, 글, 먼저 둘 쪽(b 아래, t 위, l 왼쪽, r 오른쪽)]. 버튼을 쉼표로 이으면 하나로 묶는다. 마을의 글을 바꾸면 lang.js도 고친다 */
(() => {
  const LIST = document.documentElement.dataset.village ? [
    ['#exit', '나가기', 'b'], ['#closet-shot', '사진을 찍어요', 'l'], ['#set-open', '테마와 소리를 바꿔요', 'b'], ['#closet-open', '옷장', 'rb'],
    ['.topbar', '채널 이름과 지금 인원', 'b'], ['#meet', '모임방으로 이동해요', 'rb'],
    ['#again', '함께 게임을 하며 놀아요', 'l'], ['#swap', '선물을 뽑아 옷을 입어요', 'l'],
    ['#mic', '음성채팅을 할 수 있어요', 't'], ['#talk', '채팅을 써요', 't'], ['#toss, #bow', '눌러서 동작을 확인하세요!', 'rtl'],
  ] : [
    ['#rest', '타이틀 화면으로 나가기', 'b'], ['#capture', '보드판을 캡처해요', 'l'], ['#set-open', '초대 링크, 소리, 조작 방법', 'b'], ['#closet-open', '옷장', 'rb'],
    ['.pages', '보드 제목, 지금 페이지, 새 페이지', 'b'], ['#outside', '마을로 나가서 놀아요', 'rb'],
    ['seat', '누르면 앉을 수 있어요', 'br'], ['.dock__tools', '글, 그림, 이미지를 올려요', 'r'], ['.play__open', '함께 게임을 하며 놀아요', 'tl'], ['#mic', '음성채팅을 할 수 있어요', 't'], ['board', '함께 쓰고 그리는 보드판이에요', ''],
  ];
  const open = document.getElementById('guide-open'); if (!open) return;
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }, svg = (tag, o) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in o) e.setAttribute(k, o[k]); return e; };
  let box = null, shape = '';
  const hit = (a, b, p = 0) => a.x < b.x + b.w + p && b.x < a.x + a.w + p && a.y < b.y + b.h + p && b.y < a.y + a.h + p;
  // 버튼의 자리. 묶음은 모두를 감싼 네모, seat와 board는 meeting.js가 알려준다
  function spot(key) {
    if (window.GuideSpots?.[key]) return window.GuideSpots[key](); let r = null;
    for (const e of document.querySelectorAll(key)) { const b = e.getBoundingClientRect(), s = getComputedStyle(e); if (!b.width || s.visibility === 'hidden' || s.display === 'none') continue; r = r ? { x: Math.min(r.x, b.x), y: Math.min(r.y, b.y), r: Math.max(r.r, b.right), b: Math.max(r.b, b.bottom) } : { x: b.x, y: b.y, r: b.right, b: b.bottom }; }
    return r && { x: r.x, y: r.y, w: r.r - r.x, h: r.b - r.y };
  }
  const edge = (b, x, y) => [Math.min(b.x + b.w, Math.max(b.x, x)), Math.min(b.y + b.h, Math.max(b.y, y))];
  const line = (q, l) => { const t = { x: q.x - 3, y: q.y - 3, w: q.w + 6, h: q.h + 6 }; const a = edge(t, l.x + l.w / 2, l.y + l.h / 2), b = edge(l, ...a); return [edge(t, ...b), b]; };
  const cuts = ([a, b], r) => { for (let i = 1; i < 12; i++) { const x = a[0] + (b[0] - a[0]) * i / 12, y = a[1] + (b[1] - a[1]) * i / 12; if (x > r.x - 3 && x < r.x + r.w + 3 && y > r.y - 3 && y < r.y + r.h + 3) return true; } return false; };
  /* 자리 잡기: 먼저 둘 쪽부터 가까운 순서로 훑어서, 화면 안이고 다른 버튼과 설명을 안 가리며 선이 덜 엇갈리는 자리를 고른다 */
  function lay() {
    const W = innerWidth, H = innerHeight, done = [], lines = [], items = LIST.map(([key, text, side]) => ({ key, text, side, t: spot(key) })).filter(o => o.t); box.replaceChildren();
    const art = svg('svg', { class: 'guide__art', width: W, height: H, 'aria-hidden': 'true' }), mask = svg('mask', { id: 'guide-hole' }); mask.append(svg('rect', { width: W, height: H, fill: '#fff' })); art.append(mask, svg('rect', { width: W, height: H, class: 'guide__dim', mask: 'url(#guide-hole)' })); box.append(art);
    const solid = items.filter(o => o.key !== 'board'), hole = o => { const p = 3, r = { x: o.t.x - p, y: o.t.y - p, width: o.t.w + p * 2, height: o.t.h + p * 2, rx: Math.min(28, (Math.min(o.t.w, o.t.h) + p * 2) / 2) }; if (o.key === '.play__open') { const d = `M${o.t.x + o.t.w} ${o.t.y - p}A${o.t.w + p} ${o.t.h + p} 0 0 0 ${o.t.x - p} ${o.t.y + o.t.h}V${o.t.y + o.t.h + 9}H${o.t.x + o.t.w + 9}Z`; mask.append(svg('path', { d, fill: '#000' })); art.append(svg('path', { d, class: 'guide__ring' })); return; } mask.append(svg('rect', { ...r, fill: '#000' })); art.append(svg('rect', { ...r, class: 'guide__ring' })); };
    solid.forEach(hole);
    if (W < 768 || H <= 500) {
      const card = make('div', 'guide__card'), list = make('ol', 'guide__list'), order = [...solid].sort((a, b) => Math.round(a.t.y / 40) - Math.round(b.t.y / 40) || a.t.x - b.t.x);
      order.forEach((o, i) => { const n = make('b', 'guide__no', i + 1), row = make('li'); n.style.left = Math.max(2, o.t.x - 8) + 'px'; n.style.top = Math.max(2, o.t.y - 8) + 'px'; box.append(n); row.append(make('b', '', i + 1), make('span', '', o.text)); list.append(row); });
      const all = items.find(o => o.key === 'board'); if (all) { const row = make('li', 'guide__all'); row.append(make('span', '', all.text)); list.append(row); }
      card.append(list, make('p', 'guide__close', '아무 데나 누르면 닫혀요')); box.append(card); return;
    }
    // 마을(PC): 왼쪽 가운데에 단축키. index.html의 #keys를 가져온다. 놀이에서만 쓰는 키(data-play)는 아래에 따로 묶고, 화면이 낮으면 그것부터 뺀다
    const all = document.getElementById('keys');
    if (document.documentElement.dataset.village && all && !document.body.classList.contains('is-touch')) {
      const card = make('div', 'guide__keys'), caps = make('div', 'guide__caps'), list = make('dl'), games = make('dl', 'guide__games'); for (const k of 'WASD') caps.append(make('kbd', '', k)); caps.append(make('span', '', '움직여요'));
      for (const row of all.children) if (!row.hidden && row !== all.firstElementChild) ('play' in row.dataset ? games : list).append(row.cloneNode(true)); card.append(caps, list); if (games.children.length) card.append(games); box.append(card);
      const top = 204, room = H - top - 96; if (card.offsetHeight > room) games.remove(); if (card.offsetHeight > room) list.remove(); const h = card.offsetHeight, y = Math.max(top, (H - h) / 2);
      if (h > room) card.remove(); else { card.style.top = y + 'px'; done.push({ x: card.offsetLeft, y, w: card.offsetWidth, h }); }
    }
    for (const o of items) {
      const e = make('p', 'guide__say', o.text); box.append(e); const w = Math.ceil(e.offsetWidth), h = Math.ceil(e.offsetHeight), t = o.t, cx = t.x + t.w / 2, cy = t.y + t.h / 2; let best = null;
      const test = (x, y, cost) => {
        const l = { x: Math.min(W - w - 8, Math.max(8, x)), y, w, h }; cost += Math.abs(l.x - x) * 0.3; if (y < 8 || y + h > H - 8 || best && cost >= best.cost) return;
        if (done.some(d => hit(l, d, 8)) || solid.some(s => hit(l, s.t, s === o ? 8 : 9))) return; const n = o.key === 'board' ? null : line(t, l);
        if (n) { cost += 120 * done.filter(d => cuts(n, d)).length + 120 * solid.filter(s => s !== o && cuts(n, s.t)).length; } cost += 120 * lines.filter(m => cuts(m, l)).length; if (!best || cost < best.cost) best = { ...l, cost, n };
      };
      if (o.key === 'board') for (let i = 0; i < 16; i++) for (const s of [1, -1]) test(cx - w / 2, cy - h / 2 + s * i * 18, i * 18);
      else for (const [d, late] of [...o.side, ...'btlr'].map((d, i) => [d, i * 26])) for (let g = 16; g < 260; g += 12) for (const s of [0, -0.5, 0.5]) {
        if (d === 'b' || d === 't') test(cx - w / 2 + s * (w - 24), d === 'b' ? t.y + t.h + g : t.y - g - h, late + g + Math.abs(s) * 16);
        else { test(d === 'r' ? t.x + t.w + g : t.x - g - w, cy - h / 2 + s * (h + 30), late + g + Math.abs(s) * 16); }
      }
      if (!best) { e.remove(); continue; } e.style.left = best.x + 'px'; e.style.top = best.y + 'px'; done.push(best);
      if (best.n) { lines.push(best.n); const [a, b] = best.n; art.append(svg('path', { class: 'guide__line', d: `M${a[0]} ${a[1]}L${b[0]} ${b[1]}` })); }
    }
    const tip = make('p', 'guide__tip', '아무 데나 누르면 닫혀요'); box.append(tip); const w = tip.offsetWidth, h = tip.offsetHeight; let y = H * 0.5; const free = v => !done.concat(solid.map(s => s.t)).some(d => hit({ x: (W - w) / 2, y: v, w, h }, d, 10)) && !lines.some(m => cuts(m, { x: (W - w) / 2, y: v, w, h }));
    for (let i = 0; i < 40; i++) { const v = H * 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 14; if (v > 8 && v < H - h - 8 && free(v)) { y = v; break; } } tip.style.left = (W - w) / 2 + 'px'; tip.style.top = y + 'px';
  }
  function show(on) {
    if (on === !!box) return; open.setAttribute('aria-expanded', on);
    if (!on) { box.remove(); box = null; open.focus({ preventScroll: true }); open.blur(); return; }
    box = make('div', 'guide'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '화면 설명'); box.tabIndex = -1; box.addEventListener('click', e => { e.stopPropagation(); show(false); });
    for (const t of ['pointerdown', 'pointerup', 'wheel', 'touchmove']) box.addEventListener(t, e => e.stopPropagation(), { passive: true }); document.body.append(box); lay(); box.focus({ preventScroll: true }); document.fonts?.ready.then(() => { if (box) lay(); });
  }
  open.addEventListener('click', () => show(!box)); addEventListener('resize', () => { if (box) lay(); });
  addEventListener('keydown', e => { if (!box) return; if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(false); } e.stopPropagation(); }, true);
  const play = document.getElementById('actions'); if (play) new MutationObserver(() => { if (play.hidden) show(false); }).observe(play, { attributes: true, attributeFilter: ['hidden'] });       // 놀이가 시작되면 닫는다
})();
