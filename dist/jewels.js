const context = () => globalThis.SillyTavern.getContext();
const shelf = () => context().extensionSettings.sodaPopCollection ??= [];
function save(entry, oldEntry) {
    if (!entry.body.trim() && !entry.translation.trim()) {
        toastr.warning('원문이나 번역문을 입력해 주세요.');
        return false;
    }
    if (shelf().some(old => old !== oldEntry && Object.keys(entry).filter(k=>k!=='id').every(k => (old[k] ?? '') === (entry[k] ?? '')))) {
        toastr.info('이미 보석함에 담았어요.');
        return false;
    }
    if (oldEntry) Object.assign(oldEntry,entry);
    else shelf().unshift(entry);
    context().saveSettingsDebounced();
    toastr.success(oldEntry?'수정했어요.':'보석함에 담았어요.');
    return true;
}

function snapshot(record, message) {
    const extra = message.extra || {};
    const body = String(message.mes ?? '');
    const translated = extra.original_translation_backup || extra.display_text || '';
    return { ...origin(record), sender:message.name, date:message.send_date,
        body, translation:translated === body ? '' : String(translated), note:'' };
}

export function sodaCollect(record, fav, message) {
    if (!message) return toastr.warning('원문이 없어요.');
    return save({...snapshot(record,message),  note:String(fav.note || '')});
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
    element(bar,'strong',title,'margin-right:auto');
    button(bar,'닫기',()=>box.close());
    return box;
}
function editor(entry, other='', after=()=>{}, oldEntry=null, groups=null) {
    const box = dialog(oldEntry ? '보석 수정' : other || entry.kind==='발췌' ? '선택한 부분 담기' : '직접 추가');
    if(groups) locationPicker(box,entry,groups);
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
    const hint=element(box,'small','','display:block;opacity:.8');
    function report() {
        const body=fields.body.value,translation=fields.translation.value;
        const pairs=body.trim() && translation.trim() && pairedText({body,translation});
        hint.textContent=pairs?.length ? '원문과 번역문 '+pairs.length+'문단 연결' : body.trim() && translation.trim() ? '문단 수가 달라 원문 전체로 표시돼요.' : '원문과 번역문을 같은 문단 수로 붙여넣으면 순서대로 연결돼요.';
    }
    fields.body.oninput=fields.translation.oninput=report;
    report();
    button(element(box,'div','',flex),oldEntry?'수정 저장':'보석함에 담기',()=>{
        for (const key in fields) entry[key]=fields[key].value;
        if (save(entry,oldEntry)) {box.close(); after();}
    });
    box.style.background=globalThis.CSS?.supports('color','rgb(from red r g b)')?'rgb(from var(--SmartThemeBlurTintColor,#202331) r g b / 1)':'#202331';
    box.showModal();
}

export function sodaExcerpt(record,index,text) {
    const message=record?.messages?.[index];
    if (!message || !text) return toastr.warning('글을 다시 선택해 주세요.');
    const entry=snapshot(record,message);
    if(entry.translation && entry.body) entry.translation=pairedText(entry)?.map(p=>p[0]).join("\n\n")||entry.translation;
    const translated=!!entry.translation && (entry.translation.includes(text) && !entry.body.includes(text)
        || !entry.body.includes(text) && !message.extra?.original_translation_backup);
    const other=translated ? entry.body : entry.translation;
    editor({...entry,kind:'발췌',body:translated?'':text,translation:translated?text:''},other);
}


export function attachGem(mark, record, index, find) {
    const gem=document.createElement('button');
    gem.type='button';
    gem.className='mes_button soda-gem fa-regular fa-gem interactable';
    gem.style.cssText='background:transparent;border:0;color:inherit;cursor:pointer';
    gem.title='메시지 전체 보석함에 담기';
    gem.setAttribute('aria-label',gem.title);
    gem.onclick=e=>{
        e.stopPropagation();
        const r=record(), i=index(gem);
        if (!r || i===null) return;
        if (sodaCollect(r,find(r,i)||{},r.messages[i])) {
            gem.classList.replace('fa-regular','fa-solid');
            setTimeout(()=>gem.classList.replace('fa-solid','fa-regular'),900);
        }
    };
    mark.after(gem);
}

