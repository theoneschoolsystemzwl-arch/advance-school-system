"""Idempotently append the scoped, content-versioned image fitting stylesheet."""
from pathlib import Path
import hashlib
import re

CSS_NAME = 'toss-image-autofit.css'
CSS = Path(__file__).with_name('autofit.css').read_bytes()
TAG = '<link rel="stylesheet" id="toss-image-autofit" href="/'+CSS_NAME+'?v='+hashlib.sha256(CSS).hexdigest()[:12]+'">'
OLD_TAG = re.compile(r'<link\b[^>]*\bid="toss-image-autofit"[^>]*>')

def apply(work):
    html_file=work/'index.html'
    before=html_file.read_text()
    assert before.count('</head>')==1
    assert len(OLD_TAG.findall(before))<=1
    after=OLD_TAG.sub('',before).replace('</head>',TAG+'</head>',1)
    # All existing HTML, except a previous dedicated link, is preserved byte-for-byte.
    assert after.replace(TAG,'')==OLD_TAG.sub('',before)
    asset=work/CSS_NAME
    if before==after and asset.exists() and asset.read_bytes()==CSS:
        return False
    html_file.write_text(after)
    asset.write_bytes(CSS)
    return True

def verify(work):
    html=(work/'index.html').read_text()
    assert html.count(TAG)==1 and TAG+'</head>' in html
    assert (work/CSS_NAME).read_bytes()==CSS
