import { removeLocally, saveLocally } from "./local.js";
import { removeFromCloudinary, saveToCloudinary } from "./cloudinary.js";

/** `save` returns the address of a picture, `remove` takes that address. Null if no place is set up. */
export const pictureStore = () => {
  if (process.env.CLOUDINARY_URL) {
    return { save: saveToCloudinary, remove: removeFromCloudinary };
  }
  if (process.env.UPLOAD_DIR) return { save: saveLocally, remove: removeLocally };
  return null;
};
