import Message from "../models/messageModel.js";
import { pageOf } from "../services/pages.js";

const PAGE_SIZE = 20;

export const createMessage = async (req, res) => {
  await Message.create(req.valid);
  res.status(201).json({ message: "Message received" });
};

export const getMessages = async (req, res) => {
  const [{ items, pagination }, unread] = await Promise.all([
    pageOf(Message, {}, {
      page: req.valid.page,
      limit: PAGE_SIZE,
      build: (find) => find.sort({ createdAt: -1, _id: -1 }),
    }),
    Message.countDocuments({ readAt: null }),
  ]);
  res.json({ messages: items, unread, pagination });
};

export const markMessage = async (req, res) => {
  const { id, read } = req.valid;
  const message = await Message.findByIdAndUpdate(
    id,
    { readAt: read ? new Date() : null },
    { returnDocument: "after" }
  );
  if (!message) return res.status(404).json({ message: "Message not found" });
  res.json(message);
};

export const deleteMessage = async (req, res) => {
  const message = await Message.findByIdAndDelete(req.valid.id);
  if (!message) return res.status(404).json({ message: "Message not found" });
  res.json({ message: "Message deleted" });
};
