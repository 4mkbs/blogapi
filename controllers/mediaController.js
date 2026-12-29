import { randomUUID } from "node:crypto";
import Upload from "../models/uploadModel.js";
import { pictureStore } from "../services/storage/index.js";

const startsWith = (buffer, text, at = 0) =>
  buffer.subarray(at, at + text.length).equals(Buffer.from(text, "latin1"));

// The sender chooses the name and the declared type, so only the bytes count
const extensionOf = (buffer) => {
  if (startsWith(buffer, "\xff\xd8\xff")) return "jpg";
  if (startsWith(buffer, "\x89PNG\r\n\x1a\n")) return "png";
  if (startsWith(buffer, "RIFF") && startsWith(buffer, "WEBP", 8)) return "webp";
  return null;
};

export const uploadPicture = async (req, res) => {
  const extension = Buffer.isBuffer(req.body) && extensionOf(req.body);
  if (!extension) {
    return res.status(400).json({ message: "Only JPG, PNG and WebP pictures are allowed" });
  }
  const store = pictureStore();
  if (!store) return res.status(503).json({ message: "Picture upload is not set up on this site" });
  const url = await store.save(req.body, `${randomUUID()}.${extension}`);
  await Upload.create({ user: req.user._id, url });
  res.status(201).json({ url });
};
