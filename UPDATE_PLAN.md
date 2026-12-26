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

1. Deploy the API first, then the client. The old client works with the new API,
   but the new client needs the new API.
2. The demo posts no longer ship with the client. To keep the live site from
   looking empty, run `pnpm seed:posts` with the production `MONGO_URI`. It only
   adds missing posts and never deletes.

## Done after the first round

- Category and tag filters are in the UI and the URL. They combine with each other
  and with search, and survive a reload.
- Authors can set tags in the dashboard.

## Known gaps, in priority order

1. **JWT is in `localStorage` for 30 days.** Reuse the cookie and rotation design
   from the RBAC project.
2. **The dashboard loads all of the author's posts at once.**
3. **Share buttons do nothing.** Implement or remove them.
4. **Three existing lint errors** (state set inside effects) in `AuthContext`,
   `DashboardPage` and `ProfilePage`.

## Milestones

| Milestone | Done when |
|---|---|
| 1. Sessions | Refresh cookie with rotation; no token in `localStorage` |
| 2. Editor | Markdown with preview, drafts and autosave |
| 3. SEO | Server-rendered posts with Open Graph tags and a sitemap |
| 4. CI | Tests, lint and build run on every pull request |

This is the most common kind of portfolio project. Finish milestone 1, then put
time into the new projects instead.
