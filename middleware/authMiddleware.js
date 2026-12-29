import { ROLES } from "../models/userModel.js";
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

/** Use after protect. Lets in this role and the ones above it. */
export const requireRole = (role) => (req, res, next) =>
  ROLES.indexOf(req.user.role) >= ROLES.indexOf(role)
    ? next()
    : res.status(403).json({ message: `Only an ${role} can do this` });

/** Use after protect. */
export const requireVerified = (req, res, next) =>
  req.user.emailVerified
    ? next()
    : res.status(403).json({ message: "Verify your email address first" });
