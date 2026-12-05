"""Verified master release gate; no secrets, no school-data reads."""
import json,os,re,sys,urllib.request,urllib.error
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
if __name__=='__main__':
    sid=sys.argv[1]
    if not allowed(sid):
        print(sid+' paused by verified master owner; existing installation unchanged')
        sys.exit(3)
    print(sid+' release allowed')
