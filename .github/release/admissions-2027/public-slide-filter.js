/* Public master display only. Owner draft and published settings are not edited or deleted. */
function advanceMasterPublicDisplayFilter(config){
  if(typeof location==='undefined'||location.hostname!=='advance-school-system-zwl-2026.web.app'||!config)return config;
  // Reuse the ten already-published child pictures, but never their old card text.
  // Only allow the original school-gallery paths or public image data; no external URLs.
  const published=Array.isArray(config.slides)?config.slides:[];
  if(typeof window!=='undefined')window.AdvanceMasterAdmissionsPhotos=Array.from({length:10},(_,i)=>{
    const src=published[i]?.active?published[i].image:'';
    return typeof src==='string'&&(/^\/school-gallery\/(?:main-trio|banner-(?:0[1-9]|10))\.jpg$/.test(src)||/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src))?src:'/school-gallery/banner-'+String(i+1).padStart(2,'0')+'.jpg';
  });
  const allowed=new Set(['ADMISSION UPDATE','SCHOOL NOTICE','SCHOOL ACTIVITIES','SCHOOL OVERVIEW','UPCOMING EXAM','JOB ADVERTISEMENT','STAFF REQUIRED']);
  const norm=value=>String(value||'').trim().toUpperCase().replace(/\s+/g,' ');
  const internal=/fee collection|pending fees?|overdue accounts?|fee balances?|fee records?|online fees?|student dues?|salary|payroll|attendance|visitor record|student records?|fee payment|فیس وصولی|بقایا|حاضری|تنخواہ|اندرونی/i;
  const slides=published.filter(slide=>{
    if(!slide?.active||!allowed.has(norm(slide.category)))return false;
    const title=String(slide.title||'').trim(),text=String(slide.text||'').trim();
    if(!text&&(!title||norm(title)===norm(slide.category)))return false;
    return !internal.test([slide.category,title,text].join(' '));
  });
  // News can carry explicit public notices; never autoplay dashboard/fee/attendance cards on the landing page.
  return {...config,gallery:false,slides};
}
function advancePublicDisplayConfig(){
  return advanceMasterPublicDisplayFilter(advancePublicDisplayConfigUnfiltered());
}
