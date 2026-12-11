import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "../config/env";

const s3 = env.STORAGE_DRIVER === "s3" ? new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_ENDPOINT || undefined,
  forcePathStyle: Boolean(env.S3_ENDPOINT),
  credentials: { accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY! },
}) : undefined;

function localPath(key: string) {
  const root = path.resolve(env.STORAGE_PATH);
  const resolved = path.resolve(root, key);
  if (!resolved.startsWith(`${root}${path.sep}`)) throw new Error("Invalid private storage key.");
  return resolved;
}

export async function savePrivateFile(tempPath: string): Promise<string> {
  const key = `${randomUUID()}`;
  if (s3) {
    await s3.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: createReadStream(tempPath) }));
    await fs.unlink(tempPath);
  } else {
    await fs.mkdir(env.STORAGE_PATH, { recursive: true, mode: 0o700 });
    await fs.rename(tempPath, localPath(key));
    await fs.chmod(localPath(key), 0o600);
  }
  return key;
}

export async function readPrivateFile(key: string): Promise<Buffer> {
  if (!s3) return fs.readFile(localPath(key));
  const result = await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  if (!result.Body) throw new Error("Private object storage returned no file body.");
  return Buffer.from(await result.Body.transformToByteArray());
}

export async function deletePrivateFile(key: string): Promise<void> {
  if (s3) await s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  else await fs.unlink(localPath(key)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}
