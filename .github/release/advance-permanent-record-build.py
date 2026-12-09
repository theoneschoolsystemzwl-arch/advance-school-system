"""Install a safe review-only Owner settings panel in all assembled editions."""
from pathlib import Path
import shutil
HERE=Path(__file__).resolve().parent
def apply(root):
    root=Path(root)
    for f in ('advance-permanent-record-preview.js','advance-permanent-record-panel.js'):
        shutil.copyfile(HERE/f,root/f)
    app=root/'app.js';s=app.read_text()
    anchor="window.AdvancePermanentSessionPanel():''"
    assert s.count(anchor)==1, 'Find the existing permanent session entry point.'
    # Parentheses in enclosing dashboard expression retained; panel independently checks authority.
    s=s.replace(anchor,anchor+")+(window.AdvancePermanentRecordPanel?window.AdvancePermanentRecordPanel():''",1)
    app.write_text(s)
    p=root/'index.html';s=p.read_text();assert '</body>' in s
    p.write_text(s.replace('</body>','<script src="/advance-permanent-record-preview.js" defer></script><script src="/advance-permanent-record-panel.js" defer></script></body>',1))
    p=root/'compact.css';p.write_text(p.read_text()+'\n#owner-settings:not([data-settings-pane=system])~#owner-permanent-record-delete{display:none!important}\n')
