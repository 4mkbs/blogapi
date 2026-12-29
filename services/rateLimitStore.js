import RateLimit from "../models/rateLimitModel.js";

const DUPLICATE_KEY = 11000;

/**
 * Keeps the counts in MongoDB. On serverless hosting each instance has its own
 * memory, so counts kept there reset and are not shared.
 */
export class MongoRateLimitStore {
  localKeys = false;

  constructor(prefix) {
    this.prefix = prefix;
  }

  init({ windowMs }) {
    this.windowMs = windowMs;
  }

  async increment(key) {
    const now = new Date();
    const active = { $gt: ["$resetAt", now] };
    // One atomic step, so parallel requests cannot share a count
    const count = () =>
      RateLimit.findOneAndUpdate(
        { _id: `${this.prefix}:${key}` },
        [
          {
            $set: {
              hits: { $cond: [active, { $add: ["$hits", 1] }, 1] },
              resetAt: { $cond: [active, "$resetAt", new Date(now.getTime() + this.windowMs)] },
            },
          },
        ],
        { upsert: true, returnDocument: "after", updatePipeline: true }
      );
    // Two first requests can both try to insert. The second try finds the document.
    const { hits, resetAt } = await count().catch((error) => {
      if (error.code !== DUPLICATE_KEY) throw error;
      return count();
    });
    return { totalHits: hits, resetTime: resetAt };
  }

  async decrement(key) {
    await RateLimit.updateOne(
      { _id: `${this.prefix}:${key}`, hits: { $gt: 0 } },
      { $inc: { hits: -1 } }
    );
  }

  async resetKey(key) {
    await RateLimit.deleteOne({ _id: `${this.prefix}:${key}` });
  }
}
