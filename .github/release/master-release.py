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

def display_version(n):
    if type(n) is not int or n<0: raise ValueError("Invalid release number")
    if n<10: return f"Anjum.V.{n}"
    if n<1000: return f"Anjum.V.{n//10}.{n%10}"
    return f"Anjum.V.{n//1000}.{(n//10)%100:02}.{n%10}"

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
    excluded=policy.get('excludedSchoolIds',[])
    assert isinstance(excluded,list) and len(set(excluded))==len(excluded) and all(x in {f'S{i:02}' for i in range(1,18)} for x in excluded)
    return dict(schema=1,version=sha,softwareVersion=version(n),displayVersion=display_version(n),releaseNumber=n,
        **({'excludedSchoolIds':excluded} if excluded else {}),
        previousSoftwareVersion=live.get('softwareVersion'),kind=policy['kind'],
        title=policy['title'],notesUr=policy['notesUr'],requiredFeatures=required,
        releasedAt=datetime.now(timezone.utc).isoformat(),edition='master',schoolId='MASTER',
        masterOnly=policy.get('masterOnly',False),
        schools=owner_setup_directory(schools))

def public_update_feed(data):
    """Public release status contains no school names, projects, registry or notes."""
    return {k:data[k] for k in ('schema','softwareVersion','displayVersion','releaseNumber','requiredFeatures','masterOnly')}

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


