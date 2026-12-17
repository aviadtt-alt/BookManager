// Public borrow-request intake: stores the request in the borrow_requests
// table (service-role key) so the owner sees a pending-requests list.
// The Netlify form email still happens client-side as before.
export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return Response.json({ error: 'Not configured.' }, { status: 500 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: 'Bad request.' }, { status: 400 }); }
  if (body['bot-field']) return Response.json({ ok: true }); // honeypot

  const name = String(body.requester_name || '').trim().slice(0, 120);
  const contact = String(body.contact || '').trim().slice(0, 120);
  const title = String(body.book_title || '').trim().slice(0, 300);
  const message = String(body.message || '').trim().slice(0, 1000);
  const bookId = Number.isFinite(Number(body.book_id)) ? Number(body.book_id) : null;
  if (!name || !contact || !title) {
    return Response.json({ error: 'Missing fields.' }, { status: 400 });
  }

  const res = await fetch(`${url}/rest/v1/borrow_requests`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      book_id: bookId, book_title: title,
      requester_name: name, contact, message,
    }),
  });
  if (!res.ok) return Response.json({ error: `Store failed (${res.status}).` }, { status: 502 });
  return Response.json({ ok: true });
};
