const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

/** The words of a post without its HTML. The result is text, not safe HTML. */
export const plainText = (html = "") =>
  html
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name) => ENTITIES[name])
    .replace(/\s+/g, " ")
    .trim();
