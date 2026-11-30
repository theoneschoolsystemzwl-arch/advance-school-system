const {scryptSync,timingSafeEqual}=require('node:crypto');
const attempts=new Map();
module.exports=function(req,res){
res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');
if(req.method!=='POST')return res.status(405).json({error:'POST required'});
const origin=req.headers.origin,host=req.headers.host;if(origin&&origin!=='https://'+host)return res.status(403).json({error:'Forbidden'});
const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim(),now=Date.now();for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);let a=attempts.get(ip);if(a&&a.n>=8)return res.status(429).json({error:'Too many attempts. Try again in 10 minutes.'});
const verifier=process.env.ADVANCE_OWNER_VERIFIER||'',key=process.env.ADVANCE_OWNER_VAULT_KEY||'';if(!/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(verifier)||!/^[a-f0-9]{64}$/.test(key))return res.status(503).json({error:'Owner login is not configured'});
let body=req.body;if(typeof body==='string'){try{body=JSON.parse(body)}catch{return res.status(400).json({error:'Invalid request'})}}let user=String(body?.id||'').toLowerCase(),pw=String(body?.password||'');if(pw.length>128||user.length>64)return res.status(400).json({error:'Invalid login'});
const [salt,digest]=verifier.split(':');const match=timingSafeEqual(scryptSync(pw,Buffer.from(salt,'hex'),32),Buffer.from(digest,'hex'));
if(!['admin','anjum'].includes(user)||!match){if(!a)a={n:0,until:now+600000};a.n++;attempts.set(ip,a);return res.status(401).json({error:'Incorrect owner login'})}
attempts.delete(ip);return res.status(200).json({key});
};