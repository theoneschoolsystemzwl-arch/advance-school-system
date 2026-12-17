/* Master Zafarwal: public tab content only. No workspace or Firebase writes. */
(() => {
  'use strict';
  if (location.hostname !== 'advance-school-system-zwl-2026.web.app') return;
  const poster = '/admissions-2027.webp';
  const choices = ['top','public-calendar','jobs','admissions','news'];
  const fromHash = () => choices.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'top';
  let activeTab=fromHash(), mounted=null;
  const offer = '<strong>پہلے 10 بچے:</strong> 100% سالانہ فیس معاف، مفت کتابیں اور مفت یونیفارم۔ <strong>اگلے 20 بچے:</strong> سالانہ فیس، کتابوں اور یونیفارم میں 50% رعایت۔';
  const scholarship = '<p>' + offer + '</p><p>بین الاقوامی فلاحی تنظیموں کے تعاون سے۔ ظفروال میں انتہائی مناسب فیس۔</p>';
  const dashboard = '<ul><li>ہر بچے کے لیے سکول سے منسلک ٹیبلٹ، آن لائن ڈائری، سبق، ہوم ورک اور کلاس ورک۔</li><li>روزانہ کارکردگی، حاضری و فیس ریکارڈ (صرف متعلقہ والدین کے ڈیش بورڈ میں)، سکول الرٹس اور موبائل ایپ پر نوٹیفکیشن۔</li><li>والدین کا اپنا ڈیش بورڈ، روزانہ ترقی کا چارٹ، براہِ راست رابطہ، جائزہ اور تبصرہ۔</li><li>ہفتہ وار فرائیڈے ٹیسٹ، ٹرم وار امتحانات، تعلیمی سطح اور مہارتوں کا جائزہ۔</li><li>ہر ماہ والدین و اساتذہ کی ملاقات، آن لائن اور پرنٹڈ ماہانہ پروگریس رپورٹ۔</li></ul>';
  const contact = '<p><b>Managing Director:</b> Dr Shiraz Anjum Sulari<br><b>Managed by:</b> Iram Shahzadi<br><b>Principal:</b> Noreen Karamat</p><p dir="ltr"><a href="tel:+923078267787">03078267787</a> · <a href="mailto:theoneschoolsystemzwl@gmail.com">theoneschoolsystemzwl@gmail.com</a><br>Eid Gah Road, near Masjid Bait-ul-Mukarram, Zafarwal</p>';
  function block(tag,id,html) {
    const el = document.createElement(tag);
    el.id = id; el.className = 'toss-2027-campaign'; el.dir = 'rtl'; el.lang = 'ur'; el.innerHTML = html;
    return el;
  }
  function switchTab(id,updateHash=false) {
    if(!mounted || !choices.includes(id)) return;
    activeTab=id;
    for(const [key,panel] of Object.entries(mounted.panels)) {
      panel.hidden=key!==id;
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
    const jobsPanel=jobs.closest('.section')||jobs;
    const oldAdAnchor=jobs.querySelector('#admissions');
    oldAdAnchor.removeAttribute('id');
    // Retain the delegated visitor entry handler and online applications, but split the tabs.
    const jobsHeading=jobs.querySelector('h2');
    if(jobsHeading)jobsHeading.textContent='ضرورتِ اسٹاف — Staff Required';
    for(const p of jobs.querySelectorAll(':scope > p'))p.remove();
    const jobCopy=block('div','toss-2027-job-copy',
      '<h3>اساتذہ اور دیگر موزوں امیدواروں کے لیے</h3><p>ویب ایپ پر Apply Now دبائیں، Apply for Job منتخب کر کے رجسٹریشن کریں اور اپنی CV آن لائن جمع کروائیں۔</p>');
    if(jobsHeading)jobsHeading.after(jobCopy);else jobs.prepend(jobCopy);
    const admission=block('section','admissions',
      '<h2>داخلے جاری ہیں — ADMISSIONS OPEN 2027</h2><div class="toss-2027-admission-grid"><div><h3>پہلے 30 بچوں کے لیے خصوصی اسکالرشپ</h3>'+scholarship+'<p>بین الاقوامی معیار کی تعلیم، جدید آن لائن سکول مینجمنٹ سافٹ ویئر۔</p><p>اپنے بچے کا داخلہ آن لائن بک کروانے کے لیے Apply Now دبائیں اور Apply for Admission منتخب کریں۔</p><div class="toss-2027-apply-slot"></div><p><a href="#news">جدید سہولیات اور تمام داخلہ خبریں دیکھیں</a></p></div><a class="toss-2027-poster-link" href="'+poster+'" target="_blank" rel="noopener"><img width="1055" height="1491" src="'+poster+'" alt="The One School System Zafarwal Admissions Open 2027"><span>مکمل پمفلٹ کھولیں</span></a></div>');
    admission.classList.add('section');
    const admissionApply=applyNow.cloneNode(true);admissionApply.removeAttribute('id');
    admission.querySelector('.toss-2027-apply-slot').append(admissionApply);
    jobsPanel.after(admission);
    // A compact school profile is the default tab. No campaign banner above the navigation.
    const school=block('section','toss-public-school',
      '<h2>دی ون سکول سسٹم ظفروال</h2><p dir="ltr"><b>Nation Building Through Quality Education</b></p>'+contact);
    school.classList.add('section');nav.after(school);
    let news=root.querySelector('#news');
    if(!news) {
      news=document.createElement('section');news.id='news';news.className='section';
      news.innerHTML='<div class="section-head"><h2>School News &amp; Announcements</h2></div>';
      admission.after(news);
    }
    const campaignNews=block('div','toss-2027-news',
      '<article><h3>داخلہ اسکالرشپ 2027 — پہلے 30 بچے</h3>'+scholarship+'<a href="#admissions">آن لائن داخلے کی درخواست دیں</a> · <a href="'+poster+'" target="_blank" rel="noopener">پمفلٹ دیکھیں</a></article>'+
      '<article><h3>جدید ڈیجیٹل تعلیمی سہولیات</h3>'+dashboard+'</article>'+
      '<article><h3>ضرورتِ اسٹاف اور آن لائن CV</h3><p>ویب ایپ پر Apply Now کھولیں، Apply for Job منتخب کریں، رجسٹر ہوں اور CV جمع کروائیں۔</p><a href="#jobs">ملازمت کے لیے درخواست دیں</a></article>'+
      '<article><h3>انتظامیہ و رابطہ</h3>'+contact+'</article>');
    const newsHeading=news.querySelector('.section-head')||news.querySelector('h2');
    if(newsHeading)newsHeading.after(campaignNews);else news.prepend(campaignNews);
    const panels={top:school,'public-calendar':calendar,jobs:jobsPanel,admissions:admission,news};
    Object.values(panels).forEach(panel=>panel.setAttribute('data-toss-public-panel',''));
    nav.setAttribute('role','tablist');
    buttons.forEach((button,i)=>{
      button.setAttribute('role','tab');button.setAttribute('aria-controls',panels[choices[i]].id||choices[i]);
      button.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();switchTab(choices[i],true)},true);
    });
    mounted={panels,buttons};
    switchTab(activeTab);
  }
  function init(){
    const root=document.getElementById('root');if(!root)return;
    mount();
    new MutationObserver(mount).observe(root,{childList:true});
    window.addEventListener('hashchange',()=>switchTab(fromHash()));
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