export function holdShelf(node,open) {
    let timer, start, block=0;
    const cancel=()=>clearTimeout(timer);
    node.style.touchAction='manipulation';
    node.style.userSelect='none';
    node.addEventListener('pointerdown',e=>{
        cancel();
        start=[e.clientX,e.clientY];
        timer=setTimeout(()=>{block=Date.now()+900;open({jewels:true});},550);
    });
    node.addEventListener('pointermove',e=>{
        if(start && Math.hypot(e.clientX-start[0],e.clientY-start[1])>10) cancel();
    });
    for(const name of ['pointerup','pointercancel','pointerleave']) node.addEventListener(name,cancel);
    node.addEventListener('contextmenu',e=>e.preventDefault());
    node.addEventListener('click',e=>{
        if(Date.now()<block){e.preventDefault();e.stopImmediatePropagation();}
    },true);
}

function control(parent,label,icon,run,style='cg-action') {
    const b=element(parent,'button');
    b.type='button';
    b.className=style;
    b.title=label;
    element(b,'i').className='fa-solid fa-'+icon;
    element(b,'span',label);
    b.onclick=e=>{e.stopPropagation();run();};
    return b;
}

function gemCard(list,item,record,api,refresh,groups) {
    const card=element(list,'article','','overflow-wrap:anywhere');
    card.className='cg-card soda-saved';
    const header=element(card,'div','',flex+';margin-top:0');
    element(header,'i').className='fa-regular fa-gem';
    element(header,'b',item.sender||item.kind||'보석함','flex:1');
    element(header,'small',item.kind||'보석함','color:var(--cg-accent-text)').className='cg-badge';
    const meta=[item.ownerName,item.chat,item.date].filter(Boolean).join(' · ');
    if(meta) element(card,'small',meta,'display:block;color:var(--cg-muted);margin-bottom:10px');
    if(item.note) element(card,'div',item.note,'border-left:3px solid var(--cg-accent-line);padding:5px 10px;white-space:pre-wrap;margin-bottom:10px');
    const body=element(card,'div','','white-space:pre-wrap;line-height:1.65;user-select:text;max-height:52dvh;overflow:auto');
    showText(body,item);
    const bar=element(card,'footer','','flex-wrap:wrap');
    bar.className='cg-card-actions';
    if(item.body && item.translation) {
        let original=false;
        const swap=control(bar,'원문','language',()=>{
            original=!original;
            showText(body,item,original);
            body.scrollTop=0;
            swap.querySelector('span').textContent=original?'번역문':'원문';
        });
    }
    if(item.ownerKey && item.ownerKey===record?.owner?.key && item.source && record?.key===item.source && item.date) {
        const locate=()=>record.messages?.findIndex(m=>m?.send_date===item.date && m.mes===item.body);
        if(locate()>=0) for(const [label,icon,fn] of [['채팅','eye',api.jump],['문맥','layer-group',api.context]]) {
            control(bar,label,icon,()=>{
                const i=locate();
                if(i>=0) return fn(record,i);
                toastr.info('원문이 바뀌었거나 삭제됐어요.');
            });
        }
    }
    control(bar,'수정','pen',()=>editor({...item},'',refresh,item,groups));
    control(bar,'삭제','trash-can',()=>{
        const i=shelf().indexOf(item);
        if(i<0 || !confirm('보석함에 저장한 사본만 삭제할까요?')) return;
        shelf().splice(i,1);
        context().saveSettingsDebounced();
        refresh();
    });
}

export function initShelf(view,options) {
    view.sodaMode=options.jewels?'saved':'marks';
    view.sodaTarget=options.targetGem;
    view.gemScope=null;
}

