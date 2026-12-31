import{c as f,a as E,t as x,e as S}from"./c-BRcwkmv_.js";import{S as p,s as C,p as H,a as T}from"./c-BUfGvOx8.js";import{showThemeModal as K}from"./c-DD3mQqL1.js";const v=e=>JSON.stringify(e[p]);function q(e){e.guard?.assert();const a=f();if(e.closed?.()||E()!==e.chatKey||a.chatMetadata!==e.metadata||!e.metadataOnly&&(a.chat[e.id]!==e.message||e.message.mes!==e.mes||e.message.swipe_id!==e.swipe||e.message.extra?.display_text!==e.display))throw Error("채팅이나 메시지가 바뀌었어요. 창을 다시 열어 주세요.");if(x()?.busy?.())throw Error("진행 중인 번역이 끝난 뒤 지침을 바꿔 주세요.");if(v(e.metadata)!==e.stamp)throw Error("지침이 다른 곳에서 바뀌었어요. 목록을 다시 열어 주세요.")}function $(e,a){if(!f().chatMetadata||!f().getCurrentChatId?.())throw Error("먼저 저장된 채팅을 열어 주세요.");const o=f().chatMetadata,t={...e??{metadataOnly:!0,chatKey:E()},closed:a,metadata:o,metadataKey:p,stamp:v(o)};return q(t),{...t,entries:C(o)}}async function b(e,a){q(e);const o=structuredClone(e.metadata[p]);a===void 0?delete e.metadata[p]:e.metadata[p]=a;const t=v(e.metadata);let r;try{r=await x().save(e)}catch(c){throw v(e.metadata)===t&&(o===void 0?delete e.metadata[p]:e.metadata[p]=o),c}return{...e,stamp:t,entries:C(e.metadata),before:o,saved:r}}const O=(e,a)=>S(()=>b(e,planSpeechEdit(e,a,p,H))),z=(e,a)=>S(()=>{q(e);const o=C(e.metadata).filter(t=>t.id!==a);if(o.length===e.entries.length)throw Error("지침이 이미 바뀌었어요.");return b(e,o)}),V=e=>S(()=>b(e,e.before));function M(e,a,o){const t=document.createElement("details");t.className="llmt-term-memory",t.innerHTML='<summary>인물별 말투·호칭</summary><p>이 채팅의 다음 번역에만 적용해요. 같은 인물의 이름·별칭은 쉼표로 나눠 적어요. 켜진 용어집의 다국어 표기도 함께 찾아요. 화자나 상대가 불분명하면 말투를 추측해서 바꾸지 않도록 안내해요.</p><section class="llmt-style-saved"><h4 data-style-count>이 채팅에 저장한 말투</h4><div data-style-list></div></section><h4 data-style-title>새로 추가</h4><label>말하는 인물<input data-style-speaker maxlength="80" placeholder="예: 린, 린델, 에버린"></label><label>듣는 상대 (선택)<input data-style-listener maxlength="80" placeholder="상대가 정해진 대사에만"></label><label>듣는 상대 구분<select data-style-multiple><option value="one">한 사람 · 쉼표는 별칭</option><option value="many">여러 사람 · 쉼표로 구분</option></select></label><button type="button" role="switch" aria-label="서로 같은 말투" aria-checked="false" data-style-mutual style="display:flex!important;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:54px;height:auto;padding:10px 12px;border-radius:12px;text-align:left"><span>서로 같은 말투</span><strong>꺼짐</strong></button><small data-direction style="display:block;overflow-wrap:anywhere;line-height:1.5"></small><label>말투<select data-style-mode><option value="polite">존댓말</option><option value="casual">반말</option><option value="custom">직접 적기</option></select></label><label>호칭·말투 메모 (선택)<textarea data-style-note maxlength="300" rows="2" placeholder="예: 상대를 선배라고 부르기"></textarea></label><button type="button" data-style-save data-primary>저장</button><button type="button" data-style-cancel hidden>수정 취소</button><button type="button" data-style-undo hidden>방금 변경 되돌리기</button><p data-style-status role="status"></p><p>적용 순서: 특정 상대에게 하는 말 → 두 사람의 상호 지침 → 인물의 일반 말투. 이름만 나온 서술이나 화자가 모호한 대사는 바꾸도록 지시하지 않아요.</p>',e.append(t);setupSpeechDirection(t);const editor=speechEditor(t);let r=null,c=null,m=!1;const h=l=>{t.isConnected&&(t.querySelector("[data-style-status]").textContent=l)},L=()=>{const l=t.querySelector("[data-style-list]");if(l.replaceChildren(),t.querySelector("[data-style-count]").textContent="이 채팅에 저장한 말투"+(r.entries.length?` ${r.entries.length}개`:""),!r.entries.length){const n=document.createElement("p");n.textContent="아직 없어요. 아래에서 적고 「저장」을 누르면 여기에 보여요.",l.append(n);return}for(const n of r.entries){const s=document.createElement("p"),i=document.createElement("span"),d=document.createElement("button");s.className="llmt-rule-row",i.textContent=n.speaker+(n.listener?(n.mutual?" ↔ ":" → ")+n.listener:"")+" · "+{polite:"존댓말",casual:"반말",custom:"직접 지침"}[n.mode]+(n.note?" · "+n.note:"")+" ",d.type="button",d.textContent="지우기",d.onclick=()=>g(()=>z(r,n.id)),editor.row(s,i,d,n),l.append(s)}for(const n of T(r.metadata)){const s=document.createElement("p"),i=u=>u.speaker+(u.listener?(u.mutual?" ↔ ":" → ")+u.listener:" (일반 말투)"),d=n.ids.map(u=>i(r.entries.find(P=>P.id===u))),k=r.entries.find(u=>u.id===n.preferred);s.textContent=d.join(" · ")+" — "+n.text+(k?" 우선: "+i(k):""),l.append(s)}},g=async(l,n="바꿨어요.")=>{if(!m){m=!0,t.querySelectorAll("button,input,select,textarea").forEach(s=>s.disabled=!0),h("저장 확인 중…");try{const s=await l();if(o()||!t.isConnected)return;r=s,c=s,editor.clear(),L(),t.querySelector("[data-style-undo]").hidden=!1,h(s.saved?.confirmed?n:"현재 지침은 바꿨어요. 서버 저장은 확인하지 못했으니 연결을 확인해 주세요.")}catch(s){h(s.message||"지침을 저장하지 못했어요.")}finally{m=!1,t.querySelectorAll("button,input,select,textarea").forEach(s=>s.disabled=!1)}}};t.addEventListener("toggle",()=>{if(!(!t.open||m))try{r=$(a,o),L()}catch(l){h(l.message);const n=document.createElement("p");n.textContent=l.message,t.querySelector("[data-style-list]").replaceChildren(n)}}),t.querySelector("[data-style-save]").onclick=()=>g(()=>(r??=$(a,o),O(r,{editId:editor.id,multiple:editor.multiple,speaker:t.querySelector("[data-style-speaker]").value,listener:t.querySelector("[data-style-listener]").value,mutual:t.querySelector("[data-style-mutual]").getAttribute("aria-checked")==="true",mode:t.querySelector("[data-style-mode]").value,note:t.querySelector("[data-style-note]").value})),"저장했어요. 맨 위 「이 채팅에 저장한 말투」에서 볼 수 있어요."),t.querySelector("[data-style-undo]").onclick=()=>g(async()=>await V(c));const y=document.createElement("details");y.dataset.glossaryPriority="",y.innerHTML="<summary>용어집 표기 우선순위·겹침 확인</summary><div></div>",t.append(y),y.addEventListener("toggle",()=>{if(!y.open)return;const l=y.querySelector("div");if(l.replaceChildren(),!r||o()||f().chatMetadata!==r.metadata||E()!==r.chatKey){l.textContent="채팅이 바뀌었거나 아직 열리지 않았어요. 창을 다시 열어 주세요.";return}const n=x()?.priority?.();if(!n){l.textContent="용어집을 준비하지 못했어요. 창을 다시 열어 주세요.";return}const s=document.createElement("p");s.textContent=(n.enabled?"":"용어집이 꺼져 있어 현재 번역에는 적용하지 않아요. ")+"이 채팅 → 현재 캐릭터·그룹 → 그룹 멤버 순서 → 전체. 표기가 하나라도 겹치면 먼저 나온 범위의 항목을 써요. 예외 설정은 오류가 아니에요.",l.append(s);for(const i of n.rows){const d=document.createElement("p");d.textContent=`${i.scope}: ${i.src} → ${i.dst}`+(i.overlap?` · ${i.overlap.scope}의 ${i.overlap.src} → ${i.overlap.dst} 우선 (${i.overlap.same?"같은 표기":"범위별 예외"})`:" · 이 범위 항목 사용"),l.append(d)}if(n.total>n.shown){const i=document.createElement("p");i.textContent=`${n.total}개 중 앞 ${n.shown}개를 표시해요.`,l.append(i)}})}let w=null;function A(){const e=new URL("./style.css",new globalThis.URL("../src/addons/translator/selection/style-profile-ui.js",import.meta.url).href).href;if(![...document.querySelectorAll('link[rel="stylesheet"]')].some(c=>c.href===e)){const c=document.createElement("link");c.rel="stylesheet",c.href=e,document.head.append(c)}w?.close();const a=document.createElement("dialog");a.className="llmt-selection",a.setAttribute("aria-label","인물별 말투·호칭"),a.innerHTML='<header><h3>인물별 말투·호칭</h3><button type="button" data-style-close aria-label="닫기">×</button></header><div class="llmt-selection-body"></div>',document.body.append(a),w=a;let o=!1;M(a.querySelector(".llmt-selection-body"),null,()=>o||!a.open),a.querySelector("[data-style-close]").onclick=()=>a.close(),a.addEventListener("close",()=>{o=!0,a.remove(),w===a&&(w=null)},{once:!0});const t=()=>{const c=window.visualViewport,m=c?.height||innerHeight;a.style.maxHeight=`${Math.max(120,m-24)}px`,a.style.top=`${(c?.offsetTop||0)+Math.max(12,(m-a.offsetHeight)/2)}px`},r=new ResizeObserver(t);return r.observe(a),window.addEventListener("resize",t),window.visualViewport?.addEventListener("resize",t),window.visualViewport?.addEventListener("scroll",t),a.addEventListener("close",()=>{r.disconnect(),window.removeEventListener("resize",t),window.visualViewport?.removeEventListener("resize",t),window.visualViewport?.removeEventListener("scroll",t)},{once:!0}),K(a),a.querySelector("details").open=!0,t(),a}export{M as attachStyleProfiles,A as openStyleProfileManager};

