'use strict';

const { LegacyDeletionError } = require('./legacy-deletion.cjs');
const { SchoolFeeError } = require('./school-fees.cjs');
const { IdentityError } = require('./service.cjs');

// Firebase Hosting forwards only this cookie to a backend rewrite.
const cookieName = '__session';
const sessionCookie = value => cookieName + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Strict';

function createIdentityHandler({ service, auth, ownerUid, projectId, origin, resetPage, clientKey, externalSession = false }) {
  const site = new URL(origin);
  const resetUrl = new URL(resetPage, site);
  if (site.protocol !== 'https:' || site.origin !== origin || resetUrl.origin !== origin || !ownerUid || !projectId) {
    throw new Error('Invalid identity service configuration');
  }

  async function verifyOwner(req) {
    const match = /^Bearer ([A-Za-z0-9_.-]{1,8192})$/.exec(req.get('Authorization') || '');
    if (!match) throw new IdentityError(401, 'Owner sign-in required');
    let owner;
    try {
      owner = await auth.verifyIdToken(match[1], true);
    } catch {
      throw new IdentityError(401, 'Owner sign-in required');
    }
    const now = Math.floor(Date.now() / 1000);
    if (owner.uid !== ownerUid || owner.aud !== projectId || owner.iss !== 'https://securetoken.google.com/' + projectId ||
        !Number.isInteger(owner.auth_time) || owner.auth_time > now || now - owner.auth_time > 300) {
      throw new IdentityError(403, 'Recent owner sign-in required');
    }
  }

  return async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    try {
      if (req.get('Origin') !== origin) throw new IdentityError(403, 'Invalid request origin');
      if (externalSession) {
        res.set('Vary', 'Origin');
        res.set('Access-Control-Allow-Origin', origin);
        if (req.method === 'OPTIONS') {
          const requested = (req.get('Access-Control-Request-Headers') || '').toLowerCase().split(',').map(v => v.trim()).filter(Boolean);
          if (req.get('Access-Control-Request-Method') !== 'POST' ||
              requested.some(v => !['content-type', 'authorization', 'x-toss-session'].includes(v))) {
            throw new IdentityError(403, 'Invalid preflight');
          }
          res.set('Access-Control-Allow-Methods', 'POST');
          res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-TOSS-Session');
          return res.status(204).end();
        }
        if (req.get('Cookie')) throw new IdentityError(400, 'Cookies not accepted by external identity runtime');
      }
      if (req.method !== 'POST') throw new IdentityError(405, 'POST required');
      if (!req.is('application/json') || !req.body || typeof req.body !== 'object' || Array.isArray(req.body) ||
          Buffer.byteLength(JSON.stringify(req.body)) > 8192) {
        throw new IdentityError(400, 'Invalid request body');
      }
      const body = req.body;
      const headerSession = req.get('X-TOSS-Session');
      if (externalSession && headerSession && !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.[A-Za-z0-9_-]{43}$/.test(headerSession)) {
        throw new IdentityError(401, 'Invalid session');
      }
      if (externalSession && req.path.startsWith('/owner/') && headerSession) {
        throw new IdentityError(400, 'Owner and member sessions must be separate');
      }
      const session = externalSession ? headerSession : (req.get('Cookie') || '').split(';').map(cookie => cookie.trim())
        .find(cookie => cookie.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
      let result;
      switch (req.path) {
        case '/visitor/register': {
          const key = clientKey(req);
          if (!key) throw new IdentityError(503, 'Registration unavailable');
          result = await service.registerVisitor(body, key);
          break;
        }
        case '/login': {
          const key = clientKey(req);
          if (!key) throw new IdentityError(503, 'Login unavailable');
          const login = await service.login(body, key);
          if (!externalSession) res.set('Set-Cookie', sessionCookie(login.token));
          result = externalSession ? { user: login.user, session: login.token } : { user: login.user };
          break;
        }
        case '/reset':
          await service.resetPassword(body);
          if (!externalSession) res.set('Set-Cookie', sessionCookie('') + '; Max-Age=0');
          result = { ok: true };
          break;
        case '/profile':
          result = await service.profile(session);
          break;
        case '/family/dashboard':
          result = await service.readFamilyDashboard(session);
          break;
        case '/school/fees/read':
          result = await service.schoolFees(session, body);
          break;
        case '/school/fees/save':
          result = await service.schoolFees(session, body, true);
          break;
        case '/school/attendance/read':
          result = await service.schoolAttendance(session, body);
          break;
        case '/school/attendance/save':
          result = await service.schoolAttendance(session, body, true);
          break;
        case '/school/record':
          result = await service.readSchoolRecord(session, body.id);
          break;
        case '/logout':
          await service.logout(session);
          if (!externalSession) res.set('Set-Cookie', sessionCookie('') + '; Max-Age=0');
          result = { ok: true };
          break;
        case '/owner/family-dashboard/preview':
          await verifyOwner(req);
          result = await service.previewFamilyDashboard(body.internalId);
          break;
        case '/owner/family-dashboard/approve':
          await verifyOwner(req);
          result = await service.approveFamilyDashboard(body);
          break;
        case '/owner/migration/employee/preview':
          await verifyOwner(req);
          result = await service.previewLegacyEmployee(body.roleId);
          break;
        case '/owner/migration/employee/import':
          await verifyOwner(req);
          result = await service.importLegacyEmployee(body);
          break;
        case '/owner/migration/family/preview':
          await verifyOwner(req);
          result = await service.previewLegacyFamily(body.id);
          break;
        case '/owner/migration/family/import':
          await verifyOwner(req);
          result = await service.importLegacyFamily(body);
          break;
        case '/owner/access-options':
          await verifyOwner(req);
          result = await service.accessOptions();
          break;
        case '/owner/list':
          await verifyOwner(req);
          result = await service.list();
          break;
        case '/owner/create':
          await verifyOwner(req);
          result = await service.create(body);
          break;
        case '/owner/access':
          await verifyOwner(req);
          result = await service.setEmployeeAccess(body);
          break;
        case '/owner/delete':
          await verifyOwner(req);
          result = await service.remove(body.internalId);
          break;
        case '/owner/reset': {
          await verifyOwner(req);
          const { internalId, token } = await service.issueReset(body.internalId);
          const link = new URL(resetUrl);
          link.hash = new URLSearchParams({ internalId, token });
          result = { link: link.href };
          break;
        }
        default:
          throw new IdentityError(404, 'Unknown identity action');
      }
      return res.status(200).json(result);
    } catch (error) {
      if (error.code === 'SCHOOL_DELETE_CONFLICT') return res.status(409).json({ error: error.message });
      if (error.code === 'IDENTITY_BUSY') return res.status(503).json({ error: 'Try again shortly' });
      if ((error instanceof IdentityError || error instanceof SchoolFeeError || error instanceof LegacyDeletionError)) return res.status(error.status).json({ error: error.message });
      return res.status(500).json({ error: 'Identity service unavailable' });
    }
  };
}

module.exports = { createIdentityHandler };


