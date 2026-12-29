const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

/** Finds text anywhere in a field, whatever the letter case. */
export const matching = (text) => ({
  $regex: text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  $options: "i",
});

/** The words of a post without its HTML. The result is text, not safe HTML. */
export const plainText = (html = "") =>
  html
    // Without "<" inside the tag, a text full of "<a" cannot take seconds to search
    .replace(/<\/?[a-z][^<>]*>/gi, " ")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name) => ENTITIES[name])
    .replace(/\s+/g, " ")
    .trim();