export function drawShelf(view,record,api) {
    const root=view.root;
    solidPanel(root);
    root.querySelector('.soda-scope')?.remove();
    const get=q=>root.querySelector(q);
    const mode=view.sodaMode||'marks';
    const saved=mode==='saved', mixed=mode==='both';
    let tabs=get('.soda-tabs');
    if(!tabs) {
        tabs=document.createElement('nav');
        tabs.className='soda-tabs';
        tabs.style.cssText='display:flex;gap:4px;flex:none;margin:6px 12px;padding:4px;background:var(--cg-hover);border-radius:14px';
        get('.cg-toolbar').before(tabs);
    }
    tabs.replaceChildren();
    const list=get('.cg-list');
    const change=k=>{
        view.sodaMode=k;
        view.page=1;
        if(view.allMessages) api.reset(false); else api.draw();
        list.scrollTop=0;
    };
    for(const [key,label,icon] of [['both','함께 보기','layer-group'],['marks','북마크','bookmark'],['saved','보석함','gem']]) {
        const b=control(tabs,label,icon,()=>change(key),'cg-action');
        b.setAttribute('aria-pressed',String(mode===key));
        b.style.cssText='flex:1;justify-content:center;min-width:0;height:38px;padding:0 4px;gap:6px;'+(mode===key?'background:var(--cg-card);box-shadow:var(--cg-card-shadow);font-weight:700;color:var(--cg-accent-text)!important':'');
        if(key==='marks') holdShelf(b,()=>change('saved'));
    }
    const eye=get('.cg-eyebrow');
    if(eye) eye.innerHTML=saved?'<i class="fa-regular fa-gem"></i>보석함':mixed?'<i class="fa-solid fa-layer-group"></i>함께 보기':'<i class="fa-regular fa-bookmark"></i>북마크';
    get('.cg-searchbar input').placeholder=saved?'이름 · 채팅 · 원문 · 번역 · 메모':'메시지 · 메모 검색';
    get('[data-act="all-messages"]').hidden=mode!=='marks';
    get('.cg-toolbar-info').style.display=saved?'none':'';
    get('.cg-viewbar').style.display=mode==='marks'?'':'none';
    get('.soda-tools')?.remove();
    get('.soda-target')?.remove();
    if(mode==='marks') return false;
    view.bodyObserver?.disconnect();
    const q=view.query.trim().toLowerCase();
    const groups=catalog(view,record);
    const state=view.gemScope ??= {type:'all',owner:ownerId(groups.current),room:roomId(groups.current),record};
    if(record && state.record?.key!==record.key) {
        state.record=record;
        state.owner=ownerId(groups.current);
        state.room=roomId(groups.current);
        if(saved) state.type='chat';
    }
    if(!groups.people.has(state.owner) || !groups.rooms.has(state.room)) {
        state.owner=ownerId(groups.current);state.room=roomId(groups.current);state.type='all';
    }
    const scoped=i=>!saved||state.type==='all'||(state.type==='owner'?ownerId(i)===state.owner:roomId(i)===state.room);
    const gems=shelf().filter(scoped).filter(i=>(view.noteOnly?[i.note]:[i.ownerName,i.sender,i.chat,i.body,i.translation,i.note]).join(' ').toLowerCase().includes(q) && (!view.noteOnly||i.note));
    if(api.settings.sortOrder!=='desc') gems.reverse();
    const marks=mixed && record?.loaded?api.marks(record):[];
    api.toolbar(record,{shown:marks.length,total:record?.favorites?.length||0});
    get('.cg-viewbar').style.display='none';
    const toolbar=get('.cg-toolbar');
    const tools=element(toolbar,'div','',flex+';margin:0;flex:1');
    tools.className='soda-tools';
    toolbar.prepend(tools);
    const refresh=()=>api.draw();
    if(saved) {
        scopeBar(view,groups,toolbar,refresh);
        const destination=state.type==='all'?groups.current:groups.rooms.get(state.room)||groups.current;
        element(tools,'strong','보석 '+gems.length+'개','font-size:.9em');
        control(tools,'직접 추가','plus',()=>editor({...destination,kind:'직접 추가'},'',()=>{
            view.query=''; view.noteOnly=false; get('[data-act="note-only"]')?.setAttribute('aria-pressed','false'); get('.cg-searchbar input').value='';
            if(!scoped(shelf()[0])) state.type='all';
            view.page=api.settings.sortOrder==='desc'?1:Math.ceil(shelf().filter(scoped).length/api.settings.itemsPerPage);
            refresh();
        },null,groups),'cg-chip');
        if(view.sodaTarget) {
            const target=view.sodaTarget;
            const strip=element(toolbar.parentElement,'div','',flex+';margin:0 14px 10px;justify-content:center');
            strip.className='soda-target';
            toolbar.after(strip);
            control(strip,'이 메시지 담기','gem',()=>{
                target.save(); state.type="all"; view.sodaTarget=null; view.page=api.settings.sortOrder==='desc'?1:Math.ceil(shelf().length/api.settings.itemsPerPage); refresh();
            },'cg-chip');
            control(strip,'북마크 메모','feather',()=>{api.close(); target.note();},'cg-chip');
        }
    } else {
        tools.remove();
        get('.cg-toolbar-meta').textContent='북마크 '+marks.length+' · 보석 '+gems.length;
    }
    const rows=[];
    for(let i=0;i<Math.max(marks.length,gems.length);i++) {
        if(marks[i]) rows.push({mark:marks[i]});
        if(gems[i]) rows.push({gem:gems[i]});
    }
    const size=api.settings.itemsPerPage;
    const pages=Math.max(1,Math.ceil(rows.length/size));
    view.page=Math.min(pages,Math.max(1,view.page));
    list.replaceChildren();
    for(const {mark,gem} of rows.slice((view.page-1)*size,view.page*size)) {
        if(gem) gemCard(list,gem,record,api,refresh,groups);
        else {
            list.insertAdjacentHTML('beforeend',api.card(record,mark.fav,mark.index));
            const badge=element(list.lastElementChild,'small','북마크','margin-bottom:6px');
            badge.className='cg-badge';
            badge.parentNode.prepend(badge);
        }
    }
    api.activate([...list.querySelectorAll('.cg-card:not(.soda-saved)')]);
    api.pager(pages);
    if(!rows.length) {
        const empty=element(list,'div','','margin:auto;text-align:center;line-height:1.7;padding:20px 8px');
        element(empty,'i','','font-size:30px;color:var(--cg-accent-text);margin-bottom:12px').className='fa-regular fa-gem';
        element(empty,'strong',q||view.noteOnly?'검색 결과가 없어요':'아직 담은 글이 없어요','display:block');
        element(empty,'small','채팅 메시지의 보석 아이콘을 누르면 원문과 번역문을 함께 보관해요.','color:var(--cg-muted)');
    }
    return true;
}

