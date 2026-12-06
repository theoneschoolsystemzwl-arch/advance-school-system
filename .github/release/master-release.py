#!/usr/bin/env python3
"""Build numbered release metadata from the confirmed preceding live release."""
import json, os, re, sys
from datetime import datetime, timezone
from pathlib import Path
HERE=Path(__file__).resolve().parent

def version(n):
    if type(n) is not int or n<1: raise ValueError("Invalid release sequence")
    if n<=11: return f"1.{n-1}"
    i=n-12
    return f"1.{2+i//10}.{1+i%10}"

def read(p): return json.loads(Path(p).read_text())
def write(p,d): Path(p).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')

SCHOOL_WORDS=('ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE','TEN','ELEVEN','TWELVE','THIRTEEN','FOURTEEN','FIFTEEN','SIXTEEN','SEVENTEEN')
def slot_name(school_id):
    assert re.fullmatch(r'S(?:0[1-9]|1[0-7])',school_id)
    n=int(school_id[1:])
    return f'TOSS-SCHOOL-{SCHOOL_WORDS[n-1]}'

def registry():
    data=json.loads(os.environ['ADVANCE_SCHOOL_REGISTRY']) if os.environ.get('ADVANCE_SCHOOL_REGISTRY') else read(HERE/'schools.json')
    slots=data['schools']
    enabled_ids=[f"S{i:02}" for i in range(1,8)]
    legacy_ids=[f"S{i:02}" for i in range(1,11)]
    assert [s['id'] for s in slots] in (enabled_ids,legacy_ids)
    # Existing private registries may still contain the three unused placeholders.
    # Refuse to silently remove any actual or approved project.
    for s in slots[7:]:
        assert s['state']=='unprovisioned' and not s.get('approved') and not s.get('projectId') and not s.get('site'), 'Cannot retire a provisioned school'
    slots=slots[:7]
    data={**data,'schools':slots}
    ids={data['master']['projectId']}; sites={data['master']['site']}
    for s in slots:
        assert s['state'] in ('unprovisioned','pilot','active','paused')
        assert isinstance(s['entitlements'],list) and len(set(s['entitlements']))==len(s['entitlements'])
        if s['state'] in ('pilot','active'):
            assert s.get('approved') is True and s.get('projectId') and s.get('site')
            assert s['projectId'] not in ids and s['site'] not in sites
            ids.add(s['projectId']);sites.add(s['site'])
    return data

def owner_setup_directory(schools):
    # Owner setup display only; never expand approved deployment targets or grant access.
    known={s['id']:s for s in schools['schools']}
    result=[]
    for n in range(1,18):
        sid=f'S{n:02}'
        s=known.get(sid, {})
        item=dict(id=sid,name=slot_name(sid),state=s.get('state','verification-required'))
        if s.get('projectId'): item['projectId']=s['projectId']
        elif n>=8: item['projectId']='toss-school-'+SCHOOL_WORDS[n-1].lower()
        result.append(item)
    return result

def make_release(live,sha,policy,schools):
    assert re.fullmatch('[0-9a-f]{40}',sha)
    assert policy['kind'] in ('development','bugfix','feature')
    assert type(policy.get('masterOnly',False)) is bool
    required=policy['requiredFeatures']
    assert isinstance(required,list) and len(set(required))==len(required)
    assert all(re.fullmatch(r'[a-z][a-z0-9-]{0,59}',x) for x in required)
    assert set(live.get('requiredFeatures',[])) <= set(required), 'Do not unintentionally remove cumulative paid feature gates'
    if policy['kind']=='feature': assert required, 'A paid feature release needs a feature entitlement'
    if live.get('releaseNumber') is not None:
        n=live['releaseNumber']; assert live.get('softwareVersion')==version(n)
        if live['version']!=sha: n+=1
    else: n=1
    return dict(schema=1,version=sha,softwareVersion=version(n),releaseNumber=n,
        previousSoftwareVersion=live.get('softwareVersion'),kind=policy['kind'],
        title=policy['title'],notesUr=policy['notesUr'],requiredFeatures=required,
        releasedAt=datetime.now(timezone.utc).isoformat(),edition='master',schoolId='MASTER',
        masterOnly=policy.get('masterOnly',False),
        schools=owner_setup_directory(schools))

def public_update_feed(data):
    """Public release status contains no school names, projects, registry or notes."""
    return {k:data[k] for k in ('schema','softwareVersion','releaseNumber','requiredFeatures','masterOnly')}

