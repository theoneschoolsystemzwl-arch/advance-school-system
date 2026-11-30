import { cp, readFile, writeFile, access, mkdir, readdir, mkdtemp } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { generateBranding } from './generate-branding.mjs';

const source = join(dirname(fileURLToPath(import.meta.url)), 'public');
const project = 'advance-school-system-zwl-2026';
const projectNumber = '175725072379';
const required = [
  'index.html','app/index.html','auth/index.html','login/index.html',
  'visitor/index.html','visitor/app.js','owner-visitors/index.html','owner-visitors/app.js',
  'styles.css','manifest.webmanifest','sw.js','modules/main.js','modules/App.js',
  'modules/firebase.js','modules/advance-config.js','vendor/toss-vendor-runtime.js',
  'toss-whatsapp-birthday.js','toss-birthday-admin-permission.js',
  'toss-whatsapp-birthday.css','toss-birthday-admin-permission.css'
];
const missing = [];
for (const name of required) {
  try { await access(join(source, name)); } catch { missing.push(name); }
}
if (missing.length) throw new Error('Missing original modules or independent assets: ' + missing.join(', '));
let firebase;
try { firebase = JSON.parse(process.env.ADVANCE_FIREBASE_CONFIG || ''); }
catch { throw new Error('Verified Firebase Web App configuration required'); }
if (firebase.projectId !== project || firebase.authDomain !== project + '.firebaseapp.com' ||
    String(firebase.messagingSenderId) !== projectNumber ||
    !String(firebase.appId).startsWith('1:' + projectNumber + ':web:') ||
    !firebase.apiKey || (firebase.storageBucket && ![project + '.appspot.com',project + '.firebasestorage.app'].includes(firebase.storageBucket))) {
  throw new Error('Firebase configuration does not match the dedicated school project');
}
const ownerEmail = String(process.env.ADVANCE_OWNER_EMAIL || '').trim().toLowerCase();
const ownerUid = String(process.env.ADVANCE_OWNER_UID || '').trim();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ownerEmail) || !ownerUid) throw new Error('Verified owner identity required');
if (process.env.ADVANCE_RELEASE_APPROVED !== 'true') throw new Error('Independent Firestore rules and complete source audit must be verified before publication');
const out = resolve(process.argv[2] || join(dirname(source), 'release-output'));
if (out === source || out.startsWith(source + '/')) throw new Error('Output must be outside source');
const temporary = await mkdtemp(join(tmpdir(), 'advance-release-'));
const staged = join(temporary,'public');
await cp(source, staged, { recursive: true });
await generateBranding(staged);
const config = JSON.stringify({firebase,ownerEmail,ownerUid});
await writeFile(join(staged,'advance-runtime-config.js'),'globalThis.ADVANCE_SCHOOL_CONFIG = Object.freeze(' + config + ');\n');
async function inject(dir) {
  for (const entry of await readdir(dir,{withFileTypes:true})) {
    const path=join(dir,entry.name);
    if(entry.isDirectory()) await inject(path);
    else if(entry.name.endsWith('.html')) {
      let html=await readFile(path,'utf8');
      if(!/<head\b[^>]*>/i.test(html)) throw new Error('Missing head in '+entry.name);
      html=html.replace(/<head\b[^>]*>/i, m=>m+'\n<script src="/advance-runtime-config.js"></script>');
      await writeFile(path,html);
    }
  }
}
await inject(staged);
await mkdir(out,{recursive:true});
await cp(staged,out,{recursive:true,errorOnExist:true,force:false});
console.log('Advance release files prepared. Backend and browser testing are still required.');
