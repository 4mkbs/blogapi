import Notification from "../models/notificationModel.js";
import { AUTHOR_FIELDS } from "../models/userModel.js";
import { pageOf } from "../services/pages.js";

export const getNotifications = async (req, res) => {
  const { items, pagination } = await pageOf(Notification, { user: req.user._id }, {
    page: req.valid.page,
    limit: 20,
    build: (find) =>
      find
        .sort({ createdAt: -1, _id: -1 })
        .populate("actor", AUTHOR_FIELDS)
        .populate("post", "title slug")
        .populate("comment", "text"),
  });
  res.json({ notifications: items, pagination });
};

export const countUnread = async (req, res) =>
  res.json({ unread: await Notification.countDocuments({ user: req.user._id, readAt: null }) });

export const markAllRead = async (req, res) => {
  await Notification.updateMany({ user: req.user._id, readAt: null }, { readAt: new Date() });
  res.json({ unread: 0 });
};