def apply_full_owner_authority(root):
    """Delegate school operations without changing authenticated Owner identity or developer scope."""
    from pathlib import Path
    import subprocess
    root=Path(root)
    def edit(file,changes):
        p=root/file;s=p.read_text()
        for a,b in changes:
            assert s.count(a)==1,(file,a[:120],s.count(a))
            s=s.replace(a,b,1)
        p.write_text(s)
    # Authority is read from the UID-bound, owner-only Firestore grant, not from the workspace or account profile.
    edit('bootstrap.js',[
      ("return {f,profile:snap.data().profile,account}}", """const a=snap.data(),authority=a.role==='Admin'?f.db.doc(db,'advanceRoleAuthority',id):null;
 const profile={...a.profile,fullOwnerAuthority:false};
 if(authority){try{const grant=await f.db.getDocFromServer(authority);profile.fullOwnerAuthority=verifiedFullOwnerGrant(grant.data(),authentication.currentUser.uid)}catch(e){console.warn('Owner authority not available',e)}}
 return {f,profile,account,authority}}"""),
      ("async function adminContext(", """function verifiedFullOwnerGrant(grant,uid){return !!uid&&grant?.fullOwnerAuthority===true&&grant.grantedToUid===uid}
function schoolOwnerAuthority(){return !!cloud&&!!cloud.authentication.currentUser&&(mode==='owner'&&cloud.authentication.currentUser.uid===OWNER_UID||mode==='admin'&&adminProfile?.role==='Admin'&&adminProfile.fullOwnerAuthority===true)}
let authorityWatch=null;
async function adminContext("""),
      ("await loadCloud(x.f,x.profile);adminWatch=", """await loadCloud(x.f,x.profile);
 if(x.authority)authorityWatch=x.f.db.onSnapshot(x.authority,{includeMetadataChanges:true},s=>{
  if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;
  const next=verifiedFullOwnerGrant(s.data(),authentication.currentUser?.uid);
  if(next!==adminProfile.fullOwnerAuthority){adminProfile.fullOwnerAuthority=next;location.reload()}
 },()=>{if(adminProfile?.fullOwnerAuthority){adminProfile.fullOwnerAuthority=false;location.reload()}});
 adminWatch="""),
      ("adminWatch?.()},reset:", "adminWatch?.();authorityWatch?.()},reset:"),
      ("if(mode!=='owner'||!cloud||cloud.authentication.currentUser?.uid!==OWNER_UID)throw Error('Only the authenticated school owner can use backup and recovery.');","if(!schoolOwnerAuthority())throw Error('Full Owner Authority required for backup and recovery.');"),
      ("if(mode!=='owner'||!cloud||cloud.authentication.currentUser?.uid!==OWNER_UID)return;\n const p=publicSchoolFields", "if(!schoolOwnerAuthority())return;\n const p=publicSchoolFields"),
      ("if(mode!=='owner'||!cloud||cloud.authentication.currentUser?.uid!==OWNER_UID)throw Error('Verified Owner required');","if(!schoolOwnerAuthority())throw Error('Full Owner Authority required');"),
      ("['classic','seventeen','erp','bento','crystal','premium'].includes(a[0])","['classic','seventeen','erp','bento','crystal','premium','luxe'].includes(a[0])"),

    ])
    edit('app.js',[
      ("function owner(){return auth?.role==='Owner'}","""function owner(){return auth?.role==='Owner'}
function advanceSchoolOwnerAuthority(){return owner()||!!(advanceFullAdmin()&&BOOT.adminProfile?.fullOwnerAuthority===true)}
window.AdvanceSchoolOwnerAuthority=advanceSchoolOwnerAuthority;"""),
      ("queued&&owner()&&S.publicPageConfig","queued&&advanceSchoolOwnerAuthority()&&S.publicPageConfig"),
      ("function advanceRememberBranding(){if(!owner()","function advanceRememberBranding(){if(!advanceSchoolOwnerAuthority()"),
      ("if(!owner()||WORKSPACE!=='owner'||!BOOT.cloud)return;","if(!advanceSchoolOwnerAuthority()||WORKSPACE!=='owner'||!BOOT.cloud)return;"),
      ("window.AdvancePublicProjection=null;if(owner())","window.AdvancePublicProjection=null;if(advanceSchoolOwnerAuthority())"),
      ("if(!owner()||WORKSPACE!=='owner'||!BOOT.cloud||f.dataset.busy)return;","if(!advanceSchoolOwnerAuthority()||WORKSPACE!=='owner'||!BOOT.cloud||f.dataset.busy)return;"),
      ("if(!owner()||!BOOT.cloud)throw Error('Owner session changed.');","if(!advanceSchoolOwnerAuthority()||!BOOT.cloud)throw Error('Owner authority changed.');"),
      ("if(!owner()||g!==group||!q)return;","if(!advanceSchoolOwnerAuthority()||g!==group||!q)return;"),
      ("+(owner()&&window.AdvancePermanentSessionPanel?","+(advanceSchoolOwnerAuthority()&&window.AdvancePermanentSessionPanel?"),
      ("if(!owner()||!ownerSettingsOpen)advanceThemeDraft=null;","if(!advanceSchoolOwnerAuthority()||!ownerSettingsOpen)advanceThemeDraft=null;"),
      ("WORKSPACE==='owner'&&BOOT.mode!=='admin'?own:advanceThemeValid(pub)?pub:own","WORKSPACE==='owner'&&advanceSchoolOwnerAuthority()?own:advanceThemeValid(pub)?pub:own"),
      ("function advanceDesignOwn(){return typeof WORKSPACE!=='undefined'&&WORKSPACE==='owner'&&BOOT.mode!=='admin';}","function advanceDesignOwn(){return typeof WORKSPACE!=='undefined'&&WORKSPACE==='owner'&&advanceSchoolOwnerAuthority();}"),
      ("Sign in as Owner to save the school design.","Full Owner Authority is required to save the school design."),
      ("Theme preview only. Sign in as Owner to save.","Theme preview only. Sign in with Full Owner Authority to save."),

      ("if(!b||b.disabled||!owner()||!ownerSettingsOpen||advanceThemeSaving)return;","if(!b||b.disabled||!advanceSchoolOwnerAuthority()||!ownerSettingsOpen||advanceThemeSaving)return;"),
      ("if(!owner()||!ownerSettingsOpen||advanceDesignBusy||!advanceDesignParse", "if(!advanceSchoolOwnerAuthority()||!ownerSettingsOpen||advanceDesignBusy||!advanceDesignParse"),
      ("if(!b||b.disabled||!owner()||!ownerSettingsOpen||advanceDesignBusy)return;","if(!b||b.disabled||!advanceSchoolOwnerAuthority()||!ownerSettingsOpen||advanceDesignBusy)return;"),
      ("if(auth&&owner()&&S.publicPageConfig","if(auth&&advanceSchoolOwnerAuthority()&&S.publicPageConfig"),
      ("...(owner()?[['appearance'","...(advanceSchoolOwnerAuthority()?[['appearance'"),
      ("+(admin?'Admin':'Owner')+' Settings Dashboard", "+(admin?(advanceSchoolOwnerAuthority()?'Administrator · Full Owner Authority':'Admin'):'Owner')+' Settings Dashboard"),
      ("case 'employee-directory':if(owner())","case 'employee-directory':if(advanceSchoolOwnerAuthority())"),
      ("if(advancePublicRefreshBusy||!owner()||!BOOT.cloud","if(advancePublicRefreshBusy||!advanceSchoolOwnerAuthority()||!BOOT.cloud"),
    ])
    p=root/'app.js';s=p.read_text()
    # The two remaining owner-only early returns are theme and design panels, not the actual-owner identity or Master controls.
    assert s.count("if(!owner())return '';")==2
    s=s.replace("if(!owner())return '';","if(!advanceSchoolOwnerAuthority())return '';")
    # School profile and Owner profile remain distinct. Give full Admin all SCHOOL profile fields, without replacing identity.
    p.write_text(s)
    # All academic Owner gates represent school-local operation; the role identity remains unchanged.
    p=root/'academic.js';s=p.read_text()
    assert 'function transferAuthorized(){return owner()' in s
    s=s.replace('owner()','advanceSchoolOwnerAuthority()').replace("typeof owner==='function'", "typeof advanceSchoolOwnerAuthority==='function'")
    p.write_text(s)
    edit('employee.js',[
      ("let info,editable=owner();try{", "let info,editable=owner()||advanceSchoolOwnerAuthority()&&auth.id!==id;try{"),
      ("loading.remove();if(r.role==='Admin')editable=false;", """loading.remove();
 if(r.role==='Admin'&&owner()){
  const full=E('section');full.className='panel full-owner-authority';
  const title=E('label');const check=E('input');check.type='checkbox';check.disabled=true;check.name='full-owner-authority';check.setAttribute('aria-label','Full Owner Authority');title.append(check,E('strong','Full Owner Authority · Admin = Owner'));
  const msg=E('p','Checking Owner authority…');full.append(title,E('p','All operational and school settings powers, including session data transfer, deletion, backup, and public page. The real Owner retains control of this grant, personal identity, and Developer settings.'),msg);box.append(full);
  try{const a=await window.AdvanceRoles.ownerCall({action:'authorityStatus',id});if(!full.isConnected)return;check.checked=a.fullOwnerAuthority===true;check.disabled=info.status!=='active';msg.textContent=check.disabled?'Activate the Admin login first.':check.checked?'Enabled':'Disabled';const save=B('Save Full Owner Authority',async()=>{if(check.disabled)return;save.disabled=true;try{await window.AdvanceRoles.ownerCall({action:'fullOwnerAuthority',id,enabled:check.checked});msg.textContent=check.checked?'Saved · Full Owner Authority enabled':'Saved · Full Owner Authority revoked';toast(msg.textContent)}finally{save.disabled=false}});save.disabled=check.disabled;full.append(save)}catch(e){msg.textContent='Could not read authority: '+e.message}
 }
 if(r.role==='Admin')editable=false;"""),
      ("Owner-only security and account controls remain protected.","Full Owner Authority may be enabled only by the actual Owner."),
      ("headerSearch:async(g,q)=>{if(!owner())","headerSearch:async(g,q)=>{if(!advanceSchoolOwnerAuthority())"),
    ])
    edit('role-accounts.js',[
      ("if(action==='authority'){if(!owner())throw Error('Only Owner can grant role authority');const a=(await f.db.getDocFromServer(account)).data();if(payload.enabled&&(!a||a.status!=='active'||a.role!=='Admin'))throw Error('Activate this Admin account first');await f.db.setDoc(f.db.doc(db,'advanceRoleAuthority',id),{canEditRoles:payload.enabled===true,grantedToUid:a?.uid||'',updatedAt:f.db.serverTimestamp()});return {status:'saved'}}", """if(action==='authority'||action==='fullOwnerAuthority'){
 if(!owner()||roleOf(id)!=='Admin')throw Error('Only the actual Owner can grant Admin authority');
 const ref=f.db.doc(db,'advanceRoleAuthority',id);
 await f.db.runTransaction(db,async tx=>{
  const accountSnap=await tx.get(account),priorSnap=await tx.get(ref),a=accountSnap.data(),prior=priorSnap.data();
  if(payload.enabled&&(!a||a.status!=='active'||a.role!=='Admin'||!a.uid))throw Error('Activate this Admin account first');
  const uid=a?.uid||'',same=!!uid&&prior?.grantedToUid===uid;
  const next={canEditRoles:same&&prior.canEditRoles===true,fullOwnerAuthority:same&&prior.fullOwnerAuthority===true,grantedToUid:uid,updatedAt:f.db.serverTimestamp()};
  next[action==='authority'?'canEditRoles':'fullOwnerAuthority']=payload.enabled===true;
  tx.set(ref,next);
 });return {status:'saved'}
}"""),
      ("return {enabled:snap.exists()&&snap.data().canEditRoles===true&&a?.status==='active'&&snap.data().grantedToUid===a.uid}","const grant=snap.data(),valid=a?.status==='active'&&a.role==='Admin'&&!!a.uid&&grant?.grantedToUid===a.uid,fullOwnerAuthority=!!valid&&grant.fullOwnerAuthority===true;return {enabled:!!valid&&(grant.canEditRoles===true||fullOwnerAuthority),roleAuthority:!!valid&&grant.canEditRoles===true,fullOwnerAuthority}"),
    ])
    edit('employee.js',[
      ("check.disabled=false;row.append(save)}catch(e){msg.textContent=e.message}}}", """check.disabled=false;row.append(save);
 const full=E('input');full.type='checkbox';full.name='full-owner-authority';full.checked=info.fullOwnerAuthority===true;full.setAttribute('aria-label','Full Owner Authority');const label2=E('label');label2.className='full-owner-authority';label2.append(full,E('strong','Full Owner Authority · Admin = Owner'));const note=E('p',full.checked?'Enabled':'Disabled');const saveFull=B('Save Full Owner Authority',async()=>{saveFull.disabled=true;try{await window.AdvanceRoles.ownerCall({action:'fullOwnerAuthority',id:r.id,enabled:full.checked});note.textContent=full.checked?'Saved · Enabled':'Saved · Revoked';toast(note.textContent)}finally{saveFull.disabled=false}});row.append(label2,E('small','All school operations, including session transfer, school settings and backup. Only the actual Owner can change this grant.'),note,saveFull)
 }catch(e){msg.textContent=e.message}}}"""),
    ])
    # The ordinary role-authority switch displays its own flag, not the derived full-authority result.
    edit('employee.js', [("check.checked=info.enabled;msg.textContent=info.enabled?", "check.checked=info.roleAuthority;msg.textContent=info.roleAuthority?")])
    # Developer panel stays inaccessible. The full Admin gets just school backup/recovery.
    edit('developer-release.js',[
      ("const host=document.querySelector('#owner-settings');if(!host||typeof window.owner!=='function'||!window.owner())return;", """const host=document.querySelector('#owner-settings');if(!host||typeof window.owner!=='function')return;
 if(!window.owner()){
  if(window.AdvanceSchoolOwnerAuthority?.()&&!host.querySelector('[data-admin-owner-backup]')){const panel=tag('section');panel.dataset.adminOwnerBackup='1';panel.className='panel section';panel.append(backupPanel());host.append(panel)}
  return;
 }""")
    ])
    p=root/'compact.css';p.write_text(p.read_text()+"\n.full-owner-authority{border:2px solid #159366!important;padding:12px!important;margin:8px 0!important}.full-owner-authority label{display:flex;align-items:center;gap:10px}.full-owner-authority input{width:22px;height:22px;accent-color:#15803d}#owner-settings[data-settings-pane]:not([data-settings-pane=system]) [data-admin-owner-backup]{display:none!important}\n")
    for file in ['app.js','academic.js','employee.js','role-accounts.js','bootstrap.js','developer-release.js']:
        subprocess.run(['node','--check',str(root/file)],check=True)


