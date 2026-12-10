"""Preserve verified number-release metadata during ordinary staff allocation."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'bootstrap.js'
s=p.read_text()
anchor="if(prior?.lastTransfer)next.lastTransfer={...prior.lastTransfer};"
assert s.count(anchor)==1
s=s.replace(anchor,anchor+"\n for(const field of ['freeEmp','lastRelease','lastReuse'])if(prior?.[field])next[field]={...prior[field]};",1)
p.write_text(s)
