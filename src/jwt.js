'use strict';
/* Minimal HS256 JWT sign/verify with node:crypto (demo SSO issuer). */
const crypto = require('node:crypto');

const SECRET = process.env.SSO_SECRET || process.env.SESSION_SECRET ||
  'belajarku-chainlyid-demo-secret-change-in-production';

const b64url = (input) => Buffer.from(input).toString('base64url');

function signJwt(payload, { expiresInSeconds = 900 } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const body = { iat: now, exp: now + expiresInSeconds, ...payload };
  const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(body))}`;
  const signature = crypto.createHmac('sha256', SECRET).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expected = crypto.createHmac('sha256', SECRET)
    .update(`${header}.${body}`).digest('base64url');
  const a = Buffer.from(signature), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}

module.exports = { signJwt, verifyJwt };
