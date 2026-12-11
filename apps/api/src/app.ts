import crypto from "node:crypto";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import multer from "multer";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import mongoose, { Types } from "mongoose";
import { env } from "./config/env";
import { Conversation, Document, DocumentChunk, DocumentVersion, Message, User } from "./models";
import { requireAuth, requireSameOrigin } from "./middleware/auth";
import { asyncRoute, HttpError } from "./utils/errors";
import { checksum, processVersion } from "./services/ingestion";
import { deletePrivateFile, readPrivateFile, savePrivateFile } from "./services/storage";
import { embedText, generateGroundedAnswer } from "./services/providers";
import { validateCitationRefs } from "./services/citations";
import { isLatestUploadSummary, SUMMARY_RETRIEVAL_QUERY } from "./services/chatIntent";

const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
app.use(express.json({ limit: "64kb" }));
app.use(cookieParser());
app.use(requireSameOrigin);

const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
const questionLimit = rateLimit({ windowMs: 60 * 1000, limit: 15, standardHeaders: true, legacyHeaders: false });
const upload = multer({
  dest: path.resolve(env.STORAGE_PATH, ".incoming"),
  limits: { fileSize: env.MAX_FILE_SIZE, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const expectedMime = new Map([
      [".pdf", "application/pdf"],
      [".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
      [".txt", "text/plain"],
      [".md", "text/markdown"],
    ]).get(extension);
    const allowed = expectedMime === file.mimetype || (extension === ".md" && file.mimetype === "text/plain");
    if (allowed) callback(null, true);
    else callback(new HttpError(415, "Only PDF, DOCX, TXT, and Markdown files are accepted."));
  },
});

function currentUser(req: express.Request) {
  if (!req.userId) throw new HttpError(401, "Authentication required.");
  return req.userId;
}
function parseObjectId(value: string | string[] | undefined) {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw new HttpError(404, "Resource not found.");
  return new Types.ObjectId(value);
}
function setSessionCookie(res: express.Response, id: Types.ObjectId) {
  const token = jwt.sign({}, env.JWT_SECRET, { subject: id.toString(), expiresIn: "7d" });
  res.cookie("documind_session", token, { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: "lax", path: "/", maxAge: 7 * 24 * 60 * 60 * 1000 });
}
const authRouter = express.Router();
authRouter.post("/register", authLimit, asyncRoute(async (req, res) => {
  const input = z.object({ name: z.string().trim().min(1).max(100), email: z.string().email().max(254), password: z.string().min(10).max(128), confirmPassword: z.string().min(10).max(128) }).safeParse(req.body);
  if (!input.success) throw new HttpError(400, "Provide a valid name, email, and password (at least 10 characters).");
  if (input.data.password !== input.data.confirmPassword) throw new HttpError(400, "Passwords do not match.");
  const email = input.data.email.toLowerCase();
  if (await User.exists({ email })) throw new HttpError(409, "An account with that email already exists.");
  let user: InstanceType<typeof User>;
  try {
    user = await User.create({ name: input.data.name, email, passwordHash: await bcrypt.hash(input.data.password, 12) });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) throw new HttpError(409, "An account with that email already exists.");
    throw error;
  }
  setSessionCookie(res, user._id);
  res.status(201).json({ user: { id: user.id, name: user.name, email: user.email } });
}));
authRouter.post("/login", authLimit, asyncRoute(async (req, res) => {
  const input = z.object({ email: z.string().email(), password: z.string().min(1).max(128) }).safeParse(req.body);
  if (!input.success) throw new HttpError(400, "Provide a valid email and password.");
  const user = await User.findOne({ email: input.data.email.toLowerCase() }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(input.data.password, user.passwordHash))) throw new HttpError(401, "Email or password is incorrect.");
  setSessionCookie(res, user._id);
  res.json({ user: { id: user.id, name: user.name, email: user.email } });
}));
authRouter.post("/logout", (_req, res) => {
  res.clearCookie("documind_session", { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: "lax", path: "/" });
  res.json({ ok: true });
});
authRouter.get("/me", requireAuth, asyncRoute(async (req, res) => {
  const user = await User.findById(currentUser(req)).select("name email");
  if (!user) throw new HttpError(401, "Authentication required.");
  res.json({ user: { id: user.id, name: user.name, email: user.email } });
}));

