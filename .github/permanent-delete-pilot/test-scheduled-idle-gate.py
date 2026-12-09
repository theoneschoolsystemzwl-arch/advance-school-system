"""Synthetic smoke test of the exact embedded scheduled idle guard. No network."""
import json, os, pathlib, tempfile, unittest, urllib.error, urllib.request
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[2]
P='toss-school-seventeen'
UID='testOwner1234'
def get_code(file,job):
    text=(ROOT/'.github/workflows'/file).read_text()
    i=text.index('  '+job+':')
    i=text.index('      - name: Check whether actual Owner workspace exists',i)
    a=text.index("          python3 - <<'PY'\n",i)+len("          python3 - <<'PY'\n")
    b=text.index('          PY\n',a)
    return compile('\n'.join(line[10:] for line in text[a:b].splitlines()),file,'exec')
CODES=[get_code('toss-permanent-delete-rollout.yml','activation-preflight'),get_code('s17-permanent-delete.yml','preview-worker'),get_code('toss-permanent-delete-rollout.yml','master-protected-activation')]
class Response:
    def __init__(self,data): self.data=data.encode() if isinstance(data,str) else json.dumps(data).encode()
    def read(self): return self.data
    def __enter__(self): return self
    def __exit__(self,*args): pass
def B(b):return {'booleanValue':b}
def S(s):return {'stringValue':s}
class TestGate(unittest.TestCase):
    def run_case(self,code,*,event='schedule',active=True,locked=False,owner=UID,execute=False,preview=False,quota=False,malformed=False):
        calls=[]
        def urlopen(request,timeout=None):
            url=request if isinstance(request,str) else request.full_url
            calls.append(url)
            if url.endswith('bootstrap.js'):return Response(f'const config={{"projectId":"{P}"}};const OWNER_UID=\'{UID}\';')
            if quota:raise urllib.error.HTTPError(url,429,'quota',{},None)
            if '/advanceOwnerWorkspace/' in url:
                return Response({})
            scope={'projectId':S(P),'ownerUid':S(owner)}
            if '/advancePermanentDeleteQueue/' in url:return Response({'fields':{**scope,'previewEnabled':B(True),'executionEnabled':B(active)}})
            if '/advancePermanentDeleteControl/' in url:return Response({'fields':{**scope,'migrationReady':B(True),'locked':B(locked)}})
            if url.endswith(':runQuery'):
                q=json.loads(request.data)['structuredQuery']
                assert q['limit']==1 and q['select']['fields']==[{'fieldPath':'status'}]
                status=q['where']['fieldFilter']['value']['stringValue']
                if malformed:return Response([{}])
                if (status=='execute-requested' and execute) or (status=='preview-requested' and preview):return Response([{'document':{}}])
                return Response([{'readTime':'test'}])
            raise AssertionError('Unexpected network call')
        with tempfile.TemporaryDirectory() as td:
            out=pathlib.Path(td)/'out'
            env={'SCHOOL_PROJECT':P,'ACCESS_TOKEN':'synthetic','GITHUB_OUTPUT':str(out),'GITHUB_EVENT_NAME':event}
            with patch.dict(os.environ,env),patch.object(urllib.request,'urlopen',urlopen):
                exec(code,{})
            return out.read_text().strip(),calls
    def test_cases(self):
        for code in CODES:
            for kwargs,expected in [({},False),({'execute':True},True),({'preview':True},True),
                  ({'active':False},True),({'locked':True},True),({'owner':'wrong-owner'},True),({'event':'workflow_dispatch'},True)]:
                with self.subTest(kwargs=kwargs,code=code.co_filename):
                    result,calls=self.run_case(code,**kwargs)
                    self.assertEqual(result,'ready='+str(expected).lower())
                    if not expected:self.assertEqual(len(calls),5)
                    if kwargs.get('event'):self.assertEqual(len(calls),2)
            with self.assertRaises(SystemExit):self.run_case(code,quota=True)
            with self.assertRaises(SystemExit):self.run_case(code,malformed=True)
if __name__=='__main__': unittest.main()
