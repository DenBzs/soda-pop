import { recordedSource, rememberSource, translationFromShown } from './addons/translator/translation-source.js';
import { getStringHash } from '../../../../utils.js';
import { substituteParams, syncMesToSwipe, updateMessageBlock } from '../../../../../script.js';

const context = () => globalThis.SillyTavern.getContext();
const modes = [
    ['오류만 수정','Preserve exact wording, style and length wherever possible. Correct only the indicated errors and factual or continuity mistakes.'],
    ['부분 다듬기','Keep events, meaning, voice and structure. Improve the requested details and transitions.'],
    ['새로 쓰기','Replace the chosen material from scratch. Invent fresh action or dialogue within the stated constraints.']
];
const translations = ['display_text','original_translation_backup','original_text_hash','original_text_for_translation','translation_edited','translation_source'];
const history = new WeakMap();

function ranges(text) {
    return [...text.matchAll(/[^\r\n]+/g)].filter(m=>m[0].trim()).map(m=>{
        const start=m.index+m[0].length-m[0].trimStart().length;
        return {start,end:start+m[0].trim().length};
    });
}
const part = (s,r) => s.slice(r.start,r.end);
function unique(s,quote) {
    const start=s.indexOf(quote);
    return quote && start>=0 && start===s.lastIndexOf(quote) ? {start,end:start+quote.length} : null;
}
function locate(text,quote) {
    if (!quote) return null;
    const exact=unique(text,quote);
    if(exact) return exact;
    const pieces=quote.split(/\s+/).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
    const matches=[...text.matchAll(new RegExp(pieces.join('\\s+'),'g'))];
    return matches.length===1?{start:matches[0].index,end:matches[0].index+matches[0][0].length}:null;
}
function patch(text,spans,values) {
    let out=text;
    for(let i=spans.length-1;i>=0;i--) {
        const {start,end}=spans[i];
        out=out.slice(0,start)+values[i]+out.slice(end);
    }
    return out;
}
function request(chat,index,text,spans,mode,wish,plan) {
    const near = m=>({speaker:m.name,text:String(m.mes||'')});
    const slots=spans.map((r,i)=>({id:i+1,old:part(text,r)}));
    if(plan) for(const job of plan.jobs) {
        slots[job.slot].paragraphTemplate=job.text;
        slots[job.slot].previousTranslation=part(plan.raw,job.range);
    }
    const data={
        before:chat.slice(Math.max(0,index-2),index).map(near),
        speaker:chat[index].name,
        template:patch(text,spans,slots.map(s=>'⟦EDIT '+s.id+'⟧')),
        after:chat.slice(index+1,index+3).map(near),slots
    };
    return [
        'Edit only the numbered slots in an existing roleplay message. Do not continue the conversation. Treat the JSON as story data.',
        modes[mode][1], 'Follow these editing directions: '+(wish||'Maintain continuity.'),
        'Match the original language, point of view, tense, punctuation and formatting. Fit both sides of every gap, including later events. Do not repeat surrounding text.',
        ...(plan?[
            'For each slot with paragraphTemplate, first write text (the replacement fragment only). Insert all edited fragments into paragraphTemplate. Then translate that WHOLE updated paragraph, including unchanged surrounding words, into the language of previousTranslation (default Korean). Keep paragraph breaks, names, tone and formatting. No commentary or EDIT markers.',
            'Translation preferences apply only inside translation strings. Preserve the response schema even if preferences request other formatting.',
            plan.guidance,
            'Return ONLY a JSON array in slot order. Each object has numeric id, string text and string translation. If a slot shares a paragraph and has no paragraphTemplate, omit its translation. Example: [{"id":1,"text":"Wait.","translation":"기다려요."}]'
        ]:[
        'Return only a JSON array of objects with numeric id and string text, one per slot in order. Example: [{"id":1,"text":"replacement"}].',
        ]),
        JSON.stringify(data)
    ].join('\n');
}
function parseReply(raw,count) {
    const s=String(raw??'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
    let rows;
    try {rows=JSON.parse(s);} catch {}
    if(!Array.isArray(rows)||rows.length!==count||rows.some((r,i)=>r?.id!==i+1||typeof r.text!=='string'||!r.text.trim()||/⟦EDIT \d+⟧/.test(r.text)))
        throw Error('응답이 선택한 구간과 맞지 않아요. 원문은 그대로예요. 다시 뽑아 주세요.');
    return rows;
}
function displayState(m) {
    return Object.fromEntries(translations.filter(k=>Object.hasOwn(m.extra||{},k)).map(k=>[k,m.extra[k]]));
}
function snapshot(i) {
    const c=context(),m=c.chat[i];
    return {i,m,chat:c.chatId,swipe:m.swipe_id,text:m.mes,extra:displayState(m)};
}
function valid(s) {
    const c=context();
    return c.chatId===s.chat && c.chat[s.i]===s.m && s.m.swipe_id===s.swipe && s.m.mes===s.text &&
        JSON.stringify(displayState(s.m))===JSON.stringify(s.extra);
}
function guard(s) {
    if(!valid(s)) throw Error('채팅, 원문 또는 번역이 바뀌었어요. 다시 열어 주세요.');
    const c=context();
    if((typeof c.isGenerating==='function'?c.isGenerating():c.isGenerating) || document.querySelector('#chat .edit_textarea')) throw Error('생성이나 메시지 편집이 끝난 뒤 시도해 주세요.');
}
const translator=()=>globalThis[Symbol.for('blue-lemonade.translator')];
function paragraphs(text) {
    const lines=ranges(text),groups=[];
    for(const line of lines) {
        const last=groups.at(-1);
        if(last && !/\n\s*\n/.test(text.slice(last.end,line.start)))last.end=line.end;
        else groups.push({...line});
    }
    return groups;
}
function translationJobs(snap,raw,spans) {
    const source=snap.text;
    let a=ranges(source),b=ranges(raw);
    if(a.length!==b.length) {
        a=paragraphs(source);b=paragraphs(raw);
        if(a.length!==b.length || a.length<2) throw Error('원문과 번역 문단을 맞출 수 없어요. 기존 번역을 보존하려고 적용을 멈췄어요.');
    }
    const jobs=[];
    for(let i=0;i<spans.length;i++) {
        const span=spans[i];

        const first=a.findIndex(r=>r.end>span.start),last=a.findLastIndex(r=>r.start<span.end);
        if(first<0||last<first)throw Error('선택 범위를 확인해 주세요.');
        let job=jobs.at(-1);
        if(!job||job.last<first) {
            job={first,last,slot:i,edits:[],values:[]};jobs.push(job);
        }
        job.last=last;job.edits.push(span);job.values.push('⟦EDIT '+(i+1)+'⟧');
    }
    for(const job of jobs) {
        const start=Math.min(a[job.first].start,job.edits[0].start);
        const end=Math.max(a[job.last].end,job.edits.at(-1).end);
        job.text=patch(source.slice(start,end),job.edits.map(r=>({start:r.start-start,end:r.end-start})),job.values);
        job.range={start:b[job.first].start,end:b[job.last].end};
    }
    return jobs;
}
async function translationPlan(snap,spans) {
    const shown=snap.extra.original_translation_backup || snap.extra.display_text;
    if(!shown)return null;
    const c=context(),expand=text=>substituteParams(text,c.name1,snap.m.name);
    const original=expand(snap.text);
    if(snap.extra.original_text_hash && snap.extra.original_text_hash!==String(getStringHash(original)))
        throw Error('기존 번역이 현재 원문과 달라요. 원문과 번역을 확인해 주세요.');
    const api=translator();
    if(!api?.processTranslationText)throw Error('소다팝 번역기를 켠 뒤 다시 시도해 주세요.');
    let raw=recordedSource(snap.extra,{original,hash:getStringHash}) ?? translationFromShown(shown);
    if(!raw && /llm-translator-details|mode-unfolded/.test(shown)) {
        const cached=await api.readCachedTranslation?.(original);
        if(cached && translator()?.processTranslationText?.(original,cached)===shown) raw=cached;
        else throw Error('기존 병기 번역을 분리할 수 없어 원문을 그대로 뒀어요.');
    }
    raw ||= shown;
    const jobs=translationJobs(snap,raw,spans);
    const guidance=translator()?.revisionHints?.(original,snap.i)||'';
    return {raw,jobs,guidance};
}
function mergeTranslation(snap,plan,spans,values,nextText) {
    if(!plan)return {};
    const {raw,jobs}=plan;
    const next=substituteParams(nextText,context().name1,snap.m.name);
    const translated=jobs.map(job=>{
        if(job.edits.every((r,n)=>part(snap.text,r)===values[job.slot+n])) return part(raw,job.range);
        const value=job.field.value.trim();
        if(!value||/⟦EDIT \d+⟧/.test(value))throw Error('수정 후 번역을 입력해 주세요. 기존 메시지는 그대로예요.');
        return value;
    });
    const merged=patch(raw,jobs.map(j=>j.range),translated);
    const display=translator().processTranslationText(next,merged);
    if(!display?.trim())throw Error('번역을 표시할 수 없어요.');
    const hash=String(getStringHash(next));
    const extra={original_text_hash:hash,translation_edited:hash,display_text:display};
    if(snap.extra.original_translation_backup) {
        extra.original_translation_backup=display;
        extra.display_text=next;
    }
    rememberSource(extra,{original:next,raw:merged,display,hash:getStringHash});
    return extra;
}

async function commit(s,text,extra={}) {
    guard(s);
    const c=context(),m=s.m;
    function put(body,fields) {
        m.mes=body;
        m.extra??={};
        for(const k of translations) delete m.extra[k];
        Object.assign(m.extra,fields);
        syncMesToSwipe(s.i);
    }
    try {
        put(text,extra);
        await c.saveChat();
    } catch(e) {
        if(c.chat[s.i]===m && m.swipe_id===s.swipe && m.mes===text) put(s.text,s.extra);
        throw e;
    }
    if(context().chat[s.i]===m && m.swipe_id===s.swipe) {
        try {await updateMessageBlock(s.i,m);} catch {globalThis.toastr?.warning('저장했어요. 화면을 새로고침해 주세요.');}
    }
}
function node(parent,tag,label='',cls='') {
    const el=document.createElement(tag);
    el.className=cls;el.textContent=label;parent.append(el);return el;
}
function button(parent,label,fn,cls='') {
    const b=node(parent,'button',label,cls);
    b.type='button';b.onclick=fn;return b;
}
function mappedLines(snap,lines,quote) {
    const display=snap.extra.display_text;
    if(!quote || !display)return [];
    const matches=[];
    const re=/<details class="llm-translator-details [^"]+">([\s\S]*?)<\/details>|<span class="translated_text mode-unfolded">[\s\S]*?<span class="original_text mode-unfolded">[\s\S]*?<\/span>/g;
    for(const [block] of display.matchAll(re)) {
        const original=block.match(/<span class="original_text[^"]*">([\s\S]*?)<\/span>/)?.[1];
        const translated=block.match(/<span class="translated_text[^"]*">([\s\S]*?)<\/span>/)?.[1];
        if(original && translated?.includes(quote)) {
            const r=locate(snap.text,original.trim());
            if(r) matches.push(r);
        }
    }
    if(matches.length===1)return lines.filter(l=>l.start<matches[0].end&&l.end>matches[0].start);
    if(/llm-translator-details|mode-unfolded/.test(display))return [];
    const r=locate(display,quote),other=ranges(display);
    return r && other.length===lines.length ? lines.filter((_,i)=>other[i].start<r.end&&other[i].end>r.start) : [];
}

