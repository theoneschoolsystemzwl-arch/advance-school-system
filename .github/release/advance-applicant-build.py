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
    s=s.replace(marker,old+'\n'+(HERE/'advance-self-applicant.js').read_text()+'\n'+marker,1)
    p.write_text(s)
    app=root/'app.js'
    if app.exists():
        text=app.read_text()
        start=text.index('<div class=\"grid section\"><article id=\"jobs\"')
        # Replace the old Visitor button and both ads, retaining school-entered ad descriptions.
        old_button="<div class=\"section\">'+button('visitor-entry','Visitor','primary')+'</div>"
        if text[start-len(old_button):start]==old_button:start-=len(old_button)
        close=text.index('</article></div>',text.index('id=\"admissions\"',start))+len('</article></div>')
        text=text[:start]+"<div class=\"section\"><article id=\"jobs\" class=\"panel apply av-public-card\"><span id=\"admissions\"></span><h2>Apply for Job or Admission</h2><p><strong>Job Application</strong> · '+esc(advancePublicDisplayConfig().jobs||S.jobs)+'</p><p><strong>Student Admission</strong> · '+esc(advancePublicDisplayConfig().admission||S.admission)+'</p><div class=\"actions\">'+button('visitor-entry','Apply Now','primary')+'</div></article></div>"+text[close:]
        app.write_text(text)
    css=root/'compact.css'
    with css.open('a') as f:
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
