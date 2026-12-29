import Comment from "../models/commentModel.js";
import Post, { PUBLIC } from "../models/postModel.js";
import Reaction from "../models/reactionModel.js";
import View from "../models/viewModel.js";

const DAYS = 30;

// en-CA writes dates as YYYY-MM-DD
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" });

/** The client calls this once per visit. Authors do not count on their own posts. */
export const addView = async (req, res) => {
  const post = await Post.findOne({ _id: req.valid.id, ...PUBLIC }).select("author");
  if (!post) return res.status(404).json({ message: "Post not found" });
  if (!req.user?._id.equals(post.author)) {
    const today = { post: post._id, day: dayFormat.format(new Date()) };
    const add = () => View.updateOne(today, { $inc: { count: 1 } }, { upsert: true });
    // Two first views of a day can both try to insert
    await add().catch((error) => {
      if (error.code !== 11000) throw error;
      return add();
    });
  }
  res.json({ message: "ok" });
};

/** Views, likes and comments of the signed-in person's published posts. */
export const getStats = async (req, res) => {
  const posts = await Post.find({ author: req.user._id, ...PUBLIC })
    .select("title slug publishedAt")
    .sort({ publishedAt: -1 })
    .lean();
  const post = { $in: posts.map((p) => p._id) };
  const days = Array.from({ length: DAYS }, (_, i) =>
    dayFormat.format(new Date(Date.now() - (DAYS - 1 - i) * 24 * 60 * 60 * 1000))
  );
  const perPost = (model, match, amount = 1) =>
    model.aggregate([{ $match: { post, ...match } }, { $group: { _id: "$post", n: { $sum: amount } } }]);
  const [views, likes, comments, daily] = await Promise.all([
    perPost(View, {}, "$count"),
    perPost(Reaction, { type: "like" }),
    perPost(Comment, { deletedAt: null }),
    View.aggregate([
      { $match: { post, day: { $gte: days[0] } } },
      { $group: { _id: "$day", n: { $sum: "$count" } } },
    ]),
  ]);
  const lookup = (rows) => {
    const map = new Map(rows.map(({ _id, n }) => [String(_id), n]));
    return (key) => map.get(String(key)) ?? 0;
  };
  const [viewsOf, likesOf, commentsOf, onDay] = [views, likes, comments, daily].map(lookup);
  res.json({
    posts: posts.map((p) => ({
      ...p, views: viewsOf(p._id), likes: likesOf(p._id), comments: commentsOf(p._id),
    })),
    daily: days.map((day) => ({ day, views: onDay(day) })),
  });
};
