"""Master-only, read-only audit for the exact test staff/visitor IDs identified by Owner.
No deletion, credential export, or permission modification. Logs only scoped counts."""
import collections, hashlib, json, os, re, urllib.error, urllib.parse, urllib.request
PROJECT='advance-school-system-zwl-2026'
STAFF={'A1':None,'A2':'EMP3','A3':'EMP4','T1':'EMP5','T2':'EMP6'}
VISITORS=('tv1','tv2')
API='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents'
TOKEN=os.environ['ACCESS_TOKEN']
def request(url, authenticated=True):
    headers={'Authorization':'Bearer '+TOKEN} if authenticated else {}
    with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=25) as r: return json.load(r)
def decode(v):
    if 'mapValue' in v: return {k:decode(x) for k,x in v['mapValue'].get('fields',{}).items()}
    if 'arrayValue' in v: return [decode(x) for x in v['arrayValue'].get('values',[])]
    if 'integerValue' in v: return int(v['integerValue'])
    return next(iter(v.values()),None)
def doc(path):
    try: return {k:decode(v) for k,v in request(API+'/'+path).get('fields',{}).items()}
    except urllib.error.HTTPError as e:
        if e.code==404: return None
        raise
def users():
    rows=[]; token=''
    while True:
        p=request('https://identitytoolkit.googleapis.com/v1/projects/'+PROJECT+'/accounts:batchGet?maxResults=1000'+('&nextPageToken='+urllib.parse.quote(token) if token else ''))
        rows.extend(p.get('users',[])); token=p.get('nextPageToken')
        if not token: return rows
def workspace(root):
    snapshot=root.get('snapshot')
    if isinstance(snapshot,str): return snapshot
    if root.get('format')==3 and isinstance(root.get('chunkIds'),list):
        ids=root['chunkIds']
        if not 0<len(ids)<=160 or not all(re.fullmatch(r'g[a-f0-9]{32}-0',i) for i in ids): raise ValueError('Invalid chunks')
        parts={}
        for i in dict.fromkeys(ids):
            t=doc('advanceOwnerWorkspace/'+OWNER+'/chunks/'+i)['content']
            if 'g'+hashlib.sha256(t.encode()).hexdigest()[:32]+'-0'!=i: raise ValueError('Invalid chunk digest')
            parts[i]=t
        return ''.join(parts[i] for i in ids)
    if root.get('format')==2 and re.fullmatch(r'g[a-f0-9]{32}',root.get('generation','')) and 0<root.get('chunkCount',0)<=160:
        return ''.join(doc('advanceOwnerWorkspace/'+OWNER+'/chunks/'+root['generation']+'-'+str(i))['content'] for i in range(root['chunkCount']))
    raise ValueError('Unsupported workspace format')
def refs(data,ids):
    found=collections.Counter()
    # Report sections only, not record content or names.
    pat=re.compile(r'(?<![A-Za-z0-9])(?:'+ '|'.join(re.escape(x) for x in ids if x)+r')(?![A-Za-z0-9])',re.I)
    def walk(v,section):
        if isinstance(v,dict):
            for k,x in v.items():
                if pat.search(str(k)): found[section]+=1
                walk(x,section)
        elif isinstance(v,list):
            for x in v: walk(x,section)
        elif isinstance(v,str) and len(v)<1024 and pat.search(v): found[section]+=1
    for k,v in data.items():
        if k=='academic' and isinstance(v,dict):
            for a,x in v.items(): walk(x,'academic.'+a)
        else: walk(v,k)
    return dict(found)
def aliases(a):
    return set(v for v in [a.get('alias'),*(a.get('retiredAliases') or [])] if isinstance(v,str))
def main():
    global OWNER
    with urllib.request.urlopen('https://'+PROJECT+'.web.app/bootstrap.js',timeout=25) as r: script=r.read(1000000).decode()
    OWNER=re.search(r"const OWNER_UID=['\"]([A-Za-z0-9_-]{1,128})['\"]",script).group(1)
    root=doc('advanceOwnerWorkspace/'+OWNER)
    source=workspace(root); data=json.loads(source)
    registry=doc('advanceStaffRegistry/identity') or {}
    auth=users()
    owner_matches=sum(x.get('localId')==OWNER for x in auth)
    if owner_matches!=1: raise ValueError('Owner identity is not unique')
    school_rows=data.get('employeeDirectory',{}).get('records',{})
    candidate_uids=set(); result=[]
    for id,expected_emp in STAFF.items():
        a=doc('advanceSparkAccounts/'+id) or {}; row=school_rows.get(id) or {}; emp=registry.get('ids',{}).get(id)
        role={'A':'Admin','T':'Teacher'}[id[0]]
        exact=(a.get('id')==id and a.get('role')==role and a.get('profile',{}).get('id')==id and (row.get('id')==id and row.get('role')==role or id=='A1' and a.get('status')=='deleted') and (expected_emp is None or emp==expected_emp and row.get('employeeId')==expected_emp))
        matched=[u for u in auth if u.get('email') in aliases(a) or u.get('localId')==a.get('uid')]
        safe=all(u.get('localId')!=OWNER and str(u.get('email','')).startswith('school-') and str(u.get('email','')).endswith('@'+PROJECT+'.firebaseapp.com') and not json.loads(u.get('customAttributes') or '{}') for u in matched)
        duplicated=any(u.get('localId') in candidate_uids for u in matched)
        if exact and safe and not duplicated: candidate_uids.update(u.get('localId') for u in matched)
        result.append({'id':id,'employeeId':emp,'exactTestBinding':exact,'status':a.get('status','missing'),'workspaceRecordPresent':bool(row),'authCandidateCount':len(matched),'authCandidatesSafe':safe and not duplicated,'referenceSections':refs(data,[id,emp])})
    for id in VISITORS:
        a=doc('advanceVisitorProfiles/'+id) or {}; l=doc('advanceVisitorLogins/'+id) or {}
        binding=doc('advanceVisitorUids/'+a['uid']) if a.get('uid') else None
        exact=bool(a and l and binding and binding.get('id')==id and l.get('alias')==a.get('alias'))
        matched=[u for u in auth if u.get('localId')==a.get('uid') or u.get('email')==a.get('alias')]
        safe=all(u.get('localId')!=OWNER and str(u.get('email','')).startswith('visitor-account-') and str(u.get('email','')).endswith('@'+PROJECT+'.firebaseapp.com') and not json.loads(u.get('customAttributes') or '{}') for u in matched)
        doubled=any(u.get('localId') in candidate_uids for u in matched)
        if exact and safe and not doubled: candidate_uids.update(u.get('localId') for u in matched)
        result.append({'id':id.upper(),'exactTestBinding':exact,'profilePresent':bool(a),'routePresent':bool(l),'uidBindingPresent':bool(binding),'authCandidateCount':len(matched),'authCandidatesSafe':safe and not doubled,'referenceSections':refs(data,[id])})
    if doc('advanceOwnerWorkspace/'+OWNER).get('revision')!=root.get('revision'): raise ValueError('Workspace changed during audit')
    print(json.dumps({'project':PROJECT,'workspaceRevision':root.get('revision'),'workspaceSha256':hashlib.sha256(source.encode()).hexdigest(),'ownerMatches':owner_matches,'authTotal':len(auth),'selectedUniqueAuthCandidates':len(candidate_uids),'otherAuthPreserved':len(auth)-len(candidate_uids),'results':result,'mode':'read-only-no-deletion'},sort_keys=True))
if __name__=='__main__': main()
