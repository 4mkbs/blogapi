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

The local data stays in `blogapi/.local-db`, and pictures in `blogapi/.local-uploads`.
To start again from nothing, stop the API, delete both folders and run `pnpm dev:local` again.

> `pnpm dev` in `blogapi` uses the database in `.env`. If that is the live database,
> everything you do changes the live blog. Use `pnpm dev:local` for trying things.

## 3. Use it

**As a reader**
1. The home page shows 12 posts with a big one in the middle. More load by themselves as you scroll.
2. Click a category at the top to filter. Click a tag inside a post to filter by tag.
3. Type in the search bar and press Enter. Search looks at the title, text, category and tags.
4. Open a post. Related posts are below it, and the share buttons work on the live site.
5. **Contact** in the footer sends a message to the blog's admin.
6. With an account you can like, save, comment, reply, report, and follow authors and
   tags. **আপনার ফিড** on the home page shows what you follow, and the bell shows
   answers and new followers.
7. The site starts light or dark like your device. The moon or sun button at the top
   changes it, and your choice is remembered. `/rss.xml` is the feed for RSS readers.
8. **EN** or **বাং** at the top changes the language of the site. It starts in Bangla. Posts
   stay in the language they were written in, and so do emails.

**As a writer**
1. Menu > রেজিস্টার. The password needs at least 8 characters.
2. Confirm your email address with the link you get. **On your own computer no email is
   sent: the link is printed in terminal 1.** Until then you can write drafts, but not
   publish or comment.
3. Menu > ✍️ নতুন লেখা. The draft saves itself while you write.
4. The buttons above the text add headings, bold, lists, quotes, code, links and
   pictures. Pictures can also be pasted or dropped. They are made smaller first.
5. Below the text: cover picture, category, tags, series and summary. Posts of yours
   with the same series name link to each other.
6. প্রকাশ করুন makes it public. Later changes to a public post stay on your computer
   until you press আপডেট করুন. ড্রাফটে ফেরান takes it offline again.
7. Menu > আমার লেখা lists your posts and drafts, and পরিসংখ্যান shows views, likes and
   comments.
8. Menu > প্রোফাইল: name, picture, bio, password, and deleting the account.

**As the admin**
1. Register on the site first, then make that account an admin:

   ```bash
   cd blogapi
   MONGO_URI=mongodb://127.0.0.1:27018/blog_local pnpm make:admin you@example.com
   ```

   Without `MONGO_URI=...` it uses the database in `.env`.
2. Reload the site. Menu > 🛡️ পরিচালনা has everything:

| Part | What you can do | Who |
|---|---|---|
| রিপোর্ট | Hide the post, delete the comment, or close the report | editor, admin |
| লেখা | Hide a post or show it again. Drafts of others are never visible | editor, admin |
| ক্যাটেগরি | The list authors choose from. While it is empty, any name is allowed | editor, admin |
| সদস্য | Give roles, suspend an account | admin |
| যোগাযোগের বার্তা | Read contact messages. No email is sent, so look from time to time | admin |

Suspending an account signs the person out at once. Their posts stay public until
you hide them.

## 4. Test it

**Automatic tests.** They need a running MongoDB. While `pnpm dev:local` is running:

```bash
cd blogapi
MONGODB_TEST_URI=mongodb://127.0.0.1:27018 pnpm test
```

