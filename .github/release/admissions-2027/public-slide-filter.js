/* Public master display only. Owner draft and published settings are not edited or deleted. */
function advanceMasterPublicDisplayFilter(config){
  if(typeof location==='undefined'||location.hostname!=='advance-school-system-zwl-2026.web.app'||!config)return config;
  const allowed=new Set(['ADMISSION UPDATE','SCHOOL NOTICE','SCHOOL ACTIVITIES','SCHOOL OVERVIEW','UPCOMING EXAM','JOB ADVERTISEMENT','STAFF REQUIRED']);
  const norm=value=>String(value||'').trim().toUpperCase().replace(/\s+/g,' ');
  const internal=/fee collection|pending fees?|overdue accounts?|fee balances?|fee records?|online fees?|student dues?|salary|payroll|attendance|visitor record|student records?|fee payment|فیس وصولی|بقایا|حاضری|تنخواہ|اندرونی/i;
  const slides=(Array.isArray(config.slides)?config.slides:[]).filter(slide=>{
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
