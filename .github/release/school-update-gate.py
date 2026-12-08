"""Verified master release gate; no secrets, no school-data reads."""
import json,os,re,sys,urllib.request,urllib.error
from pathlib import Path
IDS={f'S{i:02}' for i in range(1,18)}
def allowed(sid, read=None):
    if sid not in IDS: raise ValueError('Invalid school ID')
    url='https://firestore.googleapis.com/v1/projects/advance-school-system-zwl-2026/databases/(default)/documents/advancePublicSchool/update-policy?key=AIzaSyCVhfVT0tvmu1UboFqW5FG4rOs82EglWxk'
    if read is None:
        def read():
            req=urllib.request.Request(url,headers={'Cache-Control':'no-cache'})
            try:
                with urllib.request.urlopen(req,timeout=20) as r: return json.load(r)
            except urllib.error.HTTPError as e:
                if e.code==404: return None
                raise
    doc=read()
    if doc is None:return True
    fields=doc['fields']
    if set(fields)!= {'blocked'}:raise ValueError('Invalid policy fields')
    raw=fields['blocked']['arrayValue'].get('values',[])
    if not isinstance(raw,list) or any(not isinstance(x,dict) or set(x)!={'stringValue'} or x['stringValue'] not in IDS for x in raw) or len(raw)>17:raise ValueError('Invalid policy')
    return sid not in {x['stringValue'] for x in raw}
def release_allows_distribution(release, sid=None):
    if not isinstance(release,dict) or release.get('edition')!='master':
        raise ValueError('Invalid verified master release')
    hold=release.get('masterOnly',False)
    if type(hold) is not bool: raise ValueError('Invalid master-only gate')
    excluded=release.get('excludedSchoolIds',[])
    if not isinstance(excluded,list) or any(x not in IDS for x in excluded):
        raise ValueError('Invalid excluded school IDs')
    return not hold and sid not in excluded

def verified_release_allows_distribution(sid=None):
    # Every pinned customer workflow downloads and verifies this exact artifact first.
    for path in (Path('reviewed/hosting-public/release-version.json'),Path('live.json')):
        if path.is_file():
            release=json.loads(path.read_text())
            if os.environ.get('MASTER_SHA') and release.get('version')!=os.environ['MASTER_SHA']:
                raise ValueError('Release SHA mismatch')
            return release_allows_distribution(release, sid)
    # Final fallback for a direct/manual gate: authoritative master feed.
    url='https://advance-school-system-zwl-2026.web.app/release-version.json'
    with urllib.request.urlopen(urllib.request.Request(url,headers={'Cache-Control':'no-cache'}),timeout=20) as response:
        return release_allows_distribution(json.load(response), sid)

if __name__=='__main__':
    sid=sys.argv[1]
    if not verified_release_allows_distribution(sid):
        print('Release scope excludes this school: no hosting changes permitted')
        sys.exit(3)
    if not allowed(sid):
        print(sid+' paused by verified master owner; existing installation unchanged')
        sys.exit(3)
    print(sid+' release allowed')
