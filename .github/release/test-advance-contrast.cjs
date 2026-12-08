const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const {chromium}=require('playwright'),vm=require('node:vm');
const root=process.argv[2],here=__dirname;
const code=fs.readFileSync(path.join(here,'advance-contrast.js'),'utf8');
const math=require(path.join(here,'advance-contrast.js'));
assert.ok(math.ratio([255,255,255,1],[16,29,40,1])>15);
assert.deepEqual(math.choose([16,70,88,1],[[16,29,40,1]]),[255,255,255,1]);
assert.deepEqual(math.choose([255,255,255,1],[[234,251,255,1]]),[0,0,0,1]);
assert.equal(math.choose([255,218,119,1],[[16,29,40,1]]),null);
const css=['styles.css','academic.css','language.css','compact.css'].map(n=>fs.readFileSync(path.join(root,n),'utf8')).join('\n');
const html='<!DOCTYPE html><html data-language="en"><head><style>'+css+'</style></head><body><div id="root"><section class="advance-exam"><dl class="exam-overview"><div><dt id="session">Session</dt><dd id="year">2026</dd></div><div><dt>Class</dt><dd>Nursery</dd></div></dl><div data-exam-cards><header class="exam-identity"><div class="exam-details"><strong id="name">Example</strong><small id="father">Father <b>Example</b></small><small>Class <b>Nursery</b></small></div></header></div><div class="exam-cumulative"><section class="exam-term-tile"><div class="exam-summary-row"><span id="term">Term One</span></div></section><section class="exam-overall-tile"><div class="exam-summary-row"><span id="total">Overall</span></div></section></div><div style="background:#111b26;color:#111b26!important"><span id="bad" style="color:inherit">Bad text</span></div><div style="background:#ffffee;color:#ffffee"><span id="badlight">Light text</span></div><div style="background:#fff;color:#111" id="good">Good text <span style="background:#202020;color:#222" id="nestedbad">Nested text</span></div><div id="inline" style="background:#101010;color:#111!important">Inline</div><div style="background:linear-gradient(140deg,#111,#202020);color:#111"><span id="gradient">Gradient text</span></div><button class="primary" id="button">Save</button><input id="input" value="50"></section></div><dialog id="dialog"></dialog><div id="toast"></div><script>'+code+'</script></body></html>';
const themes=JSON.parse(fs.readFileSync(path.join(here,'advance-theme-palettes.json'),'utf8')).map(p=>p.id);
const themeFamilies=Object.fromEntries(JSON.parse(fs.readFileSync(path.join(here,'advance-theme-palettes.json'),'utf8')).map(p=>[p.id,p.style]));
(async()=>{
 const executablePath=process.env.CONTRAST_CHROME||execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim();
 const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:400,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent(html);const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const colors=()=>page.evaluate(()=>Object.fromEntries(['session','year','name','father','term','total','bad','badlight','good','nestedbad','gradient','inline','button','input'].map(id=>[id,getComputedStyle(document.getElementById(id)).color])));
  for(const theme of themes){
   await page.evaluate(({id,family})=>{const d=document.documentElement.dataset;if(id==='basic'){delete d.advanceTheme;delete d.advanceFamily;}else{d.advanceTheme=id;d.advanceFamily=family;}},{id:theme,family:themeFamilies[theme]});
   await settle();const v=await colors();
   // Verify readability against the actual nearest visible background; the new
   // theme may preserve intentional exam status surface colors.
   const samples=await page.evaluate(()=>['session','year','name','father','term','total','button','input'].map(id=>{
     const el=document.getElementById(id),fg=getComputedStyle(el).color;
     let p=el,bg='rgb(255, 255, 255)';
     while(p){const s=getComputedStyle(p);if(s.backgroundColor!=='rgba(0, 0, 0, 0)'&&s.backgroundColor!=='transparent'){bg=s.backgroundColor;break;}p=p.parentElement;}
     return {id,fg,bg};
   }));
   for(const a of samples){const rgb=x=>[...x.matchAll(/[\d.]+/g)].map(m=>Number(m[0])).slice(0,3).concat(1);assert.ok(math.ratio(rgb(a.fg),rgb(a.bg))>=4.5,theme+' '+a.id+': '+JSON.stringify(a));}
   for(const id of ['bad','nestedbad','gradient','inline'])assert.equal(v[id],'rgb(255, 255, 255)',theme+' '+id);
   assert.equal(v.badlight,'rgb(0, 0, 0)',theme);
   assert.equal(v.good,'rgb(17, 17, 17)',theme);
  }
  await page.evaluate(()=>document.getElementById('bad').parentElement.style.background='#fff');await settle();
  assert.equal((await colors()).bad,'rgb(17, 27, 38)');
  await page.evaluate(()=>document.getElementById('inline').style.background='#fff');await settle();
  assert.equal((await colors()).inline,'rgb(17, 17, 17)');
  assert.deepEqual(errors,[]);
  console.log('All 12 themes, nested dark/light, gradients, inline important, live background changes and original readable colors verified.');

  // Both private and public dashboard cards inherit the same active palette in all themes.
  const dashboardMarkup="<section class=\"royal-dashboard\"><div class=\"royal-gallery\"><div class=\"royal-gallery-head\"><b>LIVE SCHOOL GALLERY</b><span>AUTO PLAY</span></div><div id=\"royal-motion-stage\"><article class=\"royal-motion five-royal-card\" data-tone=\"green\"><div class=\"royal-ribbon\">STUDENTS</div><div class=\"royal-face\"><div class=\"royal-portrait\">S</div><div class=\"royal-text\"><strong>Student count</strong><small>Recorded today</small></div></div><div class=\"royal-result\">SCHOOL RECORD</div><div class=\"royal-progress\"></div></article></div></div><div class=\"royal-intro\">LIVE SCHOOL INTELLIGENCE</div><div class=\"unified-dashboard-grid\"><section class=\"royal-panel five-detail unified-panel\"><h3>Attendance</h3><div class=\"royal-ring\" style=\"--present:75%\"><strong>75%</strong><small>Present</small></div><div class=\"royal-kpi royal-red\"><strong>4</strong><small>Absent</small></div><div class=\"royal-table\"><div><b>Class</b><b>Count</b></div><div><span>Nursery</span><span>10</span></div></div><div class=\"unified-track gender\"><i style=\"width:40%\"></i><i style=\"width:30%\"></i><i style=\"width:10%\"></i></div><div class=\"five-detail-row\"><div class=\"five-detail-photo\">A</div><b>Sample</b><strong>10</strong></div></section></div></section><section class=\"royal-dashboard advance-public-news\"><article class=\"royal-motion advance-public-card\"><div class=\"royal-ribbon\">NEWS</div><div class=\"royal-face\"><div class=\"royal-text\"><strong>School news</strong><small>Public update</small></div></div><div class=\"royal-result\">SCHOOL UPDATE</div></article></section><div id=\"palette\" style=\"border:1px solid var(--dashboard-edge);background-color:var(--dashboard-accent);color:var(--dashboard-ink);box-shadow:var(--dashboard-shadow)\"></div>";
  await page.setViewportSize({width:390,height:900});
  await page.setContent('<!DOCTYPE html><html data-language="en"><head><style>'+css+'</style></head><body><div id="root">'+dashboardMarkup+'</div><dialog id="dialog" open><form data-five-settings><fieldset class="five-config"><legend>Slide settings</legend><label><input type="checkbox" checked> Attendance</label></fieldset></form></dialog></body></html>');
  const dashboardColors=()=>page.evaluate(()=>{
    const style=q=>getComputedStyle(document.querySelector(q));
    const palette=style('#palette');
    const panels=['.royal-dashboard','.royal-gallery','.five-royal-card','.unified-panel','.advance-public-card','.five-config'];
    return {edge:palette.borderTopColor,accent:palette.backgroundColor,shadow:palette.boxShadow,edges:panels.map(q=>style(q).borderTopColor),shadows:panels.map(q=>style(q).boxShadow),privateBg:style('.five-royal-card').backgroundColor,publicBg:style('.advance-public-card').backgroundColor,panelBg:style('.unified-panel').backgroundColor,raisedBg:style('.royal-gallery').backgroundColor,fill:style('.unified-track i').backgroundColor,ink:palette.color,privateInk:style('.five-royal-card .royal-text strong').color,publicInk:style('.advance-public-card .royal-text strong').color,ringInk:style('.royal-ring strong').color};
  });
  const palettes=new Set();
  for(const theme of themes){
    await page.evaluate(({id,family})=>{const d=document.documentElement.dataset;if(id==='basic'){delete d.advanceTheme;delete d.advanceFamily;}else{d.advanceTheme=id;d.advanceFamily=family;}},{id:theme,family:themeFamilies[theme]});
    const v=await dashboardColors(),label=theme+' '+JSON.stringify(v);
    assert.ok(v.edges.every(e=>e===v.edge),label);
    assert.ok(v.shadows.every(e=>e===v.shadow),label);
    assert.equal(v.privateBg,v.publicBg,label);
    assert.equal(v.fill,v.accent,label);
    assert.equal(v.privateInk,v.ink,label);assert.equal(v.publicInk,v.ink,label);assert.equal(v.ringInk,v.ink,label);
    assert.notEqual(v.privateBg,v.raisedBg,label);palettes.add(v.accent);
  }
  assert.equal(palettes.size,12,'Every selected theme generates its own dashboard palette');
  // Numbered-school Basic colors are inherited rather than falling back to Master green.
  await page.evaluate(()=>{const h=document.documentElement;delete h.dataset.advanceTheme;h.dataset.tossSchoolTheme='S17';h.style.setProperty('--paper','#071521');h.style.setProperty('--ink','#f4f4f3');h.style.setProperty('--deep','#f5cb63');h.style.setProperty('--gold','#f3c45d');});
  const child=await dashboardColors();
  assert.equal(child.edge,'rgb(243, 196, 93)');assert.equal(child.ink,'rgb(244, 244, 243)');assert.ok(child.edges.every(e=>e===child.edge));assert.equal(child.privateBg,child.publicBg);
  console.log('Dashboard themes: 12 live palettes, matching public/private cards, charts, settings, borders, shadows, and numbered-school Basic verified.');

  // Validate both animated slide components using actual staged CSS.
  await page.evaluate(()=>{for(const el of document.querySelectorAll('.five-royal-card,.advance-public-card'))el.style.setProperty('--motion-seconds','8s')});
  for(const motion of ["fly","fly-left","run-ltr","run-rtl","run-up","run-down","flip","flip-y","zoom","zoom-out","fade","bounce","still"]){
    await page.evaluate(m=>{for(const el of document.querySelectorAll('.five-royal-card,.advance-public-card'))el.dataset.motion=m},motion);
    const results=await page.evaluate(()=>[...document.querySelectorAll('.five-royal-card,.advance-public-card')].map(el=>{const s=getComputedStyle(el);return [s.animationName,s.animationDuration,s.animationIterationCount]}));
    for(const [name,duration,iterations] of results){
      assert.equal(name,motion==='still'?'none':'toss-slide-'+motion,motion);
      if(motion.startsWith('run-')){assert.equal(duration,'8s',motion);assert.equal(iterations,'infinite',motion)}
    }
  }
  await page.evaluate(()=>{for(const el of document.querySelectorAll('.five-royal-card,.advance-public-card'))el.dataset.motion='run-ltr'});
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.five-royal-card,.advance-public-card')].map(el=>getComputedStyle(el).animationName)),['none','none']);
  await page.emulateMedia({reducedMotion:'no-preference'});
  console.log('Dashboard motions: all selections, continuous 8-second loops and reduced-motion behavior verified.');

  // Test the actual staged Class Result renderer and CSS at mobile/desktop widths.
  const academic=fs.readFileSync(path.join(root,'academic.js'),'utf8');
  const start=academic.indexOf('let advanceExamMode='),end=academic.indexOf('function examReportSelect(',start);
  assert.ok(start>=0&&end>start,'Class Result production module is present');
  const esc=v=>String(v??'').replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
  const sandbox=vm.createContext({window:{},document:{addEventListener(){}},esc});
  vm.runInContext(academic.slice(start,end),sandbox);
  const names=['English','Urdu','Mathematics','Computer Science','Islamic Studies','General Knowledge','Science','Social Studies','Pakistan Studies','Physics','Chemistry','Biology','Arabic','History','Geography','Literature'];
  for(const width of [320,360,390,520,768,1100,1440]){
   await page.setViewportSize({width,height:900});
   for(const n of [3,4,6,8,12,16]){
    const subjects=names.slice(0,n).map((name,i)=>({name,id:'s'+i,maximum:100}));
    const students=[{id:'a',roll:1,name:'Muhammad Abdullah Shiraz'},{id:'b',roll:2,name:'احمد عبدالرحمن'}];
    const source={yearResults:Object.fromEntries(students.map(st=>[st.id,{0:subjects.map(s=>({subject:s.id,maximum:100,obtained:st.id==='a'?100:95.25}))}]))};
    const markup=sandbox.examClassResultPage(source,{subjects,students,c:{name:'Nursery'}});
    await page.setContent('<!DOCTYPE html><html data-language="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style></head><body><div id="root"><section class="panel advance-exam">'+markup+'</section></div></body></html>');
    const v=await page.evaluate(()=>{
     const f=document.querySelector('.exam-class-result-frame'),t=f.querySelector('table'),rows=[...t.querySelectorAll('tbody tr')],cells=[...t.querySelectorAll('td,th')];
     return {frame:f.clientWidth,scroll:f.scrollWidth,table:t.getBoundingClientRect().width,counts:rows.map(r=>r.children.length),oneLine:rows.every(r=>getComputedStyle(r).display==='table-row'&&new Set([...r.cells].map(c=>Math.round(c.getBoundingClientRect().top*10))).size===1),nameTitles:rows.map(r=>r.cells[1].title),clipped:cells.filter(c=>c.getBoundingClientRect().width===0||c.scrollWidth>c.clientWidth+2).map(c=>c.textContent)};
    });
    const label=JSON.stringify({width,n,...v});
    assert.ok(v.scroll<=v.frame+1,label);assert.ok(v.table<=v.frame+1,label);
    assert.ok(v.counts.every(c=>c===n+6),label);assert.ok(v.oneLine,label);assert.deepEqual(v.nameTitles,students.map(s=>s.name));assert.deepEqual(v.clipped,[],label);
   }
  }
  console.log('Class Result: 42 screen/subject combinations, single row per student, all marks visible, no horizontal overflow.');
  // Validate the production navigation and visible visual hierarchy.
  const navFixture={id:'nav',name:'2026',classes:[{id:'nursery',name:'Nursery',subjects:[{id:'eng',name:'English',marks:100}]}],terms:Array.from({length:4},()=>({start:'2026-01-01',end:'2026-03-31'})),familyEnrollments:{one:{classId:'nursery',roll:1,profile:{name:'Demo Student'}}}};
  const nav=vm.createContext({window:{},document:{addEventListener(){}},esc,registry:{students:{},parents:{}},current:()=>navFixture,allowed:()=>true,writable:()=>true,WORKSPACE:'owner',picker:()=>'',days:()=>[]});
  const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
  const numbered=app.slice(app.indexOf('function advanceNumberedLabel('),app.indexOf('function advanceDisplayTab('));
  vm.runInContext(numbered,nav);
  assert.ok(app.includes('advance-module-access'));
  assert.ok(!app.slice(app.indexOf('function dashboard(){'),app.indexOf('function render(){')).includes('class="page-head"'));
  assert.ok(academic.includes("function picker(x){return '';}"));
  vm.runInContext(academic.slice(start,academic.indexOf('function advanceExamLive(',start)),nav);
  const navState=()=>nav.window.AdvanceExamPage();
  const navPick=(kind,value)=>nav.advanceExamPick(kind,value,navFixture);
  assert.ok(!navState().includes('exam-term-grid'));assert.equal((navState().match(/advance-compact-subtab/g)||[]).length,8);assert.match(navState(),/Friday Test Class Result/);assert.match(navState(),/Syllabus Generator/);
  assert.ok(navPick('mode','class-result'));assert.ok(!navState().includes('exam-class-grid'));
  assert.ok(navPick('term','0'));assert.ok(!navState().includes('data-class-result-row'));
  assert.ok(navPick('class','nursery'));assert.ok(navState().includes('data-class-result-row'));
  for(const width of [320,400,768]){
   await page.setViewportSize({width,height:900});
   await page.setContent('<!DOCTYPE html><html data-language="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style></head><body><div id="root">'+navState()+'</div></body></html>');
   for(const theme of themes){
    await page.evaluate(({id,family})=>{const d=document.documentElement.dataset;if(id==='basic'){delete d.advanceTheme;delete d.advanceFamily;}else{d.advanceTheme=id;d.advanceFamily=family;}},{id:theme,family:themeFamilies[theme]});
    const sizes=await page.evaluate(()=>['.advance-exam-modes button','.exam-term-grid button','.exam-class-grid button'].map(q=>Math.round(document.querySelector(q).getBoundingClientRect().height)));
    assert.ok(sizes[0]>sizes[1]&&sizes[1]>sizes[2],JSON.stringify({theme,width,sizes}));
   }
  }
  console.log('Exam navigation: mode, term, class gating and three distinct tab sizes verified on all viewport/theme combinations.');

  // The new Friday-specific class result must use the same production navigation and compact table.
  navFixture.events=['2026-01-02','2026-01-09','2026-01-16'].map(start=>({name:'Friday Test',start}));
  assert.ok(navPick('mode','friday-class-result'));assert.ok(!navState().includes('exam-class-grid'));
  assert.ok(navPick('term','0'));assert.ok(!navState().includes('data-afr-class-result-row'));
  assert.ok(navPick('class','nursery'));assert.ok(navState().includes('data-afr-class-result-row'));assert.doesNotMatch(navState(),/data-afr-mark/);
  for(const width of [320,400,768]){
   await page.setViewportSize({width,height:900});
   await page.setContent('<!DOCTYPE html><html data-language="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style></head><body><div id="root">'+navState()+'</div></body></html>');
   for(const theme of themes){
    await page.evaluate(({id,family})=>{const d=document.documentElement.dataset;if(id==='basic'){delete d.advanceTheme;delete d.advanceFamily;}else{d.advanceTheme=id;d.advanceFamily=family;}},{id:theme,family:themeFamilies[theme]});
    const info=await page.evaluate(()=>{const nav=document.querySelector('.advance-exam-modes'),frame=document.querySelector('.exam-class-result-frame');return {tabs:nav.children.length,navWidth:nav.clientWidth,navScroll:nav.scrollWidth,frame:frame.clientWidth,scroll:frame.scrollWidth,cells:frame.querySelector('tbody tr').children.length};});
    assert.equal(info.tabs,8);assert.equal(info.cells,9);assert.ok(info.navScroll<=info.navWidth+1,JSON.stringify({theme,width,info}));assert.ok(info.scroll<=info.frame+1,JSON.stringify({theme,width,info}));
   }
  }
  console.log('Friday Test Class Result: eight navigation tabs, selected term, and compact table verified on all viewport/theme combinations.');
  assert.ok(navPick('mode','friday-paper'));assert.ok(navPick('term','0'));assert.ok(navPick('class','nursery'));
  assert.match(navState(),/Friday Test Paper/);assert.match(navState(),/data-pp-root/);assert.match(navState(),/Test 1 · 2026-01-02/);
  assert.ok(navPick('mode','exam-paper'));assert.ok(navPick('term','0'));assert.ok(navPick('class','nursery'));
  assert.match(navState(),/data-pp-root/);assert.match(navState(),/Q10 · Long question/);
  for(const width of [320,400,768]){
   await page.setViewportSize({width,height:900});
   await page.setContent('<!DOCTYPE html><html data-language="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style></head><body><div id="root">'+navState()+'</div></body></html>');
   for(const theme of themes){
    await page.evaluate(({id,family})=>{const d=document.documentElement.dataset;if(id==='basic'){delete d.advanceTheme;delete d.advanceFamily;}else{d.advanceTheme=id;d.advanceFamily=family;}},{id:theme,family:themeFamilies[theme]});
    const dimensions=await page.evaluate(()=>{const nav=document.querySelector('.advance-exam-modes'),builder=document.querySelector('.pp-builder');return [nav.scrollWidth,nav.clientWidth,builder.scrollWidth,builder.clientWidth]});
    assert.ok(dimensions[0]<=dimensions[1]+1&&dimensions[2]<=dimensions[3]+1,JSON.stringify({theme,width,dimensions}));
   }
  }
  console.log('Paper Builder: both new routes, calendar dates, exam question structure and responsive controls verified.');

  {
  // Real mobile-mode Chromium: one class PDF from all active student front/back pages.
  const http=require('node:http');
  const sw=fs.readFileSync(path.join(root,'service-worker.js'),'utf8');
  const begin=academic.indexOf('function ppCanvas('),end=academic.indexOf('function ppPreview(',begin);
  const dlBegin=academic.indexOf('let ppDownloadUrls=[];'),dlEnd=academic.indexOf('async function ppPrint(',dlBegin);
  assert.ok(begin>=0&&end>begin&&dlBegin>=0&&dlEnd>dlBegin);
  const fixtureJs="const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;');const ppMessage=()=>{};let ppBusy=false,advanceExamTerm=0;const advanceExamLabels=['First Term'];const ppModel=(p,st)=>{window.paperTest.students.push([st.name,st.roll]);return {...p.model,student:st}};\n"+academic.slice(begin,end)+"\n"+academic.slice(dlBegin,dlEnd)+
   "\n(async()=>{await navigator.serviceWorker.register('/service-worker.js');await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise((resolve,reject)=>{navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true});setTimeout(()=>reject(Error('No service worker controller')),5000)});"+
   "const model={school:'The One School System Zafarwal',title:'FRIDAY TEST',term:'First Term',date:'2026-01-02',test:1,className:'Play',subject:'All subjects',maximum:100,rows:Array.from({length:7},(_,i)=>({number:i+1,book:'Subject '+(i+1),text:'Write the answer to this question.',lines:6,marks:14.29,page:i<4?1:2}))};"+
   "const p={ctx:{c:{name:'Play'},students:[{name:'Student One',roll:1},{name:'Student Two',roll:2},{name:'Student Three',roll:3}]},friday:true,ui:{date:'2026-01-02'},model};"+
   "const pages=[ppCanvas(model,1),ppCanvas(model,2)];window.paperTest={front:pages[0].overflow,back:pages[1].overflow,scale:pages[0].scale,students:[]};document.body.innerHTML='<section data-pp-root>'+ppDownloadLinks(p,{pages,overflow:pages.some(v=>v.overflow)})+'<p data-pp-download-status></p></section>';const button=document.querySelector('[data-pp-action=pdf]');button.onclick=()=>ppDownloadClassPdf(p,button.parentElement,button).catch(e=>{document.body.dataset.error=e.message});})().catch(e=>{document.body.dataset.error=e.message});";
  let networkPaperRequests=0;
  const server=http.createServer((req,res)=>{
   if(req.url==='/service-worker.js'){res.writeHead(200,{'Content-Type':'application/javascript','Service-Worker-Allowed':'/'});return res.end(sw)}
   if(req.url==='/fixture.js'){res.writeHead(200,{'Content-Type':'application/javascript'});return res.end(fixtureJs)}
   if(req.url.startsWith('/__toss-paper-download/')){networkPaperRequests++;res.writeHead(404);return res.end('No paper on server')}
   res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script defer src="/fixture.js"></script><body></body>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
  try{
   await mobile.goto('http://127.0.0.1:'+server.address().port+'/');
   await mobile.waitForFunction(()=>window.paperTest||document.body.dataset.error);
   const details=await mobile.evaluate(()=>({result:window.paperTest,error:document.body.dataset.error}));assert.ok(!details.error,JSON.stringify(details));
   assert.equal(details.result.front,false);assert.equal(details.result.back,false);assert.ok(details.result.scale<1,'Front page should auto-fit four six-line questions');
   assert.equal(await mobile.locator('[data-pp-action=pdf]').count(),1);assert.doesNotMatch(await mobile.locator('body').innerText(),/Open .*JPG|Download .*JPG|Share \/ Save/);
   const pending=mobile.waitForEvent('download',{timeout:25000});await mobile.locator('[data-pp-action=pdf]').click();const download=await pending;
   const link=mobile.locator('[data-pp-download="pdf"]');assert.equal(await link.getAttribute('data-pp-download-ready'),'https');const href=await link.getAttribute('href');assert.match(href,/^\/__toss-paper-download\/.*\.pdf$/);
   assert.equal(download.suggestedFilename(),'TOSS-Play-First_Term-Friday-Test-2026-01-02-Class.pdf');
   const pdf=fs.readFileSync(await download.path()),body=pdf.toString('latin1');
   assert.ok(pdf.length>10000);assert.ok(body.startsWith('%PDF-1.4'));assert.match(body,/\/Type \/Pages \/Count 6\b/);assert.equal((body.match(/\/Type \/Page \/Parent/g)||[]).length,6);assert.equal((body.match(/\/Subtype \/Image/g)||[]).length,6);assert.equal((body.match(/\/MediaBox \[0 0 595.28 841.89\]/g)||[]).length,6);assert.ok(body.includes('%%EOF'));
   assert.deepEqual(await mobile.evaluate(()=>window.paperTest.students),[['Student One',1],['Student Two',2],['Student Three',3]]);
   assert.equal(networkPaperRequests,0,'Paper bytes must never be fetched from or uploaded to the server');
   console.log('PASS real mobile browser: one PDF download, 3 pupils in roll order, 6 A4 front/back pages, no server paper access.');
  }finally{await mobile.close();await new Promise(resolve=>server.close(resolve))}
  }




  // Real browser layout and CSS-variable contrast checks for all seven designs.
  const ds=fs.readFileSync(path.join(here,'advance-design-studio.js'),'utf8');
  const designPresets=JSON.parse(fs.readFileSync(path.join(here,'advance-theme-palettes.json'),'utf8'));
  const state={school:{uiTheme:themes[0]}};
  const ctx={advanceThemePresets:designPresets,advanceThemeSaved:()=>state.school.uiTheme,advanceThemeLabel:en=>en,S:state,owner:()=>true,ownerSettingsOpen:true,BOOT:{mode:'owner'},WORKSPACE:'owner',document:{documentElement:{dataset:{language:'en'}},addEventListener(){}},window:{},esc:String};
  vm.createContext(ctx);vm.runInContext(ds,ctx);
  const studio=vm.runInContext('advanceDesignPanel()',ctx);
  const fixture='<!doctype html><html data-language="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><div id="root"><header class="top">TOSS Master</header><main class="wrap"><section class="hero"><h1>Owner Dashboard</h1></section>'+studio+'</main><nav class="bottom"><button>Dashboard</button><button>Fees</button></nav></div></body></html>';
  const hex=h=>{if(h.length===4)h='#'+h.slice(1).split('').map(c=>c+c).join('');return [...h.slice(1).matchAll(/../g)].map(a=>parseInt(a[0],16)).concat(1)};
  for(const width of [390,1100]){
    const p=await browser.newPage({viewport:{width,height:844}});
    try{
      await p.setContent(fixture);
      for(const id of ['classic','seventeen','erp','bento','crystal','premium','luxe'])for(const theme of themes){
        await p.evaluate(({id,theme,family})=>Object.assign(document.documentElement.dataset,{tossDesign:id,tossDesignTheme:theme,advanceTheme:theme,advanceFamily:family}),{id,theme,family:themeFamilies[theme]});
        const info=await p.evaluate(()=>{const c=getComputedStyle(document.documentElement);const panel=document.querySelector('#toss-design-studio');return {page:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,panel:panel.clientWidth,panelScroll:panel.scrollWidth,styles:panel.querySelectorAll('[data-design-style]').length,themes:panel.querySelectorAll('[data-design-theme]').length,ink:c.getPropertyValue('--appearance-ink').trim(),paper:c.getPropertyValue('--appearance-paper').trim(),surface:c.getPropertyValue('--appearance-surface').trim(),accent:c.getPropertyValue('--appearance-accent').trim(),onAccent:c.getPropertyValue('--appearance-on-accent').trim()}});
        assert.equal(info.styles,7);assert.equal(info.themes,12);
        if(width===1100){
          const desktop=await p.evaluate(()=>{const nav=document.querySelector('.bottom'),main=document.querySelector('.wrap'),n=nav.getBoundingClientRect(),m=main.getBoundingClientRect();return {direction:getComputedStyle(nav).flexDirection,left:n.left,top:n.top,navWidth:n.width,mainLeft:m.left,mainRight:m.right,width:innerWidth}});
          assert.equal(desktop.direction,'column');assert.equal(desktop.left,0);assert.equal(desktop.top,0);
          assert.ok(Math.abs(desktop.mainLeft-desktop.navWidth)<=2&&Math.abs(desktop.mainRight-desktop.width)<=2,JSON.stringify(desktop));
        }

        assert.ok(info.scroll<=info.page+2&&info.panelScroll<=info.panel+2,JSON.stringify({width,id,theme,info}));
        for(const [a,b] of [[info.ink,info.paper],[info.accent,info.surface],[info.accent,info.onAccent]])assert.ok(math.ratio(hex(a),hex(b))>=4.5,JSON.stringify({id,theme,a,b}));
      }
    }finally{await p.close()}
  }
  console.log('Design Studio: all 84 combinations fit mobile and desktop; palette contrast verified.');
  // Green indicators must retain their hard edge across all design/theme combinations.
  await page.setContent('<!doctype html><html data-language="ur"><head><style>'+css+'</style></head><body><div id="root"><div class="advance-owner-header"><button class="advance-owner-session-line advance-active-session-card" data-session-status="Active"><span class="advance-owner-session-state"><i id="owner-led"></i>فعال</span></button></div><div class="advance-session-manager-row" data-session-status="Active"><span class="advance-session-state"><i id="manager-led"></i>Active</span></div><div class="advance-session-manager-row" data-session-status="Upcoming"><span class="advance-session-state"><i id="future-led"></i>Upcoming</span></div><div class="advance-session-manager-row" data-session-status="Closed"><span class="advance-session-state"><i id="closed-led"></i>Closed</span></div><button class="advance-active-session-card"><span id="fallback-led" style="border-radius:50%;background:#8aff79;box-shadow:0 0 12px 4px #66ff75"></span>ACTIVE RUN</button></div></body></html>');
  for(const id of ['classic','seventeen','erp','bento','crystal','premium','luxe'])for(const theme of themes){
    await page.evaluate(({id,theme,family})=>Object.assign(document.documentElement.dataset,{tossDesign:id,tossDesignTheme:theme,advanceTheme:theme,advanceFamily:family}),{id,theme,family:themeFamilies[theme]});
    const leds=await page.evaluate(()=>['owner-led','manager-led','fallback-led','future-led','closed-led'].map(id=>{const s=getComputedStyle(document.getElementById(id));return {color:s.backgroundColor,shadow:s.boxShadow,filter:s.filter,opacity:s.opacity,animation:s.animationName,width:s.width,height:s.height}}));
    for(const v of leds.slice(0,3))assert.deepEqual(v,{color:'rgb(0, 200, 83)',shadow:'none',filter:'none',opacity:'1',animation:'none',width:'10px',height:'10px'},id+' '+theme);
    assert.notEqual(leds[3].color,leds[0].color);assert.notEqual(leds[4].color,leds[0].color);
  }
  console.log('Active LEDs: crisp solid green in all 84 appearances; upcoming and closed unchanged.');

  // Reproduce the actual member page (a sibling of #root), and the legacy green session wizard.
  await page.setContent('<!doctype html><html data-language="en"><head><style>'+css+'</style></head><body><div id="root"><div id="wizard-live-settings"><div id="session-setup-wizard"><section class="panel" id="session-box"><h3 id="session-title">Session settings</h3><div class="session-duration-card" id="duration-box"><div class="session-term-heading">First term</div><input id="session-input" value="2026"><button id="session-save" class="primary">Save</button></div></section></div></div></div><main id="advance-member-page" class="advance-member-page"><header id="member-header" class="member-page-heading"><h2>The One School System</h2><button id="member-lang">Urdu / English</button></header><div class="member-page-content"><section class="hero smallhero advance-compact-owner" id="member-profile"><div class="advance-school-title"><h1>School</h1></div><div class="owner"><strong>Teacher T2</strong></div></section><section class="panel" id="member-box"><h3 id="member-title">My Classes</h3><p id="member-text">Assigned class: Play</p><button id="member-button">My attendance</button><button id="member-active" aria-pressed="true">Play</button></section></div></main><div id="palette-probe" style="background:var(--appearance-surface);color:var(--appearance-ink);border:1px solid var(--appearance-edge)"></div><div id="raised-probe" style="background:var(--appearance-raised)"></div><div id="accent-probe" style="background:var(--appearance-accent);color:var(--appearance-on-accent)"></div><script>'+code+'</script></body></html>');
  const rgb2=v=>[...v.matchAll(/[0-9.]+/g)].map(m=>Number(m[0])).slice(0,3).concat(1);
  for(const layout of ['classic','seventeen','erp','bento','crystal','luxe'])for(const theme of themes){
    await page.evaluate(({layout,theme,family})=>Object.assign(document.documentElement.dataset,{tossDesign:layout,tossDesignTheme:theme,advanceTheme:theme,advanceFamily:family}),{layout,theme,family:themeFamilies[theme]});
    await settle();
    const v=await page.evaluate(()=>Object.fromEntries(['palette-probe','raised-probe','accent-probe','member-header','member-profile','member-box','member-text','member-button','member-active','session-box','session-title','duration-box','session-input','session-save'].map(id=>{const s=getComputedStyle(document.getElementById(id));return [id,{bg:s.backgroundColor,fg:s.color,border:s.borderTopColor}]})));
    const label=layout+' '+theme+' '+JSON.stringify(v);
    for(const id of ['member-box','session-box','duration-box'])assert.equal(v[id].bg,v['palette-probe'].bg,label);
    for(const id of ['member-header','member-profile','member-button','session-title','session-input'])assert.equal(v[id].bg,v['raised-probe'].bg,label);
    for(const id of ['member-active','session-save'])assert.equal(v[id].bg,v['accent-probe'].bg,label);
    for(const id of ['member-button','member-active','session-save','session-input','session-title'])assert.ok(math.ratio(rgb2(v[id].fg),rgb2(v[id].bg))>=4.5,label);
    assert.ok(math.ratio(rgb2(v['member-text'].fg),rgb2(v['member-box'].bg))>=4.5,label);
  }
  console.log('Independent member portals and legacy session wizard: all 72 layout/palette combinations match the selected theme with readable text.');


 }finally{await browser.close()}
})().then(()=>execFileSync(process.execPath,[path.join(here,'test-four-section-agreement.cjs'),root],{stdio:'inherit'})).catch(e=>{console.error(e);process.exitCode=1})