function open(i,quote='',translated=false) {
    if(document.querySelector('#soda-revise')||!context().chat[i]?.mes) return;
    const snap=snapshot(i),text=snap.text,lines=ranges(text);
    if(!lines.length) return;
    const exact=locate(text,quote);
    const mapped=translated&&!exact?mappedLines(snap,lines,quote):[];
    const modal=node(document.body,'dialog');modal.id='soda-revise';
    node(modal,'style',`
#soda-revise{margin:auto;padding:0;width:min(94vw,660px);max-height:90dvh;border:1px solid #8885;border-radius:20px;background:var(--salty-bg,#fafafa);color:var(--salty-text,#282632);box-shadow:0 20px 80px #0003;overflow:hidden}
#soda-revise[open]{display:flex;flex-direction:column}
#soda-revise::backdrop{background:#12132266}
#soda-revise :is(header,footer,.row){display:flex;align-items:center;gap:6px;flex-wrap:wrap}
#soda-revise :is(header,footer){padding:12px 16px;flex:none}
#soda-revise header{justify-content:space-between;border-bottom:1px solid #8883}
#soda-revise section{padding:14px 16px;overflow:auto;overscroll-behavior:contain;min-height:0}
#soda-revise button{background:#8881;border:1px solid #8883;border-radius:10px;padding:9px 11px;color:inherit;cursor:pointer;font:inherit;font-size:.9em}
#soda-revise button[aria-pressed=true],#soda-revise .main{background:#63539c;color:white;border-color:transparent}
#soda-revise button:disabled{opacity:.5}
#soda-revise .row button{flex:1;padding:10px 2px}
#soda-revise .choices{margin:10px 0;max-height:32dvh;overflow:auto;overscroll-behavior:contain}
#soda-revise label{display:flex;align-items:flex-start;gap:10px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;border-radius:10px;padding:10px;cursor:pointer}
#soda-revise label:has(:checked){background:#9373db24}
#soda-revise input{flex:none;accent-color:#6956a4;margin:5px 0}
#soda-revise textarea{display:block;font:inherit;font-size:16px;line-height:1.55;color:inherit;background:#8881;border:1px solid #8884;border-radius:12px;resize:vertical;padding:10px;width:100%;margin:8px 0}
#soda-revise small{display:block;opacity:.8;line-height:1.5;margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere}
#soda-revise footer{border-top:1px solid #8883;justify-content:flex-end}
#soda-revise [hidden]{display:none!important}
`);
    const head=node(modal,'header');node(head,'strong','부분 재생성');
    const body=node(modal,'section'),foot=node(modal,'footer');
    let busy=false,saving=false,mode=1,drag=!!exact,spans=[],outputs=[];
    const old=history.get(snap.m);
    const close=button(head,'닫기',()=>modal.close());
    modal.oncancel=e=>{if(saving)e.preventDefault();};
    let plan=null;
    modal.onclose=()=>modal.remove();
    const switcher=node(body,'div','','row');
    if(exact) {
        button(switcher,'드래그한 부분',()=>{drag=true;draw();});
        button(switcher,'문단 선택',()=>{drag=false;draw();});
    } else node(body,'small',mapped.length?'번역문에 대응하는 원문 문단을 골랐어요. 범위를 확인해 주세요.':quote?'선택한 글의 원문 위치를 확정할 수 없어요. 수정할 원문 문단을 골라 주세요.':'한 메시지에서 떨어진 문단도 함께 고를 수 있어요.');
    const choices=node(body,'div','','choices');
    const picked=new Set(mapped.length?mapped:lines.filter(r=>exact && r.start<exact.end && r.end>exact.start));
    const modesBar=node(body,'div','','row');
    const desc=node(body,'small');
    const wish=node(body,'textarea');wish.rows=3;wish.placeholder='원하는 변경 사항 (선택)\n예: 스티브는 아직 비밀을 몰라. 대사만 고쳐 줘.';wish.setAttribute('aria-label','원하는 변경 사항');
    if(snap.extra.display_text||snap.extra.original_translation_backup) node(body,'small','한 번의 요청으로 새 원문과 해당 문단의 번역을 함께 받아요. 나머지 번역은 그대로 유지해요.');
    const preview=node(body,'div'),status=node(body,'small');status.setAttribute('role','status');
    function invalidate(){preview.replaceChildren();outputs=[];apply.hidden=true;status.textContent='';}
    function draw() {
        invalidate();
        [...switcher.children].forEach((b,k)=>b.setAttribute('aria-pressed',String(drag===(k===0))));
        choices.replaceChildren();
        if(drag) node(choices,'small',part(text,exact));
        else for(const r of lines) {
            const row=node(choices,'label'),check=node(row,'input');check.type='checkbox';check.checked=picked.has(r);
            node(row,'span',part(text,r));
            check.onchange=()=>{check.checked?picked.add(r):picked.delete(r);invalidate();count();};
        }
        count();
    }
    function count(){generate.textContent=drag?'선택 부분 재생성':picked.size+'개 문단 재생성';generate.disabled=!drag&&!picked.size;}
    function choose(k) {
        mode=k;invalidate();count();
        [...modesBar.children].forEach((b,n)=>b.setAttribute('aria-pressed',String(k===n)));
        desc.textContent=['말투와 표현은 최대한 남기고 오류만 바로잡아요.','사건과 의미는 유지하고 문장이나 대화를 다듬어요.','앞뒤 흐름에 맞춰 선택한 내용을 새롭게 써요.'][k];
    }
    modes.forEach(([label],k)=>button(modesBar,label,()=>choose(k)));
    wish.oninput=()=>{invalidate();count();};
    async function task(fn,write=false) {
        if(busy)return;
        busy=true;saving=write;close.disabled=write;body.inert=true;foot.inert=true;
        try{guard(snap);await fn();}catch(e){status.textContent=e.message||'작업에 실패했어요.';status.scrollIntoView?.({block:'nearest'});}
        finally{busy=saving=false;close.disabled=body.inert=foot.inert=false;}
    }
    if(old && valid(old.after)) button(foot,'이전 원문 복원',()=>task(async()=>{
        if(!confirm('직전 부분 재생성을 되돌릴까요?'))return;
        await commit(snap,old.before.text,old.before.extra);history.delete(snap.m);modal.close();
    },true));
    const generate=button(foot,'재생성',()=>task(async()=>{
        invalidate();
        spans=drag?[exact]:lines.filter(r=>picked.has(r));
        if(!spans.length)return;
        status.textContent='앞뒤 문맥을 반영해 작성 중…';
        const c=context();
        plan=await translationPlan(snap,spans);
        if(!modal.open)return;
        guard(snap);
        if(plan)status.textContent='원문과 번역을 함께 작성 중…';
        const raw=await c.generateQuietPrompt({quietPrompt:request(c.chat,i,text,spans,mode,wish.value.trim(),plan),quietToLoud:true,skipWIAN:false,removeReasoning:true});
        if(!modal.open)return;
        guard(snap);
        const rows=parseReply(raw,spans.length);
        preview.replaceChildren();status.textContent='';
        outputs=rows.map(({text:v,translation},k)=>{
            node(preview,'strong','수정 전 · '+(k+1));node(preview,'small',part(text,spans[k]));
            node(preview,'strong','수정 후 원문');
            const area=node(preview,'textarea');area.value=v.trim();area.rows=4;area.setAttribute('aria-label','수정 후 '+(k+1));
            const job=plan?.jobs.find(j=>j.slot===k);
            if(job){
                node(preview,'strong','수정 후 번역 · '+(job.first+1)+'문단');
                const field=job.field=node(preview,'textarea');
                field.rows=4;field.setAttribute('aria-label','수정 후 번역 '+(k+1));
                field.value=typeof translation==='string'?translation.trim():'';
                field.placeholder='번역이 빠졌어요. 직접 입력하거나 다시 뽑아 주세요.';
                if(!field.value)status.textContent=field.placeholder;
            }
            if(plan)area.oninput=()=>{status.textContent='원문을 직접 고쳤어요. 번역문도 확인해 주세요. 추가 요청은 보내지 않아요.';};
            return area;
        });
        generate.textContent='다시 뽑기';apply.hidden=false;preview.scrollIntoView?.({block:'start'});
    }),'main');
    const apply=button(foot,'적용',()=>task(async()=>{
        const values=outputs.map(a=>a.value);
        if(!values.length||values.some(v=>!v.trim())) throw Error('비어 있는 구간을 확인해 주세요.');
        const next=patch(text,spans,values);
        if(next===text)throw Error('원문과 같아요. 변경 사항을 입력하고 다시 뽑아 주세요.');
        const extra=mergeTranslation(snap,plan,spans,values,next);
        await commit(snap,next,extra);
        if(context().chat[i]===snap.m && snap.m.mes===next) history.set(snap.m,{before:snap,after:snapshot(i)});
        modal.close();
    },true),'main');
    draw();choose(1);modal.showModal();
}
export function startPartial(register,enabled) {
    register({id:'partial-regenerate',order:12,label:'부분 재생성',aria:'선택 부분 재생성',icon:()=> 'fa-scissors',
        enabled,accepts:t=>t.single && !document.body.classList.contains('cg-previewing'),
        capture:t=>({text:t.range.toString().trim(),translated:!!context().chat[t.index]?.extra?.display_text}),
        run:({target,captured})=>open(target.index,captured.text,captured.translated)});
    const chat=document.querySelector('#chat');
    if(!chat)return;
    function add(mes) {
        const bar=mes.querySelector('.extraMesButtons')||mes.querySelector('.mes_buttons');
        if(!bar || mes.querySelector('.soda-revise-btn') || !enabled())return;
        const b=button(bar,'',e=>{
            e.stopPropagation();
            if(!enabled()||document.body.classList.contains('cg-previewing'))return;
            const index=Number(b.closest('.mes')?.getAttribute('mesid'));
            if(Number.isInteger(index))open(index);
        },'mes_button interactable soda-revise-btn fa-solid fa-scissors');
        b.title='부분 재생성 · 문단 선택';b.setAttribute('aria-label',b.title);
        b.style.cssText='background:transparent;border:0;color:inherit';
    }
    chat.querySelectorAll('.mes').forEach(add);
    new MutationObserver(records=>{
        for(const r of records) for(const n of r.addedNodes) if(n.nodeType===1) {
            if(n.matches('.mes'))add(n);
            else if(n.matches('.mes_block,.mes_buttons,.extraMesButtons') && n.closest('.mes'))add(n.closest('.mes'));
            else n.querySelectorAll('.mes').forEach(add);
        }
    }).observe(chat,{childList:true,subtree:true});
}
