"""One public installed-version identity, derived from the monotonically increasing release count."""
from pathlib import Path
import re

def label(n):
    if type(n) is not int or n<0: raise ValueError('Invalid release count')
    if n<10: return f'Anjum.V.{n}'
    if n<1000: return f'Anjum.V.{n//10}.{n%10}'
    return f'Anjum.V.{n//1000}.{(n//10)%100:02}.{n%10}'

SCRIPT = """<script id="anjum-version-display">
(function(){
'use strict';
function format(n){if(!Number.isSafeInteger(n)||n<0)return '';if(n<10)return 'Anjum.V.'+n;if(n<1000)return 'Anjum.V.'+Math.floor(n/10)+'.'+n%10;return 'Anjum.V.'+Math.floor(n/1000)+'.'+String(Math.floor(n/10)%100).padStart(2,'0')+'.'+n%10;}
function installed(){try{return JSON.parse(document.getElementById('advance-installed-release').textContent)}catch{return null}}
window.AdvanceVersionLabel=function(release){return format((release||installed())?.releaseNumber)||'Version unavailable'};
window.AdvanceVersionBadge=function(){const badge=document.createElement('small');badge.className='anjum-version-badge';badge.dir='ltr';badge.textContent=window.AdvanceVersionLabel();return badge};
window.AdvanceVersionBadgeMarkup=function(){return '<small class="anjum-version-badge" dir="ltr">'+window.AdvanceVersionLabel()+'</small>'};
})();
</script>"""

CSS = """
/* Installed release only: preserve existing profile actions and responsive layout. */
.anjum-version-badge{display:block!important;font:700 clamp(10px,2.8vw,12px)/1.25 system-ui,sans-serif!important;letter-spacing:0!important;direction:ltr!important;text-align:center!important;white-space:nowrap!important;color:inherit!important;opacity:1!important;margin:3px auto 0!important;max-width:100%!important}
.anjum-portrait-version{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:2px!important;flex:none!important;min-width:0!important;max-width:43%!important}
html body .hero .owner>.anjum-portrait-version{width:clamp(88px,12vw,156px)}
html body .hero.smallhero .owner>.anjum-portrait-version{width:clamp(70px,19vw,110px)}
html body #root#root#root#root#root#root#root .advance-owner-header .toss-owner-compact .owner>.anjum-portrait-version{width:clamp(92px,30.4vw,160px)!important;max-width:43%!important}
html body #root#root#root#root#root#root#root .advance-owner-header .toss-owner-compact .owner>.anjum-portrait-version>.avatar{width:100%!important;height:auto!important;aspect-ratio:1!important;max-width:none!important;object-fit:cover!important}
html body .hero .owner>.anjum-portrait-version>.avatar,html[data-language] body #root .hero.smallhero .owner>.anjum-portrait-version>.avatar{width:100%!important;height:auto!important;max-width:none!important;aspect-ratio:1!important;object-fit:cover!important}
@media(min-width:900px){html body #root#root#root#root#root#root#root .advance-owner-header .toss-owner-compact .owner>.anjum-portrait-version{width:136px!important}}
#developer-startup .anjum-version-badge{margin:2px auto 4px!important}
#developer-startup .startup-developer{margin-top:12px!important}
.school-login-intro .anjum-version-badge{width:100%}
.family-person .anjum-version-badge{margin:-6px auto 8px!important}
.member-page-heading .anjum-version-badge{margin:0!important}
"""

def once(s,old,new):
    assert s.count(old)==1,(old[:130],s.count(old))
    return s.replace(old,new,1)

