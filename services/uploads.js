import Post from "../models/postModel.js";
import Upload from "../models/uploadModel.js";
import User from "../models/userModel.js";
import { pictureStore } from "./storage/index.js";
import { matching } from "./text.js";

/** Removes the files. One that fails is logged and keeps its record. */
const removeFiles = async (uploads) => {
  const store = pictureStore();
  if (!store) return;
  await Promise.all(
    uploads.map(({ _id, url }) =>
      store.remove(url).then(
        () => Upload.deleteOne({ _id }),
        (error) => console.error(error)
      )
    )
  );
};

const isUsed = async (url) =>
  Boolean(
    (await User.exists({ avatar: url })) ||
      (await Post.exists({ $or: [{ coverImage: url }, { content: matching(url) }] }))
  );

/** The pictures in these posts that the post's own author uploaded. */
export const uploadsIn = async (posts) => {
  const uploads = await Upload.find({ user: { $in: posts.map((post) => post.author) } });
  return uploads.filter(({ user, url }) =>
    posts.some(
      (post) => post.author.equals(user) && (post.coverImage === url || post.content?.includes(url))
    )
  );
};

/** Removes those pictures that no post or profile shows any more. */
export const removeUnused = async (uploads) => {
  const used = await Promise.all(uploads.map(({ url }) => isUsed(url)));
  await removeFiles(uploads.filter((_, i) => !used[i]));
};

export const removeUploadsOf = async (user) => removeFiles(await Upload.find({ user }));