def embed_release(html,data):
    payload=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    return html.replace('</head>', '<script type="application/json" id="advance-installed-release">'+payload+'</script></head>',1)

def apply_master_branding(root):
    # Static product branding only. Never touch stored school records or project IDs.
    replacements=(
        ('Advance School System Zafarwal','The One School System'),
        ('ADVANCE SCHOOL SYSTEM ZAFARWAL','THE ONE SCHOOL SYSTEM'),
        ('Advance School System','The One School System'),
        ('ADVANCE SCHOOL SYSTEM','THE ONE SCHOOL SYSTEM'),
        ('ایڈوانس سکول سسٹم ظفروال','دی ون سکول سسٹم'),
        ('ایڈوانس سکول سسٹم','دی ون سکول سسٹم'),
        ('Dr. Sheraz Anjum Sulahri','Dr. Shiraz Anjum Sulahri'),
        ('ڈاکٹر شراز انجم سلہری','ڈاکٹر شیراز انجم سلہری'),
    )
    for name in ('index.html','app.js','academic.js','role-accounts.js','language.js','manifest.webmanifest'):
        p=root/name
        if not p.exists():continue
        content=p.read_text()
        for old,new in replacements:content=content.replace(old,new)
        p.write_text(content)
    manifest_path=root/'manifest.webmanifest'
    if manifest_path.exists():
        manifest=read(manifest_path);manifest.update(name='The One School System',short_name='TOSS');write(manifest_path,manifest)

