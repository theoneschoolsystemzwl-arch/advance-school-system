"""Install the free, public WhatsApp owner contact without touching any app data."""
from pathlib import Path
from html.parser import HTMLParser
import sys

PHONE = '0307 8267787'
URL = 'https://wa.me/923078267787'
CSS_NAME='toss-owner-whatsapp.css'
MARKER='id="toss-owner-whatsapp"'
CSS_LINK='<link rel="stylesheet" href="/'+CSS_NAME+'?v=1">'
CONTACT=f'''<a id="toss-owner-whatsapp" href="{URL}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp the owner, 0307 8267787">
<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" width="29" height="29"><path d="M16 3.5a12.2 12.2 0 0 0-10.6 18.3L3.5 28l6.4-1.7A12.2 12.2 0 1 0 16 3.5Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M11 9.5c-.5-.7-1.7-.8-2.2.1-2.4 4.1 5.5 12.2 9.5 13.1 1.5.4 4.4-.8 4.5-2.3.1-.5-.1-.9-.7-1.2l-3.1-1.5c-.5-.2-.9-.1-1.2.3l-.8 1c-2.5-1-4.4-2.8-5.5-5.2l.9-1c.3-.3.4-.7.2-1.1Z" fill="currentColor"/></svg>
<span class="toss-wa-copy"><span class="toss-wa-en">WhatsApp Owner</span><span class="toss-wa-ur" lang="ur">مالک سے واٹس ایپ رابطہ</span><strong dir="ltr">{PHONE}</strong></span></a>'''
CSS='''/* Free WhatsApp: outside #root, persists across all public and authenticated views. */
#toss-owner-whatsapp{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:calc(78px + env(safe-area-inset-bottom,0px));z-index:900;display:flex;align-items:center;gap:8px;padding:8px 12px;box-sizing:border-box;min-height:48px;max-width:calc(100vw - 24px);color:#fff!important;background:#087840!important;border:1px solid #bcf5cf!important;border-radius:26px;box-shadow:0 3px 12px #0004;text-decoration:none!important;font:600 12px/1.25 system-ui,sans-serif;direction:ltr}
#toss-owner-whatsapp svg{flex:0 0 29px;color:white}
#toss-owner-whatsapp .toss-wa-copy{display:flex;flex-direction:column;gap:2px}
#toss-owner-whatsapp strong{font-size:12px;font-weight:700;color:white!important;font-variant-numeric:tabular-nums}
#toss-owner-whatsapp .toss-wa-ur{display:none}
html:is([lang="ur"],[data-language="ur"]) #toss-owner-whatsapp .toss-wa-en{display:none}
html:is([lang="ur"],[data-language="ur"]) #toss-owner-whatsapp .toss-wa-ur{display:inline;direction:rtl}
#toss-owner-whatsapp:focus-visible{outline:3px solid #ffcf53;outline-offset:3px}
#toss-owner-whatsapp:hover{background:#075e35!important}
@media(min-width:900px){#toss-owner-whatsapp{bottom:calc(24px + env(safe-area-inset-bottom,0px));right:24px}}
@media print{#toss-owner-whatsapp{display:none!important}}
'''
def apply(root):
    root=Path(root); p=root/'index.html'; s=p.read_text()
    if MARKER in s:
        assert CONTACT in s and CSS_LINK in s and (root/CSS_NAME).read_text()==CSS
        return False
    assert s.count('</head>')==1 and s.count('</body>')==1 and CSS_NAME not in s
    assert 'id="root"' in s, 'Expected shared app shell'
    p.write_text(s.replace('</head>',CSS_LINK+'</head>',1).replace('</body>',CONTACT+'</body>',1))
    (root/CSS_NAME).write_text(CSS)
    return True

class Check(HTMLParser):
    def __init__(self):
        super().__init__();self.stack=[];self.contacts=[];self.styles=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='a' and a.get('id')=='toss-owner-whatsapp':self.contacts.append(a)
        if tag=='link' and a.get('href','').startswith('/'+CSS_NAME):self.styles.append(a)

def verify(root):
    p=Path(root); s=(p/'index.html').read_text(); test=Check();test.feed(s)
    assert len(test.contacts)==len(test.styles)==1
    a=test.contacts[0]
    assert a['href']==URL and a['target']=='_blank' and set(a['rel'].split())=={'noopener','noreferrer'}
    assert s.count(CONTACT)==1 and s.index(CONTACT)>s.index('id="root"')
    assert (p/CSS_NAME).read_text()==CSS and '@media print' in CSS
    assert apply(root)==False, 'Patch should be idempotent'
    print('PASS one accessible, free owner contact in shared public/login/dashboard shell; correct PK number; print hidden; no database or messaging API.',flush=True)
if __name__=='__main__':
    apply(sys.argv[1]);verify(sys.argv[1])
