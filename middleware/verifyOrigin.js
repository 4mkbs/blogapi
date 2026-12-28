const isTrusted = (origin) => {
  const trusted = [process.env.CLIENT_URL || "https://mkbsblog.vercel.app"];
  if (process.env.NODE_ENV !== "production") {
    trusted.push("http://localhost:5173", "http://localhost:4173");
  }
  return trusted.includes(origin);
};

const reject = (res) => res.status(403).json({ message: "Origin not allowed" });

/** For routes that act on the cookie. Browsers send Origin on every POST. */
export const requireTrustedOrigin = (req, res, next) =>
  isTrusted(req.get("Origin")) ? next() : reject(res);

/** For routes that set the cookie. Tools such as curl send no Origin. */
export const rejectUntrustedOrigin = (req, res, next) =>
  !req.get("Origin") || isTrusted(req.get("Origin")) ? next() : reject(res);
