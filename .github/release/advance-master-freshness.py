"""Keep the navigation document fresh, and label the running agreement version."""
from pathlib import Path
import json

def apply(root):
    root=Path(root)
    p=root.parent/'firebase.json'
    config=json.loads(p.read_text())
    headers=config['hosting']['headers']
    paths={'/','/index.html','**/*.html'}
    headers[:]=[r for r in headers if r.get('source') not in paths]
    for path in ['/', '/index.html', '**/*.html']:
        headers.append({'source':path,'headers':[{'key':'Cache-Control','value':'no-store, max-age=0, must-revalidate'}]})
    p.write_text(json.dumps(config,indent=2)+'\n')
    # A visible revision beside the form heading distinguishes a running build
    # from an old page still open on a phone. No payroll values are changed.
    js=root/'employee.js'
    s=js.read_text()
    anchor="preview.after(...sections,parking);form.advanceAgreementLayout={moves,sections,parking};"
    assert s.count(anchor)==1
    js.write_text(s.replace(anchor,anchor+"""
 const version=E('small');version.className='advance-agreement-version';try{const release=JSON.parse(document.getElementById('advance-installed-release')?.textContent||'{}');version.textContent='Compact Agreement · '+(release.softwareVersion?'v'+release.softwareVersion:'current build')}catch{version.textContent='Compact Agreement'}sections[0].insertBefore(version,grids[0]);
"""))
    assert sum(r.get('source')=='/' for r in headers)==1
