(() => {
  'use strict';
  const release = JSON.parse(document.querySelector('#advance-installed-release').textContent);
  if (release.edition !== 'master') return;
  const words = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen'];
  const tr = (en, ur) => document.documentElement.lang === 'ur' ? ur : en;
  const make = (tag, text) => Object.assign(document.createElement(tag), {textContent:text || ''});
  const scope = 'https://www.googleapis.com/auth/datastore';
  let library;
  function googleLibrary() {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    if (!library) library = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.onload = resolve;
      script.onerror = () => { library = null; script.remove(); reject(Error('Google sign-in unavailable')); };
      document.head.append(script);
    });
    return library;
  }
  function mount() {
    const host = document.querySelector('#owner-settings');
    if (!host || host.querySelector('[data-master-school-controls]') || !window.owner?.() || !window.AdvancePasswordAvailable?.()) return;
    const panel = make('section'); panel.dataset.masterSchoolControls = '1'; panel.className = 'panel section';
    panel.append(make('h3', tr('School subscriptions and messages','سکول سبسکرپشن اور پیغامات')));
    const school = make('select');
    for (const word of words) school.append(new Option('School ' + word, 'toss-school-' + word.toLowerCase()));
    const client = make('input'); client.placeholder = 'Google OAuth Web client ID';
    client.value = localStorage.getItem('toss-master-oauth-client') || '';
    const connect = make('button', tr('Connect Google administrator','گوگل ایڈمن سے منسلک کریں'));
    const body = make('div'), status = make('p'); status.setAttribute('role','status');
    panel.append(school, client, connect, status, body); host.append(panel);
    let token = '', expiry = 0, generation = 0, activeWrite = false;
    const authorized = () => panel.isConnected && window.owner?.() && window.AdvancePasswordAvailable?.();
    async function api(project,path,options = {}) {
      if (!authorized() || !token || Date.now() >= expiry) throw Error(tr('Connect the administrator again.','ایڈمن دوبارہ منسلک کریں۔'));
      const response = await fetch('https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents'+(path===':commit'?path:'/'+path),{
        ...options, headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}, cache:'no-store'
      });
      if (response.status === 404 && !options.method) return null;
      if (!response.ok) throw Error('Google Cloud · '+response.status);
      return response.json();
    }
    async function draw() {
      const project=school.value, seq=++generation;
      body.replaceChildren(); status.textContent=tr('Loading…','لوڈ ہو رہا ہے…');
      try {
        const [access, paid] = await Promise.all(['access','paid'].map(id=>api(project,'tossSubscription/'+id)));
        if (generation!==seq || !authorized()) return;
        const readOnly=access?.fields?.readOnly?.booleanValue===true;
        const keys=(paid?.fields?.features?.arrayValue?.values||[]).map(x=>x.stringValue);
        status.textContent=school.selectedOptions[0].text+' · '+(readOnly?tr('Read only','صرف پڑھنے کی اجازت'):tr('Read and write','پڑھنے اور لکھنے کی اجازت'));
        function action(label, fn) {
          const b=make('button',label); b.type='button'; body.append(b);
          b.onclick=async()=>{
            if (activeWrite || seq!==generation || !authorized()) return;
            activeWrite=true; school.disabled=true; connect.disabled=true; b.disabled=true;
            try { await fn(); await draw(); }
            catch(e){status.textContent=e.message; b.disabled=false}
            finally{activeWrite=false;school.disabled=false;connect.disabled=false}
          };
        }
        function patch(id, old, fields) {
          const qs=new URLSearchParams(old?{'currentDocument.updateTime':old.updateTime}:{'currentDocument.exists':'false'});
          Object.keys(fields).forEach(k=>qs.append('updateMask.fieldPaths',k));
          return api(project,'tossSubscription/'+id+'?'+qs,{method:'PATCH',body:JSON.stringify({fields})});
        }
        action(readOnly?tr('Restore editing','تبدیلی کی اجازت بحال کریں'):tr('Make read only','صرف پڑھنے کی اجازت دیں'),async()=>{
          if (confirm(school.selectedOptions[0].text+' · '+(readOnly?'Restore editing?':'Block school data writes?')))
            await patch('access',access,{readOnly:{booleanValue:!readOnly}});
        });
        const features=make('input'); features.value=keys.join(', '); features.placeholder='sms-alerts, reports';
        const fl=make('label',tr('Approved paid feature IDs','منظور شدہ پیڈ فیچرز'));fl.append(features);body.append(fl);
        action(tr('Save paid approvals','پیڈ منظوری محفوظ کریں'),async()=>{
          const ids=[...new Set(features.value.split(',').map(x=>x.trim()).filter(Boolean))];
          if(ids.length>100 || ids.some(x=>!(/^[a-z][a-z0-9-]{0,59}$/).test(x))) throw Error('Invalid feature ID');
          await patch('paid',paid,{features:{arrayValue:{values:ids.map(stringValue=>({stringValue}))}}});
        });
        const message=make('textarea');message.maxLength=1500;
        const ml=make('label',tr('Private message to this Owner','اس اونر کے لیے نجی پیغام'));ml.append(message);body.append(ml);
        const messageId=crypto.randomUUID();
        action(tr('Send message','پیغام بھیجیں'),async()=>{
          const text=message.value.trim();if(!text)throw Error(tr('Enter a message.','پیغام لکھیں۔'));
          const fieldPath='projects/'+project+'/databases/(default)/documents/tossOwnerInbox/'+messageId;
          await api(project,':commit',{method:'POST',body:JSON.stringify({writes:[{update:{name:fieldPath,fields:{text:{stringValue:text}}},currentDocument:{exists:false},updateTransforms:[{fieldPath:'sentAt',setToServerValue:'REQUEST_TIME'}]}]})});
        });
      }catch(e){if(seq===generation)status.textContent=e.message}
    }
    connect.onclick=async()=>{
      const id=client.value.trim();
      if(!/^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(id)){status.textContent='Enter the Google Web client ID for the Master site.';return}
      try{
        await googleLibrary(); if(!authorized())return;
        window.google.accounts.oauth2.initTokenClient({client_id:id,scope,include_granted_scopes:false,
          callback:r=>{if(!authorized())return;if(!r.access_token){status.textContent='Google authorization failed';return}
            token=r.access_token;expiry=Date.now()+(Number(r.expires_in)-30)*1000;localStorage.setItem('toss-master-oauth-client',id);draw()},
          error_callback:()=>{status.textContent='Google sign-in closed or unavailable'}
        }).requestAccessToken();
      }catch(e){status.textContent=e.message}
    };
    school.onchange=()=>{if(token)draw()};
  }
  new MutationObserver(mount).observe(document.querySelector('#root'),{subtree:true,childList:true});mount();
})();
