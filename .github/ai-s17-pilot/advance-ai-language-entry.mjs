const {loadModule}=require('cld3-asm');
// Local-only language identification, no network inference.
let factory;
export async function identify(text){
 factory??=loadModule();
 const f=await factory;const detector=f.create(0,1000);
 try{return detector.findLanguage(String(text))}finally{detector.dispose()}
}
