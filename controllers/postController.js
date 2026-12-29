import Post, { PUBLIC } from "../models/postModel.js";

const AUTHOR_FIELDS = "name avatar";
const DEFAULT_PAGE_SIZE = 12;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const errorMessage = (error) =>
  Object.values(error.errors ?? {})[0]?.message ?? "Something went wrong";

export const createPost = async (req, res) => {
  try {
    const post = await Post.create({ ...req.valid, author: req.user._id });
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
  const pattern = { $regex: escapeRegex(search), $options: "i" };
  const fields = ["title", "excerpt", "content", "category", "tags"];
  return { ...filter, $or: fields.map((field) => ({ [field]: pattern })) };
};

const toPage = async (find, filter, page, limit) => {
  const [posts, total] = await Promise.all([
    find.skip((page - 1) * limit).limit(limit),
    Post.countDocuments(filter),
  ]);
  const totalPages = Math.ceil(total / limit);
  return { posts, pagination: { page, limit, total, totalPages, hasNext: page < totalPages } };
};

// With ?page the response is { posts, pagination }. Without it, every match is
// returned as a plain array, which older clients expect.
export const getPosts = async (req, res) => {
  try {
    const { category, tag, author, search, page, limit = DEFAULT_PAGE_SIZE } = req.valid;
    let filter = { ...PUBLIC };
    if (category) filter.category = category;
    if (tag) filter.tags = tag;
    if (author) filter.author = author;
    if (search) filter = await buildSearchFilter(filter, search);

    // _id breaks ties, so posts never repeat or go missing between pages
    const find = Post.find(filter)
      .sort({ publishedAt: -1, _id: -1 })
      .populate("author", AUTHOR_FIELDS);

    if (!page) return res.json(await find);

    res.json(await toPage(find, filter, page, limit));
  } catch (error) {
    res.status(500).json({ message: errorMessage(error) });
  }
};

/** The signed-in person's own posts, with drafts, last changed first. */
export const getMyPosts = async (req, res) => {
  const { status, page = 1, limit = DEFAULT_PAGE_SIZE } = req.valid;
  const filter = { author: req.user._id, ...PUBLIC };
  if (status === "all") delete filter.status;
  else if (status === "draft") filter.status = "draft";
  const find = Post.find(filter).select("-content").sort({ updatedAt: -1, _id: -1 });
  res.json(await toPage(find, filter, page, limit));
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

export const updatePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.author.toString() !== req.user._id.toString())
      return res.status(403).json({ message: "Not authorized" });

    const fields = [
      "title",
      "content",
      "coverImage",
      "category",
      "tags",
      "excerpt",
    ];
    fields.forEach((f) => {
      if (req.valid[f] !== undefined) post[f] = req.valid[f];
    });
    // Hidden posts can be edited, but only a moderator can show them again
    if (req.valid.status && post.status !== "hidden") post.status = req.valid.status;
    const updated = await post.save();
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

    await post.deleteOne();
    res.json({ message: "Post deleted" });
  } catch (error) {
    res.status(500).json({ message: errorMessage(error) });
  }
};
