/* Gemini owner-only S17 pilot. The real model supplies intents, native TOSS applies them locally. */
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
 return {text,refs,amounts};
}
function tossGeminiResolve(data,prepared){
 if(!data||typeof data.message!=='string'||!tossAIScriptAllowed(data.message))throw Error('AI response could not be verified.');
 if(['account','student','payment'].includes(data.kind)){
  const id=prepared.refs[data.reference];if(!id)throw Error('AI did not identify an available reference.');
  if(data.kind==='account'&&/^AC\d+$/.test(id))return {kind:'account',id};
  if(data.kind==='student'&&/^ST\d+$/.test(id))return {kind:'student',id};
  if(data.kind==='payment'&&/^AC\d+$/.test(id)){
   const amount=prepared.amounts[data.amount_ref];if(!Number.isFinite(amount)||amount<=0||amount>10000000||!Number.isInteger(data.month)||data.month<1||data.month>12)throw Error('Payment details incomplete.');
   return {kind:'payment',id,month:data.month,year:null,amount};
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
function tossGeminiNative(x,action,close,reply){
 if(!owner()||!tossAIAuthorized()||current()!==x)throw Error('Session changed. Reopen AI.');
 if(action.kind==='payment')throw Error('Read-only pilot: fee changes disabled until the live Gemini test is verified.');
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
function tossGeminiOpen(){
 if(!owner()||!tossAIAuthorized())return toast('Owner only Gemini pilot.');const x=current();if(!x)return toast('Create a session first.');
 showDialog('TOSS · Gemini AI Pilot','<section id="toss-gemini" class="toss-ai-voice"><div class="toss-ai-orb">✦</div><h3>Gemini AI · Free pilot</h3><p data-g-status role="status">Owner-only TEST MODE. No fees or school records will be changed. Gemini connection is verified only when a real reply appears. Use synthetic commands only.</p><div data-g-chat aria-live="polite"></div><select data-g-lang><option value="ur">اردو</option><option value="en">English</option><option value="ar">العربية</option></select><textarea data-g-command rows="3" dir="auto" placeholder="اپنا حکم لکھیں یا بولیں"></textarea><label class="toss-ai-consent"><input data-g-consent type="checkbox"> I understand free Gemini may process my test text, voice and public book image. No real student names, details or private records.</label><div class="toss-ai-voice-controls"><button data-g-mic>🎙<small>Record test</small></button><button data-g-speaker aria-pressed="true">🔊<small>Speaker</small></button></div><input data-g-image type="file" accept="image/png,image/jpeg,image/webp"><button data-g-send class="primary">Send to Gemini</button><p>Public textbook images produce reviewable drafts only.</p></section>',false);
 const host=document.querySelector('#toss-gemini'),q=k=>host.querySelector('[data-g-'+k+']'),status=s=>q('status').textContent=s,close=()=>document.querySelector('#dialog')?.close();
 let speaker=true,busy=false,rec=null,stream=null,timer=null;
 const say=s=>{if(!speaker||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;const u=new SpeechSynthesisUtterance(s);u.lang={ur:'ur-PK',en:'en-US',ar:'ar-SA'}[q('lang').value];speechSynthesis.cancel();speechSynthesis.speak(u)};
 const reply=s=>{if(host.isConnected){let p=document.createElement('p');p.dir='auto';p.textContent=s;q('chat').append(p);status('Gemini response received');}else toast(s);say(s)};
 const consent=()=>{if(!q('consent').checked)throw Error('Confirm the free AI privacy notice first.')};
 q('speaker').onclick=()=>{speaker=!speaker;q('speaker').setAttribute('aria-pressed',String(speaker));q('speaker').innerHTML=(speaker?'🔊':'🔇')+'<small>Speaker</small>';if(!speaker)window.speechSynthesis?.cancel()};
 q('send').onclick=async()=>{if(busy)return;busy=true;q('send').disabled=true;try{
  consent();const prepared=tossGeminiPrepare(q('command').value);let body={consent:true,language:q('lang').value,text:prepared.text};
  const image=q('image').files[0];if(image){if(image.size>1000000)throw Error('Choose a public textbook image under 1 MB.');body.image={mimeType:image.type,data:tossGeminiBase64(new Uint8Array(await image.arrayBuffer()))};}
  if(!confirm('Send ONLY the following non-sensitive test prompt to Gemini Free?\n\n'+prepared.text+(image?'\nPublic textbook image attached.':'')))return;
  status('Gemini is thinking…');const data=await tossGeminiRequest(body);if(!host.isConnected||current()!==x)throw Error('Session changed.');
  const action=tossGeminiResolve(data,prepared);reply(data.message);
  if(action.kind==='reply')return;if(action.kind==='draft'){q('command').value=action.draft;reply('Draft ready. Review before copying into your syllabus or diary.');return}
  if(action.kind==='payment'){reply('Gemini understood the fee action. Test mode does not save fees.');return;}
  const description=action.kind==='payment'?action.id+' · Month '+action.month+' · PKR '+action.amount:action.id||action.section;
  if(!confirm('Apply this Gemini action in your school?\n'+description))return;
  await tossGeminiNative(x,action,close,reply);
 }catch(e){status(e.message||'Gemini error');}finally{busy=false;q('send').disabled=false}};
 q('mic').onclick=async()=>{if(rec&&rec.state==='recording'){rec.stop();return}if(busy)return;try{
  consent();if(!confirm('Record your non-sensitive TEST command and send your voice audio to Google Gemini for transcription? Do not mention actual student information.'))return;
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Microphone recording not supported. Type a test command.');
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});if(!host.isConnected){stream.getTracks().forEach(t=>t.stop());return}
  const chunks=[];rec=new MediaRecorder(stream);rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onstop=async()=>{clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());if(!host.isConnected)return;busy=true;q('mic').innerHTML='🎙<small>Record test</small>';try{status('Gemini is transcribing…');const data=await tossGeminiRequest({consent:true,language:q('lang').value,text:'',audio:{mimeType:'audio/wav',data:await tossGeminiWav(new Blob(chunks,{type:rec.mimeType}))}});if(!host.isConnected)return;if(!tossAIScriptAllowed(data.message))throw Error(TOSS_AI_LANGUAGE_MESSAGE);q('command').value=data.message;status('Review transcript, then Send.');}catch(e){status(e.message)}finally{busy=false}};
  rec.start();q('mic').innerHTML='■<small>Stop recording</small>';status('Recording (up to 12 seconds)…');timer=setTimeout(()=>{if(rec?.state==='recording')rec.stop()},12000);
 }catch(e){stream?.getTracks().forEach(t=>t.stop());status(e.message)}};
 document.querySelector('#dialog')?.addEventListener('close',()=>{clearTimeout(timer);if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(t=>t.stop());},{once:true});
}
