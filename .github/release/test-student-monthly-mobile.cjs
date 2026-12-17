'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=process.argv[2],s=fs.readFileSync(path.join(root,'academic.js'),'utf8'),a=s.indexOf('// Derived from the saved session.'),b=s.indexOf('const prevPage=page;page=function(n){',a);
assert.ok(a>0&&b>a);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CONTRAST_CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:360,height:800}}),errors=[];page.setDefaultTimeout(6000);page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<main id="root"></main>');
  await page.addStyleTag({path:path.join(root,'compact.css')});
  await page.addScriptTag({content:`
   const tab=8,WORKSPACE='owner',BOOT={cloud:true,flush:async()=>{await Promise.resolve()}},owner=()=>true,advanceFullAdmin=()=>false,allowed=()=>true,writable=()=>true;
   const esc=v=>String(v).replaceAll('<','&lt;'),picker=()=>'',opt=(v,l,c)=>'<option value="'+v+'" '+(v===c?'selected':'')+'>'+esc(l)+'</option>';
   const days=(a,b)=>a<=b?['2026-01-02','2026-01-09','2026-01-16','2026-01-23'].filter(d=>a<=d&&d<=b):[];
   const taToday=()=>'2026-01-31',taAuto=()=>'',taStatus=()=>'P',advanceCalendarEvents=()=>[],afrTerms=()=>[{}],afrDates=()=>days('2026-01-01','2026-01-31'),afrSaved=(x,id,d)=>({value:d==='2026-01-23'?0:50,absent:d==='2026-01-23'});
   const ledgerHeads=[['tuitionFee','tuitionFeePaid']],advanceLedgerPreview=()=>({months:[{monthKey:'2026-01',tuitionFee:100,tuitionFeePaid:100}]});
   const registry={students:{ST1:{name:'Student A'}}}, x={id:'s',start:'2026-01-01',end:'2026-12-31',classes:[{id:'c',name:'Class A'}],familyEnrollments:{ST1:{classId:'c',account:'AC1'}}};
   const current=()=>x,save=()=>true,toast=text=>window.statusMessage=text;
   window.AdvanceOpenStudentDiary=async()=>{window.diaryOpened=true};
   ${s.slice(a,b)}
   function render(){document.querySelector('#root').innerHTML=studentMonthView==='report'?studentMonthPage(x):studentMonthToolbar();}
   render();`});
  await page.getByRole('button',{name:'Student Diary'}).click();
  assert.equal(await page.evaluate(()=>window.diaryOpened),true);
  await page.getByRole('button',{name:'Student Report'}).click();
  await page.getByText('37.5%',{exact:true}).waitFor();
  await page.getByLabel('Teacher Progress (%)',{exact:true}).fill('100');
  await page.getByRole('button',{name:'Save Teacher Progress'}).click();
  await page.getByText('84.38%',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.statusMessage),'Teacher progress saved.');
  await page.getByLabel('Month',{exact:true}).selectOption('2026-02');
  await page.getByText('No eligible student or working day in this month.').waitFor();
  await page.getByRole('button',{name:'Students',exact:true}).click();
  assert.equal(await page.getByRole('heading',{name:'Monthly Student Report'}).count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('Student tab (360px): Diary entry, report, marks, assessment save, month change, and return verified with synthetic data.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
