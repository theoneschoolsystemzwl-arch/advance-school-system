'use strict';

const { createHmac } = require('node:crypto');
const express = require('express');
const { createIdentityService, schoolRecordPermissions } = require('./service.cjs');
const { createIdentityHandler } = require('./http.cjs');

function createServer({ db, auth, origin, projectId, ownerUid, permissions, proxyHops, rateKey, externalSession = false }) {
  if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 5 ||
      typeof rateKey !== 'string' || rateKey.length < 32) {
    throw new Error('Invalid identity proxy or rate-limit configuration');
  }
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', proxyHops);
  app.use('/identity-v2-api', express.json({ limit: '8kb' }), createIdentityHandler({
    service: createIdentityService(db, new Set([...schoolRecordPermissions, ...permissions]), Date.now, ownerUid, auth), auth, ownerUid, projectId, origin,
    resetPage: '/?identityReset=1', externalSession,
    clientKey: req => req.ip && createHmac('sha256', rateKey).update(req.ip).digest('hex')
  }));
  app.use((_req, res) => res.sendStatus(404));
  app.use((error, _req, res, _next) => {
    res.set('Cache-Control', 'private, no-store');
    res.status(error.status === 413 ? 413 : 400).json({ error: 'Invalid request body' });
  });
  return app;
}

if (require.main === module) {
  const { configuredTenant } = require('./tenant-scope.cjs');
  const { projectId, ownerUid, origin } = configuredTenant(process.env);
  const { initializeApp } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  const { getAuth } = require('firebase-admin/auth');
  const {
    TOSS_IDENTITY_PERMISSIONS: grants = '',
    TOSS_IDENTITY_PROXY_HOPS: proxyHops, TOSS_IDENTITY_RATE_KEY: rateKey, TOSS_IDENTITY_EXTERNAL_SESSION: transport, PORT = '8080'
  } = process.env;
  const firebase = initializeApp({ projectId });
  createServer({
    db: getFirestore(firebase), auth: getAuth(firebase), projectId, ownerUid, origin,
    permissions: grants.split(',').map(value => value.trim()).filter(Boolean),
    externalSession: transport === 'render-keyless-v1',
    proxyHops: proxyHops === undefined ? NaN : Number(proxyHops), rateKey
  }).listen(Number(PORT), '0.0.0.0');
}

module.exports = { createServer };

