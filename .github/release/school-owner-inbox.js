(async()=>{
  'use strict';
  const release=JSON.parse(document.querySelector('#advance-installed-release').textContent);
  if(release.edition!=='school')return;
  const tr=(en,ur)=>document.documentElement.lang==='ur'?ur:en;
  const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text || ''});
  const sdk='https://www.gstatic.com/firebasejs/10.14.1/';
  const [app,auth,db]=await Promise.all(['firebase-app.js','firebase-auth.js','firebase-firestore.js'].map(file=>import(sdk+file)));
  const root=document.getElementById('root');
  let starting=false;
  async function start(){
    if(starting||!app.getApps().length)return;
    starting=true; observer.disconnect();
    const authentication=auth.getAuth(), database=db.getFirestore();
    let stop=[];
    const banner=make('aside');banner.hidden=true;banner.className='panel';
    const entry=make('button');entry.hidden=true;entry.type='button';
    entry.style.cssText='position:fixed;right:12px;top:8px;z-index:1000';
    document.body.prepend(banner,entry);
    auth.onAuthStateChanged(authentication,user=>{
      stop.forEach(fn=>fn()); stop=[]; banner.hidden=true;entry.hidden=true;
      if(!user)return;
      const current=()=>authentication.currentUser?.uid===user.uid;
      stop.push(db.onSnapshot(db.doc(database,'tossSubscription','access'),snap=>{
        if(!current())return;
        banner.hidden=snap.data()?.readOnly!==true;
        banner.textContent=tr('Read only · Changes cannot be saved.','صرف پڑھنے کی اجازت ہے۔ تبدیلیاں محفوظ نہیں ہو سکتیں۔');
      },()=>{}));
      if(user.uid!==SCHOOL_OWNER_UID)return;
      let messages=[],releases=[],historyError=false,inboxError=false,dialog;
      const storage='toss-inbox:'+release.schoolId+':'+user.uid;
      let seen=new Set();try{seen=new Set(JSON.parse(localStorage.getItem(storage)||'[]'))}catch{}
      const items=()=>[...messages,...releases].sort((a,b)=>b.at-a.at);
      function render(){
        if(!current())return;
        const list=items(),count=list.filter(x=>!seen.has(x.id)).length;
        entry.textContent=tr('Owner messages','اونر پیغامات')+(count?' ('+count+')':'');entry.hidden=false;
        if(!dialog?.open)return;
        dialog.replaceChildren(make('h3',tr('Updates and messages','اپڈیٹس اور پیغامات')));
        if(inboxError||historyError)dialog.append(make('p',tr('Some messages could not be loaded.','کچھ پیغامات لوڈ نہیں ہو سکے۔')));
        for(const item of list){const p=make('p',item.text);p.dir='auto';dialog.append(p)}
        if(!list.length&&!inboxError&&!historyError)dialog.append(make('p',tr('No messages yet','ابھی کوئی پیغام نہیں')));
        const close=make('button',tr('Close','بند کریں'));close.onclick=()=>dialog.close();dialog.append(close);
        list.forEach(x=>seen.add(x.id));try{localStorage.setItem(storage,JSON.stringify([...seen]))}catch{}
        entry.textContent=tr('Owner messages','اونر پیغامات');
      }
      entry.onclick=()=>{dialog=make('dialog');dialog.style.cssText='max-width:min(94vw,450px);max-height:75vh;overflow:auto';document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();render()};
      stop.push(()=>{entry.onclick=null;dialog?.remove()});
      stop.push(db.onSnapshot(db.query(db.collection(database,'tossOwnerInbox'),db.orderBy('sentAt','desc')),s=>{
        messages=s.docs.map(d=>({id:d.id,text:d.data().text,at:d.data().sentAt?.toMillis()||0}));inboxError=false;render()
      },()=>{inboxError=true;render()}));
      async function check(){
        if(!current()||document.hidden)return;
        try{
          const r=await fetch('https://advance-school-system-zwl-2026.web.app/school-release-history.json',{cache:'no-store',credentials:'omit'});
          if(!r.ok)throw Error();const entries=await r.json();
          releases=entries.map(v=>({id:'release:'+v.number,at:Date.parse(v.at),text:tr('New update','نئی اپڈیٹ')+' · v'+v.version+' · '+(v.paid?tr('Paid','پیڈ'):tr('Free','مفت'))+(v.number===release.releaseNumber?' · '+tr('Installed','انسٹال ہو گئی ہے'):'')}));
          historyError=false;
        }catch{historyError=true}render()
      }
      render();check();const timer=setInterval(check,300000);document.addEventListener('visibilitychange',check);
      stop.push(()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check)});
    });
  }
  const observer=new MutationObserver(start);observer.observe(root,{subtree:true,childList:true});start();
})().catch(()=>{});
