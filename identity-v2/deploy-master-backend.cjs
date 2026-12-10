'use strict';

const { randomBytes } = require('node:crypto');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

const projectId = 'advance-school-system-zwl-2026';
const projectNumber = '175725072379';
const ownerUid = 'tP8gZ1zpK4bXmF7b51UaO0U4utB2';
const serviceAccount = 'advance-hosting-deploy@' + projectId + '.iam.gserviceaccount.com';
const origin = 'https://' + projectId + '.web.app';
const region = 'us-central1';
const service = 'toss-identity-v2';
const requiredPermissions = [
  'artifactregistry.repositories.create', 'artifactregistry.repositories.get',
  'artifactregistry.repositories.downloadArtifacts', 'artifactregistry.repositories.uploadArtifacts',
  'cloudbuild.builds.create', 'cloudbuild.builds.get', 'cloudbuild.builds.list',
  'datastore.databases.get', 'datastore.entities.get', 'datastore.entities.list',
  'datastore.entities.create', 'datastore.entities.update', 'datastore.entities.delete',
  'firebaseauth.users.get', 'firebaseauth.users.update', 'firebaseauth.users.delete',
  'firebasehosting.sites.get', 'firebasehosting.sites.update',
  'logging.logEntries.create', 'run.services.get', 'run.services.create', 'run.services.update',
  'run.services.setIamPolicy', 'serviceusage.services.get', 'serviceusage.services.use',
  'storage.buckets.get', 'storage.buckets.create', 'storage.objects.get', 'storage.objects.create', 'storage.objects.list'
];
const requiredServices = [
  'run.googleapis.com', 'cloudbuild.googleapis.com', 'artifactregistry.googleapis.com',
  'firestore.googleapis.com', 'identitytoolkit.googleapis.com', 'firebasehosting.googleapis.com',
  'storage.googleapis.com', 'logging.googleapis.com'
];

function command(binary, args, options = {}) {
  const result = spawnSync(binary, args, { stdio: 'inherit', ...options });
  if (result.error || result.status !== 0) throw new Error(binary + ' did not complete successfully');
  return result.stdout;
}

function validateArtifact(publicPath) {
  const release = JSON.parse(readFileSync(join(publicPath, 'release-version.json'), 'utf8'));
  const source = readFileSync(join(publicPath, 'bootstrap.js'), 'utf8');
  const index = readFileSync(join(publicPath, 'index.html'), 'utf8');
  const installed = index.match(/<script type="application\/json" id="advance-installed-release">(.*?)<\/script>/s);
  const uid = source.match(/\bconst OWNER_UID='([^']+)';/);
  const config = source.match(/\bconst config=(\{[^;]+\});/);
  const firebase = config && JSON.parse(config[1]);
  if (release.edition !== 'master' || release.schoolId !== 'MASTER' || release.masterOnly !== true ||
      !/^[a-f0-9]{40}$/.test(release.version || '') || release.version !== process.env.GITHUB_SHA ||
      !installed || JSON.stringify(JSON.parse(installed[1])) !== JSON.stringify(release) ||
      uid?.[1] !== ownerUid || firebase?.projectId !== projectId || firebase.authDomain !== projectId + '.firebaseapp.com') {
    throw new Error('The reviewed Master-only artifact, project, Owner or release SHA does not match');
  }
}

async function preflight(app) {
  const { access_token: accessToken } = await app.options.credential.getAccessToken();
  async function request(url, body) {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    if (!response.ok) throw new Error('Master deployment preflight received HTTP ' + response.status);
    return response.json();
  }
  const permissions = await request('https://cloudresourcemanager.googleapis.com/v1/projects/' + projectId + ':testIamPermissions',
    { permissions: requiredPermissions });
  const missing = requiredPermissions.filter(permission => !permissions.permissions?.includes(permission));
  if (missing.length) throw new Error('Master deployer lacks ' + missing.join(', '));
  const actAs = await request('https://iam.googleapis.com/v1/projects/-/serviceAccounts/' +
    encodeURIComponent(serviceAccount) + ':testIamPermissions', { permissions: ['iam.serviceAccounts.actAs'] });
  if (!actAs.permissions?.includes('iam.serviceAccounts.actAs')) {
    throw new Error('Master deployer cannot act as the selected runtime and build service account');
  }
  for (const api of requiredServices) {
    const state = await request('https://serviceusage.googleapis.com/v1/projects/' + projectNumber + '/services/' + api);
    if (state.state !== 'ENABLED') throw new Error('Required API is not enabled: ' + api);
  }
}

