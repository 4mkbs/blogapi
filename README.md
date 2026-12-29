# Blog API

Express + MongoDB backend for the [blog](https://github.com/4mkbs/blog).

**[Step-by-step guide](docs/GUIDE.md):** run, use, test and publish both parts.

## Overview

This API provides:

- User registration and login with JWT auth
- Protected profile read/update routes
- CRUD operations for posts
- Post slug support for SEO-friendly URLs
- Related posts endpoint
- Search with text index and regex fallback
- Authorization checks for update/delete ownership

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
```

3. Run API server:

```bash
pnpm dev
```

API runs on http://localhost:5000

## Available Scripts

- pnpm start: Start server with node
- pnpm dev: Start server with nodemon
- pnpm test: API tests. Uses database `blogapi_test` on MONGODB_TEST_URI (default: local MongoDB)
- pnpm seed:posts: Add the demo posts; never deletes anything
- pnpm dev:local: Start the API with its own local database and the demo posts; ignores .env
- pnpm make:admin <email>: Let a registered person read the contact messages
- pnpm migrate:posts: Show what the repair of April 2026 posts would change; add --apply to do it

## Base Routes

- GET /: API health message
- /api/users: User/auth routes
- /api/posts: Post routes
- /api/messages: Contact form messages
- GET /pages/post/:slug: The client's page with the post's preview tags
- GET /sitemap.xml

## User Endpoints

- POST /api/users/register
- POST /api/users/login
- POST /api/users/refresh: new access token; uses the cookie
- POST /api/users/logout: end this session; uses the cookie
- GET /api/users/profile (protected)
- PUT /api/users/profile (protected)

## Post Endpoints

- GET /api/posts
  - Query params:
    - category
    - tag
    - search
    - author
    - page, limit: return `{ posts, pagination }` instead of a plain array
- GET /api/posts/categories: categories in use, with post counts
- GET /api/posts/slug/:slug
- GET /api/posts/:id
- GET /api/posts/:id/related
- POST /api/posts (protected)
- PUT /api/posts/:id (protected)
- DELETE /api/posts/:id (protected)

## Message Endpoints

- POST /api/messages: anyone, at most 5 an hour per address
- GET /api/messages (admin)
- PATCH /api/messages/:id (admin): `{ "read": true }`
- DELETE /api/messages/:id (admin)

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
- Update/delete post routes verify authenticated user and post ownership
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
