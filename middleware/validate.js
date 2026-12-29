import { Router } from "express";
import { REACTIONS } from "../models/reactionModel.js";
import { REASONS } from "../models/reportModel.js";
import { ROLES } from "../models/userModel.js";
import { body, matchedData, param, query, validationResult } from "express-validator";

// Runs the given rules, answers 400 with every failed field, and exposes only
// validated values as req.valid.
const validate = (rules) => [
  ...rules,
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const details = errors
        .array({ onlyFirstError: true })
        .map(({ path, msg }) => ({ field: path, message: msg }));
      return res.status(400).json({ message: details[0].message, errors: details });
    }
    req.valid = matchedData(req);
    next();
  },
];

const text = (chain, label, max) =>
  chain
    .isString()
    .withMessage(`${label} must be text`)
    .bail()
    .trim()
    .isLength({ max })
    .withMessage(`${label} cannot exceed ${max} characters`)
    .bail()
    // MongoDB cannot search for it
    .custom((value) => !value.includes("\0"))
    .withMessage(`${label} has a character that is not allowed`);

const requiredText = (chain, label, max) =>
  text(chain.exists({ values: "null" }).withMessage(`${label} is required`).bail(), label, max)
    .notEmpty()
    .withMessage(`${label} is required`);

// The forms send "" to clear a URL
const optionalUrl = (field, label) =>
  body(field)
    .optional({ values: "falsy" })
    .isString()
    .bail()
    // "localhost" has no top-level domain, and local uploads use it
    .isURL({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
    .withMessage(`${label} must be an http or https URL`);

const email = () =>
  body("email")
    .isString()
    .withMessage("A valid email is required")
    .bail()
    .trim()
    .isEmail()
    .withMessage("A valid email is required")
    // So that one address cannot have two accounts
    .toLowerCase();

const newPassword = () =>
  body("password")
    .isString()
    .withMessage("Password is required")
    .bail()
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters")
    // bcrypt ignores everything after 72 bytes
    .isByteLength({ max: 72 })
    .withMessage("Password is too long");

const paging = () => [
  query("page").optional().isInt({ min: 1, max: 100000 }).withMessage("Invalid page").toInt(),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage("Limit must be between 1 and 50")
    .toInt(),
];

const MAX_TAGS = 10;

// Use after fewTags
const postRules = (textRule) => [
  textRule(body("title"), "Title", 200),
  textRule(body("content"), "Content", 100000),
  text(body("excerpt").optional({ values: "null" }), "Excerpt", 500),
  text(body("category").optional({ values: "null" }), "Category", 50),
  text(body("series").optional({ values: "null" }), "Series", 100),
  optionalUrl("coverImage", "Cover image"),
  text(body("tags.*"), "Tag", 30).notEmpty().withMessage("Tags cannot be empty"),
  body("status").optional().isIn(["draft", "published"]).withMessage("Invalid status"),
];

export const validateRegister = validate([
  requiredText(body("name"), "Name", 100),
  email(),
  newPassword(),
]);

const token = () =>
  body("token").isString().bail().isLength({ min: 64, max: 64 }).withMessage("This link is not complete");

export const validateEmail = validate([email()]);
export const validateToken = validate([token()]);
export const validateReset = validate([token(), newPassword()]);
export const validatePasswordChange = validate([
  body("currentPassword").isString().withMessage("Your current password is required"),
  newPassword(),
]);
export const validateAccountDelete = validate([
  body("password").isString().withMessage("Your password is required"),
]);

export const validateLogin = validate([
  email(),
  body("password").isString().withMessage("Password is required").bail().notEmpty()
    .withMessage("Password is required"),
]);

export const validateProfile = validate([
  requiredText(body("name"), "Name", 100),
  text(body("bio").optional({ values: "null" }), "Bio", 500),
  optionalUrl("avatar", "Avatar"),
]);

const validateNewPost = validate(postRules(requiredText));
const validateNewDraft = validate(
  postRules((chain, label, max) => text(chain.optional(), label, max))
);

const newPost = Router().use(validateNewPost);
const newDraft = Router().use(validateNewDraft);

export const validateUserId = validate([
  param("id").isMongoId().withMessage("Invalid user id"),
]);

// Checked first: the rules look at every tag, and a request can hold 100,000 of them
const fewTags = (req, res, next) => {
  const tags = req.body?.tags ?? [];
  if (Array.isArray(tags) && tags.length <= MAX_TAGS) return next();
  const message = `Tags must be a list of at most ${MAX_TAGS} items`;
  res.status(400).json({ message, errors: [{ field: "tags", message }] });
};

// Drafts can be incomplete
export const validateCreatePost = [
  fewTags,
  (req, res, next) => (req.body?.status === "draft" ? newDraft : newPost)(req, res, next),
];

export const validateUpdatePost = [
  fewTags,
  validate([
    param("id").isMongoId().withMessage("Invalid post id"),
    // The model refuses a published post without a title or content
    ...postRules((chain, label, max) => text(chain.optional(), label, max)),
  ]),
];

export const validateMyPosts = validate([
  query("status").optional().isIn(["all", "draft", "published"]).withMessage("Invalid status"),
  ...paging(),
]);

export const validatePostId = validate([
  param("id").isMongoId().withMessage("Invalid post id"),
]);

export const validatePostQuery = validate([
  text(query("search").optional(), "Search", 100),
  text(query("category").optional(), "Category", 50),
  text(query("tag").optional(), "Tag", 30),
  query("author").optional().isMongoId().withMessage("Invalid author id"),
  ...paging(),
]);

export const validateMessage = validate([
  requiredText(body("name"), "Name", 100),
  email(),
  requiredText(body("subject"), "Subject", 200),
  requiredText(body("message"), "Message", 5000),
]);

const messageId = () => param("id").isMongoId().withMessage("Invalid message id");

export const validateMessageId = validate([messageId()]);

export const validateMessageUpdate = validate([
  messageId(),
  body("read").isBoolean({ strict: true }).withMessage("Read must be true or false"),
]);

export const validatePaging = validate(paging());

const commentText = () => requiredText(body("text"), "Comment", 2000);
const commentId = () => param("id").isMongoId().withMessage("Invalid comment id");
const postId = () => param("id").isMongoId().withMessage("Invalid post id");

export const validateComments = validate([postId(), ...paging()]);

export const validateNewComment = validate([
  postId(),
  commentText(),
  body("parent").optional({ values: "null" }).isString().bail().isMongoId().withMessage("Invalid comment id"),
]);

export const validateCommentId = validate([commentId()]);
export const validateCommentUpdate = validate([commentId(), commentText()]);

export const validateReaction = validate([
  postId(),
  param("type").isIn(REACTIONS).withMessage("Invalid reaction"),
]);

export const validateFollow = validate([
  param("type").isIn(["author", "tag"]).withMessage("Invalid type"),
  param("target")
    .trim()
    .isLength({ min: 1, max: 30 })
    .withMessage("Invalid tag")
    .bail()
    .if(param("type").equals("author"))
    .isMongoId()
    .withMessage("Invalid author id"),
]);

const id = () => param("id").isMongoId().withMessage("Invalid id");
const search = () => text(query("search").optional(), "Search", 100);
const categoryName = () => requiredText(body("name"), "Name", 50);

export const validateId = validate([id()]);

export const validateReport = validate([
  body("type").isIn(["Post", "Comment"]).withMessage("Invalid type"),
  body("target").isString().bail().isMongoId().withMessage("Invalid id"),
  body("reason").isIn(REASONS).withMessage("Choose a reason"),
  text(body("note").optional({ values: "null" }), "Note", 500),
]);

export const validateAdminPosts = validate([
  search(),
  query("status").optional().isIn(["all", "hidden"]).withMessage("Invalid status"),
  ...paging(),
]);
export const validatePostHidden = validate([
  id(),
  body("hidden").isBoolean({ strict: true }).withMessage("Hidden must be true or false"),
]);
export const validateAdminUsers = validate([search(), ...paging()]);
export const validateUserUpdate = validate([
  id(),
  body("role").optional().isIn(ROLES).withMessage("Invalid role"),
  body("banned").optional().isBoolean({ strict: true }).withMessage("Banned must be true or false"),
]);
export const validateCategory = validate([categoryName()]);
export const validateCategoryUpdate = validate([id(), categoryName()]);
