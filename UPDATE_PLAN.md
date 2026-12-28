# Blogging platform: update plan

Covers this repo (`blogapi`) and the client (`blog`).

## Resume claims compared with the code

| Claim | Before | On `fix/resume-claims` |
|---|---|---|
| Structured validation middleware | None | `middleware/validate.js` on every route that takes input |
| Search, category and tag filtering | In the API, but the client filtered demo posts in the browser | Search and filters run in the API over all posts, with controls in the UI |
| RESTful CRUD, JWT, bcrypt | Present | Tokens of deleted users are now rejected |

Also fixed:
- Bangla titles produced an empty slug, so the second Bangla post failed.
- The client mixed 18 demo posts into real ones and hid API errors.
- Public post responses included each author's email address.
- Login and registration had no rate limit.

## Before deploying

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

## Known gaps, in priority order

1. **Shared links have no preview.** The page is rendered in the browser, so
   Facebook and search engines see no title or image.
2. **Rate limits live in process memory**, so on serverless they reset and are
   not shared.

## Milestones

| Milestone | Done when |
|---|---|
| 1. Editor | Markdown with preview, drafts and autosave |
| 2. SEO | Server-rendered posts with Open Graph tags and a sitemap |

This is the most common kind of portfolio project, so put time into the new
projects before these.
