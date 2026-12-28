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
    return { source:record.key, chat:record.label, sender:message.name, date:message.send_date,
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
function editor(entry, other='', after=()=>{}, oldEntry=null) {
    const box = dialog(oldEntry ? '보석 수정' : other || entry.kind==='발췌' ? '선택한 부분 담기' : '직접 추가');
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
    button(element(box,'div','',flex),oldEntry?'수정 저장':'보석함에 담기',()=>{
        for (const key in fields) entry[key]=fields[key].value;
        if (save(entry,oldEntry)) {box.close(); after();}
    });
    box.style.background='var(--SmartThemeBlurTintColor,#202331)';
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

function gemCard(list,item,record,api,refresh) {
    const card=element(list,'article','','overflow-wrap:anywhere');
    card.className='cg-card soda-saved';
    const header=element(card,'div','',flex+';margin-top:0');
    element(header,'i').className='fa-regular fa-gem';
    element(header,'b',item.sender||item.kind||'보석함','flex:1');
    element(header,'small',item.kind||'보석함','color:var(--cg-accent-text)').className='cg-badge';
    const meta=[item.chat,item.date].filter(Boolean).join(' · ');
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
    if(item.source && record?.key===item.source && item.date) {
        const locate=()=>record.messages?.findIndex(m=>m?.send_date===item.date && m.mes===item.body);
        if(locate()>=0) for(const [label,icon,fn] of [['채팅','eye',api.jump],['문맥','layer-group',api.context]]) {
            control(bar,label,icon,()=>{
                const i=locate();
                if(i>=0) return fn(record,i);
                toastr.info('원문이 바뀌었거나 삭제됐어요.');
            });
        }
    }
    control(bar,'수정','pen',()=>editor({...item},'',refresh,item));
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
}

export function drawShelf(view,record,api) {
    const root=view.root;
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
    for(const [key,label,icon] of [['both','전체','layer-group'],['marks','북마크','bookmark'],['saved','보석함','gem']]) {
        const b=control(tabs,label,icon,()=>change(key),'cg-action');
        b.setAttribute('aria-pressed',String(mode===key));
        b.style.cssText='flex:1;justify-content:center;min-width:0;height:38px;padding:0 4px;gap:6px;'+(mode===key?'background:var(--cg-card);box-shadow:var(--cg-card-shadow);font-weight:700;color:var(--cg-accent-text)!important':'');
        if(key==='marks') holdShelf(b,()=>change('saved'));
    }
    const eye=get('.cg-eyebrow');
    if(eye) eye.innerHTML=saved?'<i class="fa-regular fa-gem"></i>보석함':mixed?'<i class="fa-solid fa-layer-group"></i>전체':'<i class="fa-regular fa-bookmark"></i>북마크';
    get('.cg-searchbar input').placeholder=saved?'이름 · 채팅 · 원문 · 번역 · 메모':'메시지 · 메모 검색';
    get('[data-act="all-messages"]').hidden=mode!=='marks';
    get('.cg-toolbar-info').style.display=saved?'none':'';
    get('.cg-viewbar').style.display=mode==='marks'?'':'none';
    get('.soda-tools')?.remove();
    get('.soda-target')?.remove();
    if(mode==='marks') return false;
    view.bodyObserver?.disconnect();
    const q=view.query.trim().toLowerCase();
    const gems=shelf().filter(i=>(view.noteOnly?[i.note]:[i.sender,i.chat,i.body,i.translation,i.note]).join(' ').toLowerCase().includes(q) && (!view.noteOnly||i.note));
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
        element(tools,'strong','보석 '+gems.length+'개','font-size:.9em');
        control(tools,'직접 추가','plus',()=>editor({kind:'직접 추가'},'',()=>{
            view.query=''; view.noteOnly=false; get('[data-act="note-only"]')?.setAttribute('aria-pressed','false'); get('.cg-searchbar input').value='';
            view.page=api.settings.sortOrder==='desc'?1:Math.ceil(shelf().length/api.settings.itemsPerPage);
            refresh();
        }),'cg-chip');
        if(view.sodaTarget) {
            const target=view.sodaTarget;
            const strip=element(toolbar.parentElement,'div','',flex+';margin:0 14px 10px;justify-content:center');
            strip.className='soda-target';
            toolbar.after(strip);
            control(strip,'이 메시지 담기','gem',()=>{
                target.save(); view.sodaTarget=null; view.page=api.settings.sortOrder==='desc'?1:Math.ceil(shelf().length/api.settings.itemsPerPage); refresh();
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
        if(gem) gemCard(list,gem,record,api,refresh);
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
    const ts=split(plain),os=split(item.body);
    if(ts.length===os.length) return ts.map((v,i)=>[v,os[i]]);
    const paragraphs=s=>s.trim().split(/\r?\n\s*\r?\n/);
    const t=paragraphs(plain),o=paragraphs(item.body);
    return t.length===o.length && t.length>1?t.map((v,i)=>[v,o[i]]):null;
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
