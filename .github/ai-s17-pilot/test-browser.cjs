const {chromium}=require('playwright-core'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=process.argv[2],source=fs.readFileSync(path.join(root,'academic.js'),'utf8'),start=source.indexOf('async function ppSmartEngine(){'),end=source.indexOf('function ppSmartCurrentHost(',start),ai=fs.readFileSync(path.join(__dirname,'advance-free-ai.js'),'utf8');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 try{
 const page=await b.newPage({viewport:{width:390,height:844}});page.on('console',m=>console.log('browser:',m.text().slice(0,300)));page.on('pageerror',e=>console.error('page error',e.message));
 await page.goto('https://toss-school-seventeen.web.app/release-version.json?ocrtest='+Date.now());
 await page.evaluate(code=>{(0,eval)('let ppSmartEnginePromise;'+code+'\nwindow.testOCR=ppSmartRecognize;')},source.slice(start,end));
 await page.evaluate(code=>{(0,eval)(code+'\nwindow.reviewOCR=tossAIReviewOCR;')},ai);
 const result=await page.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=1200;c.height=450;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.fillStyle='#000';g.font='52px Arial';g.fillText('Chapter 1: Plants and animals',35,90);g.fillText('Plants need sunlight and water.',35,180);g.fillText('Animals need food to live.',35,270);
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));const f=new File([blob],'book.png',{type:'image/png'});
  const raw=await window.testOCR([f],'eng',m=>console.log(m));
  const reviewed=await window.reviewOCR(raw+'\nनमस्ते\nselamat pagi');
  return {raw,reviewed};
 });
 console.log(JSON.stringify(result));assert.match(result.raw,/Plants/i);assert.match(result.reviewed.text,/Plants/i);assert.equal(result.reviewed.omitted,2);
 console.log('PASS: actual Chrome OCR from a book image with hosted local worker and data; unsupported language lines skipped');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
