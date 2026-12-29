import { createHash } from "node:crypto";

/** https://cloudinary.com/documentation/authentication_signatures */
export const sign = (params, secret) => {
  const text = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(text + secret).digest("hex");
};

const FOLDER = "blog";

/** CLOUDINARY_URL looks like cloudinary://key:secret@cloud */
const send = async (action, fields, file) => {
  const { username: key, password, hostname: cloud } = new URL(process.env.CLOUDINARY_URL);
  const params = { ...fields, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  for (const [field, value] of Object.entries(params)) form.set(field, value);
  form.set("api_key", key);
  form.set("signature", sign(params, decodeURIComponent(password)));
  if (file) form.set("file", file.blob, file.name);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/${action}`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Cloudinary answered ${res.status}: ${await res.text()}`);
  return res.json();
};

const publicId = (name) => `${FOLDER}/${name.replace(/\.\w+$/, "")}`;

export const saveToCloudinary = async (buffer, name) =>
  (await send("upload", { public_id: publicId(name) }, { blob: new Blob([buffer]), name })).secure_url;

/** `invalidate` also removes the copies that are kept close to readers. */
export const removeFromCloudinary = (url) =>
  send("destroy", { public_id: publicId(url.split("/").pop()), invalidate: "true" });