def apply_admin_session_creation(root):
    """Allow authorized shared-workspace Admins to create sessions, not to delete/activate/transfer."""
    from pathlib import Path
    import subprocess
    p=Path(root)/'academic.js'
    s=p.read_text()
    def once(old,new):
        nonlocal s
        assert s.count(old)==1,(old[:120],s.count(old))
        s=s.replace(old,new,1)
    def within(begin,end,old,new):
        nonlocal s
        a=s.index(begin); b=s.index(end,a+len(begin)); part=s[a:b]
        assert part.count(old)==1,(begin,old[:120],part.count(old))
        s=s[:a]+part.replace(old,new,1)+s[b:]
    # The existing server-authenticated full Admin binding remains mandatory.
    once("function wizardManagerPage(){", """function wizardCanCreateSession(){
 return WORKSPACE==='owner'&&!!BOOT.cloud&&editor(1)&&(owner()||advanceFullAdmin());
}
let wizardAdminBlankId='',wizardAdminBlankSession='';
function wizardAdminBlankWritable(){
 const d=A.sessionSetupDraft;
 if(!advanceFullAdmin()||!wizardCanCreateSession()||!wizardManagerOpen||wizardLiveSession()||wizardEditingTemplate()||!wizardAdminBlankId||d?.adminCreationId!==wizardAdminBlankId)return false;
 const m=wizardMatchingSession(d,A.sessions);
 return !m||m.id===wizardAdminBlankSession&&!wizardSessionReadOnly(m);
}
function wizardManagerPage(){""")
    within("function wizardManagerPage(){","function wizardManagerReadForm", "const editable=owner()&&WORKSPACE==='owner'&&editor(1),date=", "const canCreate=wizardCanCreateSession(),editable=owner()&&WORKSPACE==='owner'&&editor(1),date=")
    within("function wizardManagerPage(){","function wizardManagerReadForm", "if(!editable)return header+'</section>';", "if(!canCreate)return header+'</section>';")
    within("function wizardManagerPage(){","function wizardManagerReadForm", "+(editable?'<button type=\"button\" data-wizard-manager-refresh=", "+(canCreate?'<button type=\"button\" data-wizard-manager-refresh=")
    within("function wizardManagerPage(){","function wizardManagerReadForm", "const transferButton='<button", "const transferButton=editable?'<button")
    within("function wizardManagerPage(){","function wizardManagerReadForm", "Data Transfer / Promotion</button>';", "Data Transfer / Promotion</button>':'';")
    within("function wizardManagerPage(){","function wizardManagerReadForm", "if(transferPanelOpen)return", "if(editable&&transferPanelOpen)return")
    # Admin refresh validates a copy of permanent defaults, never writes the shared default templates independently.
    within("async function wizardManagerRefresh(","function wizardAutoCheckDefaults(", "const baseline=A.sessionPermanentDefaults", "if(!owner())return templates[n];\n const baseline=A.sessionPermanentDefaults")
    within("const b=e.target.closest?.('[data-wizard-manager-view]", "const form=e.target;if(!form.matches?.('[data-wizard-manager-form]')", "if(!owner()||WORKSPACE!=='owner'||!editor(1)||wizardManagerBusy||wizardDefaultsBusy)return;", """if(!wizardCanCreateSession()||wizardManagerBusy||wizardDefaultsBusy)return;
 if(!owner()&&(b.hasAttribute('data-wizard-manager-edit')||b.hasAttribute('data-wizard-template-done')))return;""")
    within("if(b.hasAttribute('data-wizard-manager-blank'))", "const form=e.target;if(!form.matches?.('[data-wizard-manager-form]')", "A.sessionSetupDraft={version:1,step1:one,completed:[1],updatedAt:new Date().toISOString()};", """if(!owner()){wizardAdminBlankId=auth.id+':'+Date.now()+':'+Math.random().toString(36).slice(2);wizardAdminBlankSession='';}
   A.sessionSetupDraft={version:1,step1:one,completed:[1],updatedAt:new Date().toISOString(),...(!owner()?{adminCreationId:wizardAdminBlankId}:{})};""")
    # Do not let Admin initiation replace an unsaved Owner default template.
    within("if(b.hasAttribute('data-wizard-manager-blank'))", "const form=e.target;if(!form.matches?.('[data-wizard-manager-form]')", "if(prior?.step3?.termCount", "if(owner()&&prior?.step3?.termCount")
    within("const form=e.target;if(!form.matches?.('[data-wizard-manager-form]')", "const b=e.target.closest?.('[data-wizard-session-open]", "if(wizardManagerBusy||wizardDefaultsBusy||!owner()||WORKSPACE!=='owner'||!editor(1)||!BOOT.cloud)return;", "if(wizardManagerBusy||wizardDefaultsBusy||!wizardCanCreateSession()||wizardLiveSession()||wizardEditingTemplate())return;")
    within("const form=e.target;if(!form.matches?.('[data-wizard-manager-form]')", "const b=e.target.closest?.('[data-wizard-session-open]", "const prior=active()?.id;\n  await wizardCommitDraft", "if(!wizardCanCreateSession())throw Error('Session creation permission changed.');\n  wizardConfirmAvailableRange(one);\n  const prior=active()?.id;\n  await wizardCommitDraft")
    # Blank-wizard editing only applies to this Admin's own in-progress creation, never an existing unrelated session.
    once("return owner()||!!(BOOT.cloud&&(advanceFullAdmin()||advanceFullTeacher())&&editor(1)&&s", "return owner()||wizardAdminBlankWritable()||!!(BOOT.cloud&&(advanceFullAdmin()||advanceFullTeacher())&&editor(1)&&s")
    within("function freshSessionSetupPage(){","function sessionSetupAccordionMarkup(", "const canEdit=owner()&&WORKSPACE==='owner'&&editor(1);","const canEdit=(owner()||wizardAdminBlankWritable())&&WORKSPACE==='owner'&&editor(1);")
    within("function wizardAddPanels(","document.addEventListener('click'", "const editable=owner()&&WORKSPACE==='owner'&&editor(1);","const editable=(owner()||wizardAdminBlankWritable())&&WORKSPACE==='owner'&&editor(1);")
    for token in ["form.dataset.sessionSetup!=='step1'","form.dataset.sessionSetup!=='step3'","form.dataset.sessionSetup!=='wizardpublish'"]:
        within(token,"},true);","if(!owner()||WORKSPACE!=='owner'||!editor(1)||!BOOT.cloud)throw Error('Authenticated Owner required.');","if(!(owner()||wizardAdminBlankWritable())||WORKSPACE!=='owner'||!editor(1)||!BOOT.cloud)throw Error('Session creation edit access is required.');")
    within("form.dataset.sessionSetup!=='step1'","},true);","version:1,step1:one,completed:unchanged?prior.completed:[1]","version:1,step1:one,...(!owner()?{adminCreationId:wizardAdminBlankId}:{}),completed:unchanged?prior.completed:[1]")
    within("function sessionDurationLiveEdit(","// Native mobile date controls","!owner()||!editor(1)","!wizardSettingsCanWrite()||!editor(1)")
    within("const form=e.target.closest?.('[data-session-setup=\"step4\"]');","},true);","!owner()||!editor(1)","!wizardSettingsCanWrite()||!editor(1)")
    within("function wizardAutoLinkReady(","const btn=e.target.closest?.('[data-wizard-delete-class]')","!owner()||WORKSPACE!=='owner'||!editor(1)||!BOOT.cloud","!(owner()||wizardAdminBlankWritable())||WORKSPACE!=='owner'||!editor(1)||!BOOT.cloud")
    within("const b=e.target.closest?.('[data-wizard-audit]')","},true);","!owner()||WORKSPACE!=='owner'||!editor(1)||!BOOT.cloud","!(owner()||wizardAdminBlankWritable())||WORKSPACE!=='owner'||!editor(1)||!BOOT.cloud")
    # Only the session created by this blank draft can be edited in that wizard.
    within("async function wizardCommitDraft(","function wizardSessionFromDraft(","const match=wizardMatchingSession(next,sessions);","const match=wizardMatchingSession(next,sessions);\n if(!owner()&&!wizardLiveSession()&&match&&(!wizardAdminBlankWritable()||match.id!==wizardAdminBlankSession))throw Error('Existing session is protected.');")
    within("async function wizardCommitDraft(","function wizardSessionFromDraft(","A.sessions=[...sessions,linked];selected=", "A.sessions=[...sessions,linked];if(!owner()&&wizardAdminBlankWritable()===false&&next.adminCreationId===wizardAdminBlankId&&wizardAdminBlankId)wizardAdminBlankSession=linked.id;selected=")
    within("form.dataset.sessionSetup!=='wizardpublish'","},true);","const next=wizardSessionFromDraft(draft,match);","if(!owner()&&match&&match.id!==wizardAdminBlankSession)throw Error('Existing session is protected.');\n  const next=wizardSessionFromDraft(draft,match);")
    within("form.dataset.sessionSetup!=='wizardpublish'","},true);","selected=next.id;changed=true;","selected=next.id;if(!owner()&&draft.adminCreationId===wizardAdminBlankId)wizardAdminBlankSession=next.id;changed=true;")
    p.write_text(s)
    subprocess.run(['node','--check',str(p)],check=True)

    subprocess.run(['node','-e',r'''const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync(process.argv[1],'utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+a.length));
const handlers=[];
const c={WORKSPACE:'owner',BOOT:{cloud:true,flush:async()=>{}},WIZARD_DEFAULT_REVISION:3,role:'Admin',edit:true,owner:()=>c.role==='Owner',advanceFullAdmin:()=>c.role==='Admin'&&c.verified,verified:true,editor:n=>n===1&&c.edit,auth:{id:'A3'},A:{sessions:[]},today:()=> '2026-12-06',active:()=>null,wizardManagerInput:{name:'2027',start:'2027-01-01',end:'2027-12-31'},wizardManagerInputDefault:()=>c.wizardManagerInput,wizardManagerCreateOpen:false,wizardManagerOpen:false,wizardManagerBusy:false,wizardDefaultsBusy:false,wizardEditingTemplate:()=>false,wizardLiveSession:()=>null,wizardMatchingSession:(d,s)=>s.find(v=>v.start===d?.step1?.start&&v.end===d?.step1?.end),wizardSessionReadOnly:s=>s.status==='Closed',metrics:()=>'',esc:String,wizardSessionStatus:s=>s.status,wizardSessionProtected:()=>false,wizardManagerChoice:3,wizardManagerUnlocked:0,transferPanelOpen:false,wizardManagerLabel:n=>n+' terms',field:()=>'',wizardManagerReadForm:()=>c.wizardManagerInput,wizardConfirmAvailableRange:()=>{},wizardManagerRefresh:async()=>({draft:{step1:c.wizardManagerInput},report:Array.from({length:10},(_,i)=>({key:i+1,ok:true}))}),confirm:()=>true,wizardCommitDraft:async()=>{c.commits++},commits:0,render(){},toast(){},document:{addEventListener:(k,f)=>handlers.push(f)}};
vm.createContext(c);
vm.runInContext(slice('function wizardCanCreateSession(){','function wizardManagerReadForm('),c);
const submitStart=src.lastIndexOf("document.addEventListener('submit'",src.indexOf("const form=e.target;if(!form.matches?.('[data-wizard-manager-form]')"));
const submitEnd=src.indexOf('},true);',submitStart)+8;
vm.runInContext(src.slice(submitStart,submitEnd),c);
const event=()=>({target:{matches:()=>true,querySelector:()=>({style:{}})},submitter:{},preventDefault(){},stopImmediatePropagation(){}});
(async()=>{
 for(const id of ['A1','A2','A3']){c.auth.id=id;assert.equal(c.wizardCanCreateSession(),true);assert.match(c.wizardManagerPage(),/data-wizard-create-toggle/);assert.doesNotMatch(c.wizardManagerPage(),/data-transfer-toggle/)}
 c.auth.id='A3';c.wizardManagerCreateOpen=true;assert.match(c.wizardManagerPage(),/Create Selected Session/);assert.match(c.wizardManagerPage(),/Create New Blank Session/);
 await handlers[0](event());assert.equal(c.commits,1);
 for(const [role,edit,verified,cloud] of [['Admin',false,true,true],['Admin',true,false,true],['Teacher',true,true,true],['Admin',true,true,false],['Parent',true,true,true]]){
   Object.assign(c,{role,edit,verified});c.BOOT.cloud=cloud;assert.equal(c.wizardCanCreateSession(),false);assert.doesNotMatch(c.wizardManagerPage(),/data-wizard-create-toggle/);await handlers[0](event());assert.equal(c.commits,1);
 }
 Object.assign(c,{role:'Owner',edit:true});c.BOOT.cloud=true;assert.match(c.wizardManagerPage(),/data-transfer-toggle/);assert.match(c.wizardManagerPage(),/data-wizard-create-toggle/);
 Object.assign(c,{WIZARD_DEFAULT_REVISION:3,role:'Admin',edit:true,verified:true,wizardManagerOpen:true});
 vm.runInContext("wizardAdminBlankId='A3:draft';wizardAdminBlankSession='';",c);
 c.A.sessionSetupDraft={adminCreationId:'A3:draft',step1:{start:'2027-01-01',end:'2027-12-31'}};assert.equal(c.wizardAdminBlankWritable(),true);
 c.A.sessions=[{id:'existing',start:'2027-01-01',end:'2027-12-31',status:'Upcoming'}];assert.equal(c.wizardAdminBlankWritable(),false);
 vm.runInContext("wizardAdminBlankSession='existing'",c);assert.equal(c.wizardAdminBlankWritable(),true);
 c.A.sessions[0].status='Closed';assert.equal(c.wizardAdminBlankWritable(),false);
 console.log('PASS A1–A3 create visibility, A3 submit, unauthorized role denial, owner-only transfer, blank draft isolation');
})().catch(e=>{console.error(e);process.exitCode=1});
''',str(p)],check=True)