const documentRouter = express.Router();
documentRouter.use(requireAuth);
documentRouter.get("/", asyncRoute(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter = { userId: currentUser(req), status: { $nin: ["DELETING", "DELETED"] as const } };
  const [documents, total] = await Promise.all([
    Document.find(filter).select("-checksum").sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Document.countDocuments(filter),
  ]);
  res.json({ documents, page, total, pages: Math.ceil(total / limit) });
}));
documentRouter.get("/:id", asyncRoute(async (req, res) => {
  const document = await Document.findOne({ _id: parseObjectId(req.params.id), userId: currentUser(req), status: { $nin: ["DELETING", "DELETED"] as const } }).select("-checksum").lean();
  if (!document) throw new HttpError(404, "Document not found.");
  res.json({ document });
}));
documentRouter.post("/upload", upload.single("file"), asyncRoute(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Choose a document to upload.");
  const userId = currentUser(req);
  const fs = await import("node:fs/promises");
  const bytes = await fs.readFile(req.file.path);
  const contentHash = checksum(bytes);
  if (await Document.exists({ userId, checksum: contentHash, status: { $nin: ["DELETING", "DELETED"] } })) {
    await fs.unlink(req.file.path);
    throw new HttpError(409, "This document has already been uploaded.");
  }
  const signature = bytes.subarray(0, 8).toString("hex");
  const isPdf = signature.startsWith("25504446");
  const isZip = signature.startsWith("504b0304");
  if ((req.file.mimetype === "application/pdf" && !isPdf) ||
      (req.file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" && !isZip) ||
      (req.file.mimetype === "text/plain" && bytes.includes(0))) {
    await fs.unlink(req.file.path);
    throw new HttpError(415, "The file content does not match its declared format.");
  }
  const storageKey = await savePrivateFile(req.file.path);
  const documentId = new Types.ObjectId();
  const versionId = new Types.ObjectId();
  const originalName = path.basename(req.file.originalname).slice(0, 255);
  try {
    await Document.create({ _id: documentId, userId, name: originalName, originalName, mimeType: req.file.mimetype, fileSize: req.file.size, checksum: contentHash, status: "PROCESSING" });
    await DocumentVersion.create({ _id: versionId, userId, documentId, versionNumber: 1, storageKey, checksum: contentHash, status: "UPLOADED", isCurrent: false });
  } catch (error) {
    await DocumentVersion.deleteMany({ _id: versionId, userId });
    await Document.deleteOne({ _id: documentId, userId });
    await deletePrivateFile(storageKey).catch(() => undefined);
    throw error;
  }
  res.status(202).json({ documentId, status: "PROCESSING" });
  void processVersion(documentId, versionId, userId, req.file.mimetype, storageKey).catch((error: unknown) => {
    console.error("Document ingestion failed", { documentId: documentId.toString() });
  });
}));
documentRouter.post("/:id/replace", upload.single("file"), asyncRoute(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Choose a document to replace with.");
  const documentIdParam = parseObjectId(req.params.id);
  const userId = currentUser(req);
  const owned = await Document.findOne({ _id: documentIdParam, userId, status: { $nin: ["DELETING", "DELETED"] } });
  if (!owned) throw new HttpError(404, "Document not found.");
  const fs = await import("node:fs/promises");
  const bytes = await fs.readFile(req.file.path);
  const signature = bytes.subarray(0, 8).toString("hex");
  if ((req.file.mimetype === "application/pdf" && !signature.startsWith("25504446")) ||
      (req.file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" && !signature.startsWith("504b0304")) ||
      (["text/plain", "text/markdown"].includes(req.file.mimetype) && bytes.includes(0))) {
    await fs.unlink(req.file.path);
    throw new HttpError(415, "The file content does not match its declared format.");
  }
  const versionNumber = (await DocumentVersion.countDocuments({ userId, documentId: owned._id })) + 1;
  const contentHash = checksum(bytes);
  const storageKey = await savePrivateFile(req.file.path);
  let version: InstanceType<typeof DocumentVersion>;
  try {
    version = await DocumentVersion.create({ userId, documentId: owned._id, versionNumber, storageKey, checksum: contentHash, status: "UPLOADED", isCurrent: false });
  } catch (error) {
    await deletePrivateFile(storageKey).catch(() => undefined);
    throw error;
  }
  res.status(202).json({ documentId: owned.id, version: versionNumber, status: "PROCESSING" });
  void processVersion(owned._id, version._id, userId, req.file.mimetype, storageKey).catch((error: unknown) => {
    console.error("Document replacement failed", { documentId: owned.id });
  });
}));
documentRouter.get("/:id/versions", asyncRoute(async (req, res) => {
  const userId = currentUser(req);
  const documentId = parseObjectId(req.params.id);
  const versions = await DocumentVersion.find({ documentId, userId }).select("-storageKey").sort({ versionNumber: -1 }).lean();
  if (!(await Document.exists({ _id: documentId, userId }))) throw new HttpError(404, "Document not found.");
  res.json({ versions });
}));
documentRouter.get("/:id/preview", asyncRoute(async (req, res) => {
  const userId = currentUser(req);
  const document = await Document.findOne({ _id: parseObjectId(req.params.id), userId, status: "COMPLETED" });
  if (!document?.currentVersionId) throw new HttpError(404, "Document preview is not available.");
  const version = await DocumentVersion.findOne({ _id: document.currentVersionId, documentId: document._id, userId, isCurrent: true }).select("+storageKey");
  if (!version) throw new HttpError(404, "Document preview is not available.");
  res.setHeader("Content-Type", document.mimeType);
  res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(document.originalName)}`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(await readPrivateFile(version.storageKey));
}));
documentRouter.delete("/:id", asyncRoute(async (req, res) => {
  const userId = currentUser(req);
  const document = await Document.findOne({ _id: parseObjectId(req.params.id), userId, status: { $ne: "DELETED" } });
  if (!document) throw new HttpError(404, "Document not found.");
  document.status = "DELETING";
  document.deletedAt = document.deletedAt ?? new Date();
  await document.save();
  const versions = await DocumentVersion.find({ documentId: document._id, userId }).select("+storageKey");
  let failed = false;
  for (const version of versions) {
    try { await deletePrivateFile(version.storageKey); } catch { failed = true; }
  }
  if (failed) throw new HttpError(503, "Deletion is pending cleanup; this document is already excluded from search.");
  await DocumentChunk.deleteMany({ documentId: document._id, userId });
  await DocumentVersion.deleteMany({ documentId: document._id, userId });
  await Document.updateOne({ _id: document._id, userId, status: "DELETING" }, { $set: { status: "DELETED" }, $unset: { currentVersionId: 1 } });
  res.status(204).end();
}));

const chatRouter = express.Router();
chatRouter.use(requireAuth);
chatRouter.get("/conversations", asyncRoute(async (req, res) => {
  const conversations = await Conversation.find({ userId: currentUser(req) }).sort({ updatedAt: -1 }).limit(50).lean();
  res.json({ conversations });
}));
chatRouter.get("/conversations/:id", asyncRoute(async (req, res) => {
  const userId = currentUser(req);
  const conversation = await Conversation.findOne({ _id: parseObjectId(req.params.id), userId }).lean();
  if (!conversation) throw new HttpError(404, "Conversation not found.");
  const messages = await Message.find({ conversationId: conversation._id, userId }).sort({ createdAt: 1 }).lean();
  res.json({ conversation, messages });
}));
chatRouter.delete("/conversations/:id", asyncRoute(async (req, res) => {
  const userId = currentUser(req);
  const conversation = await Conversation.findOneAndDelete({ _id: parseObjectId(req.params.id), userId });
  if (!conversation) throw new HttpError(404, "Conversation not found.");
  await Message.deleteMany({ conversationId: conversation._id, userId });
  res.status(204).end();
}));
chatRouter.post("/", questionLimit, asyncRoute(async (req, res) => {
  const userId = currentUser(req);
  const input = z.object({ question: z.string().trim().min(2).max(4000), conversationId: z.string().optional(), documentIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(20).optional() }).safeParse(req.body);
  if (!input.success) throw new HttpError(400, "Provide a valid question and document selection.");
  let conversation;
  if (input.data.conversationId) {
    conversation = await Conversation.findOne({ _id: parseObjectId(input.data.conversationId), userId });
    if (!conversation) throw new HttpError(404, "Conversation not found.");
  } else {
    conversation = await Conversation.create({ userId, title: input.data.question.slice(0, 80) });
  }
  await Message.create({ userId, conversationId: conversation._id, role: "user", content: input.data.question });
  const isLatestSummary = !input.data.documentIds?.length && isLatestUploadSummary(input.data.question);
  const latestCompletedDocument = isLatestSummary ? await Document.findOne({
    userId, status: "COMPLETED", currentVersionId: { $exists: true },
  }).sort({ updatedAt: -1 }).select("_id") : null;
  const targetDocumentIds = input.data.documentIds?.length
    ? input.data.documentIds
    : isLatestSummary
      ? latestCompletedDocument ? [latestCompletedDocument._id] : []
      : undefined;
  const queryVector = await embedText(isLatestSummary ? SUMMARY_RETRIEVAL_QUERY : input.data.question);
  const ownedDocuments = await Document.find({
    userId, status: "COMPLETED", currentVersionId: { $exists: true },
    ...(targetDocumentIds ? { _id: { $in: targetDocumentIds } } : {}),
  }).select("_id currentVersionId name originalName");
  const activeById = new Map(ownedDocuments.map((doc) => [doc._id.toString(), { versionId: doc.currentVersionId!.toString(), name: doc.originalName }]));
  const filter: Record<string, unknown> = {
    userId,
    documentId: { $in: ownedDocuments.map((doc) => doc._id) },
    versionId: { $in: ownedDocuments.map((doc) => doc.currentVersionId) },
  };
  const matches = ownedDocuments.length ? await DocumentChunk.aggregate([
    { $vectorSearch: { index: env.VECTOR_INDEX_NAME, path: "embedding", queryVector, numCandidates: env.VECTOR_NUM_CANDIDATES, limit: env.VECTOR_LIMIT, filter } },
    { $project: { _id: 1, content: 1, documentId: 1, versionId: 1, pageNumber: 1, score: { $meta: "vectorSearchScore" } } },
  ]) : [];
  const currentMatches = matches.filter((match: { documentId: Types.ObjectId; versionId: Types.ObjectId; score: number }) => {
    const active = activeById.get(match.documentId.toString());
    return active?.versionId === match.versionId.toString() && match.score >= env.SIMILARITY_THRESHOLD;
  });
  const sources = currentMatches.map((match: { _id: Types.ObjectId; documentId: Types.ObjectId; content: string; pageNumber?: number }) => ({
    ref: `S${currentMatches.indexOf(match) + 1}`,
    chunkId: match._id.toString(),
    document: activeById.get(match.documentId.toString())?.name ?? "Document",
    pageNumber: match.pageNumber,
    content: match.content,
  }));
  const abstention = "I couldn't find sufficient information in your uploaded documents to answer this question.";
  let answer = abstention;
  if (isLatestSummary && !ownedDocuments.length) {
    const mostRecentDocument = await Document.findOne({
      userId, status: { $nin: ["DELETING", "DELETED"] },
    }).sort({ createdAt: -1 }).select("status");
    if (mostRecentDocument?.status === "PROCESSING" || mostRecentDocument?.status === "UPLOADED") {
      answer = "Your latest upload is still processing. Please wait until it is marked completed in My documents, then ask for the summary again.";
    } else if (mostRecentDocument?.status === "FAILED") {
      answer = "Your latest upload could not be processed. Check its status in My documents, then try uploading it again.";
    }
  }
  if (sources.length) {
    const generated = await generateGroundedAnswer(input.data.question, sources.map(({ ref, document, pageNumber, content }) => ({ ref, document, pageNumber, content })));
    if (validateCitationRefs(generated, sources.map((source) => source.ref))) answer = generated;
    else answer = `I couldn't verify the citations for this response. ${abstention}`;
  }
  const citations = answer === abstention || answer.includes(abstention) ? [] : sources.filter((source) => answer.includes(`[${source.ref}]`));
  const assistantMessage = await Message.create({ userId, conversationId: conversation._id, role: "assistant", content: answer, citations });
  await conversation.save();
  res.json({ conversationId: conversation.id, message: { id: assistantMessage.id, role: "assistant", content: answer, citations } });
}));

app.get("/api/health", (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "unavailable", database: ready ? "connected" : "disconnected" });
});
app.use("/api/auth", authRouter);
app.use("/api/documents", documentRouter);
app.use("/api/chat", chatRouter);
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof multer.MulterError) return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: error.code === "LIMIT_FILE_SIZE" ? "File exceeds the upload size limit." : "Upload could not be accepted." });
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error instanceof Error && error.name === "ValidationError") return res.status(400).json({ error: "Request validation failed." });
  const errorId = crypto.randomUUID();
  console.error("Unhandled API error", { errorId, type: error instanceof Error ? error.name : "unknown" });
  res.status(500).json({ error: "An unexpected error occurred.", errorId });
});

export default app;
