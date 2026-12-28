const context = () => globalThis.SillyTavern.getContext();
const shelf = () => context().extensionSettings.sodaPopCollection ??= [];
function save(entry) {
    if (!entry.body.trim() && !entry.translation.trim()) {
        toastr.warning('원문이나 번역문을 입력해 주세요.');
        return false;
    }
    if (shelf().some(old => Object.keys(entry).every(k => (old[k] ?? '') === (entry[k] ?? '')))) {
        toastr.info('이미 보석함에 담았어요.');
        return false;
    }
    shelf().unshift(entry);
    context().saveSettingsDebounced();
    toastr.success('보석함에 담았어요.');
    return true;
}

function snapshot(record, message) {
    const extra = message.extra || {};
    const body = String(message.mes ?? '');
    const translated = extra.original_translation_backup || extra.display_text || '';
    return { source:record.key, chat:record.label, sender:message.name, date:message.send_date,
        body, translation:translated === body ? '' : String(translated), note:'' };
}

export function sodaCollect(record, fav, message) {
    if (!message) return toastr.warning('원문이 없어요.');
    save({...snapshot(record,message), id:fav.id, note:String(fav.note || '')});
}

function element(parent, tag, text, css='') {
    const node = document.createElement(tag);
    node.style.cssText = css;
    if (text) node.textContent = text;
    parent.append(node);
    return node;
}
function button(parent, text, click) {
    const b = element(parent,'button',text,'width:auto;margin:0;padding:7px 11px;white-space:nowrap;font-size:14px');
    b.type = 'button';
    b.className = 'menu_button';
    b.onclick = click;
}
const flex = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0';
function dialog(title) {
    const box = element(document.body,'dialog','','margin:auto;width:min(94vw,640px);max-height:86dvh;padding:16px;border:1px solid #8886;border-radius:16px;background:var(--SmartThemeBlurTintColor,#202331);backdrop-filter:blur(24px);color:var(--SmartThemeBodyColor,white);overflow:auto;overscroll-behavior:contain');
    box.className = 'soda-collection';
    box.onclose = () => box.remove();
    const bar = element(box,'header','',flex);
    element(bar,'strong','💎 '+title,'margin-right:auto');
    button(bar,'닫기',()=>box.close());
    return box;
}
function editor(entry, other='', after=()=>{}) {
    const box = dialog(other || entry.kind==='발췌' ? '선택한 부분 담기' : '직접 추가');
    if (other) {
        const details = element(box,'details');
        const field = entry.body ? 'translation' : 'body';
        const label = entry.body ? '번역문' : '원문';
        element(details,'summary',label+'에서 대응하는 구절 고르기','cursor:pointer');
        const area = element(details,'textarea','','width:100%;height:140px;user-select:text');
        area.className='text_pole';
        area.readOnly=true;
        area.value=other;
        area.setAttribute('aria-label',label+' 전체');
        button(details,'선택 구절 넣기',()=>{
            const part = area.value.slice(area.selectionStart,area.selectionEnd).trim();
            if (!part) return toastr.info('위에서 구절을 선택해 주세요.');
            fields[field].value=part;
            details.open=false;
        });
    }
    const fields={};
    for (const [key,label] of Object.entries({sender:'이름',body:'원문',translation:'번역문',note:'메모'})) {
        const wrap=element(box,'label',label,'display:block;margin-top:10px');
        const input=fields[key]=element(wrap,key==='sender'?'input':'textarea','','display:block;width:100%;font-size:16px;resize:vertical');
        input.className='text_pole';
        input.rows=key==='note'?2:4;
        input.placeholder=key==='body'||key==='translation'?'직접 입력하거나 붙여넣기':'선택 사항';
        input.value=entry[key] || '';
    }
    button(element(box,'div','',flex),'보석함에 담기',()=>{
        for (const key in fields) entry[key]=fields[key].value;
        if (save(entry)) {box.close(); after();}
    });
    box.showModal();
}

export function sodaExcerpt(record,index,text) {
    const message=record?.messages?.[index];
    if (!message || !text) return toastr.warning('글을 다시 선택해 주세요.');
    const entry=snapshot(record,message);
    const translated=!!entry.translation && (entry.translation.includes(text) && !entry.body.includes(text)
        || !entry.body.includes(text) && !message.extra?.original_translation_backup);
    const other=translated ? entry.body : entry.translation;
    editor({...entry,kind:'발췌',body:translated?'':text,translation:translated?text:''},other);
}

export function sodaOpenShelf() {
    const box=dialog('보석함');
    button(box.querySelector('header'),'＋ 직접 추가',()=>editor({kind:'직접 추가'},'',()=>{input.value='';draw();}));
    const input=element(box,'input','','width:100%');
    input.type='search';
    input.className='text_pole';
    input.placeholder='이름, 채팅, 원문, 번역문, 메모 검색';
    input.setAttribute('aria-label','보석함 검색');
    const list=element(box,'section');
    function draw() {
        list.replaceChildren();
        const q=input.value.trim().toLowerCase();
        for(const item of shelf()) {
            if (![item.sender,item.chat,item.body,item.translation,item.note].join(' ').toLowerCase().includes(q)) continue;
            const row=element(list,'details','','border-bottom:1px solid #8885;padding:14px 0;overflow-wrap:anywhere');
            const head=element(row,'summary','','cursor:pointer');
            element(head,'b',[item.kind||'전체',item.sender,item.chat,item.date].filter(Boolean).join(' · '));
            element(head,'small',(item.translation||item.body).slice(0,90),'display:block;opacity:.8');
            for (const [label,value] of [['원문',item.body],['번역문',item.translation],['메모',item.note]]) {
                if (!value) continue;
                element(row,'strong',label,'display:block;margin:14px 0 4px');
                element(row,'div',value,'white-space:pre-wrap;user-select:text;line-height:1.6');
            }
            button(element(row,'div','',flex),'보석함에서 삭제',()=>{
                const at=shelf().indexOf(item);
                if(at<0||!confirm('보석함에 저장한 사본을 삭제할까요?')) return;
                shelf().splice(at,1);
                context().saveSettingsDebounced();
                draw();
            });
        }
        if (!list.childElementCount) list.textContent=q?'검색 결과가 없어요.':'채팅에서 글을 선택하거나 북마크 카드의 담기를 눌러 주세요.';
    }
    input.oninput=draw;
    draw();
    box.showModal();
}
