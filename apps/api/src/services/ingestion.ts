import crypto from "node:crypto";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { Types } from "mongoose";
import { Document, DocumentChunk, DocumentVersion } from "../models";
import { env } from "../config/env";
import { embedText } from "./providers";
import { deletePrivateFile, readPrivateFile } from "./storage";

type ExtractedPage = { content: string; pageNumber?: number };

async function extract(file: Buffer, mimeType: string): Promise<ExtractedPage[]> {
  if (mimeType === "application/pdf") {
    const parser = new PDFParse({ data: file });
    try {
      const result = await parser.getText();
      return result.pages
        .map((page) => ({ content: page.text.replace(/\s+/g, " ").trim(), pageNumber: page.num }))
        .filter((page) => page.content);
    } finally {
      await parser.destroy();
    }
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const result = await mammoth.extractRawText({ buffer: file });
    return [{ content: result.value }];
  }
  return [{ content: file.toString("utf8") }];
}

function makeChunks(pages: ExtractedPage[]) {
  const chunks: Array<{ content: string; pageNumber?: number; chunkIndex: number }> = [];
  let chunkIndex = 0;
  const targetChars = 3200;
  const overlapChars = 600;
  const append = (content: string, pageNumber?: number) => {
    chunks.push({ content: content.trim(), pageNumber, chunkIndex: chunkIndex++ });
  };
  for (const page of pages) {
    const paragraphs = page.content.split(/\n{2,}|(?<=\.)\s+(?=[A-Z0-9])/).map((part) => part.trim()).filter(Boolean);
    let text = "";
    for (const paragraph of paragraphs) {
      if (paragraph.length > targetChars) {
        if (text.trim()) append(text, page.pageNumber);
        text = "";
        let start = 0;
        while (start < paragraph.length) {
          let end = Math.min(start + targetChars, paragraph.length);
          if (end < paragraph.length) {
            const boundary = paragraph.lastIndexOf(" ", end);
            if (boundary > start + targetChars * 0.8) end = boundary;
          }
          append(paragraph.slice(start, end), page.pageNumber);
          if (end === paragraph.length) break;
          start = Math.max(start + 1, end - overlapChars);
        }
        continue;
      }
      if (text && text.length + paragraph.length + 1 > targetChars) {
        append(text, page.pageNumber);
        const keep = Math.min(overlapChars, Math.max(0, targetChars - paragraph.length - 1));
        text = text.slice(-keep);
      }
      text += `${text ? " " : ""}${paragraph}`;
    }
    if (text.trim()) append(text, page.pageNumber);
  }
  return chunks;
}

export async function processVersion(documentId: Types.ObjectId, versionId: Types.ObjectId, userId: Types.ObjectId, mimeType: string, storageKey: string) {
  try {
    await DocumentVersion.updateOne({ _id: versionId, documentId, userId }, { $set: { status: "PROCESSING" } });
    const file = await readPrivateFile(storageKey);
    const parts = makeChunks(await extract(file, mimeType));
    if (!parts.length) throw new Error("No extractable text was found in the document.");
    const records = [];
    for (const part of parts) {
      const embedding = await embedText(part.content);
      records.push({ ...part, userId, documentId, versionId, embedding, metadata: { mimeType } });
    }
    await DocumentChunk.deleteMany({ userId, documentId, versionId });
    await DocumentChunk.insertMany(records, { ordered: true });
    const version = await DocumentVersion.findOneAndUpdate(
      { _id: versionId, documentId, userId, status: "PROCESSING" },
      { $set: { status: "COMPLETED" } },
      { new: true },
    );
    if (!version) throw new Error("Document version changed while it was being processed.");

    const session = await Document.startSession();
    try {
      await session.withTransaction(async () => {
        const ownedDoc = await Document.findOne({ _id: documentId, userId, status: { $nin: ["DELETING", "DELETED"] } }).session(session);
        if (!ownedDoc) throw new Error("Document is no longer available.");
        await DocumentVersion.updateMany({ documentId, userId, isCurrent: true }, { $set: { isCurrent: false } }, { session });
        await DocumentVersion.updateOne({ _id: versionId, documentId, userId, status: "COMPLETED" }, { $set: { isCurrent: true } }, { session });
        ownedDoc.currentVersionId = versionId;
        ownedDoc.status = "COMPLETED";
        await ownedDoc.save({ session });
      });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    await DocumentVersion.updateOne({ _id: versionId, documentId, userId }, { $set: { status: "FAILED" } });
    const document = await Document.findOne({ _id: documentId, userId });
    if (document && !document.currentVersionId) {
      await Document.updateOne({ _id: documentId, userId }, { $set: { status: "FAILED" } });
    }
    await DocumentChunk.deleteMany({ userId, documentId, versionId });
    await deletePrivateFile(storageKey).catch(() => undefined);
    throw error;
  }
}

export function checksum(file: Buffer) {
  return crypto.createHash("sha256").update(file).digest("hex");
}

