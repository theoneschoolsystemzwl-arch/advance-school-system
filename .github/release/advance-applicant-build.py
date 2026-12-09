from pathlib import Path
import re
HERE=Path(__file__).parent

def apply(root):
    root=Path(root)
    p=root/'employee.js'
    s=p.read_text()
    for old,new in [('visitorEntry','legacyVisitorEntry'),('visitorForm','legacyVisitorForm'),('visitorList','legacyVisitorList')]:
        # Rename definitions only: existing calls/exports now resolve to the new portal.
        s,n=re.subn(r'(?<=function )'+old+r'(?=\()',new,s,count=1)
        assert n==1,old
    marker='window.AdvanceEmployee={'
    assert s.count(marker)==1
    old=(HERE/'advance-applicant-portal.js').read_text()
    for a,b in [('visitorEntry','oldVisitorEntry'),('visitorForm','oldVisitorForm'),('visitorList','oldApplicantList'),('applicantLogin','oldApplicantLogin')]:
        old,n=re.subn(r'(?<=function )'+a+r'(?=\()',b,old,count=1)
        assert n==1,a
    old=old.replace("B('Already have an ID? Login',applicantLogin)","B('Previously issued V-ID login',oldApplicantLogin)")
    # Keep all old data and login pathways. New registration is the default public entry.
    s=s.replace(marker,old+'\n'+(HERE/'advance-self-applicant.js').read_text()+'\n'+(HERE/'advance-visitor-transfer.js').read_text()+'\n'+marker,1)
    # Transfer applicant identity/photo and assessment through the existing staff agreement.
    def replace(old,new):
        nonlocal s
        assert s.count(old)==1,old
        s=s.replace(old,new,1)
    replace('stages=advancePointSkillMigrate(saved,prior);','stages=advancePointSkillMigrate(!a&&prior.avStages?{stages:prior.avStages}:saved,prior);')
    replace("photo:image||r?.photo||(role==='Owner'?", "photo:image||r?.photo||source?.photo||(role==='Owner'?")
    replace('function advancePrivateAgreementDetails(f,id,role){','function advancePrivateAgreementDetails(f,id,role,source=null){')
    replace("get=advanceAgreementDetails(host,v.details||{},role);","get=advanceAgreementDetails(host,v.details||(source?.avVisitor?source:{}),role);")
    replace("advancePrivateAgreementDetails(f,r?.id,role):null","advancePrivateAgreementDetails(f,r?.id,role,source):null")
    replace("radio.disabled=!!r||!unifiedStaffCanEdit(kind)", "radio.disabled=!!r||!!source?.avVisitor||!unifiedStaffCanEdit(kind)")
    replace("if(source?.requestId)d.accepted[source.requestId]={type:role,id};try{await persist()}catch(e){", "if(source?.requestId)d.accepted[source.requestId]={type:role,id};try{await persist()}catch(e){if(source?.avVisitor)delete d.accepted[source.requestId];")
    replace("await f.advanceDraft?.clear();preview.textContent=unifiedStaffLabel(entry);", "if(source?.avVisitor){try{await avFinishTransfer(source.avVisitor,'Teacher',[entry.employeeId,entry.id].join(' · '))}catch(e){toast('Agreement saved. Return to visitor and retry status: '+e.message)}}await f.advanceDraft?.clear();preview.textContent=unifiedStaffLabel(entry);")
    replace('window.AdvanceEmployee={','window.AdvanceEmployee={visitorAlertsMount,visitorLoginWithCredentials:avLoginWithCredentials,')
    replace("function mountDirectory(){const host=document.querySelector('#employee-directory-page');if(!host)return;guard();","function mountDirectory(){const host=document.querySelector('#employee-directory-page');if(!host)return;if(tab===20)avManagerGuard();else guard();")
    replace("function directory(role){guard();","function directory(role){if(role==='Visitor')avManagerGuard();else guard();")
    p.write_text(s)
    roles=root/'role-accounts.js'
    if roles.exists():
        r=roles.read_text()
        old="const entered=parseLogin(enteredValue),i=entered.id;const x=await memberApp();"
        assert r.count(old)==1
        r=r.replace(old,"let entered;try{entered=parseLogin(enteredValue)}catch(e){if(!window.AdvanceEmployee?.visitorLoginWithCredentials)throw Error('Visitor login is loading. Try again.');try{await window.AdvanceEmployee.visitorLoginWithCredentials(enteredValue,secret,box)}finally{pw.value=''}return}const i=entered.id;const x=await memberApp();",1)
        r=r.replace("id.placeholder='School ID or Owner email'","id.placeholder='School ID, Visitor ID or Owner email'",1)
        roles.write_text(r)
    academic=root/'academic.js'
    if academic.exists():
        a=academic.read_text()
        old="const parent={number:z.account,name:z.people.father.name,admissionDate:z.admissionDate,"
        assert a.count(old)==1
        a=a.replace(old,"if(form.advanceVisitorTransfer&&Object.values(registry.parents).some(p=>p.visitorApplicationId===form.advanceVisitorTransfer.id))throw Error('Already transferred; reopen the visitor.');const parent={...(form.advanceVisitorTransfer?{visitorApplicationId:form.advanceVisitorTransfer.id}:{}),number:z.account,name:z.people.father.name,admissionDate:z.admissionDate,",1)
        old="admissionCounter=1;render();toast('Admission saved · '+z.account"
        assert a.count(old)==1
        a=a.replace(old,"if(form.advanceVisitorTransfer){try{await form.advanceVisitorTransfer.finish(z.account,z.children.map(c=>c.p.ad))}catch(e){toast('Admission saved. Reopen visitor to retry status: '+e.message)}}admissionCounter=1;render();toast('Admission saved · '+z.account",1)
        # Academic module is an IIFE, so the transfer entry point needs its private form helpers.
        end=a.rfind('})();')
        assert end>=0
        a=a[:end]+(HERE/'advance-visitor-admission-transfer.js').read_text()+'\n'+a[end:]
        academic.write_text(a)
    app=root/'app.js'
    if app.exists():
        text=app.read_text()
        start=text.index('<div class=\"grid section\"><article id=\"jobs\"')
        # Replace the old Visitor button and both ads, retaining school-entered ad descriptions.
        old_button="<div class=\"section\">'+button('visitor-entry','Visitor','primary')+'</div>"
        if text[start-len(old_button):start]==old_button:start-=len(old_button)
        close=text.index('</article></div>',text.index('id=\"admissions\"',start))+len('</article></div>')
        text=text[:start]+"<div class=\"section\"><article id=\"jobs\" class=\"panel apply av-public-card\"><span id=\"admissions\"></span><h2>Apply for Job or Admission</h2><p><strong>Job Application</strong> · '+esc(advancePublicDisplayConfig().jobs||S.jobs)+'</p><p><strong>Student Admission</strong> · '+esc(advancePublicDisplayConfig().admission||S.admission)+'</p><div class=\"actions\">'+button('visitor-entry','Apply Now','primary')+'</div></article></div>"+text[close:]
        anchor="bindBottomNav();if(auth&&(tab>=16"
        assert text.count(anchor)==1
        text=text.replace(anchor,"bindBottomNav();window.AdvanceEmployee?.visitorAlertsMount();if(auth&&(tab>=16",1)
        app.write_text(text)
    css=root/'compact.css'
    with css.open('a') as f:
        f.write('\n.av-visitor-alert{display:block;width:100%;padding:10px;margin:6px 0;border:1px solid currentColor;border-radius:12px;font-weight:700}.av-alert-badge{display:inline-flex;align-items:center;justify-content:center;background:#a51f39;color:#fff;border-radius:99px;min-width:20px;padding:2px 5px;margin-inline-start:4px;font-size:12px}.av-dashboard-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.av-dashboard-tabs button{min-height:42px}.av-profile h2{margin:0}\n')
        f.write('\n.applicant-nav{display:flex;flex-wrap:wrap;gap:7px;margin:8px 0}.applicant-nav button{flex:1 1 125px;min-height:40px;white-space:normal}.applicant-nav+section{min-width:0;overflow-wrap:anywhere}\n.av-profile{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.av-avatar{width:64px;height:64px;object-fit:cover;border-radius:50%;background:#ddd;display:inline-flex;align-items:center;justify-content:center}.av-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.av-grid>*{min-width:0}.av-grid input,.av-grid select{width:100%;max-width:100%}.av-grid input[type=checkbox]{width:auto}.av-skill-stage,.av-points{grid-column:1/-1}.av-points{font-weight:700}.av-skill-stage summary{cursor:pointer;padding:8px}.av-public-card{margin:0 auto;width:100%}@media(max-width:430px){.av-grid{grid-template-columns:minmax(0,1fr)}}\n')

def apply_rules(source):
    marker='    match /advanceVisitorRequests/{id} {'
    # Both legacy visitor rule matches remain intact.
    assert marker in source and '// BEGIN TOSS APPLICANT PORTAL' not in source
    return source.replace(marker,(HERE/'advance-applicant-rules.txt').read_text()+'\n'+(HERE/'advance-self-applicant-rules.txt').read_text()+'\n'+marker,1)

def remove_rules(source):
    start=source.index('    // BEGIN TOSS APPLICANT PORTAL\n')
    end=source.index('    // END TOSS APPLICANT PORTAL\n',start)+len('    // END TOSS APPLICANT PORTAL\n')
    assert source[end:end+1]=='\n'
    return source[:start]+source[end+1:]

def remove_self_rules(source):
    start=source.index('    // BEGIN TOSS SELF APPLICANT PORTAL\n')
    end=source.index('    // END TOSS SELF APPLICANT PORTAL\n',start)+len('    // END TOSS SELF APPLICANT PORTAL\n')
    assert source[end:end+1]=='\n'
    return source[:start]+source[end+1:]
