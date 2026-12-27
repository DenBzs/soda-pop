// 공통 CSS 칸 — 설정 › 확장 › 커스텀 CSS 조절 (실행은 common-css.js)
import { getSettings, COMMON_CSS_MAX } from './settings.js';
import { ask } from './ask.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let draft = null;   // 고치는 중인 묶음 { id('' = 새로), name, css } — 창이 다시 그려져도 쓰던 글이 남게

const editor = () => `<div class="bl-ccss-edit"><label>이름<input type="text" data-ccss-name maxlength="40" placeholder="예: 말풍선" value="${esc(draft.name)}"></label>
    <label>CSS<textarea data-ccss-text rows="10" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder=".mes { border-radius: 16px; }">${esc(draft.css)}</textarea></label>
    <div class="salty-btns"><button type="button" class="salty-btn bl-ccss-save" data-ccss="save">저장</button><button type="button" class="salty-btn" data-ccss="cancel">취소</button></div></div>`;

export function commonCssMarkup(s) {
    const { on, items } = s.commonCss;
    const toggle = (attr, checked, label) => `<label class="salty-switch"><input type="checkbox" ${attr} aria-label="${esc(label)}" ${checked ? 'checked' : ''}><span></span></label>`;
    const rows = items.map(item => draft?.id === item.id ? editor() : `<div class="bl-ccss-row${on ? '' : ' off'}"><div><b>${esc(item.name)}</b><small>${item.css.split('\n').length}줄</small></div>
        <button type="button" class="salty-btn" data-ccss="edit" data-id="${esc(item.id)}" aria-label="${esc(item.name)} 고치기">고치기</button><button type="button" class="salty-btn" data-ccss="delete" data-id="${esc(item.id)}" aria-label="${esc(item.name)} 지우기">지우기</button>${toggle(`data-ccss-on="${esc(item.id)}"`, item.on, `${item.name} 켜기`)}</div>`).join('');
    return `<section class="bl-ccss"><div class="salty-label" data-search-anchor="공통 CSS">공통 CSS</div>
        <p class="salty-note">여기에 넣은 CSS 는 실리태번 테마를 바꿔도 계속 적용돼요. 테마에 든 CSS 는 건드리지 않아요.</p>
        <div class="salty-group">${items.length ? `<div class="salty-row"><span>공통 CSS 사용${on ? '' : '<small>지금은 모두 꺼져 있어요</small>'}</span>${toggle('data-ccss-all', on, '공통 CSS 사용')}</div>` : ''}
        ${rows || (draft ? '' : '<p class="salty-note bl-ccss-empty">아직 넣은 CSS 가 없어요.</p>')}${draft && !draft.id ? editor() : ''}</div>
        ${draft ? '' : '<div class="salty-btns"><button type="button" class="salty-btn" data-ccss="new">+ 새로 만들기</button><button type="button" class="salty-btn" data-ccss="import">지금 테마 CSS 가져오기</button></div>'}
        <p class="salty-note">화면이 망가져서 이 창을 못 열면 채팅 입력칸에 <b>/공통css끄기</b> 를 보내세요. 모두 꺼지고, 저장한 CSS 는 남아요.</p></section>`;
}

/** 여는 괄호 · 닫는 괄호 수가 맞나 (주석 · 따옴표 안은 빼고) */
export const bracesMatch = css => { const plain = css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ''); return plain.split('{').length === plain.split('}').length; };   // blank-ok

export function bindCommonCss(root, update, refresh) {
    const box = root.querySelector('.bl-ccss');
    if (!box) return;
    const warn = text => globalThis.toastr?.warning(text, '공통 CSS');
    const open = next => {
        if (!draft && getSettings().commonCss.items.length >= COMMON_CSS_MAX && !next.id) return warn(`${COMMON_CSS_MAX}개까지 넣을 수 있어요.`);
        draft = next; refresh();
        root.querySelector('.bl-ccss-edit')?.scrollIntoView({ block: 'nearest' });
    };
    box.addEventListener('input', ({ target }) => {
        if (!draft) return;
        if (target.matches('[data-ccss-name]')) draft.name = target.value;
        if (target.matches('[data-ccss-text]')) draft.css = target.value;
    });
    box.addEventListener('change', ({ target }) => {
        if (target.matches('[data-ccss-all]')) update(st => { st.commonCss.on = target.checked; });
        else if (target.dataset.ccssOn) update(st => { const item = st.commonCss.items.find(x => x.id === target.dataset.ccssOn); if (item) item.on = target.checked; });
    });
    box.addEventListener('click', async ({ target }) => {
        const button = target.closest('[data-ccss]');
        if (!button) return;
        const item = getSettings().commonCss.items.find(x => x.id === button.dataset.id);
        switch (button.dataset.ccss) {
            case 'new': return open({ id: '', name: '', css: '' });
            case 'edit': {
                if (draft && !await ask('고치던 CSS 를 저장하지 않았어요. 버리고 이걸 열까요?', { ok: '버리고 열기', danger: true })) return;
                return item && open({ id: item.id, name: item.name, css: item.css });
            }
            case 'import': {
                const power = SillyTavern.getContext().powerUserSettings || {};
                if (!String(power.custom_css || '').trim()) return warn('지금 테마에는 CSS 가 없어요.');   // blank-ok
                return open({ id: '', name: String(power.theme || '테마').slice(0, 36) + ' CSS', css: power.custom_css });
            }
            case 'cancel': draft = null; return refresh();
            case 'save': {
                const { id, css } = draft, name = draft.name.trim();   // blank-ok
                if (!css.trim()) return warn('CSS 를 적어 주세요.');   // blank-ok
                draft = null;
                update(st => {
                    const found = st.commonCss.items.find(x => x.id === id);
                    if (found) Object.assign(found, { name: name || found.name, css });
                    else st.commonCss.items.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name || `CSS ${st.commonCss.items.length + 1}`, css, on: true });
                });
                if (bracesMatch(css)) globalThis.toastr?.success('저장했어요. 테마를 바꿔도 계속 적용돼요.', '공통 CSS');
                else warn('저장했지만 { 와 } 개수가 안 맞아요. 일부가 적용되지 않을 수 있어요.');
                return;
            }
            case 'delete':
                if (item && await ask(`「${item.name}」 CSS 를 지울까요?`, { ok: '지우기', danger: true })) {
                    if (draft?.id === item.id) draft = null;
                    update(st => { st.commonCss.items = st.commonCss.items.filter(x => x.id !== item.id); });
                }
        }
    });
}
