import { userFromAccessToken } from "../services/sessions.js";

const bearerToken = (req) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  return scheme === "Bearer" ? token : null;
};

/** For pages that anyone can see, but that show more to a signed-in person. */
export const optionalUser = async (req, res, next) => {
  const token = bearerToken(req);
  if (token) req.user = await userFromAccessToken(token);
  next();
};

export const protect = async (req, res, next) => {
  const token = bearerToken(req);
  if (!token) {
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
