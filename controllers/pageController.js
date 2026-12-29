import Post, { PUBLIC } from "../models/postModel.js";

const clientUrl = () => (process.env.CLIENT_URL || "https://mkbsblog.vercel.app").replace(/\/$/, "");

const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
  );

const postUrl = (slug) => `${clientUrl()}/post/${encodeURIComponent(slug)}`;

const metaTags = ({ title, excerpt, coverImage, slug, publishedAt }) =>
  [
    ["name", "description", excerpt],
    ["property", "og:type", "article"],
    ["property", "og:site_name", "mkbs.media"],
    ["property", "og:title", title],
    ["property", "og:description", excerpt],
    ["property", "og:url", postUrl(slug)],
    ["property", "og:image", coverImage],
    ["property", "article:published_time", publishedAt?.toISOString()],
    ["name", "twitter:card", coverImage ? "summary_large_image" : "summary"],
  ]
    .filter(([, , content]) => content)
    .map(([key, name, content]) => `<meta ${key}="${name}" content="${escape(content)}" />`)
    .concat(`<link rel="canonical" href="${escape(postUrl(slug))}" />`)
    .join("\n    ");

/**
 * The client's own page with the post's title and picture in its head. Facebook
 * and search engines read those without running the app. The client's address
 * /post/... is forwarded here by its vercel.json.
 */
export const getPostPage = async (req, res) => {
  const [page, post] = await Promise.all([
    fetch(`${clientUrl()}/index.html`, { signal: AbortSignal.timeout(5000) }),
    Post.findOne({ slug: req.params.slug, ...PUBLIC }).select(
      "title excerpt coverImage slug publishedAt"
    ),
  ]);
  if (!page.ok) throw new Error(`The client answered ${page.status}`);
  let html = await page.text();
  if (post) {
    // Functions, because "$" has a meaning in replacement text
    html = html
      .replace(/<title>.*?<\/title>/s, () => `<title>${escape(post.title)} - mkbs.media</title>`)
      .replace("</head>", () => `  ${metaTags(post)}\n  </head>`);
  }
  // An old copy would point to script files that a new release removed
  res.set("Cache-Control", "no-cache");
  // The app shows its own "not found" screen
  res.status(post ? 200 : 404).type("html").send(html);
};

export const getSitemap = async (req, res) => {
  const posts = await Post.find(PUBLIC).sort({ publishedAt: -1 }).limit(50000).select("slug updatedAt");
  const urls = [
    `<url><loc>${escape(clientUrl())}/</loc></url>`,
    `<url><loc>${escape(clientUrl())}/about</loc></url>`,
    ...posts.map(
      ({ slug, updatedAt }) =>
        `<url><loc>${escape(postUrl(slug))}</loc>` +
        `${updatedAt ? `<lastmod>${updatedAt.toISOString()}</lastmod>` : ""}</url>`
    ),
  ];
  res.set("Cache-Control", "public, max-age=3600");
  res
    .type("application/xml")
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`
    );
};
