import { rateLimit } from "express-rate-limit";
import { MongoRateLimitStore } from "../services/rateLimitStore.js";

const limiter = (name, minutes, limit, message) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message },
    store: new MongoRateLimitStore(name),
  });

export const authLimiter = limiter("auth", 15, 20, "Too many attempts, please try again later");
export const uploadLimiter = limiter("upload", 60, 60, "Too many uploads, please try again later");
export const commentLimiter = limiter("comment", 10, 30, "Too many comments, please try again later");
export const emailLimiter = limiter("email", 60, 10, "Too many emails, please try again later");
export const reportLimiter = limiter("report", 60, 20, "Too many reports, please try again later");
export const viewLimiter = limiter("view", 60, 200, "Too many requests, please try again later");
export const messageLimiter = limiter(
  "message",
  60,
  5,
  "Too many messages, please try again later"
);
