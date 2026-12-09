/** A reviewed, unlinked external Auth identity is preserved, never considered a
 * school serial or silently removed. Store only a school-local digest. */
import {createHash} from 'node:crypto';
const groups=new Set('two three four five six seven'.split(' ').map(w=>'toss-school-'+w));
const serial=/(?:^|[^a-z0-9])(?:emp|ac|st|tv|pv|av|[atev])[1-9]\d{0,8}(?=$|[^a-z0-9])/i;
const appAlias=/(?:@[^@]+\.(?:firebaseapp\.com|web\.app)$)|^(?:school-|visitor-)/i;
const hex=/^[a-f0-9]{64}$/;
const fail=m=>{throw Error(m)};
export function protectedAuthDigest(projectId,user){
 if(!groups.has(projectId)||typeof user?.uid!=='string'||!user.uid||typeof user.email!=='string'||!/^\S+@\S+\.\S+$/.test(user.email)||serial.test(user.email)||appAlias.test(user.email)||user.disabled===true||user.phoneNumber||user.customClaims&&Object.keys(user.customClaims).length||!Array.isArray(user.providerData)||user.providerData.length!==1||typeof user.metadata?.creationTime!=='string')fail('Auth identity cannot be classified as protected, unlinked external account');
 return createHash('sha256').update(JSON.stringify([projectId,user.uid,user.email.toLowerCase(),user.metadata.creationTime])).digest('hex');
}
export function validateProtectedAuthHashes(projectId,hashes){if(!Array.isArray(hashes)||hashes.some(x=>typeof x!=='string'||!hex.test(x))||hashes.length>(groups.has(projectId)?1:0)||new Set(hashes).size!==hashes.length)fail('Invalid protected Auth certificate');return new Set(hashes)}
/** Called while checking the complete Auth inventory. Never let a protected
 * identity become a school identity or disappear silently. */
export function classifyAuthInventoryUser(projectId,user,known,expected,seen){
 let d=null;if(expected.size)try{d=protectedAuthDigest(projectId,user)}catch{}
 if(d&&expected.has(d)){if(known||seen.has(d))fail('Protected identity became linked or repeated');seen.add(d);return;}
 if(!known)fail('Unmapped authentication identity');
}
export function finishProtectedAuthInventory(expected,seen){if(expected.size!==seen.size||[...expected].some(x=>!seen.has(x)))fail('Protected Auth inventory changed');return true}
