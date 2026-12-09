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
    s=s.replace(marker,(HERE/'advance-applicant-portal.js').read_text()+'\n'+marker,1)
    p.write_text(s)
    css=root/'compact.css'
    with css.open('a') as f:
        f.write('\n.applicant-nav{display:flex;flex-wrap:wrap;gap:7px;margin:8px 0}.applicant-nav button{flex:1 1 125px;min-height:40px;white-space:normal}.applicant-nav+section{min-width:0;overflow-wrap:anywhere}\n')

def apply_rules(source):
    marker='    match /advanceVisitorRequests/{id} {'
    # Both legacy visitor rule matches remain intact.
    assert marker in source and '// BEGIN TOSS APPLICANT PORTAL' not in source
    return source.replace(marker,(HERE/'advance-applicant-rules.txt').read_text()+'\n'+marker,1)

def remove_rules(source):
    start=source.index('    // BEGIN TOSS APPLICANT PORTAL\n')
    end=source.index('    // END TOSS APPLICANT PORTAL\n',start)+len('    // END TOSS APPLICANT PORTAL\n')
    assert source[end:end+1]=='\n'
    return source[:start]+source[end+1:]
