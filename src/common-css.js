// 공통 CSS — 실리태번 테마를 바꿔도 그대로 남는 내 CSS(설정 commonCss). 켜 둔 것이 있을 때만 features.js 가 받아요.
//   테마에 든 커스텀 CSS(power_user.custom_css · #custom-style)는 읽지도 고치지도 않아요.
//   한 묶음 = <style> 하나 — 한 묶음의 괄호가 안 닫혀도 다른 묶음은 멀쩡하고 @import 도 묶음마다 써요. <html> 맨 뒤에 붙여 같은 세기면 테마 CSS 를 이겨요
import { getSettings } from './settings.js';
export const OFF_COMMAND = '공통css끄기';
const MARK = 'data-soda-common-css';

export function syncCommonCss(config) {
    registerOffCommand();
    const wanted = config?.on === false ? [] : (config?.items || []).filter(item => item.on !== false && item.css.trim());
    const old = new Map([...document.querySelectorAll(`style[${MARK}]`)].map(el => [el.getAttribute(MARK), el]));
    // 차례 · 글이 그대로면 손대지 않아요(문서 전체 다시 계산 막기)
    const same = old.size === wanted.length && [...old].every(([id, el], i) => id === wanted[i].id && el.textContent === wanted[i].css);
    if (same) return;
    for (const el of old.values()) el.remove();
    for (const item of wanted) {
        const el = document.createElement('style');
        el.setAttribute(MARK, item.id);
        el.textContent = item.css;
        document.documentElement.append(el);
    }
}

/** 비상용: 화면이 망가져 설정 창을 못 열 때 채팅 입력칸에 /공통css끄기 */
function registerOffCommand() {
    const { SlashCommandParser, SlashCommand } = SillyTavern.getContext();
    if (!SlashCommandParser?.addCommandObject || !SlashCommand?.fromProps || SlashCommandParser.commands?.[OFF_COMMAND]) return;
    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: OFF_COMMAND,
        aliases: ['commoncssoff'],
        helpString: '소다팝의 공통 CSS 를 모두 꺼요. 저장한 CSS 는 지우지 않아요.',
        callback: async () => {
            const config = getSettings().commonCss;
            config.on = false;
            syncCommonCss(config);
            SillyTavern.getContext().saveSettingsDebounced();
            globalThis.toastr?.success('공통 CSS 를 모두 껐어요. 설정 → 확장 → 커스텀 CSS 조절에서 다시 켤 수 있어요.', '소다팝');
            import('./panel.js').then(m => m.refreshPanels()).catch(() => {});
            return '';
        },
    }));
}
