import mongoose from "mongoose";

let connecting;

/** Connects once. After a failure, the next call tries again. */
const connectDB = () => {
  connecting ??= mongoose.connect(process.env.MONGO_URI).then(
    ({ connection }) => console.log(`MongoDB Connected: ${connection.host}`),
    (error) => {
      connecting = undefined;
      throw error;
    }
  );
  return connecting;
};

/**
 * Holds a request until the database is ready. Vercel pauses an idle server, and
 * one paused while connecting finds its attempt timed out when it wakes, so a
 * failed attempt is repeated once.
 */
export const waitForDB = async (req, res, next) => {
  try {
    await connectDB().catch(connectDB);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    return res.status(503).json({ message: "The site is not available right now" });
  }
  next();
};

export default connectDB;
