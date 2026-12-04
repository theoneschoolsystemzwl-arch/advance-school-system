"""Replace only this school's exact previous rules with the reviewed guarded variant."""
import json, os, re, urllib.request
from pathlib import Path

def run():
    project=os.environ['PROJECT']
    if not re.fullmatch(r'toss-school-(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)',project):
        raise ValueError('Unknown target')
    root='https://firebaserules.googleapis.com/v1/'
    def call(path, body=None, method=None):
        request=urllib.request.Request(root+path, data=None if body is None else json.dumps(body).encode(),
            headers={'Authorization':'Bearer '+os.environ['ACCESS_TOKEN'],'Content-Type':'application/json'},method=method)
        with urllib.request.urlopen(request,timeout=30) as response:return json.load(response)
    parent='projects/'+project
    name=parent+'/releases/cloud.firestore'
    def current():
        ref=call(name)['rulesetName']
        files=call(ref)['source']['files']
        if len(files)!=1:raise ValueError('Unexpected rules format')
        return ref,files[0]['content'].strip()
    before,source=current()
    desired=Path('expected-customer.rules').read_text().strip()
    if desired==source:return
    if source!=Path('previous-customer.rules').read_text().strip():
        raise ValueError('Rules changed outside release; review required')
    created=call(parent+'/rulesets',{'source':{'files':[{'name':'firestore.rules','content':desired}]}})['name']
    if current()!=(before,source):raise ValueError('Concurrent rules change')
    call(name+'?updateMask=rulesetName',{'release':{'name':name,'rulesetName':created}},'PATCH')
    if current()[1]!=desired:raise ValueError('School rules read-back failed')

if __name__=='__main__':run()
