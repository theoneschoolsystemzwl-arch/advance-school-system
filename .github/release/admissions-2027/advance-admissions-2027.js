/* Master Zafarwal: public admission slides and tab content. No workspace or Firebase writes. */
(() => {
  'use strict';
  if (location.hostname !== 'advance-school-system-zwl-2026.web.app') return;
  const poster = '/tab-cards/admissions-2027.jpg?v=muntaha-2027-v2';
  const choices = ['top','public-calendar','jobs','admissions','news'];
  const fromHash = () => choices.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'top';
  const reduceMotion=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const tabEvery=2000, slideEvery=5000;
  let activeTab=fromHash(), mounted=null, tabAuto=!location.hash&&!reduceMotion, slideAuto=!reduceMotion, slideIndex=0, tabTimer=null, slideTimer=null;
  const slides=[
    ['NEW SESSION 2027','منتہیٰ کیمپس — سیشن 2027','نئے انداز سے نئی شروعات، بین الاقوامی معیار کی تعلیم اور جدید تعلیمی نظام۔'],
    ['ADMISSIONS OPEN 2027','آن لائن داخلے کے لیے درخواست دیں','ویب ایپ پر Apply for Admission منتخب کرکے اپنے بچے کا داخلہ بک کروائیں۔'],
    ['100% SCHOLARSHIP','پہلے 10 بچوں کے لیے 100% اسکالرشپ','سالانہ فیس مکمل معاف، مفت کتابیں اور مفت یونیفارم۔'],
    ['50% SCHOLARSHIP','اگلے 20 بچوں کے لیے 50% رعایت','سالانہ فیس، کتابوں اور یونیفارم تینوں میں خصوصی رعایت۔'],
    ['QUALITY EDUCATION','ظفروال میں انتہائی مناسب فیس','بین الاقوامی فلاحی تنظیموں کے تعاون سے پہلے 30 بچوں کے لیے خصوصی اسکالرشپ۔'],
    ['DIGITAL CLASSROOM','ہر بچے کے لیے سکول سے منسلک ٹیبلٹ','آن لائن سبق، ڈائری، ہوم ورک اور کلاس ورک۔'],
    ['PARENT MOBILE APP','والدین کا اپنا موبائل ڈیش بورڈ','روزانہ کارکردگی، حاضری، سکول الرٹس، نوٹیفکیشن اور براہِ راست رابطہ۔'],
    ['MONTHLY PROGRESS','ماہانہ پروگریس رپورٹ','آن لائن اور پرنٹڈ رپورٹ، مہارتوں کا جائزہ اور ہر ماہ والدین و اساتذہ کی ملاقات۔'],
    ['WEEKLY TESTS & EXAMS','فرائیڈے ٹیسٹ اور ٹرم وار امتحانات','روزانہ تعلیمی بہتری کا چارٹ، والدین کا آن لائن جائزہ اور تبصرہ۔'],
    ['STAFF REQUIRED','ضرورتِ اسٹاف — آن لائن CV','اساتذہ اور موزوں امیدوار Apply for Job منتخب کر کے رجسٹر ہوں۔']
  ];
  const offer = '<strong>پہلے 10 بچے:</strong> 100% سالانہ فیس معاف، مفت کتابیں اور مفت یونیفارم۔ <strong>اگلے 20 بچے:</strong> سالانہ فیس، کتابوں اور یونیفارم میں 50% رعایت۔';
  const scholarship = '<p>' + offer + '</p><p>بین الاقوامی فلاحی تنظیموں کے تعاون سے۔ ظفروال میں انتہائی مناسب فیس۔</p>';
  const dashboard = '<ul><li>ہر بچے کے لیے سکول سے منسلک ٹیبلٹ، آن لائن ڈائری، سبق، ہوم ورک اور کلاس ورک۔</li><li>روزانہ کارکردگی، حاضری و فیس ریکارڈ (صرف متعلقہ والدین کے ڈیش بورڈ میں)، سکول الرٹس اور موبائل ایپ پر نوٹیفکیشن۔</li><li>والدین کا اپنا ڈیش بورڈ، روزانہ ترقی کا چارٹ، براہِ راست رابطہ، جائزہ اور تبصرہ۔</li><li>ہفتہ وار فرائیڈے ٹیسٹ، ٹرم وار امتحانات، تعلیمی سطح اور مہارتوں کا جائزہ۔</li><li>ہر ماہ والدین و اساتذہ کی ملاقات، آن لائن اور پرنٹڈ ماہانہ پروگریس رپورٹ۔</li></ul>';
  const contact = '<p><b>Managing Director:</b> Dr Shiraz Anjum Sulari<br><b>Managed by:</b> Iram Shahzadi<br><b>Principal:</b> Noreen Karamat</p><p dir="ltr"><a href="tel:+923078267787">03078267787</a> · <a href="mailto:theoneschoolsystemzwl@gmail.com">theoneschoolsystemzwl@gmail.com</a><br>Eid Gah Road, near Masjid Bait-ul-Mukarram, Zafarwal</p>';
  function block(tag,id,html) {
    const el = document.createElement(tag);
    el.id = id; el.className = 'toss-2027-campaign'; el.dir = 'rtl'; el.lang = 'ur'; el.innerHTML = html;
    return el;
  }
  function tabCard(file,alt,width,height){
    const url=file==='admissions-2027'?poster:'/tab-cards/'+file+'.jpg';
    return '<a class="toss-tab-card" href="'+url+'" target="_blank" rel="noopener" aria-label="'+alt+' — JPG"><img class="toss-tab-jpg" src="'+url+'" alt="'+alt+'" width="'+width+'" height="'+height+'" loading="eager" decoding="async"></a>';
  }
  function photoFor(index){
    const src=window.AdvanceMasterAdmissionsPhotos?.[index];
    return typeof src==='string'&&(/^\/school-gallery\/(?:main-trio|banner-(?:0[1-9]|10))\.jpg$/.test(src)||/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src))?src:'/school-gallery/banner-'+String(index+1).padStart(2,'0')+'.jpg';
  }
  function drawSlide(gallery){
    const [label,title,detail]=slides[slideIndex];
    gallery.setAttribute('data-slide-index',String(slideIndex+1));gallery.setAttribute('data-slide-count',String(slides.length));
    gallery.innerHTML='<div class="toss-slide-top"><strong dir="ltr">'+label+'</strong><span dir="ltr">'+(slideIndex+1)+' / '+slides.length+'</span></div><div class="toss-slide-body"><div class="toss-slide-photo"><img src="'+photoFor(slideIndex)+'" alt="The One School System school gallery — '+(slideIndex+1)+'" width="160" height="160"></div><div class="toss-slide-text" dir="rtl"><h2>'+title+'</h2><p>'+detail+'</p></div></div><div class="toss-slide-bottom" dir="ltr"><button type="button" data-toss-slide-action="previous" aria-label="Previous slide">‹</button><button type="button" data-toss-slide-action="toggle" aria-label="'+(slideAuto?'Pause slides':'Play slides')+'">'+(slideAuto?'⏸':'▶')+'</button><div class="toss-slide-progress" aria-hidden="true"><span style="width:'+((slideIndex+1)/slides.length*100)+'%"></span></div><button type="button" data-toss-slide-action="next" aria-label="Next slide">›</button></div>';
  }
  function moveSlide(gallery,delta){slideIndex=(slideIndex+delta+slides.length)%slides.length;drawSlide(gallery)}
  function updateTabControl(){
    if(!mounted?.control)return;
    mounted.control.textContent=tabAuto?'⏸ خودکار ٹیبز':'▶ خودکار ٹیبز';
    mounted.control.setAttribute('aria-label',tabAuto?'Pause automatic tabs':'Start automatic tabs');
    mounted.control.setAttribute('aria-pressed',String(tabAuto));
  }
  function pauseTabs(){if(tabAuto){tabAuto=false;updateTabControl()}}
  function visibleDialog(){return Array.from(document.querySelectorAll?.('[role="dialog"]')||[]).some(el=>el.getClientRects().length>0)}
  function stopTimers(){if(tabTimer!==null)clearInterval(tabTimer);if(slideTimer!==null)clearInterval(slideTimer);tabTimer=slideTimer=null}
  function switchTab(id,updateHash=false) {
    if(!mounted || !choices.includes(id)) return;
    const changed=activeTab!==id;
    activeTab=id;
    for(const [key,panel] of Object.entries(mounted.panels)) {
      panel.hidden=key!==id;
      if(changed && key===id)panel.scrollTop=0;
    }
    mounted.buttons.forEach((button,i)=>{
      const isActive=choices[i]===id;
      button.setAttribute('aria-selected',String(isActive));
      button.classList.toggle('toss-public-tab-selected',isActive);
    });
    if(updateHash && location.hash!=='#'+id) history.replaceState(null,'','#'+id);
  }
  function mount() {
    const root=document.getElementById('root');
    if(!root)return;
    const nav=root.querySelector('.icon-strip');
    const jobs=root.querySelector('#jobs');
    // This exact public navigation and application panel never exists in an authenticated workspace.
    if(!nav||!jobs||!jobs.querySelector('#admissions'))return;
    if(root.querySelector('#toss-public-school'))return;
    const buttons=[...nav.querySelectorAll('button')];
    const applyNow=jobs.querySelector('button');
    const calendar=root.querySelector('#public-calendar');
    if(buttons.length!==5||!applyNow||!calendar)return;
    const publicHeading=root.querySelector('h1');
    if(publicHeading){
      const campus=block('div','toss-2027-campus-heading','<strong>MUNTAHA CAMPUS</strong><span>NEW STYLE · NEW OPENING</span>');
      campus.dir='ltr';campus.lang='en';publicHeading.after(campus);
    }
    const jobsPanel=jobs.closest('.section')||jobs;
    const oldAdAnchor=jobs.querySelector('#admissions');
    oldAdAnchor.removeAttribute('id');
    // Retain the delegated visitor entry handler and online applications, but split the tabs.
    const jobsHeading=jobs.querySelector('h2');
    if(jobsHeading)jobsHeading.textContent='ضرورتِ اسٹاف — Staff Required';
    for(const p of jobs.querySelectorAll(':scope > p'))p.remove();
    const jobCopy=block('div','toss-2027-job-copy',
      tabCard('jobs-2027','Staff required — online job application and CV submission',1200,856)+'<details class="toss-tab-readable"><summary>ملازمت کی تفصیل</summary><p>ویب ایپ پر Apply Now دبائیں، Apply for Job منتخب کر کے رجسٹریشن کریں اور اپنی CV آن لائن جمع کروائیں۔</p></details>');
    if(jobsHeading){jobsHeading.classList.add('toss-tab-sr-only');jobsHeading.after(jobCopy)}else jobs.prepend(jobCopy);
    const jobActions=applyNow.closest('.actions')||applyNow;
    if(jobActions!==jobs && jobActions!==jobsPanel)jobCopy.before(jobActions);
    const admission=block('section','admissions',
      '<div class="toss-tab-actions"><div class="toss-2027-apply-slot"></div><a href="'+poster+'" target="_blank" rel="noopener">JPG پمفلٹ</a><a href="#news">تمام خبریں</a></div>'+
      tabCard('admissions-2027','The One School System Zafarwal — Muntaha Campus — Admissions Open 2027',1086,1448)+
      '<details class="toss-tab-readable"><summary>داخلے کی مکمل تفصیل</summary>'+scholarship+'<p>بین الاقوامی معیار کی تعلیم، جدید آن لائن سکول مینجمنٹ سافٹ ویئر۔ اپنے بچے کا داخلہ آن لائن بک کروانے کے لیے Apply Now دبائیں اور Apply for Admission منتخب کریں۔</p></details>');
    admission.classList.add('section');
    const admissionApply=applyNow.cloneNode(true);admissionApply.removeAttribute('id');
    admission.querySelector('.toss-2027-apply-slot').append(admissionApply);
    jobsPanel.after(admission);
    const school=block('section','toss-public-school',
      tabCard('school-profile','The One School System Zafarwal — Muntaha Campus — school profile, management and contact',1200,906)+
      '<div class="toss-tab-actions"><a href="tel:+923078267787">03078267787</a><a href="mailto:theoneschoolsystemzwl@gmail.com">Email رابطہ</a></div><details class="toss-tab-readable"><summary>سکول کا تعارف اور پتہ</summary><p dir="ltr"><b>Nation Building Through Quality Education</b></p>'+contact+'</details>');
    school.classList.add('section');nav.after(school);
    calendar.prepend(block('div','toss-2027-calendar-card',tabCard('calendar-2027','Academic calendar — published schedule below',1200,796)));
    let news=root.querySelector('#news');
    if(!news) {
      news=document.createElement('section');news.id='news';news.className='section';
      news.innerHTML='<div class="section-head"><h2>School News &amp; Announcements</h2></div>';
      admission.after(news);
    }
    const campaignNews=block('div','toss-2027-news',
      '<div class="toss-tab-actions"><a href="#admissions">آن لائن داخلے</a><a href="#jobs">آن لائن CV</a></div>'+
      tabCard('news-2027','2027 school news — scholarships, digital classrooms, progress and assessments',1200,1376)+
      '<details class="toss-tab-readable"><summary>تفصیلی خبریں</summary>'+
      '<article><h3>داخلہ اسکالرشپ 2027 — پہلے 30 بچے</h3>'+scholarship+'<a href="#admissions">آن لائن داخلے کی درخواست دیں</a> · <a href="'+poster+'" target="_blank" rel="noopener">پمفلٹ دیکھیں</a></article>'+
      '<article><h3>جدید ڈیجیٹل تعلیمی سہولیات</h3>'+dashboard+'</article>'+
      '<article><h3>ضرورتِ اسٹاف اور آن لائن CV</h3><p>ویب ایپ پر Apply Now کھولیں، Apply for Job منتخب کریں، رجسٹر ہوں اور CV جمع کروائیں۔</p><a href="#jobs">ملازمت کے لیے درخواست دیں</a></article>'+
      '<article><h3>انتظامیہ و رابطہ</h3>'+contact+'</article></details>');
    const newsHeading=news.querySelector('.section-head')||news.querySelector('h2');
    if(newsHeading){newsHeading.classList.add('toss-tab-sr-only');newsHeading.after(campaignNews)}else news.prepend(campaignNews);
    const panels={top:school,'public-calendar':calendar,jobs:jobsPanel,admissions:admission,news};
    Object.values(panels).forEach(panel=>panel.setAttribute('data-toss-public-panel',''));
    nav.setAttribute('role','tablist');
    buttons.forEach((button,i)=>{
      button.setAttribute('role','tab');button.setAttribute('aria-controls',panels[choices[i]].id||choices[i]);
      button.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();pauseTabs();switchTab(choices[i],true)},true);
    });
    // Ten compact photo-and-news slides replace the old internal dashboard slideshow.
    const gallery=block('section','toss-2027-gallery','');gallery.setAttribute('aria-label','Admissions 2027 — 10 public school news slides');
    drawSlide(gallery);nav.before(gallery);
    gallery.addEventListener('click',event=>{const action=event.target.closest?.('[data-toss-slide-action]')?.dataset.tossSlideAction;if(!action)return;event.preventDefault();event.stopImmediatePropagation();if(action==='toggle'){slideAuto=!slideAuto;drawSlide(gallery)}else moveSlide(gallery,action==='next'?1:-1)},true);
    const control=document.createElement('button');control.id='toss-2027-tabs-toggle';control.type='button';control.className='toss-tabs-toggle';nav.after(control);
    control.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();tabAuto=!tabAuto;updateTabControl()},true);
    // A fixed-size stage keeps the viewport stationary even when content lengths differ.
    const stage=document.createElement('div');stage.id='toss-2027-stage';control.after(stage);
    Object.values(panels).forEach(panel=>stage.append(panel));
    stage.addEventListener('click',event=>{
      const href=event.target.closest?.('a[href^="#"]')?.getAttribute('href');
      if(!href||!choices.includes(href.slice(1)))return;
      event.preventDefault();event.stopImmediatePropagation();pauseTabs();switchTab(href.slice(1),true);
    },true);
    Object.values(panels).forEach(panel=>{panel.addEventListener('pointerdown',pauseTabs,{passive:true});panel.addEventListener('touchstart',pauseTabs,{passive:true});panel.addEventListener('wheel',pauseTabs,{passive:true});panel.addEventListener('focusin',pauseTabs)});
    stopTimers();mounted={panels,buttons,control,gallery};updateTabControl();
    switchTab(activeTab);
    tabTimer=setInterval(()=>{if(!gallery.isConnected){stopTimers();return}if(tabAuto&&!document.hidden&&!visibleDialog())switchTab(choices[(choices.indexOf(activeTab)+1)%choices.length])},tabEvery);
    slideTimer=setInterval(()=>{if(!gallery.isConnected){stopTimers();return}if(slideAuto&&!document.hidden&&!visibleDialog())moveSlide(gallery,1)},slideEvery);
  }
  function init(){
    const root=document.getElementById('root');if(!root)return;
    mount();
    new MutationObserver(mount).observe(root,{childList:true});
    window.addEventListener('hashchange',()=>{pauseTabs();switchTab(fromHash())});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
