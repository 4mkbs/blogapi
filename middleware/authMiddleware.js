import { userFromAccessToken } from "../services/sessions.js";

export const protect = async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  req.user = await userFromAccessToken(token);
  if (!req.user) {
    return res.status(401).json({ message: "Not authorized, token failed" });
  }
  next();
};

/** Use after protect. */
export const adminOnly = (req, res, next) =>
  req.user.isAdmin ? next() : res.status(403).json({ message: "Only an admin can do this" });
