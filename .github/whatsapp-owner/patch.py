"""Install the free, public WhatsApp owner contact without touching any app data."""
from pathlib import Path
from html.parser import HTMLParser
import re
import sys

CSS_NAME='toss-owner-whatsapp.css'
JS_NAME='toss-owner-whatsapp.js'
JS_LINK='<script defer src="/'+JS_NAME+'?v=3"></script>'
MARKER='id="toss-owner-whatsapp"'
CSS_LINK='<link rel="stylesheet" href="/'+CSS_NAME+'?v=3">'
CONTACT='''<a id="toss-owner-whatsapp" hidden target="_blank" rel="noopener noreferrer" aria-label="WhatsApp the school owner">
<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" width="19" height="19"><path d="M16 3.5a12.2 12.2 0 0 0-10.6 18.3L3.5 28l6.4-1.7A12.2 12.2 0 1 0 16 3.5Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M11 9.5c-.5-.7-1.7-.8-2.2.1-2.4 4.1 5.5 12.2 9.5 13.1 1.5.4 4.4-.8 4.5-2.3.1-.5-.1-.9-.7-1.2l-3.1-1.5c-.5-.2-.9-.1-1.2.3l-.8 1c-2.5-1-4.4-2.8-5.5-5.2l.9-1c.3-.3.4-.7.2-1.1Z" fill="currentColor"/></svg>
</a>'''
CSS='''/* Public landing page only; never overlay an authenticated workspace. */
#toss-owner-whatsapp{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:900;display:grid;place-items:center;width:30px;height:30px;min-width:30px;min-height:30px;padding:0;box-sizing:border-box;color:#fff!important;background:#087840!important;border:1px solid #bcf5cf!important;border-radius:50%;box-shadow:0 2px 6px #0003;text-decoration:none!important;direction:ltr}
#toss-owner-whatsapp[hidden],body:not(:has(#root .advance-public-brand-title)) #toss-owner-whatsapp{display:none!important}
#toss-owner-whatsapp svg{width:19px;height:19px;color:white}
#toss-owner-whatsapp:focus-visible{outline:3px solid #ffcf53;outline-offset:3px}
#toss-owner-whatsapp:hover{background:#075e35!important}
@media print{#toss-owner-whatsapp{display:none!important}}
'''
def assets(slot):
    here=Path(__file__).parent
    return {CSS_NAME:CSS+((here/'startup.css').read_text() if slot=='S17' else ''),JS_NAME:(here/'contact.js').read_text()}

def apply(root,slot):
    root=Path(root);p=root/'index.html';s=p.read_text()
    assert s.count('</head>')==1 and s.count('</body>')==1 and 'id="root"' in s
    clean=re.sub(r'<a id="toss-owner-whatsapp"[^>]*>[\s\S]*?</a>','',s)
    clean=re.sub(r'<link rel="stylesheet" href="/toss-owner-whatsapp\.css[^"]*">','',clean)
    clean=re.sub(r'<script defer src="/toss-owner-whatsapp\.js[^"]*"></script>','',clean)
    assert MARKER not in clean and CSS_NAME not in clean and JS_NAME not in clean
    patched=clean.replace('</head>',CSS_LINK+JS_LINK+'</head>',1).replace('</body>',CONTACT+'</body>',1)
    changed=patched!=s
    if changed:p.write_text(patched)
    for name,data in assets(slot).items():
        file=root/name
        if not file.exists() or file.read_text()!=data:
            file.write_text(data);changed=True
    return changed

def verify(root,slot):
    p=Path(root);s=(p/'index.html').read_text()
    assert s.count(CONTACT)==s.count(CSS_LINK)==s.count(JS_LINK)==1
    assert 'hidden' in CONTACT and 'href=' not in CONTACT and '<strong' not in CONTACT and '<span' not in CONTACT
    assert 'body:not(:has(#root .advance-public-brand-title))' in CSS
    assert '923078267787' not in CONTACT and s.index(CONTACT)>s.index('id="root"')
    for name,data in assets(slot).items():assert (p/name).read_text()==data
    assert not apply(root,slot)
    assert ('grid-template-rows:minmax(0,1fr)' in assets(slot)[CSS_NAME])==(slot=='S17')
    print('PASS isolated owner contact; invalid phone hidden; S17 stable splash only; idempotent.',flush=True)
if __name__=='__main__':
    apply(sys.argv[1],sys.argv[2]);verify(sys.argv[1],sys.argv[2])
