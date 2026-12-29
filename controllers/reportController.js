import Comment from "../models/commentModel.js";
import Post, { PUBLIC } from "../models/postModel.js";
import Report from "../models/reportModel.js";
import { AUTHOR_FIELDS } from "../models/userModel.js";
import { pageOf } from "../services/pages.js";

export const createReport = async (req, res) => {
  const { type, target } = req.valid;
  const found =
    type === "Post"
      ? await Post.exists({ _id: target, ...PUBLIC })
      : await Comment.exists({ _id: target, deletedAt: null });
  if (!found) return res.status(404).json({ message: `${type} not found` });
  await Report.create({ ...req.valid, reporter: req.user._id }).catch((error) => {
    if (error.code !== 11000) throw error; // reported before
  });
  res.status(201).json({ message: "Thank you. A moderator will look at it" });
};

export const getReports = async (req, res) => {
  const { items, pagination } = await pageOf(Report, { resolvedAt: null }, {
    page: req.valid.page,
    limit: 20,
    build: (find) =>
      find
        .sort({ createdAt: -1, _id: -1 })
        .populate("reporter", AUTHOR_FIELDS)
        .populate({
          path: "target",
          select: "title slug status text post author deletedAt",
          populate: [{ path: "author", select: AUTHOR_FIELDS }, { path: "post", select: "title slug", strictPopulate: false }],
        }),
  });
  res.json({ reports: items, pagination });
};

/** Closes every open report about the same thing. */
export const resolveReport = async (req, res) => {
  const report = await Report.findById(req.valid.id);
  if (!report) return res.status(404).json({ message: "Report not found" });
  await Report.updateMany(
    { target: report.target, resolvedAt: null },
    { resolvedAt: new Date(), resolvedBy: req.user._id }
  );
  res.json({ message: "Report closed" });
};
