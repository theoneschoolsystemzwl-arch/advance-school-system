async function visitorChat(host,f,db,id,staff){
 const area=E('div'),message=E('textarea'),status=E('p');message.placeholder='Write a message';message.maxLength=2000;
 const messages=f.db.collection(db,'advanceVisitorRequests',id,'messages');
 async function refresh(){try{const snap=await f.db.getDocsFromServer(messages);area.replaceChildren();for(const doc of snap.docs.sort((a,b)=>(a.data().createdAt?.seconds||0)-(b.data().createdAt?.seconds||0))){const d=doc.data();area.append(E('p',(d.sender==='visitor'?'Visitor':'School')+': '+d.text))}status.textContent=''}catch(e){status.textContent='Chat unavailable: '+(e.code||e.message)}}
 const send=B('Send message',async()=>{const text=message.value.trim();if(!text)return;send.disabled=true;try{await f.db.setDoc(f.db.doc(messages,crypto.randomUUID()),{sender:staff?'school':'visitor',text,createdAt:f.db.serverTimestamp()});message.value='';await refresh()}catch(e){status.textContent=e.code||e.message}finally{send.disabled=false}});
 host.append(E('h3','Chat with school'),area,message,send,B('Refresh chat',refresh),status);await refresh();
}
function visitorEntry(){
 const box=panel('Visitor Panel',false);box.append(B('Apply for Job',()=>visitorForm('Teacher')),B('Apply for Admission',()=>visitorForm('Admission')));const body=E('section');body.className='panel';box.append(body);
 async function load(){body.replaceChildren(E('p','Loading your applications…'));try{const {f,auth,db}=await visitorContext();body.replaceChildren(E('h3','My applications'));let count=0;
 for(const type of ['Teacher','Admission']){const id=auth.currentUser.uid+'-'+type,snap=await f.db.getDocFromServer(f.db.doc(db,'advanceVisitorRequests',id));if(!snap.exists())continue;count++;const r=snap.data(),row=E('section');row.className='panel';row.append(E('h4',type+' · '+r.name),E('p',r.details),E('p','Submitted'));body.append(row);await visitorChat(row,f,db,id,false)}if(!count)body.append(E('p','No submitted applications in this visitor session.'))}catch(e){body.replaceChildren(E('p','Unable to load applications: '+(e.code||e.message)))}}
 box.append(B('Refresh applications',load));load();
}
