"""Per-slot height settings. Missing/blank height keeps the existing automatic layout."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
def rep(s,a,b):
    assert s.count(a)==1,(a[:180],s.count(a))
    return s.replace(a,b,1)
# Both contexts are intentionally independent and use their existing school-local save paths.
helper="""const HEIGHT=v=>{const n=Number(v);return Number.isInteger(n)&&n>=80&&n<=600?n:0};
const HEIGHTInput=(i,v)=>'<label>Slide Size (Height in px) · blank = Auto<input type="number" name="height'+i+'" min="80" max="600" step="1" placeholder="Auto" value="'+(HEIGHT(v)||'')+'"></label>';
const HEIGHTAttr=v=>HEIGHT(v)?' data-custom-slide-height="true"'+(HEIGHT(v)<140?' data-compact-slide-height="true"':''):'', HEIGHTStyle=v=>HEIGHT(v)?';--slide-height:'+HEIGHT(v)+'px':'';
"""
p=root/'academic.js';s=p.read_text()
s=rep(s,'const laneConfig=()=>',helper.replace('HEIGHT','fiveHeight')+'const laneConfig=()=>')
s=rep(s,'return {active:v?.active!==false,categories:', 'return {height:fiveHeight(v?.height),active:v?.active!==false,categories:')
s=rep(s,"</legend><label class=\"five-check\"><input type=\"checkbox\" name=\"active", "</legend>'+fiveHeightInput(i,v.height)+'<label class=\"five-check\"><input type=\"checkbox\" name=\"active")
s=rep(s,"({active:d.has('active'+i),categories:","({height:fiveHeight(d.get('height'+i)),active:d.has('active'+i),categories:")
s=rep(s,'return {active:l.active,style:l.style,seconds:l.seconds,items:', 'return {height:l.height,active:l.active,style:l.style,seconds:l.seconds,items:')
s=rep(s,"data-motion=\"'+E(style)+'\" style=", "data-motion=\"'+E(style)+'\"'+fiveHeightAttr(lanes[i]?.height)+' style=")
s=rep(s,"fiveDuration(lanes[i]?.seconds)+'s\" data-tone=", "fiveDuration(lanes[i]?.seconds)+'s'+fiveHeightStyle(lanes[i]?.height)+'\" data-tone=")
p.write_text(s)
p=root/'app.js';s=p.read_text()
s=rep(s,'function advancePublicCard(s){',helper.replace('HEIGHT','advancePublicHeight')+'function advancePublicCard(s){')
s=rep(s,"data-motion=\"'+advancePublicMotion(s.motion)+'\" data-public-duration=", "data-motion=\"'+advancePublicMotion(s.motion)+'\"'+advancePublicHeightAttr(s.height)+' data-public-duration=")
s=rep(s,"+'s;--motion-seconds:'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'s\">", "+'s;--motion-seconds:'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'s'+advancePublicHeightStyle(s.height)+'\">")
s=rep(s,"</strong><label><input type=\"checkbox\" name=\"active", "</strong>'+advancePublicHeightInput(i,b.height)+'<label><input type=\"checkbox\" name=\"active")
s=rep(s,"next.slides.push({active:d.has('active'+i),", "next.slides.push({height:advancePublicHeight(d.get('height'+i)),active:d.has('active'+i),")
s=rep(s,'const {live,categories,...safe}=s;', 'const {live,categories,height,...safe}=s;')
s=rep(s,'return {...safe,category,motion:advancePublicMotion(s.motion),summary}', 'return {...safe,...(advancePublicHeight(height)?{height:advancePublicHeight(height)}:{}),category,motion:advancePublicMotion(s.motion),summary}')
p.write_text(s)
p=root/'compact.css';p.write_text(p.read_text()+r'''
/* Custom dimensions only; automatic cards and all school theme tokens remain unchanged. */
@media screen {
html body #root#root#root :is(.five-royal-card,.advance-public-card)[data-custom-slide-height]{
 box-sizing:border-box;height:var(--slide-height)!important;min-height:0!important;max-height:none!important;
 display:grid!important;grid-template-rows:auto minmax(0,1fr) auto 3px;align-items:stretch;
}
html body #root#root :is(.five-royal-card,.advance-public-card)[data-custom-slide-height] .royal-face{
 min-height:0!important;height:auto!important;padding:5px 8px;overflow:hidden;
}
html body #root#root :is(.five-royal-card,.advance-public-card)[data-custom-slide-height] .royal-portrait{
 height:min(100%,92px)!important;max-height:100%;min-height:0;align-self:center;
}
html body #root#root :is(.five-royal-card,.advance-public-card)[data-custom-slide-height] .royal-text{
 min-height:0;max-height:100%;overflow:auto;align-content:start;overscroll-behavior:contain;
}
html body #root#root :is(.five-royal-card,.advance-public-card)[data-custom-slide-height] .royal-ribbon,
html body #root#root :is(.five-royal-card,.advance-public-card)[data-custom-slide-height] .royal-result{overflow-wrap:anywhere}
/* A compact 80–139 px card retains its caption, body, result and progress bar. */
html body #root#root#root :is(.five-royal-card,.advance-public-card)[data-compact-slide-height] :is(.royal-ribbon,.royal-result){
 font-size:9px!important;line-height:1.1!important;padding:2px 5px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
html body #root#root#root :is(.five-royal-card,.advance-public-card)[data-compact-slide-height] .royal-face{padding:2px 5px!important;gap:6px!important}
html body #root#root#root :is(.five-royal-card,.advance-public-card)[data-compact-slide-height] .royal-portrait{width:34px!important;flex-basis:34px!important;font-size:20px!important;border-width:1px!important}
html body #root#root#root :is(.five-royal-card,.advance-public-card)[data-compact-slide-height] .royal-text{gap:1px!important;line-height:1.1!important}
html body #root#root#root :is(.five-royal-card,.advance-public-card)[data-compact-slide-height] .royal-text :is(span,strong,b,small){font-size:11px!important;line-height:1.1!important}
}
''')
