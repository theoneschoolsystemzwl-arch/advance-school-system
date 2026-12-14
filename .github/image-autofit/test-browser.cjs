const assert=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try {
 const css=fs.readFileSync(path.join(__dirname,'autofit.css'),'utf8');
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const img=(cls,id,w,h)=>'<img class="'+cls+'" id="'+id+'" style="width:100px;height:100px;border:2px solid gold;object-fit:cover" src="data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="100%" height="100%" fill="red"/></svg>')+'">';
 await page.setContent('<html data-language="ur"><head><style>html body #root#root#root#root#root#root#root .advance-owner-header .toss-owner-compact .owner>.anjum-portrait-version>.avatar{object-fit:cover!important} .advance-school-logo{object-fit:cover!important}</style></head><body><div id="root"><div class="advance-owner-header"><div class="toss-owner-compact"><div class="owner"><div class="anjum-portrait-version">'+img('avatar','portrait',120,400)+'</div></div></div></div>'+img('advance-school-logo','logo',400,120)+img('profile-img','preview',90,290)+img('ad-photo','student',290,90)+img('public-title-portrait','unrelated',400,120)+'</div></body></html>');
 const state=()=>page.evaluate(()=>Object.fromEntries(Array.from(document.images).map(i=>[i.id,{w:i.getBoundingClientRect().width,h:i.getBoundingClientRect().height,fit:getComputedStyle(i).objectFit,pos:getComputedStyle(i).objectPosition}])));
 const before=await state(); await page.addStyleTag({content:css}); const after=await state();
 for(const id of ['portrait','logo','preview','student']){assert.equal(after[id].fit,'contain',id);assert.equal(after[id].pos,'50% 50%',id);assert.equal(after[id].w,before[id].w,id);assert.equal(after[id].h,before[id].h,id);}
 assert.deepEqual(after.unrelated,before.unrelated);
 // A newly-rendered image follows the same rule without JavaScript or a manual crop.
 await page.locator('#root').evaluate((root)=>{let i=document.createElement('img');i.className='advance-school-logo';i.id='new-logo';root.append(i)});
 assert.equal(await page.locator('#new-logo').evaluate(i=>getComputedStyle(i).objectFit),'contain');
 await page.setViewportSize({width:1200,height:900});
 assert.equal(await page.locator('#logo').evaluate(i=>getComputedStyle(i).objectFit),'contain');
 console.log('PASS portrait, wide logo, preview, student photo, dynamic images, mobile/desktop; original frame dimensions and unrelated photo retained');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
