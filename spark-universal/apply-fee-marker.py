"""Restore the reviewed marker without altering the existing payment implementation."""
from pathlib import Path
import sys
path = Path(sys.argv[1]) / 'academic.js'
source = path.read_text(encoding='utf-8')
anchor = '// TOSS positive payment auto-save. One intent per attached form; never retry a failed save.'
marker = 'toss-fee-autosave-3sec-v1'
assert source.count(anchor) == 1
section = source[source.index(anchor):source.index('function ledgerPaymentForm(x,p,row){')]
assert '},3000)' in section and 'ledgerSubmitPayment' in section
if marker not in source:
    source = source.replace(anchor, anchor + ' ' + marker, 1)
    path.write_text(source, encoding='utf-8')
assert source.count(marker) == 1
