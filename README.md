# Blog API

Express + MongoDB backend for the [blog](https://github.com/4mkbs/blog).

**[Step-by-step guide](docs/GUIDE.md):** run, use, test and publish both parts.

## Overview

This API provides:

- Accounts: sign-in with rotating refresh tokens, email verification, password reset, roles
- Posts with drafts, series, picture upload, search, category and tag filters
- Comments with replies, likes, bookmarks, follows, a personal feed and notifications
- Moderation: reports, hidden posts, suspended accounts, a category list
- Author statistics, RSS, sitemap and link previews

## Tech Stack

- Node.js
- Express 5
- MongoDB + Mongoose
- JWT
- bcrypt

## Prerequisites

- Node.js 22+
- MongoDB instance (local or Atlas)

## Setup

1. Install dependencies:

```bash
pnpm install
```

2. Create .env file:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
CLIENT_URL=http://localhost:5173
NODE_ENV=development
# Optional, see .env.example: CLOUDINARY_URL, SMTP_URL, MAIL_FROM
```

3. Run API server:

```bash
pnpm dev
```

API runs on http://localhost:5000

## Available Scripts

- pnpm start: Start server with node
- pnpm dev: Start server with nodemon
- pnpm test: API tests. Uses databases named `blogapi_test_...` on MONGODB_TEST_URI (default: local MongoDB)
- pnpm seed:posts: Add the demo posts; never deletes anything
- pnpm dev:local: Start the API with its own local database and the demo posts; ignores .env
- pnpm make:admin <email>: Make a registered person an admin
- pnpm migrate:posts: Show what the repair of April 2026 posts would change; add --apply to do it

## Endpoints

"User" needs `Authorization: Bearer <token>`. Lists take `page` and `limit`.

| Endpoint | Who | What |
|---|---|---|
| POST /api/users/register, /login | anyone | Start a session |
| POST /api/users/refresh, /logout | cookie | New access token, end the session |
| GET, PUT /api/users/profile | user | Own account |
| PUT /api/users/password | user | Change it; signs out other devices |
| DELETE /api/users/me | user | Delete the account and everything it made |
| POST /api/users/password/forgot, /password/reset | anyone | Reset by email |
| POST /api/users/verify, /verify/resend | anyone, user | Confirm the address |
| GET /api/users/:id/public | anyone | Author page, never the email |
| GET /api/posts | anyone | `category`, `tag`, `search`, `author`. With `page`: `{ posts, pagination }` |
| GET /api/posts/categories, /categories/list | anyone | In use with counts; the list to choose from |
| GET /api/posts/slug/:slug, /:id, /:id/related, /:id/series | anyone | Published posts |
| POST /api/posts, PUT or DELETE /api/posts/:id | user | Own posts; `status` is `draft` or `published` |
| GET /api/posts/mine, /mine/:id, /feed, /bookmarks, /stats | user | Own lists |
| POST /api/posts/:id/view | anyone | Count a visit |
| GET, POST /api/posts/:id/comments | anyone, user | `{ text, parent }` |
| PUT, DELETE /api/comments/:id | user | Own comments |
| GET /api/posts/:id/reactions, PUT or DELETE .../:type | anyone, user | `like` or `bookmark` |
| GET /api/follows, PUT or DELETE /api/follows/:type/:target | user | `author` or `tag` |
| GET /api/notifications, /unread, POST /read | user | |
| POST /api/media | user with a confirmed email | Raw JPG, PNG or WebP, at most 4 MB |
| POST /api/reports | user | Report a post or comment |
| /api/admin/reports, /posts, /comments, /categories | editor | Moderation |
| /api/admin/users | admin | Roles and suspension |
| POST /api/messages | anyone | Contact form, 5 an hour |
| GET, PATCH, DELETE /api/messages | admin | |
| GET /pages/post/:slug, /sitemap.xml, /rss.xml | anyone | For previews and search engines |

## Search Behavior

When `search` query param is passed:

1. API attempts MongoDB text search first (`$text`)
2. If text search finds nothing or cannot be applied, it falls back to regex search across title, excerpt, content, category, and tags

A text index is defined in the post model to support efficient full-text search.

## Authorization Notes

- Signing in returns a 15-minute access token and sets a 30-day refresh token in an httpOnly cookie
- Each refresh token works once. Using an old one again ends that session
- Cookie routes accept only the client's `Origin` (`CLIENT_URL`, default `https://mkbsblog.vercel.app`)
- Protected routes require `Authorization: Bearer <token>`
- Drafts and hidden posts are only visible to their author. Every public query uses `PUBLIC` from the post model
- Email links are stored as hashes, work once and expire after an hour
- Missing or invalid token returns unauthorized response

## Example Requests

Get posts:

```bash
curl -s "http://localhost:5000/api/posts"
```

Search posts:

```bash
curl -s "http://localhost:5000/api/posts?search=linux"
```

Get post by slug:

```bash
curl -s "http://localhost:5000/api/posts/slug/linux"
```
