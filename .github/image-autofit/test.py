from pathlib import Path
from tempfile import TemporaryDirectory
from patch import apply,verify,TAG,CSS_NAME
with TemporaryDirectory() as d:
    w=Path(d); p=w/'index.html'
    baseline='<!doctype html><html><head><link rel="stylesheet" href="/compact.css"></head><body><div id="root"><img class="avatar"></div></body></html>'
    p.write_text(baseline)
    assert apply(w)
    verify(w)
    assert p.read_text().replace(TAG,'')==baseline
    assert not apply(w)
    (w/CSS_NAME).write_text('stale')
    assert apply(w)
    verify(w)
    assert p.read_text().replace(TAG,'')==baseline
print('PASS idempotence, existing index and unrelated assets preserved')
