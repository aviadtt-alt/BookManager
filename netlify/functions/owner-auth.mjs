// Server-side owner login. The password never reaches the browser:
// it is compared here against the OWNER_PASSWORD environment variable
// (set in Netlify site settings), and a short-lived signed token is
// returned on success.
import { createHmac, timingSafeEqual } from 'node:crypto';

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export function signToken(secret, exp) {
  const payload = Buffer.from(JSON.stringify({ role: 'owner', exp })).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const expected = process.env.OWNER_PASSWORD;
  const secret = process.env.OWNER_SESSION_SECRET;
  if (!expected || !secret) {
    return Response.json({ error: 'Owner login is not configured on the server.' }, { status: 500 });
  }
  let password = '';
  try { password = (await req.json())?.password ?? ''; } catch {}
  if (!safeEqual(password, expected)) {
    return Response.json({ error: 'Incorrect password.' }, { status: 401 });
  }
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60; // 12 hours
  return Response.json({ token: signToken(secret, exp), exp });
};
