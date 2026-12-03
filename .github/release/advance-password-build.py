from pathlib import Path
import re
HERE=Path(__file__).resolve().parent

def patch(p,old,new,count=1):
    s=p.read_text()
    assert s.count(old)==count,(p.name,old[:100],s.count(old))
    p.write_text(s.replace(old,new))

def apply(root):
    bootstrap=root/'bootstrap.js'
    # Bind to the actually authenticated workspace session, including the separate staff Auth instance.
    patch(bootstrap,'window.AdvanceFirebase={',"""// Self-only password updates use the active Firebase session and require current credentials.
window.AdvancePasswordAvailable=()=>!!(cloud?.authentication?.currentUser?.email&&['owner','admin'].includes(mode));
window.AdvanceChangeOwnPassword=async(old,next)=>{
 if(!window.AdvancePasswordAvailable())throw Error('Authenticated school session required');
 if(typeof old!=='string'||typeof next!=='string'||next.length<8||next.length>128||old===next)throw Error('Invalid password');
 const f=cloud,u=f.authentication.currentUser;
 if(mode==='owner'&&u.uid!==OWNER_UID)throw Error('Owner session invalid');
 await f.auth.reauthenticateWithCredential(u,f.auth.EmailAuthProvider.credential(u.email,old));
 if(f.authentication.currentUser?.uid!==u.uid||cloud!==f)throw Error('Session changed');
 await f.auth.updatePassword(u,next);
};
window.AdvanceFirebase={""")
    roles=root/'role-accounts.js'
    # Both the limited Teacher view and the other limited member view use this exact button.
    patch(roles,"B('Logout',logout)","B('Change Password',()=>{const uid=x.auth.currentUser?.uid;window.AdvancePasswordDialog?.(async(old,next)=>{await call(x.app,{action:'me'});const u=x.auth.currentUser;if(!uid||u?.uid!==uid||!u.email)throw Error('Session changed');await x.f.auth.reauthenticateWithCredential(u,x.f.auth.EmailAuthProvider.credential(u.email,old));await call(x.app,{action:'me'});if(x.auth.currentUser?.uid!==uid)throw Error('Session changed');await x.f.auth.updatePassword(u,next)})}),B('Logout',logout)",2)
    (root/'advance-password-ui.js').write_text((HERE/'advance-password-ui.js').read_text())
    p=root/'index.html'
    patch(p,'</body>','<script src="/advance-password-ui.js?v='+__import__('os').environ['GITHUB_SHA']+'" defer></script></body>')
