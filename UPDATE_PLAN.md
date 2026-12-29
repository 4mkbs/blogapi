# Blogging platform: update plan

Covers this repo (`blogapi`) and the client (`blog`).

## Resume claims compared with the code

| Claim | Before | On `dev` |
|---|---|---|
| Structured validation middleware | None | `middleware/validate.js` on every route that takes input |
| Search, category and tag filtering | In the API, but the client filtered demo posts in the browser | Search and filters run in the API over all posts, with controls in the UI |
| RESTful CRUD, JWT, bcrypt | Present | Tokens of deleted users are now rejected |

Also fixed:
- Bangla titles produced an empty slug, so the second Bangla post failed.
- The client mixed 18 demo posts into real ones and hid API errors.
- Public post responses included each author's email address.
- Login and registration had no rate limit.

## Repair the live data first

Checked on 29 December 2026: opening any post on the live site shows an empty page.
The reverted April version stored posts in a shape that neither the live code nor
this branch can read. It may also have left a rule in the database that lets only
one person without a username register.

`pnpm migrate:posts` shows what it would change. `pnpm migrate:posts --apply` saves
a backup file, then turns the content into HTML and the category and tag ids into
names. Run both with the production `MONGO_URI`. The repaired posts also work with
the version that is live now, so this can be done before deploying.

## Before deploying

The full order of steps is in [docs/GUIDE.md](docs/GUIDE.md).

1. Deploy the API first and the client right after. With the new API, the old
   client signs people out after 15 minutes. Everyone has to sign in once.
2. If the client's address is not `https://mkbsblog.vercel.app`, set `CLIENT_URL`
   on the API. Otherwise signing in is refused. `VITE_API_URL` is no longer used.
3. The demo posts no longer ship with the client. To keep the live site from
   looking empty, run `pnpm seed:posts` with the production `MONGO_URI`. It only
   adds missing posts and never deletes.

## Done after the first round

- Category and tag filters are in the UI and the URL. They combine with each other
  and with search, and survive a reload.
- Authors can set tags in the dashboard.
- Sessions use a rotating refresh token in an httpOnly cookie and a 15-minute
  access token in memory. Nothing secret is in `localStorage`.
- The dashboard loads posts page by page, and the share buttons work.
- Tests, lint and build run on every pull request, with no lint errors.

- The Tailwind theme was never loaded, so articles had no heading or code styles and
  some buttons were white on white. A missing cover image now shows a default one.
- Shared links have a title and picture, and there is a sitemap.
- The contact form saves messages, and admins can read them. The newsletter form and
  the links that led nowhere are gone.
- Rate limits are counted in MongoDB, so all server instances share them.
- Unknown addresses show a "not found" page. Titles with `&` display correctly.

## Done in the community round

Drafts with autosave, a text editor, picture upload, comments, likes, bookmarks, follows,
notifications, email verification, password reset, account deletion, roles, reports, an
admin panel, series, statistics, RSS and dark colours.

## Known gaps

1. **Pictures are never deleted from storage**, also not with the post or account.
2. **Admins get no email** about reports or contact messages.
3. **Article text is still rendered in the browser.** Only the title, summary and
   picture are in the page that crawlers read.
4. **Views can be inflated** by someone who tries. They are a hint, not an audited number.
5. **Parts of the site are still in English**, such as About, Help and Privacy.
6. **No AI features.** They need a paid API key.
