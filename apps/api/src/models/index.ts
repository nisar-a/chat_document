import mongoose, { Schema, Types } from "mongoose";

const options = { timestamps: true, versionKey: false as const };

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
}

const userSchema = new Schema<IUser>({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
}, options);

export const User = mongoose.model<IUser>("User", userSchema);

export type ProcessingStatus = "UPLOADED" | "PROCESSING" | "COMPLETED" | "FAILED" | "DELETING" | "DELETED";
export interface IDocument {
  userId: Types.ObjectId;
  name: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  checksum: string;
  status: ProcessingStatus;
  currentVersionId?: Types.ObjectId;
  deletedAt?: Date;
}
const documentSchema = new Schema<IDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 255 },
  originalName: { type: String, required: true, maxlength: 255 },
  mimeType: { type: String, required: true },
  fileSize: { type: Number, required: true, min: 0 },
  checksum: { type: String, required: true },
  status: { type: String, enum: ["UPLOADED", "PROCESSING", "COMPLETED", "FAILED", "DELETING", "DELETED"], required: true, index: true },
  currentVersionId: { type: Schema.Types.ObjectId, ref: "DocumentVersion" },
  deletedAt: Date,
}, options);
documentSchema.index({ userId: 1, checksum: 1 });
documentSchema.index({ userId: 1, status: 1, updatedAt: -1 });
export const Document = mongoose.model<IDocument>("Document", documentSchema);

export interface IDocumentVersion {
  userId: Types.ObjectId;
  documentId: Types.ObjectId;
  versionNumber: number;
  storageKey: string;
  checksum: string;
  status: ProcessingStatus;
  isCurrent: boolean;
}
const versionSchema = new Schema<IDocumentVersion>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true, index: true },
  versionNumber: { type: Number, required: true },
  storageKey: { type: String, required: true, select: false },
  checksum: { type: String, required: true },
  status: { type: String, enum: ["UPLOADED", "PROCESSING", "COMPLETED", "FAILED", "DELETING", "DELETED"], required: true },
  isCurrent: { type: Boolean, default: false, index: true },
}, options);
versionSchema.index({ userId: 1, documentId: 1, versionNumber: 1 }, { unique: true });
export const DocumentVersion = mongoose.model<IDocumentVersion>("DocumentVersion", versionSchema);

export interface IDocumentChunk {
  userId: Types.ObjectId;
  documentId: Types.ObjectId;
  versionId: Types.ObjectId;
  content: string;
  embedding: number[];
  pageNumber?: number;
  chunkIndex: number;
  metadata: Record<string, unknown>;
}
const chunkSchema = new Schema<IDocumentChunk>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true },
  versionId: { type: Schema.Types.ObjectId, ref: "DocumentVersion", required: true },
  content: { type: String, required: true },
  embedding: { type: [Number], required: true, select: false },
  pageNumber: Number,
  chunkIndex: { type: Number, required: true },
  metadata: { type: Schema.Types.Mixed, default: {} },
}, options);
chunkSchema.index({ userId: 1, documentId: 1, versionId: 1, chunkIndex: 1 }, { unique: true });
chunkSchema.index({ userId: 1, documentId: 1, versionId: 1 });
export const DocumentChunk = mongoose.model<IDocumentChunk>("DocumentChunk", chunkSchema);

const conversationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true, maxlength: 200 },
}, options);
conversationSchema.index({ userId: 1, updatedAt: -1 });
export const Conversation = mongoose.model("Conversation", conversationSchema);

const messageSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  conversationId: { type: Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
  role: { type: String, enum: ["user", "assistant"], required: true },
  content: { type: String, required: true },
  citations: { type: [Schema.Types.Mixed], default: [] },
}, options);
messageSchema.index({ userId: 1, conversationId: 1, createdAt: 1 });
export const Message = mongoose.model("Message", messageSchema);
