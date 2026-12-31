/* 카카오톡 같은 앱 안에서 링크를 열었을 때의 안내 (두 마을과 모임방 공통)
   앱 안 브라우저는 사진 저장(내려받기)을 막는 곳이 많다. 입장 화면에 크롬·사파리로 여는 버튼을 보여주고, 사진 저장 버튼은 공유 창으로 대신한다
   크롬이나 사파리에서 열면 아무것도 하지 않는다 (window.InApp이 없다) */
(() => {
  'use strict';
  const UA = navigator.userAgent, android = /Android/i.test(UA);
  const app = [['카카오톡', /KAKAOTALK/i], ['네이버 앱', /NAVER\(inapp/i], ['인스타그램', /Instagram/i], ['페이스북', /FBAN|FBAV/i], ['라인', /\bLine\//i]].find(([, r]) => r.test(UA))?.[0]; if (!app) return;
  // 밖에서 여는 주소. 아이폰의 다른 앱들은 버튼으로 열 방법이 없어 글로만 안내한다
  const out = () => app === '카카오톡' ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href)
    : android ? `intent://${location.href.replace(/^https?:\/\//, '').replace(/#.*$/, '')}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end` : '';
  const browser = android ? '크롬으로' : '사파리로';

  window.InApp = {
    app,
    // 사진을 저장하고, 화면에 보여줄 말을 돌려준다. 빈 글이면 스스로 취소한 것. ok는 저장이나 공유를 마쳤는지
    async save(blob, name) {
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) try { await navigator.share({ files: [file] }); return { ok: true, say: '사진을 내보냈어요' }; } catch (e) { if (e.name === 'AbortError') return { ok: false, say: '' }; }
      return { ok: false, say: '이 앱에서는 사진 저장이 안 돼요. 지금 화면을 캡처해주세요' };
    },
  };

  const css = document.createElement('style');
  css.textContent = `.inapp { display: grid; gap: var(--space-3); margin: 0 0 var(--space-4); padding: var(--space-4); border-radius: var(--radius-lg); background: #FFFFFF; color: #2B2F5A; font: 700 15px/22px var(--font-family); text-align: left; }
  .inapp p { margin: 0; } .inapp .button { width: 100%; }`;
  document.head.append(css);
  addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('entry-form'); if (!form) return;
    const box = document.createElement('div'), p = document.createElement('p'), href = out(); box.className = 'inapp'; box.setAttribute('role', 'note'); box.append(p);
    p.textContent = href ? '지금 앱에서는 사진 저장이 안 될 수 있어요' : `지금 앱에서는 사진 저장이 안 될 수 있어요. 메뉴에서 ${browser} 열어주세요`;
    if (href) { const b = document.createElement('button'); b.type = 'button'; b.className = 'button button--primary'; b.textContent = `${browser} 열기`; b.addEventListener('click', () => { location.href = out(); }); box.append(b); }
    form.before(box);
  });
})();
