import { rateLimit } from "express-rate-limit";
import { MongoRateLimitStore } from "../services/rateLimitStore.js";

/** Counts per address, or per `keyGenerator` when one is given. */
const limiter = (name, minutes, limit, message, keyGenerator) =>
  rateLimit({
    ...(keyGenerator && { keyGenerator }),
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message },
    store: new MongoRateLimitStore(name),
  });

/**
 * For every request. It counts in memory, so a flood does not reach the database.
 * Each running copy of the API counts on its own. A flood from many addresses has
 * to be stopped before it gets here, by the hosting's firewall.
 */
export const requestLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: false,
  legacyHeaders: false,
  message: { message: "Too many requests, please try again later" },
});

export const authLimiter = limiter("auth", 15, 20, "Too many attempts, please try again later");
/** Use after validateLogin. Stops guessing one person's password from many addresses. */
export const accountLimiter = limiter(
  "account",
  60,
  50,
  "Too many attempts, please try again later",
  (req) => req.valid.email
);
export const registerLimiter = limiter("register", 60, 10, "Too many accounts, please try again later");
/** Use after protect. */
export const postLimiter = limiter(
  "post",
  24 * 60,
  50,
  "Too many new posts, please try again tomorrow",
  (req) => req.user.id
);
export const uploadLimiter = limiter("upload", 60, 60, "Too many uploads, please try again later");
export const commentLimiter = limiter("comment", 10, 30, "Too many comments, please try again later");
export const emailLimiter = limiter("email", 60, 10, "Too many emails, please try again later");
/** Use after validateEmail or protect. One person's inbox cannot be flooded. */
export const inboxLimiter = limiter(
  "inbox",
  60,
  5,
  "Too many emails, please try again later",
  (req) => req.valid?.email ?? req.user.email
);
export const reportLimiter = limiter("report", 60, 20, "Too many reports, please try again later");
export const viewLimiter = limiter("view", 60, 200, "Too many requests, please try again later");
export const messageLimiter = limiter(
  "message",
  60,
  5,
  "Too many messages, please try again later"
);
