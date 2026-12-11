import mongoose from "mongoose";
import { env } from "./config/env";
import app from "./app";

async function start() {
  await mongoose.connect(env.DATABASE_URL);
  app.listen(env.API_PORT, () => console.log(`DocuMind API listening on port ${env.API_PORT}`));
}

void start().catch((error: unknown) => {
  console.error("API startup failed", error instanceof Error ? error.name : "unknown error");
  process.exitCode = 1;
});
