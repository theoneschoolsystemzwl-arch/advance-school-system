"""Prevent any retired backing role key from being allocated again."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'bootstrap.js'
s=p.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new,1)
once("next.ids.O1='EMP1';", """next.ids.O1='EMP1';
 if(prior?.retiredIds)next.retiredIds={...prior.retiredIds};
 if(prior?.lastTransfer)next.lastTransfer={...prior.lastTransfer};
 const retired=next.retiredIds||{};
 if(Object.keys(retired).some(id=>id==='O1'||next.ids[id]))throw Error('Retired staff registry needs review.');""")
once("const add=id=>{if(!next.ids[id]){","const add=id=>{if(retired[id])throw Error('Retired role key cannot be reused.');if(!next.ids[id]){")
once("...existing.map(x=>x.id),...employed]","...existing.map(x=>x.id),...employed,...Object.keys(retired)]")
once("existing].filter(x=>valid(x.id)).sort","existing].filter(x=>valid(x.id)&&!retired[x.id]).sort")
p.write_text(s)
