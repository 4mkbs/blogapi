import { createHash, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Session from "../models/sessionModel.js";
import User from "../models/userModel.js";

const ACCESS_MINUTES = 15;
const REFRESH_DAYS = 30;

// The audience keeps a refresh token from being used as an access token. Tokens
// from before sessions existed have none, so they are rejected too.
const ACCESS = "access";
const REFRESH = "refresh";

const hash = (value) => createHash("sha256").update(value).digest("hex");

const issue = (userId, sessionId) => {
  const secret = process.env.JWT_SECRET;
  const tokenId = randomUUID();
  const claims = { id: String(userId), sessionId: String(sessionId) };
  return {
    tokenHash: hash(tokenId),
    expiresAt: new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000),
    accessToken: jwt.sign(claims, secret, {
      audience: ACCESS,
      expiresIn: ACCESS_MINUTES * 60,
    }),
    refreshToken: jwt.sign({ ...claims, tokenId }, secret, {
      audience: REFRESH,
      expiresIn: REFRESH_DAYS * 24 * 60 * 60,
    }),
  };
};

const read = (token, audience) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET, { audience });
  } catch {
    return null;
  }
};

/** Signs a person out everywhere, except in the session `keep`. */
export const endSessions = (userId, keep) =>
  Session.updateMany(
    { user: userId, revokedAt: null, ...(keep && { _id: { $ne: keep } }) },
    { revokedAt: new Date() }
  );

const revoke = (sessionId) =>
  Session.updateOne({ _id: sessionId, revokedAt: null }, { revokedAt: new Date() });

export const startSession = async (user) => {
  const _id = new mongoose.Types.ObjectId();
  const tokens = issue(user._id, _id);
  await Session.create({
    _id,
    user: user._id,
    tokenHash: tokens.tokenHash,
    expiresAt: tokens.expiresAt,
  });
  return tokens;
};

/** Exchange a refresh token for new tokens. Returns null if it is not valid. */
export const rotateSession = async (refreshToken) => {
  const claims = read(refreshToken, REFRESH);
  if (!claims) return null;

  const tokens = issue(claims.id, claims.sessionId);
  const session = await Session.findOneAndUpdate(
    { _id: claims.sessionId, tokenHash: hash(claims.tokenId), revokedAt: null },
    { tokenHash: tokens.tokenHash, expiresAt: tokens.expiresAt }
  );
  if (!session) {
    // A genuine token that is not the newest was already used, so someone may
    // hold a stolen copy. End the whole session.
    await revoke(claims.sessionId);
    return null;
  }

  const user = await User.findById(claims.id).select("-password");
  return user && !user.bannedAt ? { user, tokens } : null;
};

export const endSession = async (refreshToken) => {
  const claims = read(refreshToken, REFRESH);
  if (claims) await revoke(claims.sessionId);
};

/** The user an access token belongs to, or null. */
export const userFromAccessToken = async (accessToken) => {
  const claims = read(accessToken, ACCESS);
  if (!claims) return null;
  const [session, user] = await Promise.all([
    Session.exists({ _id: claims.sessionId, revokedAt: null }),
    User.findById(claims.id).select("-password"),
  ]);
  if (!session || !user || user.bannedAt) return null;
  user.$locals.sessionId = claims.sessionId;
  return user;
};