def apply_vacation_calendar_fees(root):
    import subprocess
    p=root/'academic.js';s=p.read_text()
    def rep(old,new,count=1):
        nonlocal s
        assert s.count(old)==count,(old[:120],s.count(old))
        s=s.replace(old,new)
    rep("const A=S.academic;", """const A=S.academic;
// Vacation season correction: preserve every saved date and duration, only correct its season identity.
function advanceVacationSeason(date){
 const m=Number(String(date||'').slice(5,7));
 return m>=5&&m<=9?'summer':m===12||m===1||m===2||m===11?'winter':'';
}
function advanceNormalizeVacationDraft(draft){
 const v=draft?.step2;if(!v)return;
 const w=advanceVacationSeason(v.winter?.start),u=advanceVacationSeason(v.summer?.start);
 if((w==='summer'&&u==='winter')||(w==='summer'&&!v.summer?.start&&!v.summer?.end)||(u==='winter'&&!v.winter?.start&&!v.winter?.end)){
  const empty={start:'',end:'',days:0};
  draft.step2={...v,winter:v.summer||empty,summer:v.winter||empty};
 }
}
function advanceNormalizeVacationLabels(rows){
 for(const h of rows||[]){
  if(!/\\b(?:winter|summer)\\b.*\\b(?:vacations?|holidays?|break)\\b/i.test(h?.name||''))continue;
  const season=advanceVacationSeason(h.start);if(season)h.name=h.name.replace(/\\b(?:winter|summer)\\b/i,season==='summer'?'Summer':'Winter');
 }
}
function advanceNormalizeSavedVacations(a){
 advanceNormalizeVacationDraft(a.sessionSetupDraft);
 for(const t of Object.values(a.sessionDefaultTemplates||{}))advanceNormalizeVacationDraft(t?.draft);
 for(const t of Object.values(a.sessionPermanentDefaults||{}))advanceNormalizeVacationDraft(t);
 for(const t of Object.values(a.sessionLocalDefaultsBackup||{}))advanceNormalizeVacationDraft(t?.draft||t);
 for(const x of a.sessions||[]){advanceNormalizeVacationDraft(x.wizardSettings);advanceNormalizeVacationLabels(x.holidays);}
}
advanceNormalizeSavedVacations(A);""")
    rep("step2:{winter:{start:d('06-01'),end:d('07-31'),days:61},summer:{start:d('12-20'),end:d('12-28'),days:9}}","step2:{winter:{start:d('12-20'),end:d('12-28'),days:9},summer:{start:d('06-01'),end:d('07-31'),days:61}}")
    # Also respect custom saved date ranges whenever the panel is recovered or a draft is opened.
    rep("const one=draft.step1,two=draft.step2||{},done=", "advanceNormalizeVacationDraft(draft);\n const one=draft.step1,two=draft.step2||{},done=")
    rep("const d=s.wizardSettings||{}, rows=[], seen=new Set();","const d=s.wizardSettings||{}, rows=[], seen=new Set();advanceNormalizeVacationDraft(d);advanceNormalizeVacationLabels(s.holidays);")
    rep("fields('winter','Winter Vacation')+fields('summer','Summer Vacation')","fields('summer','Summer Vacation')+fields('winter','Winter Vacation')")
    rep(' placeholder="Agreed payable fee"','')
    rep('<small>Enter the agreed payable fees manually. Class rates above the inputs are for reference only; enter 0 for a waived fee.</small>','')
    rep('<small>Enter the agreed payable fees. Changing a class rate does not change a saved student fee.</small>','')
    # Leave reference class rates intact; they are not the negotiated-text placeholder.
    rep("function advanceCalendarPanel(s){", """function advanceCalendarEventPreview(events){
 const e=events[0];if(!e)return '';
 return '<span class="advance-cal-event advance-cal-main-event" title="'+esc(e.name)+'" style="--event-fill:'+e.color+';--event-ink:'+advanceCalInk(e.color)+'">'+esc(e.name)+'</span>'+(events.length>1?'<small class="advance-cal-more">+'+(events.length-1)+' more</small>':'');
}
function advanceOpenCalendarDay(s,date){
 const items=advanceCalendarEvents(s).filter(e=>e.start<=date&&date<=e.end);
 if(new Date(date+'T12:00:00Z').getUTCDay()===0)items.push({name:'Sunday Holiday',kind:'sunday',start:date,end:date,color:advanceCalendarKinds.sunday[1]});
 const fmt=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
 const html=items.map(e=>'<article class="advance-cal-popup-event"><strong>'+esc(e.name)+'</strong><small>'+esc(fmt(e.start)+(e.start!==e.end?' – '+fmt(e.end):''))+'</small>'+(e.detail?'<p>'+esc(e.detail)+'</p>':'')+'</article>').join('');
 showDialog('Calendar · '+fmt(date),'<div class="advance-cal-popup">'+(html||'<p>No events scheduled for this date.</p>')+'</div>');
}
function advanceCalendarPanel(s){""")
    old="""events.map((e,k)=>'<span class="advance-cal-event '+(k===0?'advance-cal-main-event':'')+'" style="--event-fill:'+e.color+';--event-ink:'+advanceCalInk(e.color)+'">'+esc(e.name)+(e.detail?'<small>'+esc(e.detail)+'</small>':'')+'</span>').join('')"""
    rep(old,'advanceCalendarEventPreview(events)',2)
    rep("aria-label=\"'+esc(date)+'\"'+advanceTestDateAttributes(s,date)", "aria-label=\"'+esc(date)+'\" role=\"button\" tabindex=\"0\" data-advance-calendar-day=\"'+esc(date)+'\"'+advanceTestDateAttributes(s,date)")
    rep("return ' data-advance-test-date=\"'+esc(date)+'\"'+(advanceTestState(s).armed?' role=\"button\" tabindex=\"0\"':'');","return ' data-advance-test-date=\"'+esc(date)+'\"';")
    rep("else{tile.removeAttribute('role');tile.removeAttribute('tabindex');}","else{tile.setAttribute('role','button');tile.setAttribute('tabindex','0');}")
    rep("const b=e.target.closest?.('[data-advance-test-action],[data-advance-test-select],[data-advance-test-date]');","const b=e.target.closest?.('[data-advance-test-action],[data-advance-test-select],[data-advance-calendar-day]');")
    rep("const s=wizardLiveSession();\n if(!advanceTestCanWrite(s)||advanceTestBusy)return;\n const state=advanceTestState(s);\n if(b.dataset.advanceTestDate){if(state.armed)await advanceTestSchedule(s,b.dataset.advanceTestDate);return;}","""const s=wizardLiveSession();
 if(b.dataset.advanceCalendarDay){
  if(!s)return;
  if(advanceTestCanWrite(s)&&advanceTestState(s).armed){if(!advanceTestBusy)await advanceTestSchedule(s,b.dataset.advanceCalendarDay);}
  else advanceOpenCalendarDay(s,b.dataset.advanceCalendarDay);
  return;
 }
 if(!advanceTestCanWrite(s)||advanceTestBusy)return;
 const state=advanceTestState(s);""")
    rep("const tile=e.target.closest?.('[data-advance-test-date]');","const tile=e.target.closest?.('[data-advance-calendar-day]');")
    rep("function advanceCalendarEventPreview(events){","""// Clearing the displayed zero only for editable fee fields does not change stored values.
const advanceFeeZeroFields=new Set();
function advanceFeeZeroRestore(input){
 if(!advanceFeeZeroFields.delete(input))return;
 if(input.value===''&&!input.validity.badInput)input.value='0';
 input.classList.remove('advance-fee-zero-focus');
}
document.addEventListener('focusin',e=>{
 const i=e.target;
 if(i?.type!=='number'||i.readOnly||i.disabled||!i.value||Number(i.value)!==0)return;
 if(!i.closest('.ad-fee-lines,[data-session-setup^="step6"],[data-ac-form="fee-structure"],[data-fee-fill],[data-session-setup="wizardbooks"],.advance-fee-ledger,[data-ledger-payment]'))return;
 advanceFeeZeroFields.add(i);i.classList.add('advance-fee-zero-focus');i.value='';
},true);
document.addEventListener('focusout',e=>advanceFeeZeroRestore(e.target),true);
document.addEventListener('keydown',e=>{if(e.key==='Enter')advanceFeeZeroRestore(e.target)},true);
document.addEventListener('submit',e=>{for(const i of advanceFeeZeroFields)if(i.form===e.target)advanceFeeZeroRestore(i)},true);
function advanceCalendarEventPreview(events){""")
    p.write_text(s)
    p=root/'compact.css'
    p.write_text(p.read_text()+"""
/* Compact, equal-height calendar cells; full information belongs to the date dialog. */
html body .advance-year-calendar .advance-cal-tile,html body .advance-year-calendar .advance-cal-blank{box-sizing:border-box;height:72px!important;min-height:72px!important;max-height:72px!important;overflow:hidden}
html body .advance-year-calendar .advance-cal-tile{cursor:pointer;gap:2px;padding:3px 2px!important}
html body .advance-year-calendar .advance-cal-events{min-height:0;overflow:hidden;gap:1px;flex:1}
html body .advance-year-calendar .advance-cal-event{white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis;display:block;flex:none;font-size:10px!important;padding:2px!important;max-width:100%}
.advance-cal-more{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:9px!important;color:var(--day-ink)!important}
.advance-cal-tile:focus-visible{outline:2px solid #236b98!important;outline-offset:-2px}
.advance-cal-popup{display:grid;gap:8px;max-height:65vh;overflow:auto}
.advance-cal-popup-event{display:grid;gap:4px;border:1px solid currentColor;border-radius:8px;padding:10px;overflow-wrap:anywhere}
.advance-cal-popup-event p{margin:0}
.advance-fee-zero-focus::placeholder{opacity:0!important}
@media(min-width:760px){html body .advance-year-calendar .advance-cal-tile,html body .advance-year-calendar .advance-cal-blank{height:88px!important;min-height:88px!important;max-height:88px!important}}
""")
    subprocess.run(['node','--check',str(root/'academic.js')],check=True)
    print('PASS seasonal correction, compact calendar, event popup, and zero focus syntax')


    subprocess.run(['node','-e',"const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),p=process.argv[1],s=fs.readFileSync(p+'/academic.js','utf8'),css=fs.readFileSync(p+'/compact.css','utf8');\nconst pick=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));\nconst summer={start:'2026-06-01',end:'2026-07-31',days:61},winter={start:'2026-12-20',end:'2026-12-28',days:9};\nconst draft=()=>({step2:{winter:{...summer},summer:{...winter}},step4:{terms:[{start:'2026-01-01'}]}});\nconst A={sessionSetupDraft:draft(),sessionDefaultTemplates:{3:{draft:draft()},4:{draft:draft()}},sessionPermanentDefaults:{3:draft()},sessions:[{wizardSettings:draft(),holidays:[{name:'Winter Vacation',...summer},{name:'Summer Vacation',...winter},{name:'Public Holiday',...winter}]}]};\nconst listeners={},dialog={};const ctx={A,document:{addEventListener:(n,fn)=>(listeners[n]??=[]).push(fn)},esc:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('\"','&quot;'),advanceCalInk:()=> '#fff',advanceCalendarKinds:{sunday:['Sunday','#aaa']},advanceCalendarEvents:()=>[{name:'Long Event & detail',start:'2026-06-01',end:'2026-07-31',kind:'vacation',color:'#123456',detail:'Complete details'}],showDialog:(title,html)=>Object.assign(dialog,{title,html})};\nvm.createContext(ctx);\nvm.runInContext(pick('function advanceVacationSeason','if(!A.familyRegistry'),ctx);\nfor(const d of [A.sessionSetupDraft,A.sessionDefaultTemplates[3].draft,A.sessionDefaultTemplates[4].draft,A.sessionPermanentDefaults[3],A.sessions[0].wizardSettings]){assert.deepEqual(d.step2.winter,winter);assert.deepEqual(d.step2.summer,summer);assert.equal(d.step4.terms[0].start,'2026-01-01')}\nassert.deepEqual(A.sessions[0].holidays.map(x=>x.name),['Summer Vacation','Winter Vacation','Public Holiday']);\nconst snapshot=JSON.stringify(A);vm.runInContext('advanceNormalizeSavedVacations(A)',ctx);assert.equal(JSON.stringify(A),snapshot);\nvm.runInContext(pick('const advanceFeeZeroFields','function advanceCalendarPanel'),ctx);\nconst input={type:'number',value:'0',readOnly:false,disabled:false,closest:()=>true,classList:{add(){},remove(){}},validity:{badInput:false},form:{}};\nlisteners.focusin[0]({target:input});assert.equal(input.value,'');listeners.focusout[0]({target:input});assert.equal(input.value,'0');\nlisteners.focusin[0]({target:input});input.value='1250';listeners.focusout[0]({target:input});assert.equal(input.value,'1250');\ninput.value='0';listeners.focusin[0]({target:input});listeners.keydown[0]({target:input,key:'Enter'});assert.equal(input.value,'0');\nconst html=vm.runInContext(\"advanceCalendarEventPreview([{name:'Very long event',color:'#123456',detail:'secret detail'},{name:'Other',color:'#123456'}])\",ctx);assert.match(html,/\\+1 more/);assert.doesNotMatch(html,/secret detail/);\nvm.runInContext(\"advanceOpenCalendarDay({},'2026-06-22')\",ctx);assert.match(dialog.html,/Long Event &amp; detail/);assert.match(dialog.html,/Complete details/);assert.match(dialog.html,/01 Jun 2026 – 31 Jul 2026/);\nassert.match(s,/step2:\\{winter:\\{start:d\\('12-20'\\)/);assert.doesNotMatch(s,/Agreed payable fee/);assert.match(css,/height:72px!important;min-height:72px!important;max-height:72px!important/);assert.match(s,/else advanceOpenCalendarDay\\(s,b.dataset.advanceCalendarDay\\)/);\nconsole.log('PASS saved and new vacations, idempotent migration with preserved dates, compact calendar details, and safe zero fee editing');\n",str(root)],check=True)

