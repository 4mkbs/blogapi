# Blog guide: run it, use it, test it, publish it

The blog has two parts, each with its own repository:

| Part | Folder | Repository | Local address |
|---|---|---|---|
| API (Express, MongoDB) | `blogapi` | https://github.com/4mkbs/blogapi | http://localhost:5000 |
| Site (React) | `client` | https://github.com/4mkbs/blog | http://localhost:5173 |

## 1. What you need

- Node.js 22 or later: `node -v`
- pnpm: `pnpm -v`
- MongoDB installed on the computer: `mongod --version`

It does not have to be running. The next step starts its own copy.

## 2. Run it

Open two terminals.

**Terminal 1, the API:**

```bash
cd blogapi
pnpm install
pnpm dev:local
```

This starts a separate local database, adds 18 demo posts and starts the API. It
ignores the database in `.env`, so the live blog is safe. Wait for `MongoDB Connected`.

**Terminal 2, the site:**

```bash
cd client
pnpm install
pnpm dev
```

Open http://localhost:5173. Press `Ctrl+C` in both terminals to stop.

The local data stays in `blogapi/.local-db`. To start again from nothing, stop the
API, delete that folder and run `pnpm dev:local` again.

> `pnpm dev` in `blogapi` uses the database in `.env`. If that is the live database,
> everything you do changes the live blog. Use `pnpm dev:local` for trying things.

## 3. Use it

**As a reader**
1. The home page shows 12 posts. **Load more** shows the rest.
2. Click a category at the top to filter. Click a tag inside a post to filter by tag.
3. Type in the search bar and press Enter. Search looks at the title, text, category and tags.
4. Open a post. Related posts are below it, and the share buttons work on the live site.
5. **Contact** in the footer sends a message to the blog's admin.

**As a writer**
1. Menu (top right) > রেজিস্টার. The password needs at least 8 characters.
2. Menu > ড্যাশবোর্ড. Title and content are required. Tags are separated by commas.
   The cover image is the web address of a picture.
3. Content can be plain text or simple HTML (`<h2>`, `<p>`, `<ul>`, `<a>`, `<img>`,
   `<pre>`). Open প্রিভিউ to see how it will look.
4. প্রকাশ করুন publishes at once. There are no drafts.
5. এডিট and মুছুন change or delete a post. Only its author can do this.
6. Menu > প্রোফাইল changes your name, picture and bio.

**As the admin**
1. Register on the site first.
2. Make that account an admin. For the local database:

   ```bash
   cd blogapi
   MONGO_URI=mongodb://127.0.0.1:27018/blog_local pnpm make:admin you@example.com
   ```

   Without `MONGO_URI=...` it uses the database in `.env`.
3. Reload the site. Menu > বার্তা now shows the contact messages. No email is sent,
   so look there from time to time.

## 4. Test it

**Automatic tests.** They need a running MongoDB. While `pnpm dev:local` is running:

```bash
cd blogapi
MONGODB_TEST_URI=mongodb://127.0.0.1:27018 pnpm test
```

They only use a database called `blogapi_test` and delete it afterwards.

```bash
cd client
pnpm lint
pnpm build
```

**By hand.** Everything below should happen:

| Do this | Expected |
|---|---|
| Open any post | Title, picture and text appear |
| Search for `ক্রিকেট` | At least one post |
| Register, then reload the page | Still signed in |
| Publish a post without a title | An error, and your text is still there |
| Publish a post, edit it, delete it | A message after each step |
| Sign in as a second person | The first person's posts are not in the dashboard |
| Open `/dashboard` while signed out | The sign-in page |
| Send a contact message | "Your message was sent"; the admin sees it |
| Send six messages within an hour | The sixth is refused |
| Open `/something-wrong` | "Page not found" |
| Make the window as narrow as a phone | Nothing is cut off |

**Link previews.** Facebook and search engines read the title and picture from the
page itself. To check a production build, start the API with the preview address:

```bash
# Terminal 1, in blogapi
CLIENT_URL=http://localhost:4173 pnpm dev:local

# Terminal 2, in client
pnpm build && pnpm preview

# Terminal 3
curl -s http://localhost:4173/post/cricket-world-cup-journey | grep og:
```

## 5. Branches

`dev` is for work, `main` is what is live. Vercel publishes every push to `main`.

```bash
git switch dev          # work here
git add -A && git commit -m "fix: ..."
git push origin dev

git switch main         # when it is tested
git merge --ff-only dev
git push origin main
git switch dev
```

## 6. Publish it

The order matters.

1. **Settings on Vercel, API project:** `MONGO_URI`, `JWT_SECRET` (long and random)
   and `CLIENT_URL` (the address of the site, `https://mkbsblog.vercel.app`).
2. **Repair the old posts**, needed once. The first command only shows what would change:

   ```bash
   cd blogapi                 # .env must point to the live database
   pnpm migrate:posts
   pnpm migrate:posts --apply # saves a backup file first
   ```
3. Push the **API** to `main` and wait until Vercel is done.
4. Push the **client** to `main` right after. Everyone has to sign in once more.
5. `pnpm make:admin <email>` for your own account on the live database.
6. Check the live site: open a post, sign in, send a contact message, and open
   `/sitemap.xml`.

If something is wrong, choose an earlier deployment in Vercel and click **Promote**.
The repaired posts also work with the previous version.

## 7. When something goes wrong

| Problem | What to do |
|---|---|
| `The database did not start` | Read `blogapi/.local-db/mongod.log` |
| `Port 5000 is in use` | Stop the other copy, or the program that uses the port |
| "Failed to load posts" | The API is not running. Check terminal 1 |
| "Origin not allowed" when signing in | `CLIENT_URL` on the API is not the address in the browser |
| "Too many attempts" | More than 20 sign-ins in 15 minutes. Wait |
| Search shows no suggestions | Suggestions use the 50 newest posts. Press Enter to search all |
