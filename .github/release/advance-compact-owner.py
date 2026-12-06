"""Compact the Owner-only header and remove the redundant Parent Fee search."""
from pathlib import Path
import re,sys
root=Path(sys.argv[1])
p=root/'academic.js'; s=p.read_text()
form=r'<form data-ledger-search class="advance-fee-search">[^<]*<input[^>]*placeholder="Search AC, Father or Phone"[^>]*><button[^>]*>Search</button></form>'
s,n=re.subn(form,'',s);assert n==1,n
assert 'window.AdvanceFeeHeaderSearch' in s and 'function ledgerOpenParent' in s
p.write_text(s)
p=root/'app.js'; s=p.read_text()
start=s.index('if(small&&owner()){const p=S.school;')
end=s.index(";}const p=small&&auth?.role",start)
part=s[start:end]
def once(a,b):
 global part
 assert part.count(a)==1,a
 part=part.replace(a,b,1)
once('hero smallhero advance-compact-owner','hero smallhero advance-compact-owner toss-owner-compact')
once('<small class="advance-owner-id">Owner','<div class="toss-owner-identity"><small class="advance-owner-id">Owner')
once("esc(p.owner)+'</strong><small>", "esc(p.owner)+'</strong></div><div class=\"toss-owner-meta\"><small>")
once("esc(p.qualification)+'</small><small dir=\"ltr\">", "esc(p.qualification)+'</small></div><div class=\"toss-owner-contact\"><small dir=\"ltr\">")
once("esc(p.email)+'</small>'", "esc(p.email)+'</small></div>'")
s=s[:start]+part+s[end:]
p.write_text(s)
p=root/'compact.css'
with p.open('a') as f:f.write("""
/* Compact Owner-only card. Theme colours and the global fee search are unchanged. */
@media screen {
html[data-language] body #root .advance-owner-header .toss-owner-compact,html body #root .advance-owner-header .toss-owner-compact{padding:3px!important;min-height:0!important;height:auto!important;gap:0!important}
html body #root .advance-owner-header .toss-owner-compact .owner{padding:2px!important;gap:5px!important;min-height:0!important;height:auto!important;align-items:center!important}
html body #root .advance-owner-header .toss-owner-compact .owner .avatar{width:clamp(46.4px,15.2vw,80px)!important;height:clamp(46.4px,15.2vw,80px)!important;max-width:20.8%!important;flex:none!important;object-fit:cover!important}
html body #root .advance-owner-header .toss-owner-compact .owner>div:last-child{display:grid!important;gap:1px!important;min-width:0!important;padding:0!important;line-height:1.08!important}
html body #root .advance-owner-header .toss-owner-compact .advance-school-title{margin:0!important;padding:0!important;gap:4px!important}
html body #root .advance-owner-header .toss-owner-compact .advance-school-title h1{font-size:clamp(12px,3.5vw,20px)!important;line-height:1.04!important}
html body #root .advance-owner-header .toss-owner-compact .advance-school-title :is(.advance-school-logo,.advance-school-logo-placeholder){width:24px!important;min-width:24px!important;height:24px!important}
html body #root .advance-owner-header .toss-owner-compact :is(.toss-owner-identity,.toss-owner-meta,.toss-owner-contact){display:flex!important;align-items:baseline!important;flex-wrap:wrap!important;gap:0 6px!important;min-width:0!important}
html body #root .advance-owner-header .toss-owner-compact :is(.toss-owner-identity,.toss-owner-meta,.toss-owner-contact) small{font-size:clamp(9px,2.5vw,12px)!important;line-height:1.12!important;margin:0!important;min-width:0;overflow-wrap:anywhere}
html body #root .advance-owner-header .toss-owner-compact .toss-owner-identity strong{font-size:clamp(12px,3.3vw,18px)!important;line-height:1.08!important}
html body #root .advance-owner-header .toss-owner-compact .toss-owner-contact small:empty,html body #root .advance-owner-header .toss-owner-compact .toss-owner-meta small:empty{display:none!important}
html body #root .advance-owner-header .toss-owner-compact .advance-owner-settings{margin:0!important}
html body #root .advance-owner-header .toss-owner-compact .advance-owner-settings button{min-height:26px!important;padding:3px 7px!important;line-height:1!important;font-size:11px!important}
}
""")
