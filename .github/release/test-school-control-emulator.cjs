const fs = require('node:fs');
const {initializeTestEnvironment, assertFails, assertSucceeds} = require('@firebase/rules-unit-testing');
const {doc,setDoc,updateDoc,getDoc} = require('firebase/firestore');
(async()=>{
  const source=fs.readFileSync(process.argv[2],'utf8');
  const uid=source.match(/request\.auth\.uid == '([^']+)'/)[1];
  const env=await initializeTestEnvironment({projectId:'demo-school-controls',firestore:{host:'127.0.0.1',port:Number(process.env.CONTROL_EMULATOR_PORT||8391),rules:source}});
  try{
    const owner=env.authenticatedContext(uid).firestore();
    const staff=env.authenticatedContext('fictional-staff').firestore();
    const account=doc(owner,'advanceSparkAccounts','A1');
    await assertSucceeds(setDoc(account,{example:'before'}));
    async function management(action) {await env.withSecurityRulesDisabled(c=>action(c.firestore()))}
    await management(async db=>{
      await setDoc(doc(db,'tossOwnerInbox','notice'),{text:'Example',sentAt:new Date()});
      await setDoc(doc(db,'tossSubscription','access'),{readOnly:true});
    });
    await assertSucceeds(getDoc(account));
    await assertFails(updateDoc(account,{example:'after lock'}));
    await assertFails(setDoc(doc(owner,'tossSubscription','access'),{readOnly:false}));
    await assertFails(setDoc(doc(owner,'tossSubscription','paid'),{features:['test-feature']}));
    await assertSucceeds(getDoc(doc(owner,'tossOwnerInbox','notice')));
    await assertFails(getDoc(doc(staff,'tossOwnerInbox','notice')));
    await assertFails(setDoc(doc(owner,'tossOwnerInbox','forged'),{text:'example'}));
    await management(db=>updateDoc(doc(db,'tossSubscription','access'),{readOnly:false}));
    await assertSucceeds(updateDoc(account,{example:'after unlock'}));
    console.log('Read-only, unlock, private Owner inbox and protected approvals passed.');
  } finally {await env.cleanup()}
})().catch(error=>{console.error(error);process.exitCode=1});
