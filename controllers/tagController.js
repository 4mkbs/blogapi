import Tag from "../models/tagModel.js";
import Post from "../models/postModel.js";

// GET /api/tags — list all tags (sorted by popularity)
export const getTags = async (req, res) => {
  try {
    const { sort } = req.query;
    const sortOption = sort === "name" ? { name: 1 } : { postCount: -1, name: 1 };
    const tags = await Tag.find().sort(sortOption);
    res.json(tags);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/tags/search?q= — autocomplete search
export const searchTags = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json([]);

    const tags = await Tag.find({
      name: { $regex: q.toLowerCase(), $options: "i" },
    })
      .sort({ postCount: -1 })
      .limit(10);

    res.json(tags);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/tags/:slug — get tag with its posts
export const getTagBySlug = async (req, res) => {
  try {
    const tag = await Tag.findOne({ slug: req.params.slug });
    if (!tag) return res.status(404).json({ message: "Tag not found" });

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [posts, total] = await Promise.all([
      Post.find({ tags: tag._id, status: "published" })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("author", "name username avatar")
        .populate("category", "name slug")
        .populate("tags", "name slug"),
      Post.countDocuments({ tags: tag._id, status: "published" }),
    ]);

    res.json({
      tag,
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
