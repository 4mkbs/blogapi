import { randomBytes } from "node:crypto";
import Follow from "../models/followModel.js";
import Post, { PUBLIC } from "../models/postModel.js";
import { AUTHOR_FIELDS } from "../models/userModel.js";
import { pageOf } from "../services/pages.js";
import { removePosts } from "../services/remove.js";
import { matching } from "../services/text.js";
import { isAllowedCategory } from "../services/categories.js";

const errorMessage = (error) =>
  Object.values(error.errors ?? {})[0]?.message ?? "Something went wrong";

/** Two posts with the same title can be saved at the same moment and want the same slug. */
const savePost = (post) =>
  post.save().catch((error) => {
    if (error.code !== 11000) throw error;
    post.slug += `-${randomBytes(3).toString("hex")}`;
    return post.save();
  });

const UNVERIFIED = { message: "Verify your email address before publishing" };
const BAD_CATEGORY = { message: "Choose a category from the list" };

export const createPost = async (req, res) => {
  if (req.valid.status !== "draft" && !req.user.emailVerified) return res.status(403).json(UNVERIFIED);
  if (!(await isAllowedCategory(req.valid.category))) return res.status(400).json(BAD_CATEGORY);
  try {
    const post = await savePost(new Post({ ...req.valid, author: req.user._id }));
    res.status(201).json(post);
  } catch (error) {
    if (error.name !== "ValidationError") throw error;
    res.status(400).json({ message: errorMessage(error) });
  }
};

// Whole-word text search first. If it finds nothing, match parts of words.
const buildSearchFilter = async (filter, search) => {
  const textFilter = { ...filter, $text: { $search: search } };
  try {
    if (await Post.exists(textFilter)) return textFilter;
  } catch {
    // The text index is missing or still building
  }
  const pattern = matching(search);
  const fields = ["title", "excerpt", "content", "category", "tags"];
  return { ...filter, $or: fields.map((field) => ({ [field]: pattern })) };
};

// _id breaks ties, so posts never repeat or go missing between pages
const newestFirst = (find) =>
  find.sort({ publishedAt: -1, _id: -1 }).populate("author", AUTHOR_FIELDS);

const sendPage = async (req, res, filter, build = newestFirst) => {
  const { page, limit } = req.valid;
  const { items, pagination } = await pageOf(Post, filter, { page, limit, build });
  res.json({ posts: items, pagination });
};

const WITHOUT_PAGE = 50;

// With ?page the response is { posts, pagination }. Without it, the newest matches
// are returned as a plain array, which older clients expect.
export const getPosts = async (req, res) => {
  try {
    const { category, tag, author, search, page } = req.valid;
    let filter = { ...PUBLIC };
    if (category) filter.category = category;
    if (tag) filter.tags = tag;
    if (author) filter.author = author;
    if (search) filter = await buildSearchFilter(filter, search);

    if (!page) return res.json(await newestFirst(Post.find(filter)).limit(WITHOUT_PAGE));
    await sendPage(req, res, filter);
  } catch (error) {
    res.status(500).json({ message: errorMessage(error) });
  }
};

/** The signed-in person's own posts, with drafts, last changed first. */
export const getMyPosts = async (req, res) => {
  const { status } = req.valid;
  const filter = { author: req.user._id, ...PUBLIC };
  if (status === "all") delete filter.status;
  else if (status === "draft") filter.status = "draft";
  await sendPage(req, res, filter, (find) =>
    find.select("-content").sort({ updatedAt: -1, _id: -1 })
  );
};

/** Posts by the authors and with the tags that the signed-in person follows. */
export const getFeed = async (req, res) => {
  const follows = await Follow.find({ follower: req.user._id });
  const targets = (type) => follows.filter((f) => f.type === type).map((f) => f.target);
  await sendPage(req, res, {
    ...PUBLIC,
    $or: [{ author: { $in: targets("author") } }, { tags: { $in: targets("tag") } }],
  });
};

export const getMyPost = async (req, res) => {
  const post = await Post.findOne({ _id: req.params.id, author: req.user._id });
  if (!post) return res.status(404).json({ message: "Post not found" });
  res.json(post);
};

// Categories in use, most posts first
export const getCategories = async (req, res) => {
  const categories = await Post.aggregate([
    { $match: { ...PUBLIC, category: { $nin: [null, ""] } } },
    { $group: { _id: "$category", count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $project: { _id: 0, name: "$_id", count: 1 } },
  ]);
  res.json(categories);
};

export const getPost = async (req, res) => {
  const post = await Post.findOne({ _id: req.params.id, ...PUBLIC }).populate(
    "author",
    AUTHOR_FIELDS
  );
  if (!post) return res.status(404).json({ message: "Post not found" });
  res.json(post);
};

export const getPostBySlug = async (req, res) => {
  const post = await Post.findOne({ slug: req.params.slug, ...PUBLIC }).populate(
    "author",
    AUTHOR_FIELDS
  );
  if (!post) return res.status(404).json({ message: "Post not found" });
  res.json(post);
};

export const getRelatedPosts = async (req, res) => {
  const { id } = req.params;
  const current = await Post.findOne({ _id: id, ...PUBLIC });
  if (!current) return res.status(404).json({ message: "Post not found" });
  const criteria = [];
  if (current.category) criteria.push({ category: current.category });
  if (current.tags?.length) criteria.push({ tags: { $in: current.tags } });
  let query = criteria.length
    ? { ...PUBLIC, $or: criteria, _id: { $ne: current._id } }
    : { ...PUBLIC, _id: { $ne: current._id } };
  const related = await Post.find(query)
    .sort({ publishedAt: -1 })
    .populate("author", AUTHOR_FIELDS)
    .limit(8);
  res.json(related);
};

/** The posts of the same series, in reading order. Empty if the post is in none. */
export const getSeries = async (req, res) => {
  const post = await Post.findOne({ _id: req.valid.id, ...PUBLIC }).select("author series");
  if (!post) return res.status(404).json({ message: "Post not found" });
  if (!post.series) return res.json([]);
  res.json(
    await Post.find({ author: post.author, series: post.series, ...PUBLIC })
      .select("title slug")
      .sort({ publishedAt: 1, _id: 1 })
      .limit(100)
  );
};

export const updatePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.author.toString() !== req.user._id.toString())
      return res.status(403).json({ message: "Not authorized" });

    if (req.valid.status === "published" && !req.user.emailVerified) {
      return res.status(403).json(UNVERIFIED);
    }
    if (!(await isAllowedCategory(req.valid.category, post.category))) {
      return res.status(400).json(BAD_CATEGORY);
    }

    const fields = [
      "title",
      "content",
      "coverImage",
      "category",
      "tags",
      "excerpt",
      "series",
    ];
    fields.forEach((f) => {
      if (req.valid[f] !== undefined) post[f] = req.valid[f];
    });
    // Hidden posts can be edited, but only a moderator can show them again
    if (req.valid.status && post.status !== "hidden") post.status = req.valid.status;
    const updated = await savePost(post);
    res.json(updated);
  } catch (error) {
    if (error.name !== "ValidationError") throw error;
    res.status(400).json({ message: errorMessage(error) });
  }
};

export const deletePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.author.toString() !== req.user._id.toString())
      return res.status(403).json({ message: "Not authorized" });

    await removePosts([post._id]);
    res.json({ message: "Post deleted" });
  } catch (error) {
    res.status(500).json({ message: errorMessage(error) });
  }
};
