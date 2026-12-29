import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/** Keeps pictures in a folder. For development: serverless hosting has no lasting disk. */
export const saveLocally = async (buffer, name) => {
  await mkdir(process.env.UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(process.env.UPLOAD_DIR, name), buffer, { flag: "wx" });
  const site = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
  return `${site}/api/media/files/${name}`;
};

export const removeLocally = (url) =>
  rm(path.join(process.env.UPLOAD_DIR, path.basename(new URL(url).pathname)), { force: true });
