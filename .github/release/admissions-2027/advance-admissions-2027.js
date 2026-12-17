/* Master Zafarwal's public 2027 admissions campaign. No workspace or Firebase writes. */
(() => {
  'use strict';
  if (location.hostname !== 'advance-school-system-zwl-2026.web.app') return;
  const poster = '/admissions-2027.webp';
  const offer = '<strong>پہلے 10 بچے:</strong> 100% سالانہ فیس معاف، مفت کتابیں اور مفت یونیفارم۔ <strong>اگلے 20 بچے:</strong> سالانہ فیس، کتابوں اور یونیفارم میں 50% رعایت۔';
  const scholarship = '<p>' + offer + '</p><p>بین الاقوامی فلاحی تنظیموں کے تعاون سے۔ ظفروال میں انتہائی مناسب فیس۔</p>';
  const dashboard = '<ul><li>ہر بچے کے لیے سکول سے منسلک ٹیبلٹ، آن لائن ڈائری، سبق، ہوم ورک اور کلاس ورک۔</li><li>روزانہ کارکردگی، حاضری و فیس ریکارڈ، سکول الرٹس اور موبائل ایپ پر نوٹیفکیشن۔</li><li>والدین کا اپنا ڈیش بورڈ، روزانہ ترقی کا چارٹ، براہِ راست رابطہ، جائزہ اور تبصرہ۔</li><li>ہفتہ وار فرائیڈے ٹیسٹ، ٹرم وار امتحانات، تعلیمی سطح اور مہارتوں کا جائزہ۔</li><li>ہر ماہ والدین و اساتذہ کی ملاقات، آن لائن اور پرنٹڈ ماہانہ پروگریس رپورٹ۔</li></ul>';
  const contact = '<p><b>Managing Director:</b> Dr Shiraz Anjum Sulari<br><b>Managed by:</b> Iram Shahzadi<br><b>Principal:</b> Noreen Karamat</p><p dir="ltr"><a href="tel:+923078267787">03078267787</a> · <a href="mailto:theoneschoolsystemzwl@gmail.com">theoneschoolsystemzwl@gmail.com</a><br>Eid Gah Road, near Masjid Bait-ul-Mukarram, Zafarwal</p>';
  function block(tag,id,html) {
    const el = document.createElement(tag);
    el.id = id; el.className = 'toss-2027-campaign'; el.dir = 'rtl'; el.lang = 'ur'; el.innerHTML = html;
    return el;
  }
  function mount() {
    const root = document.getElementById('root');
    if (!root) return;
    const nav = root.querySelector('.icon-strip');
    const jobs = root.querySelector('#jobs');
    const news = root.querySelector('#news');
    if (!nav || !jobs || !jobs.querySelector('#admissions')) return;
    if (!root.querySelector('#toss-2027-poster')) {
      const hero = block('section','toss-2027-poster',
        '<div class="toss-2027-hero-copy"><p class="toss-2027-kicker" dir="ltr">ADMISSIONS OPEN 2027</p><h2>نیا انداز، جدید تعلیمی نظام</h2><h3>پہلے 30 بچوں کے لیے خصوصی اسکالرشپ</h3>' +
        scholarship + '<p>بین الاقوامی معیار کی تعلیم، جدید آن لائن سکول مینجمنٹ سافٹ ویئر۔</p>' +
        '<div class="toss-2027-actions"><a href="#admissions">آن لائن داخلے کے لیے درخواست دیں</a><a href="#jobs">ضرورتِ اسٹاف — آن لائن CV</a></div>' +
        '<p>Apply Now منتخب کریں، پھر Apply for Admission یا Apply for Job منتخب کریں۔</p><a class="toss-2027-url" dir="ltr" href="https://advance-school-system-zwl-2026.web.app/">advance-school-system-zwl-2026.web.app</a></div>' +
        '<a class="toss-2027-poster-link" href="'+poster+'" target="_blank" rel="noopener"><img width="1055" height="1491" src="'+poster+'" alt="The One School System Zafarwal Admissions Open 2027 — 100% and 50% scholarships, digital education, online admissions and jobs"><span>مکمل پمفلٹ کھولیں</span></a>');
      nav.before(hero);
    }
    if (!jobs.querySelector('#toss-2027-applications')) {
      const details = block('div','toss-2027-applications',
        '<div class="toss-2027-application-card"><h3>داخلے جاری ہیں — 2027</h3>'+scholarship+'<p>اپنے بچے کا داخلہ آن لائن بک کروانے کے لیے نیچے Apply Now دبائیں، Apply for Admission منتخب کریں اور رجسٹریشن کریں۔</p></div>' +
        '<div class="toss-2027-application-card"><h3>ضرورتِ اسٹاف</h3><p>اساتذہ اور دیگر موزوں امیدوار Apply Now کے ذریعے Apply for Job منتخب کریں، اپنا آئی ڈی بنائیں، اور اپنی CV آن لائن جمع کروائیں۔</p></div>');
      const heading = jobs.querySelector('h2');
      if (heading) heading.after(details); else jobs.prepend(details);
      // Remove only the obsolete public default descriptions, not owner-entered announcements.
      for (const p of jobs.querySelectorAll(':scope > p')) {
        if (/^(Job Application\s*·\s*Teaching opportunities|Student Admission\s*·\s*Admissions)\s*—\s*details to be announced\.?$/i.test(p.textContent.trim())) p.hidden = true;
      }
    }
    if (!root.querySelector('#toss-2027-news')) {
      const campaignNews = block('div','toss-2027-news',
        '<article><h3>داخلہ اسکالرشپ 2027 — پہلے 30 بچے</h3>'+scholarship+'<a href="#admissions">آن لائن داخلہ</a></article>' +
        '<article><h3>جدید ڈیجیٹل تعلیمی سہولیات</h3>'+dashboard+'</article>' +
        '<article><h3>ضرورتِ اسٹاف اور آن لائن CV</h3><p>ویب ایپ پر Apply Now کھولیں، Apply for Job منتخب کریں، رجسٹر ہوں اور CV جمع کروائیں۔</p><a href="#jobs">ملازمت کے لیے درخواست دیں</a></article>' +
        '<article><h3>انتظامیہ و رابطہ</h3>'+contact+'<a href="'+poster+'" target="_blank" rel="noopener">مکمل ایڈمیشن پمفلٹ</a></article>');
      if (news) {
        const heading = news.querySelector('.section-head') || news.querySelector('h2');
        if (heading) heading.after(campaignNews); else news.prepend(campaignNews);
      } else {
        const fallback = document.createElement('section');
        fallback.id = 'news'; fallback.className='section';
        fallback.innerHTML='<h2>School News &amp; Announcements</h2>';
        fallback.append(campaignNews);
        jobs.closest('.section')?.after(fallback);
      }
    }
  }
  function init() {
    const root = document.getElementById('root');
    if (!root) return;
    mount();
    // Main app renders the public/authenticated pages by replacing root's children.
    // Do not observe scrolling slideshow internals or create a timer.
    new MutationObserver(mount).observe(root,{childList:true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
