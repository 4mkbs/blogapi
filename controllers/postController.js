import Post from "../models/postModel.js";
import Tag from "../models/tagModel.js";
import Category from "../models/categoryModel.js";
import Follow from "../models/followModel.js";

// Helper: resolve tag names to ObjectIds (create if needed)
async function resolveTagIds(tagNames) {
  if (!tagNames || !tagNames.length) return [];

  const ids = [];
  for (const rawName of tagNames) {
    const name = rawName.trim().toLowerCase();
    if (!name) continue;
    let tag = await Tag.findOne({ name });
    if (!tag) {
      tag = await Tag.create({ name });
    }
    ids.push(tag._id);
  }
  return ids;
}

// Helper: resolve category name to ObjectId (create if needed)
async function resolveCategoryId(categoryName) {
  if (!categoryName) return null;
  const name = categoryName.trim();
  if (!name) return null;
  let cat = await Category.findOne({ name: { $regex: new RegExp(`^${name}$`, "i") } });
  if (!cat) {
    cat = await Category.create({ name });
  }
  return cat._id;
}

// POST /api/posts — create a new post
export const createPost = async (req, res) => {
  try {
    const { title, content, coverImage, category, tags, status, excerpt } = req.body;

    if (!title) return res.status(400).json({ message: "Title is required" });
    if (!content || !content.length) {
      return res.status(400).json({ message: "Content is required" });
    }

    const categoryId = await resolveCategoryId(category);
    const tagIds = await resolveTagIds(tags);

    const post = await Post.create({
      title,
      content,
      coverImage,
      excerpt,
      category: categoryId,
      tags: tagIds,
      status: status || "published",
      author: req.user._id,
    });

    // Update tag post counts
    if (tagIds.length) {
      await Tag.updateMany({ _id: { $in: tagIds } }, { $inc: { postCount: 1 } });
    }
    // Update category post count
    if (categoryId) {
      await Category.findByIdAndUpdate(categoryId, { $inc: { postCount: 1 } });
    }

    const populated = await Post.findById(post._id)
      .populate("author", "name username avatar")
      .populate("category", "name slug")
      .populate("tags", "name slug");

    res.status(201).json(populated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// GET /api/posts — list published posts with pagination & filters
export const getPosts = async (req, res) => {
  try {
    const {
      category,
      tag,
      search,
      page: pageStr,
      limit: limitStr,
      author,
      status,
    } = req.query;

    const page = parseInt(pageStr) || 1;
    const limit = parseInt(limitStr) || 12;
    const skip = (page - 1) * limit;

    const query = {};

    // Default to published unless author is requesting their own
    if (status && req.user) {
      query.status = status;
    } else {
      query.status = "published";
    }

    if (author) query.author = author;

    // Category filter by slug
    if (category) {
      const cat = await Category.findOne({ slug: category });
      if (cat) query.category = cat._id;
    }

    // Tag filter by slug
    if (tag) {
      const tagDoc = await Tag.findOne({ slug: tag });
      if (tagDoc) query.tags = tagDoc._id;
    }

    // Search
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { excerpt: { $regex: search, $options: "i" } },
      ];
    }

    const [posts, total] = await Promise.all([
      Post.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("author", "name username avatar")
        .populate("category", "name slug")
        .populate("tags", "name slug"),
      Post.countDocuments(query),
    ]);

    res.json({
      posts,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/posts/feed — posts from followed users
export const getFeed = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    const skip = (page - 1) * limit;

    // Get users that the current user follows
    const follows = await Follow.find({ follower: req.user._id }).select("following");
    const followingIds = follows.map((f) => f.following);

    if (!followingIds.length) {
      return res.json({ posts: [], pagination: { page, limit, total: 0, pages: 0 } });
    }

    const query = { author: { $in: followingIds }, status: "published" };
    const [posts, total] = await Promise.all([
      Post.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("author", "name username avatar")
        .populate("category", "name slug")
        .populate("tags", "name slug"),
      Post.countDocuments(query),
    ]);

    res.json({
      posts,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/posts/:id — get post by ID
export const getPost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate("author", "name username avatar bio")
      .populate("category", "name slug")
      .populate("tags", "name slug");
    if (!post) return res.status(404).json({ message: "Post not found" });

    // Increment view count
    post.viewCount = (post.viewCount || 0) + 1;
    await post.save();

    res.json(post);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/posts/slug/:slug — get post by slug
export const getPostBySlug = async (req, res) => {
  try {
    const post = await Post.findOne({ slug: req.params.slug })
      .populate("author", "name username avatar bio followersCount")
      .populate("category", "name slug")
      .populate("tags", "name slug");
    if (!post) return res.status(404).json({ message: "Post not found" });

    // Increment view count
    post.viewCount = (post.viewCount || 0) + 1;
    await post.save();

    res.json(post);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/posts/:id/related — get related posts
export const getRelatedPosts = async (req, res) => {
  try {
    const current = await Post.findById(req.params.id);
    if (!current) return res.status(404).json({ message: "Post not found" });

    const criteria = [];
    if (current.category) criteria.push({ category: current.category });
    if (current.tags && current.tags.length) criteria.push({ tags: { $in: current.tags } });

    const query = criteria.length
      ? { $or: criteria, _id: { $ne: current._id }, status: "published" }
      : { _id: { $ne: current._id }, status: "published" };

    const related = await Post.find(query)
      .sort({ createdAt: -1 })
      .limit(6)
      .populate("author", "name username avatar")
      .populate("category", "name slug")
      .populate("tags", "name slug");

    res.json(related);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// PUT /api/posts/:id — update post
export const updatePost = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: "Unauthorized" });
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const { title, content, coverImage, category, tags, status, excerpt } = req.body;

    if (title !== undefined) post.title = title;
    if (content !== undefined) post.content = content;
    if (coverImage !== undefined) post.coverImage = coverImage;
    if (excerpt !== undefined) post.excerpt = excerpt;
    if (status !== undefined) post.status = status;

    // Resolve category
    if (category !== undefined) {
      const oldCatId = post.category;
      post.category = await resolveCategoryId(category);
      // update post counts
      if (oldCatId && (!post.category || oldCatId.toString() !== (post.category && post.category.toString()))) {
        await Category.findByIdAndUpdate(oldCatId, { $inc: { postCount: -1 } });
      }
      if (post.category && (!oldCatId || oldCatId.toString() !== post.category.toString())) {
        await Category.findByIdAndUpdate(post.category, { $inc: { postCount: 1 } });
      }
    }

    // Resolve tags
    if (tags !== undefined) {
      const oldTagIds = post.tags.map((t) => t.toString());
      const newTagIds = await resolveTagIds(tags);
      const newTagIdStrings = newTagIds.map((t) => t.toString());

      // Decrement old tags not in new
      const removedTags = oldTagIds.filter((t) => !newTagIdStrings.includes(t));
      if (removedTags.length) {
        await Tag.updateMany({ _id: { $in: removedTags } }, { $inc: { postCount: -1 } });
      }
      // Increment new tags not in old
      const addedTags = newTagIdStrings.filter((t) => !oldTagIds.includes(t));
      if (addedTags.length) {
        await Tag.updateMany({ _id: { $in: addedTags } }, { $inc: { postCount: 1 } });
      }

      post.tags = newTagIds;
    }

    // Reset slug if title changed
    if (title !== undefined && title !== post.title) {
      post.slug = undefined; // will auto-generate in pre-save
    }

    const updated = await post.save();
    const populated = await Post.findById(updated._id)
      .populate("author", "name username avatar")
      .populate("category", "name slug")
      .populate("tags", "name slug");

    res.json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE /api/posts/:id — delete post
export const deletePost = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: "Unauthorized" });
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized" });
    }

    // Decrement counters
    if (post.category) {
      await Category.findByIdAndUpdate(post.category, { $inc: { postCount: -1 } });
    }
    if (post.tags && post.tags.length) {
      await Tag.updateMany({ _id: { $in: post.tags } }, { $inc: { postCount: -1 } });
    }

    await post.deleteOne();
    res.json({ message: "Post deleted" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/posts/user/:username — get posts by username
export const getPostsByUser = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    const skip = (page - 1) * limit;

    // Import User model
    const { default: User } = await import("../models/userModel.js");
    const user = await User.findOne({ username: req.params.username });
    if (!user) return res.status(404).json({ message: "User not found" });

    const query = { author: user._id, status: "published" };

    const [posts, total] = await Promise.all([
      Post.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("author", "name username avatar")
        .populate("category", "name slug")
        .populate("tags", "name slug"),
      Post.countDocuments(query),
    ]);

    res.json({
      posts,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