async function runtimeEnvironment(db) {
  const ref = db.collection('tossIdentityV2Runtime').doc('master');
  const rateKey = await db.runTransaction(async tx => {
    const existing = (await tx.get(ref)).data();
    if (existing) {
      if (existing.schema !== 1 || typeof existing.rateKey !== 'string' || !/^[a-f0-9]{64}$/.test(existing.rateKey)) {
        throw new Error('The private Master identity runtime configuration requires review');
      }
      return existing.rateKey;
    }
    const key = randomBytes(32).toString('hex');
    tx.create(ref, { schema: 1, rateKey: key });
    return key;
  });
  return {
    TOSS_IDENTITY_PROJECT: projectId, TOSS_IDENTITY_OWNER_UID: ownerUid,
    TOSS_IDENTITY_ORIGIN: origin, TOSS_IDENTITY_PERMISSIONS: 'fees.write,attendance.write',
    TOSS_IDENTITY_PROXY_HOPS: '1', TOSS_IDENTITY_RATE_KEY: rateKey
  };
}

async function verifyService() {
  const raw = command('gcloud', ['run', 'services', 'describe', service, '--project=' + projectId,
    '--region=' + region, '--format=json'], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  const description = JSON.parse(raw);
  if (!description.status?.url || description.status.latestCreatedRevisionName !== description.status.latestReadyRevisionName ||
      !description.status.conditions?.some(condition => condition.type === 'Ready' && condition.status === 'True')) {
    throw new Error('Master identity runtime revision is not ready');
  }
  const url = new URL('/identity-v2-api/profile', description.status.url);
  const response = await fetch(url, { method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' });
  if (response.status !== 401) throw new Error('Master identity runtime did not reject an unauthenticated session');
}

async function main() {
  const [publicPath, configPath, mode, ...extra] = process.argv.slice(2);
  if (!publicPath || !configPath || (mode && mode !== '--preflight-only') || extra.length ||
      process.env.GITHUB_REF !== 'refs/heads/main') {
    throw new Error('Usage on trusted main: node deploy-master-backend.cjs HOSTING_PUBLIC FIREBASE_CONFIG [--preflight-only]');
  }
  const publicDirectory = resolve(publicPath);
  const hosting = JSON.parse(readFileSync(configPath, 'utf8')).hosting;
  if (hosting?.site !== projectId || resolve(dirname(resolve(configPath)), hosting.public || '') !== publicDirectory) {
    throw new Error('Master Hosting site and public directory must match the reviewed artifact');
  }
  validateArtifact(publicDirectory);
  const { initializeApp, deleteApp } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  const { getAuth } = require('firebase-admin/auth');
  const app = initializeApp({ projectId });
  const db = getFirestore(app);
  let temporary;
  try {
    await preflight(app);
    const owner = await getAuth(app).getUser(ownerUid);
    if (owner.disabled || !(await db.collection('advanceOwnerWorkspace').doc(ownerUid).get()).exists) {
      throw new Error('The active Master Owner and school workspace could not be verified');
    }
    if (mode === '--preflight-only') {
      console.log('Master runtime deployment permissions, APIs and Owner verified');
      return;
    }
    const environment = await runtimeEnvironment(db);
    temporary = mkdtempSync(join(tmpdir(), 'toss-master-runtime-'));
    const envFile = join(temporary, 'runtime-env.json');
    writeFileSync(envFile, JSON.stringify(environment), { mode: 0o600, flag: 'wx' });
    command('gcloud', ['run', 'deploy', service, '--project=' + projectId, '--region=' + region,
      '--source=' + __dirname, '--service-account=' + serviceAccount,
      '--build-service-account=projects/' + projectId + '/serviceAccounts/' + serviceAccount,
      '--env-vars-file=' + envFile, '--memory=512Mi', '--cpu=1', '--concurrency=2',
      '--min-instances=0', '--max-instances=3', '--timeout=300', '--allow-unauthenticated',
      '--labels=toss-identity=v2,toss-edition=master', '--quiet', '--format=value(status.url)']);
    await verifyService();
    command('python3', [join(__dirname, 'stage-master.py'), publicDirectory,
      '--hosting-config', resolve(configPath), '--run-service', service, '--run-region', region]);
    console.log('Master identity runtime verified and same-origin Hosting artifact staged');
  } finally {
    if (temporary) rmSync(temporary, { recursive: true, force: true });
    await db.terminate();
    await deleteApp(app);
  }
}

if (require.main === module) main().catch(error => {
  console.error(error.code ? 'Master identity deployment failed (' + error.code + ')' : error.message);
  process.exitCode = 1;
});

module.exports = { validateArtifact, requiredPermissions, requiredServices };