function setupSpeechDirection(box) {
 const toggle=box.querySelector('[data-style-mutual]');
 const speaker=box.querySelector('[data-style-speaker]');
 const listener=box.querySelector('[data-style-listener]');
 const badge=toggle.querySelector('strong');
 const preview=box.querySelector('[data-direction]');
 const name=(field,fallback)=>field.value.split(/[,，]/)[0].trim()||fallback;
 function draw(on){
  toggle.setAttribute('aria-checked',String(on));
  badge.textContent=on?'✓ 켜짐':'꺼짐';
  badge.style.cssText='flex:none;min-width:5em;padding:5px 8px;border-radius:999px;text-align:center;font-weight:700;font-size:.9em;background:'+(on?'#5343aa':'#e2e5ea')+'!important;color:'+(on?'#fff':'#38404a')+'!important';
  toggle.style.setProperty('border','1px solid '+(on?'#8675de':'#9096a080'),'important');
  const many=box.querySelector('[data-style-multiple]').value==='many';
  const names=many?listener.value.split(/[,，]/).map(v=>v.trim()).filter(Boolean):[];
  preview.style.whiteSpace='pre-line';
  preview.textContent=(names.length?names:[name(listener,'듣는 상대')]).map(person=>name(speaker,'말하는 인물')+(on?' ↔ ':' → ')+person).join('\n');
 }
 const refresh=()=>draw(toggle.getAttribute('aria-checked')==='true');
 toggle.setMutual=draw;
 toggle.onclick=()=>draw(toggle.getAttribute('aria-checked')!=='true');
 speaker.addEventListener('input',refresh);
 listener.addEventListener('input',refresh);
 box.querySelector('[data-style-multiple]').onchange=refresh;
 draw(false);
}

