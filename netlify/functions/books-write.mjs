// Authenticated writes to the books table. Requires a valid owner token
// (see owner-auth.mjs) and writes to Supabase with the service-role key,
// so the public anon key can be made read-only in Row Level Security.
import { createHmac, timingSafeEqual } from 'node:crypto';

function verifyToken(token, secret) {
  if (!token || !secret) return false;
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return false;
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.role === 'owner' && data.exp > Math.floor(Date.now() / 1000);
  } catch { return false; }
}

const FIELDS = ['id','title','writer','status','notes','cover','lent','lent_to','lent_date','wishlist','recommended_by','finished_date'];

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const auth = req.headers.get('authorization') || '';
  if (!verifyToken(auth.replace(/^Bearer\s+/i, ''), process.env.OWNER_SESSION_SECRET)) {
    return Response.json({ error: 'Not signed in as owner.' }, { status: 401 });
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return Response.json({ error: 'Server writes are not configured.' }, { status: 500 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: 'Bad request.' }, { status: 400 }); }

  // Works with both legacy service_role JWTs and new sb_secret_ keys:
  // the key goes in the apikey header only.
  const headers = {
    apikey: key,
    'Content-Type': 'application/json',
  };
  let res;
  if (body.action === 'upsert' && body.book && body.book.id != null) {
    const row = {};
    for (const f of FIELDS) if (f in body.book) row[f] = body.book[f];
    res = await fetch(`${url}/rest/v1/books`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify(row),
    });
  } else if (body.action === 'list-requests') {
    res = await fetch(`${url}/rest/v1/borrow_requests?select=*&order=created_at.asc`, { headers });
    if (!res.ok) return Response.json({ error: `Load failed (${res.status}).` }, { status: 502 });
    return Response.json({ ok: true, requests: await res.json() });
  } else if (body.action === 'delete-request' && body.id != null) {
    res = await fetch(`${url}/rest/v1/borrow_requests?id=eq.${encodeURIComponent(body.id)}`, {
      method: 'DELETE', headers,
    });
  } else if (body.action === 'delete' && body.id != null) {
    res = await fetch(`${url}/rest/v1/books?id=eq.${encodeURIComponent(body.id)}`, {
      method: 'DELETE', headers,
    });
  } else {
    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  }
  if (!res.ok) {
    return Response.json({ error: `Database write failed (${res.status}).` }, { status: 502 });
  }
  return Response.json({ ok: true });
};
