import Post from "../models/postModel.js";

export const createPost = async (req, res) => {
  try {
    const post = await Post.create({ ...req.body, author: req.user._id });
    res.status(201).json(post);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

export const getPosts = async (req, res) => {
  try {
    // Optional filters: category, tag, search
    const { category, tag, search } = req.query;
    const query = {};
    if (category) query.category = category;
    if (tag) query.tags = tag;

    // Use text search if available, fallback to regex if text search fails
    if (search) {
      try {
        // Try text search first (requires text index)
        query.$text = { $search: search };
        const posts = await Post.find(query)
          .sort({ createdAt: -1 })
          .populate("author", "name email");
        return res.json(posts);
      } catch (textSearchErr) {
        // Fallback: regex search if text index not available or fails
        delete query.$text;
        query.$or = [
          { title: { $regex: search, $options: "i" } },
          { excerpt: { $regex: search, $options: "i" } },
          { content: { $regex: search, $options: "i" } },
          { tags: { $regex: search, $options: "i" } },
        ];
      }
    }

    const posts = await Post.find(query)
      .sort({ createdAt: -1 })
      .populate("author", "name email");
    res.json(posts);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getPost = async (req, res) => {
  const post = await Post.findById(req.params.id).populate(
    "author",
    "name email"
  );
  if (!post) return res.status(404).json({ message: "Post not found" });
  res.json(post);
};

export const getPostBySlug = async (req, res) => {
  const post = await Post.findOne({ slug: req.params.slug }).populate(
    "author",
    "name email"
  );
  if (!post) return res.status(404).json({ message: "Post not found" });
  res.json(post);
};

export const getRelatedPosts = async (req, res) => {
  const { id } = req.params;
  const current = await Post.findById(id);
  if (!current) return res.status(404).json({ message: "Post not found" });
  const criteria = [];
  if (current.category) criteria.push({ category: current.category });
  if (current.tags?.length) criteria.push({ tags: { $in: current.tags } });
  let query = criteria.length
    ? { $or: criteria, _id: { $ne: current._id } }
    : { _id: { $ne: current._id } };
  const related = await Post.find(query)
    .sort({ createdAt: -1 })
    .populate("author", "name email")
    .limit(8);
  res.json(related);
};

export const updatePost = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: "Unauthorized" });
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.author.toString() !== req.user._id.toString())
      return res.status(401).json({ message: "Not authorized" });

    const fields = [
      "title",
      "content",
      "coverImage",
      "category",
      "tags",
      "excerpt",
    ];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) post[f] = req.body[f];
    });
    const updated = await post.save();
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const deletePost = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: "Unauthorized" });
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.author.toString() !== req.user._id.toString())
      return res.status(401).json({ message: "Not authorized" });

    await post.deleteOne();
    res.json({ message: "Post deleted" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
