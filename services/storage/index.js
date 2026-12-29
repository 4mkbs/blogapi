import { saveLocally } from "./local.js";
import { saveToCloudinary } from "./cloudinary.js";

/** The function that saves a picture and returns its address, or null if none is set up. */
export const pictureStore = () => {
  if (process.env.CLOUDINARY_URL) return saveToCloudinary;
  if (process.env.UPLOAD_DIR) return saveLocally;
  return null;
};
