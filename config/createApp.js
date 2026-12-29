import cookieParser from "cookie-parser";
import express from "express";
import cors from "cors";
import { requestLimiter } from "../middleware/rateLimit.js";
import { secureHeaders } from "../middleware/secureHeaders.js";
import userRoutes from "../routes/userRoutes.js";
import postRoutes from "../routes/postRoutes.js";
import messageRoutes from "../routes/messageRoutes.js";
import adminRoutes from "../routes/adminRoutes.js";
import reportRoutes from "../routes/reportRoutes.js";
import commentRoutes from "../routes/commentRoutes.js";
import followRoutes from "../routes/followRoutes.js";
import notificationRoutes from "../routes/notificationRoutes.js";
import mediaRoutes from "../routes/mediaRoutes.js";
import { getPostPage, getRss, getSitemap } from "../controllers/pageController.js";

export default function createApp(app = express()) {
  // One proxy (Vercel) sits in front, so rate limits see the client address
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(secureHeaders, requestLimiter);
  // Posts are public. Without credentials, other sites cannot use the cookie.
  app.use(cors());
  // Large enough for the longest post in Bangla, which takes three bytes a letter
  app.use("/api/posts", express.json({ limit: "1mb" }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use("/api/users", userRoutes);
  app.use("/api/posts", postRoutes);
  app.use("/api/messages", messageRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/comments", commentRoutes);
  app.use("/api/follows", followRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/media", mediaRoutes);
  app.get("/pages/post/:slug", getPostPage);
  app.get("/sitemap.xml", getSitemap);
  app.get("/rss.xml", getRss);

  app.get("/", (req, res) => {
    res.send("API is running...");
  });

  app.use((req, res) => res.status(404).json({ message: "Not found" }));

  // Express knows an error handler by its four parameters
  app.use((error, req, res, next) => {
    // Set by Express for problems with the request, such as broken JSON
    if (error.status === 413) return res.status(413).json({ message: "That is too large" });
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error(error);
    res.status(status).json({ message: status === 500 ? "Something went wrong" : "Invalid request" });
  });

  return app;
}
