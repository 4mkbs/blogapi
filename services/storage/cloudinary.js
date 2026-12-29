import { createHash } from "node:crypto";

/** https://cloudinary.com/documentation/authentication_signatures */
export const sign = (params, secret) => {
  const text = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(text + secret).digest("hex");
};

/** CLOUDINARY_URL looks like cloudinary://key:secret@cloud */
export const saveToCloudinary = async (buffer, name) => {
  const { username: key, password, hostname: cloud } = new URL(process.env.CLOUDINARY_URL);
  const params = {
    public_id: `blog/${name.replace(/\.\w+$/, "")}`,
    timestamp: Math.floor(Date.now() / 1000),
  };
  const form = new FormData();
  for (const [field, value] of Object.entries(params)) form.set(field, value);
  form.set("api_key", key);
  form.set("signature", sign(params, decodeURIComponent(password)));
  form.set("file", new Blob([buffer]), name);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Cloudinary answered ${res.status}: ${await res.text()}`);
  return (await res.json()).secure_url;
};
