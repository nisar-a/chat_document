import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";

dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  LLM_PROVIDER: z.enum(["gemini", "ollama"]).default("gemini"),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().default("gemini-2.0-flash"),
  EMBEDDING_PROVIDER: z.enum(["gemini", "ollama"]).default("gemini"),
  EMBEDDING_API_KEY: z.string().optional(),
  EMBEDDING_MODEL: z.string().default("text-embedding-004"),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive(),
  OLLAMA_BASE_URL: z.string().url().default("http://127.0.0.1:11434"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_PATH: z.string().default("./storage"),
  MAX_FILE_SIZE: z.coerce.number().int().positive().default(20 * 1024 * 1024),
  VECTOR_INDEX_NAME: z.string().default("documind_chunks_vector"),
  VECTOR_NUM_CANDIDATES: z.coerce.number().int().positive().default(100),
  VECTOR_LIMIT: z.coerce.number().int().positive().max(20).default(6),
  SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(1).default(0.55),
  COOKIE_SECURE: z.string().default("false"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
});

const result = schema.safeParse(process.env);
if (!result.success) {
  const missing = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  throw new Error(`Invalid environment configuration: ${missing}`);
}

export const env = {
  ...result.data,
  COOKIE_SECURE: result.data.COOKIE_SECURE === "true" || result.data.NODE_ENV === "production",
};

if (env.STORAGE_DRIVER === "s3" && (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY)) {
  throw new Error("S3 storage requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.");
}