def main():
    root=Path(sys.argv[1]); live=read(sys.argv[2]); sha=os.environ['GITHUB_SHA']
    policy=read(HERE/'release-policy.json'); data=make_release(live,sha,policy,registry())
    apply_master_branding(root)
    import runpy
    runpy.run_path(str(HERE/'advance-theme-build.py'))['apply'](root)
    write(root/'release-version.json',data)
    write(root/'release-update.json',public_update_feed(data))
    # School editions may check only the registry-free version endpoint.
    hosting_config=root.parent/'firebase.json'
    config=read(hosting_config)
    config['hosting']['headers'].append({'source':'/release-update.json','headers':[{'key':'Access-Control-Allow-Origin','value':'*'},{'key':'Cache-Control','value':'no-store'}]})
    write(hosting_config,config)
    # Add self-only password controls to every edition; no account changes at build time.
    import runpy,subprocess
    runpy.run_path(str(HERE/'advance-password-build.py'))['apply'](root)
    runpy.run_path(str(HERE/'advance-fast-login.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-fast-login.cjs'),str(root)],check=True)
    runpy.run_path(str(HERE/'advance-live-workspace.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-live-workspace.cjs'),str(root)],check=True)
    apply_admin_session_creation(root)
    # Keep Active LEDs crisp after all theme rules have been staged.
    css=root/'compact.css'
    css.write_text(css.read_text()+'\n'+(HERE/'advance-session-led.css').read_text())
    (root/'advance-owner-onboarding.js').write_text((HERE/'advance-owner-onboarding.js').read_text())
    p=root/'index.html'; p.write_text(p.read_text().replace('</body>',f'<script src="/advance-owner-onboarding.js?v={sha}" defer></script></body>'))
    for name in ('bootstrap.js','role-accounts.js','advance-password-ui.js','advance-owner-onboarding.js'):
        subprocess.run(['node','--check',str(root/name)],check=True)
    # Install release metadata.
    (root/'developer-release.js').write_text((HERE/'developer-release.js').read_text())
    p=root/'index.html'; s=p.read_text()
    assert '</body>' in s and 'developer-release.js' not in s
    p.write_text(embed_release(s,data).replace('</body>',f'<script src="/developer-release.js?v={sha}" defer></script></body>'))
    print(f"Release {data['softwareVersion']} ({data['releaseNumber']})")

if __name__=='__main__': main()

