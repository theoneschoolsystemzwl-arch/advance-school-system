const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
const script=fs.readFileSync(__dirname+'/contact.js','utf8');
function mount(cached,boot){
 const strong={textContent:''},link={hidden:true,href:'',querySelector:()=>strong,removeAttribute(k){delete this[k]},setAttribute(k,v){this[k]=v}};
 let tick;
 const ctx={localStorage:{getItem:()=>cached===undefined?null:JSON.stringify(cached)},window:{__advanceBoot:boot,addEventListener(){}},document:{getElementById:()=>link,visibilityState:'visible',addEventListener(){}},setInterval:f=>{tick=f}};
 vm.runInNewContext(script,ctx);
 return {link,strong,update(p){cached=p;tick()}};
}
let a=mount({phone:'0307 8267787'});assert.equal(a.link.href,'https://wa.me/923078267787');
let b=mount({phone:'0312 3456789'});assert.equal(b.link.href,'https://wa.me/923123456789');
b.update({phone:'00000000000'});assert.equal(b.link.hidden,true);assert.equal(b.link.href,undefined);
b.update({phone:'+62 812-3456-7890'});assert.equal(b.link.href,'https://wa.me/6281234567890');
assert.equal(mount({phone:''},{publicBranding:{phone:'0307 8267787'}}).link.hidden,true);
assert.equal(mount(undefined,{publicBranding:{phone:'0301 2345678'}}).link.href,'https://wa.me/923012345678');
assert.equal(mount(undefined,undefined).link.hidden,true);
assert.equal(mount({phone:'javascript:alert(1)'}).link.hidden,true);
assert.equal(mount({phone:'03000000000'}).link.hidden,true);
console.log('PASS independent school owner contacts, updated phone, missing and invalid phone, international number.');
