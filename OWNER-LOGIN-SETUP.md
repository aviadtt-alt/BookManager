# Owner login — server-side setup

The owner password no longer lives in `index.html`. Login is checked by
`netlify/functions/owner-auth.mjs`, and all writes to the `books` table go
through `netlify/functions/books-write.mjs` with a signed owner token and the
Supabase service-role key. The public anon key is read-only.

## Before merging/deploying

In Netlify (Site settings → Environment variables) add:

- `OWNER_PASSWORD` — a **new** password (the old one was readable in the
  public page source, so treat it as compromised and do not reuse it)
- `OWNER_SESSION_SECRET` — any long random string
- `SUPABASE_URL` — same URL as in `index.html`
- `SUPABASE_SERVICE_ROLE_KEY` — from Supabase (Project settings → API);
  keep this secret, never put it in the repo

Deploy, then verify: owner login works, adding/editing/lending/removing a
book works, and a wrong password is rejected.

## After verifying

In Supabase SQL editor, remove public write access:

```sql
drop policy "anon write" on books;
```

Keep the `public read` policy so the collection, wishlist and CSV export
stay public. Until this step, anyone with the anon key can still write
directly to the table, bypassing the site.