def main():
    root=Path(sys.argv[1]); live=read(sys.argv[2]); sha=os.environ['GITHUB_SHA']
    policy=read(HERE/'release-policy.json'); data=make_release(live,sha,policy,registry())
    data['feeAutoSave']='toss-fee-autosave-3sec-v1'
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
    apply_full_owner_authority(root)
    apply_vacation_calendar_fees(root)
    runpy.run_path(str(HERE/'advance-picture-cards.py'))['apply'](root)
    runpy.run_path(str(HERE/'advance-compact-agreement.py'))['apply'](root)
    runpy.run_path(str(HERE/'advance-approved-slides.py'))['apply'](root)
    runpy.run_path(str(HERE/'advance-staff-tabs.py'))['apply'](root)
    runpy.run_path(str(HERE/'advance-unified-staff.py'))['apply'](root)
    runpy.run_path(str(HERE/'advance-pay-package-build.py'))['apply'](root,review_private=True)
    runpy.run_path(str(HERE/'advance-package-pay-tabs.py'))['apply'](root)
    runpy.run_path(str(HERE/'advance-annual-review-build.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-advance-annual-incentive.cjs')],check=True)
    subprocess.run(['node',str(HERE/'test-approved-slides.cjs'),str(root)],check=True)
    subprocess.run(['node','--check',str(root/'employee.js')],check=True)
    subprocess.run(['node',str(HERE/'test-full-owner.cjs'),str(root)],check=True)
    # Desktop-only overrides last, after all existing theme/layout transforms.
    css=root/'compact.css'
    css.write_text(css.read_text()+'\n'+(HERE/'advance-desktop-vip.css').read_text())
    # Approved six-style, twelve-color Crystal Pro Max appearance for every edition.
    runpy.run_path(str(HERE/'advance-crystal-pro-max.py'))['apply'](root)
    runpy.run_path(str(HERE/'advance-crystal-cards-class.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-crystal-cards-class.cjs'),str(root)],check=True)
    runpy.run_path(str(HERE/'advance-full-owner-operations.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-full-owner-operations.cjs'),str(root)],check=True)
    runpy.run_path(str(HERE/'advance-class-permission-modes.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-class-permission-modes.cjs'),str(root)],check=True)
    runpy.run_path(str(HERE/'advance-teacher-dynamic-build.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-teacher-dynamic-dashboard.cjs'),str(root)],check=True)
    runpy.run_path(str(HERE/'advance-family-login.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-family-login.cjs'),str(root)],check=True)
    runpy.run_path(str(HERE/'advance-family-dashboard-build.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-family-dashboard.cjs'),str(root)],check=True)
    # Apply final operational parity only after the Owner authority and family modules exist.
    runpy.run_path(str(HERE/'advance-owner-pay-family-parity.py'))['apply_ui'](root)
    subprocess.run(['node',str(HERE/'test-owner-pay-family-parity.cjs'),str(root)],check=True)
    for name in ('app.js','bootstrap.js','academic.js','role-accounts.js','employee.js'):
        subprocess.run(['node','--check',str(root/name)],check=True)
    subprocess.run(['node','--check',str(root/'role-accounts.js')],check=True)
    subprocess.run(['node','--check',str(root/'employee.js')],check=True)
    runpy.run_path(str(HERE/'advance-version-display.py'))['apply'](root,data)
    runpy.run_path(str(HERE/'advance-member-dashboard-layout.py'))['apply'](root)
    runpy.run_path(str(HERE/'advance-applicant-build.py'))['apply'](root)
    subprocess.run(['node',str(HERE/'test-simple-visitor-login.cjs'),str(root)],check=True)
    for name in ('employee.js','academic.js','app.js'):
        subprocess.run(['node','--check',str(root/name)],check=True)
    subprocess.run(['node','--check',str(root/'role-accounts.js')],check=True)
    subprocess.run(['node',str(HERE/'test-member-dashboard-layout.cjs'),str(root)],check=True)
    p=root/'index.html'; s=p.read_text()
    assert '</body>' in s and 'developer-release.js' not in s
    p.write_text(embed_release(s,data).replace('</body>',f'<script src="/developer-release.js?v={sha}" defer></script></body>'))
    # Fail closed before hosting deployment on any unexpected UI/source drift.
    subprocess.run([sys.executable,str(HERE/'experience.py'),str(root)],check=True)
    subprocess.run([sys.executable,str(HERE/'fee-autosave.py'),str(root)],check=True)
    subprocess.run(['node',str(HERE/'test-fee-autosave.cjs'),str(root)],check=True)
    subprocess.run(['node','--check',str(root/'academic.js')],check=True)
    for name in ('employee.js','academic.js','developer-release.js'):
        subprocess.run(['node','--check',str(root/name)],check=True)
    subprocess.run(['node',str(HERE/'test-experience.cjs'),str(root)],check=True)
    subprocess.run(['node',str(HERE/'test-staff-save-package-config.cjs'),str(root)],check=True)
    # Master Zafarwal public admissions campaign — only public hosting assets.
    # The runtime hostname gate prevents campaign display in numbered school editions.
    import shutil
    campaign=HERE/'admissions-2027'
    subprocess.run(['node',str(campaign/'test-admissions-2027.cjs')],check=True)
    # Keep dashboard-like public cards out of Master landing/news without changing saved settings.
    app=root/'app.js'; source=app.read_text()
    marker='function advancePublicDisplayConfig(){'
    assert source.count(marker)==1, 'Unexpected public display renderer'
    filter_source=(campaign/'public-slide-filter.js').read_text()
    source=source.replace(marker,filter_source+'\nfunction advancePublicDisplayConfigUnfiltered(){',1)
    app.write_text(source)
    subprocess.run(['node','--check',str(app)],check=True)
    for name in ('admissions-2027.webp','advance-admissions-2027.js','advance-admissions-2027.css'):
        shutil.copyfile(campaign/name,root/name)
    card_dir=root/'tab-cards'
    card_dir.mkdir(exist_ok=True)
    for filename in ('school-profile.jpg','calendar-2027.jpg','jobs-2027.jpg','admissions-2027.jpg','news-2027.jpg'):
        card=campaign/'tab-cards'/filename
        assert card.stat().st_size>10000 and card.read_bytes()[:2]==b'\xff\xd8', 'Invalid JPG campaign card'
        shutil.copyfile(card,card_dir/filename)
    subprocess.run(['node','--check',str(root/'advance-admissions-2027.js')],check=True)
    page=root/'index.html'; html=page.read_text()
    assert html.count('</head>')==1 and html.count('</body>')==1
    html=html.replace('</head>',f'<link rel="stylesheet" href="/advance-admissions-2027.css?v={sha}"></head>',1)
    html=html.replace('</body>',f'<script src="/advance-admissions-2027.js?v={sha}" defer></script></body>',1)
    page.write_text(html)
    # Resolve the retired public calendar placeholder and link all member dashboards.
    runpy.run_path(str(HERE/'advance-published-calendar.py'))['apply'](root)
    print(f"Release {data['displayVersion']} ({data['releaseNumber']})")

if __name__=='__main__': main()