export function messageShelf(button,record,index,find,open,note) {
    const r=record(), i=index(button), message=r?.messages?.[i];
    if(!message) return;
    const copy={...message,extra:{...message.extra}};
    open({jewels:true,targetGem:{
        save:()=>sodaCollect(r,find(r,i)||{},copy),
        note:()=>{if(button.isConnected && record()?.messages?.[index(button)]===message) note(button);}
    }});
}

function pairedText(item) {
    const pairs=[];
    const clean=s=>s.replace(/<br\s*\/?>/gi,'\n').trim();
    const token=(translation,original)=>{
        pairs.push([clean(translation),clean(original)]);
        return '\n\u0000'+(pairs.length-1)+'\u0000\n';
    };
    const plain=item.translation.replace(/\u0000/g,'')
        .replace(/<div class="llmt-para-gap"><\/div>/g,'\n')
        .replace(/<details class="llm-translator-details mode-(folded|original-first)">\s*<summary class="llm-translator-summary">([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g,(_,mode,a,b)=>{
            const unwrap=x=>x.trim().replace(/^<span class="(?:translated|original)_text[^"]*">([\s\S]*)<\/span>$/,'$1');
            return mode==='folded'?token(unwrap(a),unwrap(b)):token(unwrap(b),unwrap(a));
        })
        .replace(/<span class="translated_text mode-unfolded">([\s\S]*?)<\/span><br><span class="original_text mode-unfolded">([\s\S]*?)<\/span>/g,(_,t,o)=>token(t,o));
    const split=s=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(pairs.length) return split(plain).flatMap(line=>{
        if(!/^\u0000\d+\u0000$/.test(line)) return [[line,'']];
        const [t,o]=pairs[Number(line.slice(1,-1))];
        const ts=split(t),os=split(o);
        return ts.length>1 && ts.length===os.length?ts.map((v,i)=>[v,os[i]]):[[t,o]];
    });
    const normalize=s=>s.replace(/\r\n?|\u2028/g,'\n').replace(/\u2029/g,'\n\n').trim();
    const paragraphs=s=>normalize(s).split(/\n[^\S\n]*\n+/).map(v=>v.trim()).filter(Boolean);
    const t=paragraphs(plain),o=paragraphs(item.body);
    if(t.length>1 && t.length===o.length) return t.map((v,i)=>[v,o[i]]);
    const ts=split(normalize(plain)),os=split(normalize(item.body));
    if(ts.length===os.length) return ts.map((v,i)=>[v,os[i]]);
    if(t.length>1 && t.length===os.length) return t.map((v,i)=>[v,os[i]]);
    if(o.length>1 && o.length===ts.length) return ts.map((v,i)=>[v,o[i]]);
    return null;
}

function showText(body,item,original=false) {
    body.replaceChildren();
    if(original || !item.translation || !item.body) {
        body.textContent=original?item.body:item.translation||item.body;
        return;
    }
    const pairs=pairedText(item);
    if(!pairs) {
        element(body,'small','문단 수가 달라 원문 전체를 볼 수 있어요.','display:block;color:var(--cg-muted)');
        element(body,'div',item.translation);
        return;
    }
    element(body,'small','번역 문단을 누르면 원문이 펼쳐져요','display:block;color:var(--cg-muted);margin:2px 0 8px');
    for(const [translation,source] of pairs) {
        if(!source) {element(body,'div',translation);continue;}
        const fold=element(body,'details','','margin:0 0 .7em');
        element(fold,'summary',translation,'cursor:pointer;display:list-item;color:inherit;white-space:pre-wrap;font-weight:inherit');
        element(fold,'div',source,'margin-top:6px;padding:8px 12px;border-radius:9px;background:var(--cg-accent-soft);color:var(--cg-text);white-space:pre-wrap');
    }
}

function origin(record) {
    return {ownerKey:record?.owner?.key||'',ownerName:record?.owner?.name||'',
        source:record?.key||'',chat:record?.label||record?.key||''};
}
function ownerId(item) { return item.ownerKey || ''; }
function roomId(item) { return JSON.stringify([ownerId(item),item.source||item.chat||'']); }
function catalog(view,record) {
    const people=new Map(), rooms=new Map();
    const current=origin(record);
    function add(i) {
        const key=ownerId(i);
        if(!people.has(key)) people.set(key,i.ownerName||'미분류');
        if(!rooms.has(roomId(i))) rooms.set(roomId(i),{ownerKey:key,ownerName:i.ownerName||'',source:i.source||'',chat:i.chat||i.source||''});
    }
    if(record) add(current);
    for(const r of view.records||[]) add(origin(r));
    for(const item of shelf()) add(item);
    return {people,rooms,current};
}
function locationPicker(box,entry,groups) {
    const label=element(box,'label','보관 위치','display:block;margin:10px 0');
    const select=element(label,'select','','display:block;width:100%;max-width:100%;font-size:16px');
    select.className='text_pole';
    const choices=new Map(groups.rooms);
    choices.set(roomId({}),origin(null));
    for(const [key,i] of choices) {
        const option=element(select,'option',[i.ownerName||'미분류',i.chat].filter(Boolean).join(' · '));
        option.value=key;
        option.selected=key===roomId(entry);
    }
    select.onchange=()=>Object.assign(entry,choices.get(select.value));
}
function scopeBar(view,groups,toolbar,refresh) {
    const bar=element(toolbar.parentElement,'div','','display:flex;flex-wrap:wrap;gap:6px;padding:4px 12px;flex:none');
    bar.className='soda-scope';
    toolbar.before(bar);
    const scope=view.gemScope;
    const reset=()=>{view.page=1;refresh();view.root.querySelector('.cg-list').scrollTop=0;};
    for(const [id,label] of [['all','전체'],['owner','캐릭터별'],['chat','채팅별']]) {
        const b=element(bar,'button',label,'flex:1;justify-content:center;padding:8px 4px;white-space:nowrap');
        b.type='button';
        b.className='cg-chip';
        b.setAttribute('aria-pressed',String(scope.type===id));
        if(scope.type===id) b.style.background='var(--cg-accent-soft)';
        b.onclick=()=>{scope.type=id;reset();};
    }
    if(scope.type==='all') return;
    const select=element(bar,'select','','flex:1 0 100%;width:100%;min-width:0;max-width:100%;font-size:16px;padding:6px 10px;border-radius:10px;color:var(--cg-text);background:var(--cg-card);border:1px solid var(--cg-line)');
    const byRoom=scope.type==='chat';
    select.setAttribute('aria-label',byRoom?'채팅 선택':'캐릭터 선택');
    const choices=byRoom?groups.rooms:groups.people;
    for(const [id,value] of choices) {
        const name=byRoom?[value.ownerName||'미분류',value.chat||'채팅 없음'].join(' · '):value;
        const opt=element(select,'option',name);
        opt.value=id;
        opt.selected=id===(byRoom?scope.room:scope.owner);
    }
    select.onchange=()=>{
        if(byRoom) {
            scope.room=select.value;
            scope.owner=groups.rooms.get(scope.room).ownerKey;
        } else {
            scope.owner=select.value;
            scope.room=[...groups.rooms].find(([,i])=>i.ownerKey===scope.owner)?.[0];
        }
        reset();
    };
}
function solidPanel(root) {
    if(root.querySelector('style[data-soda-solid]')) return;
    const style=element(root,'style',`
    #cg-panel.cg-overlay {overscroll-behavior:none; isolation:isolate;}
    #cg-panel .cg-window {
        background-color:#fafafa!important;
        background-image:linear-gradient(var(--cg-base),var(--cg-base))!important;
        isolation:isolate;opacity:1!important;overscroll-behavior:none;
    }
    #cg-panel .cg-list, #cg-panel .soda-saved div {overscroll-behavior-y:contain;}
    @supports (color: rgb(from red r g b)) {
        #cg-panel .cg-window {background-color:rgb(from var(--cg-base) r g b / 1)!important;}
    }
    @media(max-width:700px) {
        #cg-panel.cg-overlay {background-color:#fafafa!important;backdrop-filter:none!important;}
        #cg-panel .cg-window {border-radius:0!important;}
    }`);
    style.dataset.sodaSolid='1';
}