They only use databases whose names start with `blogapi_test_` and delete them afterwards.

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
| Register, then reload the page | Still signed in, and asked to confirm the email |
| Publish before confirming the email | Refused, and the draft is kept |
| Write, wait two seconds, reload | The text is still there |
| Add a picture from the computer | It appears in the text |
| Look for a draft on the home page, signed out | It is not there |
| Publish, edit, delete | Each works |
| Comment as a second person | The writer's bell shows 1 |
| Report a post, open পরিচালনা as admin, hide it | Its address says it was not found |
| পাসওয়ার্ড ভুলে গেছেন? on the sign-in page | A link in terminal 1, which works once |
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
   and `CLIENT_URL` (the address of the site, `https://mkbsblog.vercel.app`). Also:

   | Setting | What for | Without it |
   |---|---|---|
   | `CLOUDINARY_URL` | Picture upload. On the dashboard of a free cloudinary.com account | Only picture addresses work |
   | `SMTP_URL`, `MAIL_FROM` | Password reset and confirming addresses. From any email service that offers SMTP | Nobody has to confirm an address, and nobody can reset a password |

   Do not set `UPLOAD_DIR` or `MAIL_CONSOLE` on Vercel. They are for your own computer.
2. **Repair the old posts**, needed once. It also gives them a publication date. The first command only shows what would change:

   ```bash
   cd blogapi                 # .env must point to the live database
   pnpm migrate:posts
   pnpm migrate:posts --apply # saves a backup file first
   ```
3. Push the **API** to `main` and wait until Vercel is done.
4. Push the **client** to `main` right after. Everyone has to sign in once more.
5. `pnpm make:admin <email>` for your own account on the live database.
6. In পরিচালনা > ক্যাটেগরি, add the categories that authors may choose from.
7. Check the live site: open a post, sign in, write a draft with a picture, comment,
   reset a password, send a contact message, and open `/sitemap.xml` and `/rss.xml`.

If something is wrong, choose an earlier deployment in Vercel and click **Promote**.
The repaired posts also work with the previous version, but **it knows no drafts: it
would show everyone's drafts and hidden posts to the public**. After people have started
using drafts, fix the problem forward instead of going back.

## 7. Keep it safe

What the code does by itself:

| Danger | Protection |
|---|---|
| Script or a false page inside a post | Only a list of tags and attributes is kept (`client/src/utils/sanitize.js`), and `client/vercel.json` tells browsers to run only the site's own scripts |
| Guessing passwords | 20 tries in 15 minutes per address, 50 an hour per account |
| Spam | 50 new posts a day per account, 10 new accounts an hour per address, 5 emails an hour per inbox |
| A flood of requests | 300 a minute per address. Each running copy of the API counts on its own |

After a change to the script in `client/index.html`, `pnpm lint` tells which hash to put in `client/vercel.json`.

What only the owner can do:

1. **Vercel > project > Firewall**, for both projects: the code cannot stop a flood from
   very many addresses. Vercel blocks large ones by itself. During an attack, turn on **Attack Mode**.
2. **MongoDB Atlas > Database Access:** the user in `MONGO_URI` needs only
   `readWrite` on the blog's database, not `atlasAdmin`.
3. **`JWT_SECRET`:** at least 32 random bytes, from `openssl rand -hex 32`. Everyone signs in again after a change.
4. **GitHub > Settings > Advanced Security**, for both repositories: Dependabot alerts, secret scanning and push protection.
5. Two-step sign-in on GitHub, Vercel, MongoDB Atlas, Cloudinary, Brevo and the email account behind them.

## 8. When something goes wrong

| Problem | What to do |
|---|---|
| `The database did not start` | Read `blogapi/.local-db/mongod.log` |
| Where is the confirmation email? | On your own computer it is printed in terminal 1 |
| "ছবি আপলোড এখনো চালু হয়নি" | `CLOUDINARY_URL` is missing, or you started `pnpm dev` instead of `pnpm dev:local` |
| `Port 5000 is in use` | Stop the other copy, or the program that uses the port |
| "Failed to load posts" | The API is not running. Check terminal 1 |
| "Origin not allowed" when signing in | `CLIENT_URL` on the API is not the address in the browser |
| "Too many attempts" | More than 20 sign-ins in 15 minutes, or 50 wrong passwords for one account in an hour. Wait, or reset the password |
| Search shows no suggestions | Suggestions use the 50 newest posts. Press Enter to search all |
