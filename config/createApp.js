import cookieParser from "cookie-parser";
import express from "express";
import cors from "cors";
import userRoutes from "../routes/userRoutes.js";
import postRoutes from "../routes/postRoutes.js";

export default function createApp() {
  const app = express();
  // One proxy (Vercel) sits in front, so rate limits see the client address
  app.set("trust proxy", 1);
  // Posts are public. Without credentials, other sites cannot use the cookie.
  app.use(cors());
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/users", userRoutes);
  app.use("/api/posts", postRoutes);

  app.get("/", (req, res) => {
    res.send("API is running...");
  });

  return app;
}
