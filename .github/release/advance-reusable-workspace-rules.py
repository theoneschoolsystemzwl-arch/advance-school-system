from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
old="(d.keys().hasOnly(['format','generation','chunkCount','revision','updatedAt']) && d.format == 2 && d.generation is string && d.generation.matches('g[a-f0-9]{32}') && d.chunkCount is int && d.chunkCount >= 1 && d.chunkCount <= 160));"
new="""(d.keys().hasOnly(['format','generation','chunkCount','revision','updatedAt']) && d.format == 2 && d.generation is string && d.generation.matches('g[a-f0-9]{32}') && d.chunkCount is int && d.chunkCount >= 1 && d.chunkCount <= 160) ||
           (d.keys().hasOnly(['format','chunkIds','revision','updatedAt']) && d.format == 3 &&
            d.chunkIds is list && d.chunkIds.size() >= 1 && d.chunkIds.size() <= 160 &&
            d.chunkIds[0] is string && d.chunkIds[0].matches('g[a-f0-9]{32}-0') &&
            d.chunkIds[d.chunkIds.size()-1] is string && d.chunkIds[d.chunkIds.size()-1].matches('g[a-f0-9]{32}-0')));"""
assert s.count(old)==1
p.write_text(s.replace(old,new,1))
