'use strict';

const { createHash, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const derive = promisify(scrypt);
const parameters = { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };
const dummySalt = Buffer.alloc(16);
const dummyDigest = Buffer.alloc(32);
let activeDerivations = 0;

async function derivePassword(password, salt) {
  if (activeDerivations >= 2) {
    const error = new Error('Password service busy');
    error.code = 'IDENTITY_BUSY';
    throw error;
  }
  activeDerivations++;
  try {
    return await derive(password, salt, 32, parameters);
  } finally {
    activeDerivations--;
  }
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 12 && Buffer.byteLength(password) <= 256;
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const digest = await derivePassword(password, salt);
  return { salt: salt.toString('hex'), digest: digest.toString('hex') };
}

async function verifyPassword(password, credential) {
  const salt = credential ? Buffer.from(credential.salt, 'hex') : dummySalt;
  const expected = credential ? Buffer.from(credential.digest, 'hex') : dummyDigest;
  const actual = await derivePassword(password, salt);
  return timingSafeEqual(actual, expected) && Boolean(credential);
}

function newToken() {
  return randomBytes(32).toString('base64url');
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

const validToken = token => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);

module.exports = { validPassword, hashPassword, verifyPassword, newToken, hashToken, validToken };
