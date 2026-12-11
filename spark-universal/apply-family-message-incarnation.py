"""Keep old family message threads inaccessible to a reused AC identity."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('rules',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
a.output.mkdir(parents=True,exist_ok=False)
s=a.source.read_text();r=a.rules.read_text()
def once(src,o,n):
 assert src.count(o)==1,(o[:120],src.count(o));return src.replace(o,n,1)
old="""function familyChat(host,x,id,staff){
 const f=x.f.db,db=familyDb(x),thread=f.collection(db,'advanceFamilyMessages',id,'messages');"""
new="""const familyChatRequests=new WeakMap();
async function familyChat(host,x,id,staff){
 const request={};familyChatRequests.set(host,request);
 host.replaceChildren(E('p','Checking family message identity…'));
 const f=x.f.db,db=familyDb(x);let thread;
 try{
  const a=(await f.getDocFromServer(f.doc(db,'advanceSparkAccounts',id))).data();
  if(familyChatRequests.get(host)!==request||!host.isConnected)return;
  if(!familyId(id)||a?.role!=='Parent'||!['active','pending'].includes(a.status))throw Error('Family identity unavailable');
  const key=a.profile?.identityKey;
  if(key!==undefined&&!employeeIncarnation(key))throw Error('Family identity needs review');
  thread=key===undefined?f.collection(db,'advanceFamilyMessages',id,'messages'):f.collection(db,'advanceFamilyMessages',id,'generations',key,'messages');
 }catch(e){if(familyChatRequests.get(host)===request)host.replaceChildren(E('p','Messages unavailable: '+(e.code||e.message)));return}
"""
s=once(s,old,new)
# Replace legacy rule with explicit old/unkeyed behavior and a generation-scoped rule.
start=r.index('    match /advanceFamilyMessages/{id}/messages/{messageId} {')
end=r.index('    function familyEditFields(d) {',start)
legacy=r[start:end]
assert legacy.count("allow get, list: if canonicalFamily(id) && (familyManager() || familyMember(id));")==1
def legacy_guard(block):
 block=block.replace("allow get, list: if canonicalFamily(id) && (familyManager() || familyMember(id));",
 "allow get, list: if canonicalFamily(id) && (owner() || (familyLegacyThread(id) && (familyManager() || familyMember(id))));")
 return block.replace('allow create: if familyAccount(id) &&','allow create: if familyLegacyThread(id) && familyAccount(id) &&')
def gen_guard(block):
 block=block.replace('match /advanceFamilyMessages/{id}/messages/{messageId}', 'match /advanceFamilyMessages/{id}/generations/{generation}/messages/{messageId}')
 block=block.replace('allow get, list: if canonicalFamily(id) && (familyManager() || familyMember(id));',
 'allow get, list: if canonicalFamily(id) && tossIdentityKey(generation) && (owner() || (familyCurrentThread(id,generation) && (familyManager() || familyMember(id))));')
 return block.replace('allow create: if familyAccount(id) &&','allow create: if familyCurrentThread(id,generation) && familyAccount(id) &&')
helper="""    function familyLegacyThread(id) {
      return familyAccount(id) && !('identityKey' in get(roleDoc(id)).data.profile);
    }
    function familyCurrentThread(id,generation) {
      return familyAccount(id) && tossIdentityKey(generation) && get(roleDoc(id)).data.profile.get('identityKey','') == generation;
    }
"""
r=r[:start]+helper+legacy_guard(legacy)+gen_guard(legacy)+r[end:]
(a.output/'role-accounts.js').write_text(s);(a.output/'firestore.rules').write_text(r)
