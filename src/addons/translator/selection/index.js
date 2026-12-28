import { registerSelectionTool, refreshSelectionBar } from '../../../selection-bar.js';
import { IDS } from './core.js';
import { context, enabled, configure, deleteEnabled } from './state.js';
import { syncSelectionDelete } from './delete.js';   // 6.4.4 고른 글 지우기
import { selectionSnapshot } from './translation.js';
// 7.7.4 고른 글 창(ui.js · 비교 · 용어 기억)은 글을 처음 고를 때 받는다 — 시작할 때는 아무도 부르지 않아 받기만 했다.
//   받기 전에는 고른 글도 열린 창도 없으니 비우기 · 닫기는 할 일이 없다
let ui = null, uiLoading = null;
const loadUI = () => uiLoading ||= import('./ui.js').then(m => (ui = m), error => { uiLoading = null; throw error; });
const openTool = id => loadUI().then(m => m.openTool(id));
let listening = false, style = null;
// 고른 글 도구 줄(src/selection-bar.js — 「북마크」가 있는 알약)에 「다시 번역」 단추 하나. 번역문이 보이는 한 메시지 안 선택일 때만
const translated = ({ single, index }) => {
    const message = single ? context().chat[index] : null;
    return !!message?.extra?.display_text && !message.extra.original_translation_backup;
};
function chatChanged() { ui?.clearSelection(); ui?.closeTools(); }
export function syncSelectionRetranslate(options) {
    if (options) configure(options);
    const any = IDS.some(enabled);
    if ((any || deleteEnabled()) && !style) { style = document.createElement('link'); style.rel = 'stylesheet'; style.href = new URL('./style.css', import.meta.url).href; document.head.append(style); }
    if (any && !listening) {
        registerSelectionTool({
            id: 'retranslate', order: 11, label: '문단 수정', aria: '수정 지시로 고른 문단 다시 번역', icon: () => 'fa-pen-to-square',
            enabled: () => enabled('retranslate'), accepts: translated, capture: selectionSnapshot,
            run: async ({ captured }) => { (await loadUI()).setSelection(captured); await openTool('retranslate'); },
        });
        context().eventSource.on(context().eventTypes.CHAT_CHANGED, chatChanged); listening = true;
    } else if (!any && listening) {
        context().eventSource.removeListener(context().eventTypes.CHAT_CHANGED, chatChanged);
        ui?.closeTools(); listening = false;
    }
    if (listening || ui) refreshSelectionBar();
    syncSelectionDelete();   // 6.4.4 고른 글 지우기 (같은 설정 묶음 · 따로 켜고 끈다)
}
export { openTool };
