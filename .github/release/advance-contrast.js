/* Text-only contrast safety net, shared by Master and all school editions. */
(function(){
 'use strict';
 const minRatio=4.5, white=[255,255,255,1], black=[0,0,0,1];
 const luma=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
 const over=(f,b)=>[...f.slice(0,3).map((x,i)=>x*f[3]+b[i]*(1-f[3])),1];
 const ratio=(f,b)=>{const a=luma(over(f,b)),d=luma(b);return (Math.max(a,d)+.05)/(Math.min(a,d)+.05);};
 const weakest=(f,bgs)=>Math.min(...bgs.map(b=>ratio(f,b)));
 const choose=(f,bgs)=>weakest(f,bgs)>=minRatio ? null : (weakest(white,bgs)>=weakest(black,bgs)?white:black);
 if(typeof module!=='undefined'&&module.exports){module.exports={over,ratio,choose,weakest};return;}
 const attr='data-advance-text-contrast', prop='--advance-text-contrast-color';
 const shadowAttr='data-advance-text-contrast-shadow';
 const roots='#root,#dialog,#toast,#advance-member-page', screen=matchMedia('screen');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)return;
 const parsed=new Map();
 function color(s){
   if(!s)return null;
   if(parsed.has(s))return parsed.get(s);
   if(!CSS.supports('color',s))return null;
   ctx.clearRect(0,0,1,1);ctx.fillStyle=s;ctx.fillRect(0,0,1,1);
   const p=ctx.getImageData(0,0,1,1).data, v=[p[0],p[1],p[2],p[3]/255];
   if(parsed.size>512)parsed.clear();
   parsed.set(s,v);return v;
 }
 function samples(style,parent){
   const bg=color(style.backgroundColor),base=bg&&bg[3]>0?parent.map(p=>over(bg,p)):parent;
   const image=style.backgroundImage||'none';
   // CSS gradients contain resolved RGB/modern color functions. Use actual stop colors rather than theme name.
   const layers=[];let depth=0,start=0;
   for(let i=0;i<image.length;i++){
     if(image[i]==='(')depth++;else if(image[i]===')')depth--;
     else if(image[i]===','&&!depth){layers.push(image.slice(start,i));start=i+1;}
   }
   layers.push(image.slice(start));
   let result=base;
   for(const layer of layers.reverse()){
     if(!layer.includes('gradient('))continue;
     const tokens=layer.match(/(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|#[\da-f]{3,8}\b|\btransparent\b/gi)||[];
     const stops=tokens.map(color).filter(Boolean);
     if(!stops.length)continue;
     const all=[];
     for(const p of result)for(const stop of stops)all.push(over(stop,p));
     all.sort((a,b)=>luma(a)-luma(b));
     result=all.length===1?all:[all[0],all[all.length-1]];
   }
   return result;
 }
 const marked=new Map();
 let queued=false,observer;
 const opt={subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden','open','aria-pressed','data-advance-theme','data-toss-school-theme','data-language','data-toss-design','data-toss-design-theme']};
 const observed=()=>observer.observe(document.documentElement,opt);
 function clear(){
   for(const [el,original] of marked){
     if(original&&el.style.getPropertyValue('color')===original.applied&&el.style.getPropertyPriority('color')==='important')el.style.setProperty('color',original.color,original.priority);
     el.removeAttribute(attr);el.removeAttribute(shadowAttr);
     el.style.removeProperty(prop);
     if(!el.getAttribute('style'))el.removeAttribute('style');
   }
   marked.clear();
 }
 function scan(){
   queued=false;if(!screen.matches)return;
   observer.disconnect();
   try{
     clear();
     const pending=[];
     const bgMap=new WeakMap(), computed=new WeakMap();
     function style(el){let s=computed.get(el);if(!s){s=getComputedStyle(el);computed.set(el,s);}return s;}
     function background(el){
       if(!el)return [white];
       let v=bgMap.get(el);if(v)return v;
       v=samples(style(el),background(el.parentElement));bgMap.set(el,v);return v;
     }
     function walk(el, inheritedOverride){
       if(!el||el.nodeType!==1||el.matches('svg,script,style,template,noscript,canvas,img,video,iframe,[hidden],input[type=hidden]'))return;
       const s=style(el);
       if(s.display==='none'||s.visibility==='hidden'||s.visibility==='collapse'||s.opacity==='0')return;
       const direct=[...el.childNodes].some(n=>n.nodeType===3&&n.nodeValue.trim());
       const control=el.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=hidden]),select,textarea');
       let currentOverride=inheritedOverride;
       if(direct||control){
         const f=color(s.color),bgs=background(el);
         if(f&&f[3]>0){
           const pick=choose(f,bgs);
           // Preserve all already-readable semantic colors, even if an ancestor is corrected.
           // Explicitly pin such child text only where an ancestor override could leak into it.
           const selected=pick||(inheritedOverride?f:null);
           if(selected){
             pending.push({el,value:'rgb('+selected.slice(0,3).join(',')+')',shadow:!!pick&&weakest(selected,bgs)<minRatio});
             currentOverride=true;
           }
         }
       }
       for(const child of el.children)walk(child,currentOverride);
     }
     for(const root of document.querySelectorAll(roots)){
       if(root.tagName==='DIALOG'&&!root.open)continue;
       walk(root,false);
     }
     for(const {el,value,shadow} of pending){
       let original=null;
       if(el.style.getPropertyPriority('color')==='important'){
         original={color:el.style.getPropertyValue('color'),priority:'important'};
         el.style.setProperty('color',value,'important');original.applied=el.style.getPropertyValue('color');
       }
       el.style.setProperty(prop,value);
       el.setAttribute(attr,'');
       if(shadow)el.setAttribute(shadowAttr,value==='rgb(255,255,255)'?'dark':'light');
       marked.set(el,original);
     }
   }catch(e){console.warn('Text contrast check:',e);}
   finally{observed();}
 }
 function schedule(){if(!queued){queued=true;requestAnimationFrame(scan);}}
 observer=new MutationObserver(schedule);
 observed();schedule();
 window.addEventListener('resize',schedule,{passive:true});
 window.addEventListener('pageshow',schedule,{passive:true});
 document.addEventListener('change',schedule,true);
 screen.addEventListener?.('change',schedule);
 window.addEventListener('beforeprint',()=>{observer.disconnect();try{clear();}finally{observed();}});
 window.addEventListener('afterprint',schedule);
})();
