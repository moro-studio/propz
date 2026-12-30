/* 설정 창 여닫기 (두 마을과 모임방 공통). 안의 버튼이 하는 일은 game.js와 meeting.js가 맡는다. data-shut이 붙은 버튼을 누르면 창도 닫힌다
   바깥을 누르거나 Esc를 누르면 닫히고, 놀이가 시작되거나 마을을 나가면 저절로 닫힌다 */

/* 소리 크기 셋: bgm 배경음악, sfx 효과음, voice 음성채팅. 0~1로 이 브라우저에 남는다
   입장 화면의 소리 버튼으로 전체를 껐으면 막대가 모두 0으로 보이고, 하나를 올리면 그것만 다시 들린다. 셋 다 0이면 전체를 끈 것과 같다 */
window.Mix = (() => {
  const KEY = 'propz-mix', NAMES = ['bgm', 'sfx', 'voice'], now = { bgm: 1, sfx: 1, voice: 1 }; let o = null;
  try { const s = JSON.parse(localStorage.getItem(KEY)); for (const k of NAMES) if (Number.isFinite(s?.[k])) now[k] = Math.min(1, Math.max(0, s[k])); } catch { /* 저장소가 막힌 곳 */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* 저장소가 막힌 곳 */ } }, silent = () => NAMES.every(k => !now[k]);
  const heard = k => o?.on() || k === 'voice' && o?.mic() ? now[k] : 0;         // 내 마이크가 켜져 있으면 전체를 꺼도 친구 목소리는 들린다
  const bars = () => document.querySelectorAll('[data-mix]');
  function show() { for (const b of bars()) { const v = Math.round(heard(b.dataset.mix) * 100); b.value = v; b.style.setProperty('--v', v + '%'); b.nextElementSibling.textContent = v; } }
  function put(k, v) {
    if (!o) return; if (!o.on()) for (const n of NAMES) now[n] = heard(n);
    now[k] = v; keep(); if (!!o.on() === silent()) o.set(!silent()); o.changed(k); show();
  }
  for (const b of bars()) {
    b.addEventListener('input', () => put(b.dataset.mix, b.value / 100));
    b.addEventListener('change', () => { if (b.dataset.mix === 'sfx') o?.try(); });       // 효과음은 놓을 때 한 번 들려준다
    b.addEventListener('pointerup', () => setTimeout(() => b.blur())); b.addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) e.stopPropagation(); });
  }
  return { link(opt) { o = opt; }, show, gain: k => now[k] ** 2, wake() { if (silent()) { for (const k of NAMES) now[k] = 1; keep(); } } };       // 귀에는 제곱으로 줄여야 고르게 작아진다
})();

(() => {
  const $ = id => document.getElementById(id), open = $('set-open'), box = $('set'); if (!open || !box) return;
  const show = on => { if (box.hidden === !on) return; box.hidden = !on; open.setAttribute('aria-expanded', on); if (on) { window.Mix.show(); box.scrollTop = 0; box.focus({ preventScroll: true }); } else if (box.contains(document.activeElement)) document.activeElement.blur(); };
  open.addEventListener('click', () => { open.blur(); show(box.hidden); });
  document.addEventListener('pointerdown', e => { if (!box.hidden && !e.target.closest?.('#set, #set-open')) show(false); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopPropagation(); show(false); } }, true);
  box.addEventListener('click', e => { if (e.target.closest('#move, [data-shut]')) show(false); });
  for (const t of ['pointerdown', 'wheel', 'touchmove']) box.addEventListener(t, e => e.stopPropagation(), { passive: true });
  const shut = new MutationObserver(() => show(false)); if ($('actions')) shut.observe($('actions'), { attributes: true, attributeFilter: ['hidden'] }); shut.observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
})();
