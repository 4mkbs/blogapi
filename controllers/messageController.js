import Message from "../models/messageModel.js";

const PAGE_SIZE = 20;

export const createMessage = async (req, res) => {
  await Message.create(req.valid);
  res.status(201).json({ message: "Message received" });
};

export const getMessages = async (req, res) => {
  const { page = 1 } = req.valid;
  const [messages, total, unread] = await Promise.all([
    Message.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE),
    Message.countDocuments(),
    Message.countDocuments({ readAt: null }),
  ]);
  res.json({ messages, unread, pagination: { page, total, hasNext: page * PAGE_SIZE < total } });
};

export const markMessage = async (req, res) => {
  const { id, read } = req.valid;
  const message = await Message.findByIdAndUpdate(
    id,
    { readAt: read ? new Date() : null },
    { new: true }
  );
  if (!message) return res.status(404).json({ message: "Message not found" });
  res.json(message);
};

export const deleteMessage = async (req, res) => {
  const message = await Message.findByIdAndDelete(req.valid.id);
  if (!message) return res.status(404).json({ message: "Message not found" });
  res.json({ message: "Message deleted" });
};