function planSpeechEdit(job,value,key,plan) {
 const entries=job.entries.filter(row=>row.id!==value.editId);
 if(value.editId!=null && entries.length===job.entries.length)throw Error('수정할 항목이 바뀌었어요. 다시 선택해 주세요.');
 const listeners=value.multiple?value.listener.split(/[,，]/).map(v=>v.trim()).filter(Boolean):[value.listener];
 if(!listeners.length)throw Error('듣는 상대를 입력해 주세요.');
 let next=entries;
 for(const listener of listeners){
  const proposed=plan({[key]:next},{...value,listener});
  if(proposed.length!==next.length+1)throw Error('같은 인물과 방향의 말투가 이미 있어요. 중복된 상대를 빼거나 기존 항목을 수정해 주세요.');
  next=proposed;
 }
 return next;
}

function speechEditor(box){
 const get=k=>box.querySelector('[data-style-'+k+']');
 const title=get('title'),cancel=get('cancel'),save=get('save'),multi=get('multiple');
 let current=null;
 function load(entry){
  current=entry?.id??null;
  title.textContent=entry?'말투 수정':'새로 추가';
  cancel.hidden=!entry;
  save.textContent=entry?'수정 저장':'저장';
  for(const field of ['speaker','listener','note','mode'])get(field).value=entry?.[field]??(field==='mode'?'polite':'');
  multi.value='one';
  const toggle=get('mutual');
  toggle.setMutual(!!entry?.mutual);
  get('listener').dispatchEvent(new Event('input'));
  get('status').textContent='';
 }
 cancel.onclick=()=>load(null);
 return {
  get id(){return current;},
  get multiple(){return multi.value==='many';},
  clear(){load(null);},
  row(row,label,remove,entry){
   const edit=document.createElement('button');
   edit.type='button';edit.textContent='수정';
   edit.onclick=()=>{load(entry);title.scrollIntoView?.({block:'start'});};
   row.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:6px';
   label.style.cssText='flex:1 1 135px;min-width:0;overflow-wrap:anywhere';
   const actions=document.createElement('span');
   actions.style.cssText='display:flex;flex:none;gap:5px;margin-left:auto';
   for(const b of [edit,remove])b.style.cssText='width:auto;min-width:48px;padding:8px;white-space:nowrap';
   actions.append(edit,remove);row.append(label,actions);
  }
 };
}
