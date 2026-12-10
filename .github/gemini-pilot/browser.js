/* Gemini owner-only S17 inline assistant. The real model supplies intents, native TOSS applies them locally. */
const TOSS_GEMINI_ENDPOINT='__CONFIGURED_GEMINI_BACKEND__';
function tossGeminiPrepare(raw){
 if(!tossAIScriptAllowed(raw))throw Error(TOSS_AI_LANGUAGE_MESSAGE);
 let text=tossAIText(raw),refs={},amounts={},refIndex=0,amountIndex=0;
 const words=Object.keys(tossAINumberWords).sort((a,b)=>b.length-a.length).join('|');
 const id=new RegExp('(?:account(?:\\s*(?:number|no\\.?|#))?|ac\\s*#?|student(?:\\s*(?:number|no\\.?|#))?|st\\s*#?|اکاؤنٹ(?:\\s*نمبر)?|اکاونٹ(?:\\s*نمبر)?|طالب علم(?:\\s*نمبر)?|حساب(?:\\s*رقم)?|طالب(?:\\s*رقم)?)\\s*(\\d{1,7}|(?:'+words+')(?:\\s+(?:'+words+'))?)'+'(?=\\s|$|[.؟!,])','giu');
 text=text.replace(id,(all,number)=>{const n=tossAINumberPhrase(number.toLowerCase());if(!Number.isInteger(n)||n<=0||refIndex>=10)throw Error('Invalid account/student number');const kind=/^(st|student|طالب)/iu.test(all)?'ST':'AC',tag='REF_'+String.fromCharCode(65+refIndex++);refs[tag]=kind+n;return (kind==='ST'?'student ':'account ')+tag});
 // Abstract explicit monetary values before the cloud request. Preserve calendar month names.
 text=text.replace(/\b\d[\d,]*(?:\.\d{1,2})?\b/g,value=>{const n=Number(value.replace(/,/g,''));if(!Number.isFinite(n)||amountIndex>=10)throw Error('Invalid number');const tag='AMT_'+String.fromCharCode(65+amountIndex++);amounts[tag]=n;return tag});
 const numberWords=new RegExp('(' + words + ')(?:\\s+(?:'+words+'|hundred|thousand|سو|ہزار|مائة|مئة|ألف|and|اور|و))+','giu');
 text=text.replace(numberWords,(all)=>{if(!/hundred|thousand|سو|ہزار|مائة|مئة|ألف/iu.test(all))return all;const n=tossAINumberPhrase(all.toLowerCase());if(!Number.isFinite(n)||amountIndex>=10)return all;const tag='AMT_'+String.fromCharCode(65+amountIndex++);amounts[tag]=n;return tag});
 if(/@|https?:\/\/|\b(?:\d[\s-]?){7,}\b/u.test(text))throw Error('Personal details are not allowed in Gemini Free.');
 return {text,refs,amounts,raw:tossAIText(raw)};
}
function tossGeminiResolve(data,prepared){
 if(!data||typeof data.message!=='string'||!tossAIScriptAllowed(data.message))throw Error('AI response could not be verified.');
 if(['account','student','payment'].includes(data.kind)){
  const id=prepared.refs[data.reference];if(!id)throw Error('AI did not identify an available reference.');
  if(data.kind==='account'&&/^AC\d+$/.test(id))return {kind:'account',id};
  if(data.kind==='student'&&/^ST\d+$/.test(id))return {kind:'student',id};
  if(data.kind==='payment'&&/^AC\d+$/.test(id)){
   const amount=prepared.amounts[data.amount_ref];if(!Number.isFinite(amount)||amount<=0||amount>10000000||!Number.isInteger(data.month)||data.month<1||data.month>12)throw Error('Payment details incomplete.');
   // The model proposes an action; money is validated against the original local command.
   // Require exactly one explicit account, amount and month, and reject mismatched model output.
   const explicit=tossAIAction(prepared.raw);
   if(explicit?.kind!=='payment'||explicit.id!==id||explicit.month!==data.month||explicit.amount!==amount)throw Error('Please specify one account, month and exact paid amount. Fee rates are not changed by this command.');
   return {kind:'payment',id,month:data.month,year:explicit.year,amount};
  }
  throw Error('Reference type does not match action.');
 }
 if(data.kind==='navigate'&&['dashboard','session','admissions','parents','students','fees','staff','attendance','exams','syllabus','diary'].includes(data.section))return {kind:'navigate',section:data.section};
 if(data.kind==='draft'){if(typeof data.draft!=='string'||!tossAIScriptAllowed(data.draft))throw Error('Draft contains unsupported text.');return {kind:'draft',draft:data.draft}}
 if(data.kind==='reply')return {kind:'reply'};
 throw Error('Unsupported AI action.');
}
async function tossGeminiRequest(body){
 if(!/^https:\/\/[a-z0-9.-]+\.workers\.dev\/intent$/i.test(TOSS_GEMINI_ENDPOINT))throw Error('Free Gemini backend is not connected.');
 if(!owner()||!tossAIAuthorized()||!BOOT.geminiOwnerToken)throw Error('School-17 owner sign-in required.');
 const token=await BOOT.geminiOwnerToken();
 const response=await fetch(TOSS_GEMINI_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(35000)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Gemini unavailable.');return result;
}
async function tossGeminiNative(x,action,close,reply,progress=()=>{},pause=()=>new Promise(r=>setTimeout(r,450))){
 if(!owner()||!tossAIAuthorized()||current()!==x)throw Error('Session changed. Reopen AI.');
 if(action.kind==='payment'){
  if(!ledgerCanPay(x))throw Error('Fee edit permission required.');
  const p=x.familyAccounts?.[action.id];if(!p)throw Error('Account not found in the selected session.');
  const matches=advanceLedgerMonths(x).filter(m=>Number(m.key.slice(5,7))===action.month&&(!action.year||Number(m.key.slice(0,4))===action.year));
  if(matches.length!==1)throw Error('Specify the correct session and month.');
  const month=matches[0].key,preview=advanceLedgerPreview(x,p.number),row=preview?.months.find(r=>r.monthKey===month);
  if(!row)throw Error('No fee record for this month.');
  if(ledgerPending||ledgerSaving)throw Error('Previous payment save pending; do not submit again.');
  if((advanceIdleDirty||document.querySelector('[data-dirty="1"]'))&&!confirm('Discard unsaved changes before opening fee account?'))return;
  progress('1/4 · Opening '+action.id);tossAIAccountOpen(x,action.id);await pause();
  if(!owner()||current()!==x||!ledgerCanPay(x)||ledgerPending||ledgerSaving)throw Error('Session or permission changed; stopped.');
  progress('2/4 · Opening fees · '+row.monthLabel);ownerSettingsOpen=false;ledgerOpenParent(x,p.number);ledgerMonthKey=month;render();await pause();
  const lock=ledgerMonthLock(x,p,row);
  if(lock){if(lock==='Previous month locked'&&ledgerCanUnlock(x)&&ledgerSavedMonth(p,row)&&row.monthKey<ledgerPakistanMonth()){
   if(!confirm('Authorized correction: unlock '+p.number+' · '+row.monthLabel+' for this one payment?')){reply('Locked month unchanged.');return;}
   ledgerCorrection=ledgerMonthKeyFor(x,p,row);render();
  }else{reply(p.number+' · '+row.monthLabel+' · '+lock);return;}}
  const form=document.querySelector('[data-ledger-payment]');if(!form||!form.elements.amount)throw Error('Payment form unavailable.');
  try{
   progress('3/4 · Entering paid amount PKR '+action.amount);form.elements.amount.value=String(action.amount);form.scrollIntoView?.({block:'center'});await pause();
   if(!owner()||current()!==x||!ledgerCanPay(x)||!form.isConnected||Number(form.elements.amount.value)!==action.amount||ledgerPending||ledgerSaving)throw Error('Payment changed or page moved. No payment submitted.');
   progress('4/4 · Confirm amount, account and month to Save.');
   // The native workflow validates account/month, confirms, reconciles, records receipt and waits for cloud save.
   const saved=await ledgerSubmitPayment(form);
   reply(saved===true?p.number+' · '+row.monthLabel+' · PKR '+action.amount+' saved successfully.':'Payment not saved.');
  }finally{if(!ledgerPending&&ledgerCorrection===ledgerMonthKeyFor(x,p,row)){ledgerCorrection=null;render()}}
  return;
 }
 if(action.kind==='account')return tossAIExecuteAction(x,action,close,reply);
 if((advanceIdleDirty||document.querySelector('[data-dirty="1"]'))&&!confirm('Discard unsaved changes?'))return;
 if(action.kind==='student'){
  const e=x.familyEnrollments?.[action.id],record=registry.students?.[action.id];if(!e||!record)throw Error('Student does not exist in the selected session.');
  if(!allowed(e.status==='Leave'?10:8))throw Error('Student view permission required.');
  close();group=1;masterSearchOpen({kind:'student',id:action.id,account:e.account,left:e.status==='Leave'});reply('Student '+action.id+' opened.');return;
 }
 if(action.kind==='navigate'){
  const dest={dashboard:[-1,0],session:[0,0],admissions:[1,6],parents:[1,7],students:[1,8],fees:[2,12],staff:[3,0],attendance:[4,21],exams:[5,26],syllabus:[5,26],diary:[5,26]}[action.section];
  if(!dest)throw Error('Unavailable section.');const [g,n]=dest;
  if(n&&!allowed(n)||g>=0&&!Array.from({length:5},(_,i)=>g*5+i+1).some(i=>allowed(i))&&g!==5)throw Error('Section access denied.');
  // Diary's specific workspace is not connected; no false navigation or publication.
  if(action.section==='diary')throw Error('Diary workspace not connected yet.');
  close();ownerSettingsOpen=false;group=g;tab=n;academicContentOpen=!!n;if(action.section==='syllabus'){advanceExamMode='syllabus';advanceExamStage=1;}render();reply(action.section+' opened.');return;
 }
}
async function tossGeminiWav(blob){
 const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Audio conversion not supported on this phone.');
 const ac=new Audio();try{const decoded=await ac.decodeAudioData(await blob.arrayBuffer()),rate=16000,length=Math.min(Math.floor(decoded.duration*rate),rate*12),pcm=new Int16Array(length),ch=decoded.getChannelData(0);
 for(let i=0;i<length;i++){const value=ch[Math.min(ch.length-1,Math.floor(i*decoded.sampleRate/rate))];pcm[i]=Math.round(Math.max(-1,Math.min(1,value))*32767)}
 const bytes=new ArrayBuffer(44+length*2),v=new DataView(bytes),put=(pos,s)=>[...s].forEach((c,i)=>v.setUint8(pos+i,c.charCodeAt(0)));
 put(0,'RIFF');v.setUint32(4,36+length*2,true);put(8,'WAVE');put(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,length*2,true);for(let i=0;i<length;i++)v.setInt16(44+i*2,pcm[i],true);
 return tossGeminiBase64(new Uint8Array(bytes));
 }finally{await ac.close()}
}
function tossGeminiBase64(bytes){let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out)}
let tossGeminiInline=null;
function tossGeminiOpen(){
 const slot=document.querySelector('[data-toss-gemini-slot]');
 if(!slot||!owner()||!tossAIAuthorized()||!current()){if(tossGeminiInline){tossGeminiInline.dispose();tossGeminiInline=null;}return;}
 const session=current().id;
 if(tossGeminiInline?.session!==session){tossGeminiInline?.dispose();tossGeminiInline=tossGeminiMakeInline(session);}
 if(tossGeminiInline.host.parentNode!==slot)slot.replaceChildren(tossGeminiInline.host);
}
function tossGeminiMakeInline(session){
 const host=document.createElement('section');host.id='toss-gemini';host.className='toss-gemini-inline';host.setAttribute('aria-label','Gemini AI Free');
 host.innerHTML='<div class="gemini-line"><strong title="Gemini AI Free">✦ AI</strong><button type="button" data-g-mic aria-label="Microphone" title="Microphone">🎙</button><input data-g-command dir="auto" aria-label="AI command" placeholder="بولیں یا لکھیں / Ask AI"><button type="button" data-g-send aria-label="Send command" title="Send">➤</button><button type="button" data-g-speaker aria-pressed="true" aria-label="Speaker" title="Speaker">🔊</button><button type="button" data-g-attach aria-label="Attach public book image" title="Attach book image">📎</button><select data-g-lang aria-label="Language"><option value="ur">اردو</option><option value="en">EN</option><option value="ar">AR</option></select><input data-g-image type="file" accept="image/png,image/jpeg,image/webp" hidden></div><div class="gemini-info"><label><input data-g-consent type="checkbox"> Google Gemini اجازت / consent</label><span data-g-status role="status" aria-live="polite">صرف غیر نجی معلومات / No private details</span></div><div data-g-chat aria-live="polite" hidden></div>';
 const q=k=>host.querySelector('[data-g-'+k+']'),status=s=>q('status').textContent=s,close=()=>{};
 let speaker=true,busy=false,rec=null,stream=null,timer=null,disposed=false;
 const guard=()=>{if(disposed||!owner()||!tossAIAuthorized()||current()?.id!==session)throw Error('Session or permission changed.');return current()};
 const say=s=>{if(!speaker||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;try{const u=new SpeechSynthesisUtterance(s);u.lang={ur:'ur-PK',en:'en-US',ar:'ar-SA'}[q('lang').value];speechSynthesis.cancel();speechSynthesis.speak(u)}catch{}};
 const reply=s=>{if(disposed)return;status(s);say(s)};
 const consent=()=>{guard();if(!q('consent').checked)throw Error('Tick Google Gemini consent. Do not send private student names, details, documents or audio. On-screen school data stays local.')};
 const setBusy=v=>{busy=v;q('send').disabled=v;q('mic').disabled=v&&rec?.state!=='recording';q('attach').disabled=v;q('lang').disabled=v;};
 q('speaker').onclick=()=>{speaker=!speaker;q('speaker').setAttribute('aria-pressed',String(speaker));q('speaker').textContent=speaker?'🔊':'🔇';if(!speaker)window.speechSynthesis?.cancel()};
 q('attach').onclick=()=>q('image').click();
 q('image').onchange=()=>{if(q('image').files[0])status('Public book image attached. Enter a syllabus request and Send.')};
 async function send(){
  if(busy||rec?.state==='recording')return;setBusy(true);
  try{
   consent();const x=guard(),prepared=tossGeminiPrepare(q('command').value);let body={consent:true,language:q('lang').value,text:prepared.text};
   const image=q('image').files[0];if(image){if(image.size>1000000)throw Error('Choose a public textbook image under 1 MB.');body.image={mimeType:image.type,data:tossGeminiBase64(new Uint8Array(await image.arrayBuffer()))};}
   status('Gemini is thinking…');const data=await tossGeminiRequest(body);guard();if(current()!==x)throw Error('Session changed. Ask again.');
   const action=tossGeminiResolve(data,prepared);q('image').value='';
   if(action.kind==='reply'){reply(data.message);return;}
   if(action.kind==='draft'){q('chat').hidden=false;q('chat').textContent=action.draft;reply('Draft ready · review before copying into syllabus or diary.');return;}
   // Native fee confirmation remains mandatory. Read-only navigation executes immediately.
   await tossGeminiNative(x,action,close,reply,status);guard();
  }catch(e){status(e.message||'Gemini error');}finally{setBusy(false)}
 }
 q('send').onclick=send;q('command').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();send()}});
 q('mic').onclick=async()=>{if(rec?.state==='recording'){rec.stop();return}if(busy)return;try{
  consent();if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Microphone unavailable on this device. Type a command.');
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});guard();
  const chunks=[];rec=new MediaRecorder(stream);rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onstop=async()=>{clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());if(disposed)return;setBusy(true);q('mic').textContent='🎙';try{status('Gemini is transcribing…');const data=await tossGeminiRequest({consent:true,language:q('lang').value,text:'',audio:{mimeType:'audio/wav',data:await tossGeminiWav(new Blob(chunks,{type:rec.mimeType}))}});guard();if(!tossAIScriptAllowed(data.message))throw Error(TOSS_AI_LANGUAGE_MESSAGE);q('command').value=data.message;status('Heard: '+data.message);setBusy(false);await send();}catch(e){status(e.message)}finally{setBusy(false)}};
  rec.start();q('mic').textContent='■';status('Recording… tap stop when finished (12s max)');timer=setTimeout(()=>{if(rec?.state==='recording')rec.stop()},12000);
 }catch(e){stream?.getTracks().forEach(t=>t.stop());status(e.message)}};
 return {host,session,dispose(){disposed=true;clearTimeout(timer);if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(t=>t.stop());window.speechSynthesis?.cancel();host.remove();}};
}
// The school renders the dashboard/workspace repeatedly. Reattach the existing controller, preserving the status and input.
if(typeof MutationObserver!=='undefined'){
 const mount=()=>tossGeminiOpen();const root=document.querySelector('#root');
 if(root){new MutationObserver(mount).observe(root,{childList:true,subtree:true});mount();}
 else document.addEventListener('DOMContentLoaded',()=>{const r=document.querySelector('#root');if(r)new MutationObserver(mount).observe(r,{childList:true,subtree:true});mount()},{once:true});
}
