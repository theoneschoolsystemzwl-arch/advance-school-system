'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createIdentityHandler } = require('./http.cjs');
const origin = 'https://advance-school-system-zwl-2026.web.app';
const session = '12345678-1234-4123-8123-123456789abc.' + 'A'.repeat(43);

test('external transport accepts only exact school origin and keeps owner and employee sessions separate', async () => {
  let calls = 0, revoked = false;
  const app = express();
  app.use('/identity-v2-api', express.json(), createIdentityHandler({
    externalSession: true, origin, ownerUid: 'owner', projectId: 'master', resetPage: '/?identityReset=1',
    clientKey: () => 'synthetic',
    auth: { verifyIdToken: async (token, checkRevoked) => {
      assert.equal(checkRevoked, true);
      return { uid: token === 'fixture-owner' ? 'owner' : 'wrong', aud: 'master', iss: 'https://securetoken.google.com/master', auth_time: Math.floor(Date.now()/1000) };
    } },
    service: {
      login: async () => { calls++; return { token: session, user: {id:'EMP1'} }; },
      profile: async value => { calls++; if (value !== session || revoked) { const { IdentityError } = require('./service.cjs'); throw new IdentityError(401,'Invalid session'); } return {id:'EMP1'}; },
      logout: async value => { assert.equal(value,session); revoked = true; },
      list: async () => []
    }
  }));
  const server = await new Promise(resolve => { const s = app.listen(0,'127.0.0.1',()=>resolve(s)); });
  try {
    const url='http://127.0.0.1:'+server.address().port+'/identity-v2-api';
    const request=(path,headers={},method='POST')=>fetch(url+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...headers},...(method==='POST'?{body:'{}'}:{})});
    let r=await request('/login',{Origin:'https://toss-school-one.web.app'}); assert.equal(r.status,403); assert.equal(r.headers.get('access-control-allow-origin'),null); assert.equal(calls,0);
    r=await request('/login',{'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,x-toss-session'},'OPTIONS');
    assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal(r.headers.get('access-control-allow-credentials'),null);assert.equal(calls,0);
    r=await request('/login',{'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'x-unsafe'},'OPTIONS');assert.equal(r.status,403);
    r=await request('/login');assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),null);assert.deepEqual(await r.json(),{user:{id:'EMP1'},session});
    r=await request('/profile',{'X-TOSS-Session':session}); assert.equal(r.status,200);
    r=await request('/profile',{'Cookie':'__session='+session}); assert.equal(r.status,400);
    r=await request('/profile',{'X-TOSS-Session':'malformed'});assert.equal(r.status,401);
    r=await request('/owner/list',{'X-TOSS-Session':session});assert.equal(r.status,400);
    r=await request('/owner/list',{Authorization:'Bearer fixture-owner'});assert.equal(r.status,200);
    r=await request('/owner/list',{Authorization:'Bearer fixture-other'});assert.equal(r.status,403);
    r=await request('/logout',{'X-TOSS-Session':session});assert.equal(r.status,200);
    r=await request('/profile',{'X-TOSS-Session':session});assert.equal(r.status,401);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