def apply(root, release):
    root=Path(root)
    v=label(release['releaseNumber'])
    p=root/'index.html';s=p.read_text()
    s=once(s,'</head>',SCRIPT+'</head>')
    s=once(s,'alt="School owner" hidden><div>',f'alt="School owner" hidden><small class="anjum-version-badge" dir="ltr">{v}</small><div>')
    # Requested developer credit: text only, below the connection progress and restart control.
    match=re.search(r'<footer class="startup-developer">.*?</footer>',s,re.S)
    assert match
    footer=re.sub(r'<img\b[^>]*>', '', match.group(0))
    s=s[:match.start()]+s[match.end():]
    anchor='</div></main></div><dialog id="dialog">'
    s=once(s,anchor,'</div>'+footer+'</main></div><dialog id="dialog">')
    p.write_text(s)
    p=root/'app.js';s=p.read_text()
    # Wrap the exact dashboard and public portrait, then put the installed version immediately below.
    s=once(s,'<div class="owner"><img class="avatar" \'+(advanceOwnerPhotoAllowed()', '<div class="owner"><div class="anjum-portrait-version"><img class="avatar" \'+(advanceOwnerPhotoAllowed()')
    s=once(s,'alt="Owner photo"><div>', 'alt="Owner photo">\'+window.AdvanceVersionBadgeMarkup()+\'</div><div>')
    s=once(s,'<div class="owner">\'+photo+\'<div>', '<div class="owner"><div class="anjum-portrait-version">\'+photo+window.AdvanceVersionBadgeMarkup()+\'</div><div>')
    s=once(s,'<div class="owner"><img class="avatar" src="\'+esc(p.photo', '<div class="owner"><div class="anjum-portrait-version"><img class="avatar" src="\'+esc(p.photo')
    s=once(s,'alt="Administrator photo"><div>','alt="Administrator photo">\'+window.AdvanceVersionBadgeMarkup()+\'</div><div>')
    s=once(s,"node('option','v'+master.softwareVersion)","node('option',window.AdvanceVersionLabel(master))")
    s=once(s,"r.ver.textContent='v'+x.softwareVersion","r.ver.textContent=window.AdvanceVersionLabel(x)")
    s=once(s,"'Master v'+master.softwareVersion","'Master '+window.AdvanceVersionLabel(master)")
    p.write_text(s)
    p=root/'role-accounts.js';s=p.read_text()
    s=once(s,"intro.append(E('strong','THE ONE SCHOOL SYSTEM'),E('span','Welcome · Sign in to your school account'))","intro.append(E('strong','THE ONE SCHOOL SYSTEM'),E('span','Welcome · Sign in to your school account'),window.AdvanceVersionBadge())")
    s=once(s,'profile.append(photo,info);','const portrait=E(\'div\');portrait.className=\'anjum-portrait-version\';portrait.append(photo,window.AdvanceVersionBadge());profile.append(portrait,info);')
    s=once(s,"im.className='family-photo';card.append(im)}","im.className='family-photo';card.append(im)}card.append(window.AdvanceVersionBadge());")
    s=once(s,"header.append(E('h2','The One School System'),B(","header.append(E('h2','The One School System'),window.AdvanceVersionBadge(),B(")
    s=once(s,"img.className='avatar';card.append(img)}card.append(E('h2',p.name)","img.className='avatar';card.append(img)}card.append(window.AdvanceVersionBadge(),E('h2',p.name)")
    p.write_text(s)
    p=root/'developer-release.js';s=p.read_text()
    s=once(s,"tr('New TOSS Master v','نیا TOSS Master v')+next.softwareVersion","tr('New TOSS Master ','نیا TOSS Master ')+window.AdvanceVersionLabel(next)")
    s=once(s,"' · Hosting reachable · V'+x.softwareVersion","' · Hosting reachable · '+window.AdvanceVersionLabel(x)")
    s=once(s,"+installed.softwareVersion),tag('p',tr('Release number: '","+window.AdvanceVersionLabel(installed)),tag('p',tr('Release number: '")
    s=once(s,"+available.softwareVersion));","+window.AdvanceVersionLabel(available)));")
    p.write_text(s)
    p=root/'employee.js';s=p.read_text()
    s=once(s,"(release.softwareVersion?'v'+release.softwareVersion:'current build')","window.AdvanceVersionLabel(release)")
    p.write_text(s)
    p=root/'advance-owner-onboarding.js';s=p.read_text()
    # The legacy secondary report is compatible with both existing and future report files.
    s=once(s,"'v'+version:tr('Unavailable','دستیاب نہیں')","window.AdvanceVersionLabel({releaseNumber:(()=>{const p=version.split('.').map(Number);return p.length===2?p[1]+1:12+(p[1]-2)*10+p[2]-1})()}):tr('Unavailable','دستیاب نہیں')")
    p.write_text(s)
    p=root/'compact.css';p.write_text(p.read_text()+'\n'+CSS)
