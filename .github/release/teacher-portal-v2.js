/* Staged teacher portal UI. Not loaded by the live app.
 * Requires a deployed authenticated module API; never falls back to the owner snapshot.
 * Integrator passes the signed-in Firebase user and a same-origin request function. */
(function(root){
 'use strict';
 const modes=['read','write'];
 const tabs=[['settings.school-timing','School Timing']];
 const fields=[['schoolOpen','School Open'],['assemblyTime','Assembly'],['schoolOff','School Off'],['schoolClose','School Close']];
 function visibleTabs(permissions){return tabs.filter(([k])=>modes.includes(permissions?.[k]));}
 function createPortal({host,profile,user,request,logout,permissions,document:doc=root.document}){
   if(!host||!profile?.id||!user||typeof user.getIdToken!=='function'||typeof request!=='function')throw Error('Verified portal context required');
   let epoch=0;
   function el(tag,text){const node=doc.createElement(tag);if(text!==undefined)node.textContent=String(text);return node;}
   function button(text,fn){const b=el('button',text);b.type='button';b.addEventListener('click',fn);return b;}
   async function call(action,body={}){
     const token=await user.getIdToken();
     return request(action,{...body,accountId:profile.id},token);
   }
   function dashboard(){
     epoch++;
     host.replaceChildren(el('h2',profile.name||profile.id),el('p',profile.id+' · '+profile.role));
     const nav=el('nav');nav.setAttribute('aria-label','Authorized modules');
     for(const [key,label] of visibleTabs(permissions))nav.append(button(label,()=>open(key)));
     host.append(nav,button('Logout',()=>{epoch++;logout();}));
     if(!visibleTabs(permissions).length)host.append(el('p','No operational modules currently available.'));
   }
   async function open(key){
     if(!visibleTabs(permissions).some(([k])=>k===key))return;
     const current=++epoch;
     host.replaceChildren(button('Dashboard',dashboard),el('h2','School Timing'),el('p','Loading saved session…'));
     try{
       const value=await call('timing.read');
       if(current!==epoch)return;
       host.replaceChildren(button('Dashboard',dashboard),el('h2','School Timing'),el('p',value.sessionName||'Active session'));
       const editable=value.canWrite===true&&permissions[key]==='write';
       const form=el('form'),inputs={},status=el('p');status.setAttribute('role','status');
       for(const season of ['winter','summer']){
         const section=el('section');section.append(el('h3',season==='winter'?'Winter':'Summer'));
         for(const day of ['regular','friday']){
           section.append(el('h4',day==='regular'?'Regular Days':'Friday'));
           for(const [field,label] of fields){
             const l=el('label',label),input=el('input');input.type='time';input.required=true;
             input.value=value.schoolTimings[season][day][field];input.readOnly=!editable;
             inputs[season+'.'+day+'.'+field]=input;l.append(input);section.append(l);
           }
         }
         form.append(section);
       }
       if(editable){
         const save=el('button','Save School Timing');save.type='submit';form.append(save);
         form.addEventListener('submit',async e=>{
           e.preventDefault();if(save.disabled||current!==epoch)return;
           save.disabled=true;status.textContent='Saving…';
           try{
             const schoolTimings={};
             for(const season of ['winter','summer']){
               schoolTimings[season]={};
               for(const day of ['regular','friday'])schoolTimings[season][day]=Object.fromEntries(fields.map(([f])=>[f,inputs[season+'.'+day+'.'+f].value]));
             }
             const result=await call('timing.write',{sessionId:value.sessionId,expectedRevision:value.revision,schoolTimings});
             if(current!==epoch)return;
             if(result?.ok!==true)throw Error('Save not confirmed');
             value.revision=result.revision;status.textContent='Saved successfully';
           }catch(e){if(current===epoch)status.textContent='Save failed: '+(e.message||'Access denied');}
           finally{save.disabled=false;}
         });
       }else form.append(el('p','Read only'));
       host.append(form,status);
     }catch(e){if(current===epoch)host.replaceChildren(button('Dashboard',dashboard),el('p','Module unavailable: '+(e.message||'Access denied')));}
   }
   dashboard();return {dashboard,open};
 }
 const api={visibleTabs,createPortal};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AdvanceTeacherPortalV2=api;
})(typeof globalThis!=='undefined'?globalThis:this);
