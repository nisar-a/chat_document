# DocuMind AI

**Your documents. Your knowledge. One conversation.**

DocuMind is a TypeScript monorepo for private document upload and question-answering. It extracts PDF/DOCX/TXT/Markdown text, indexes chunk embeddings in MongoDB Atlas Vector Search, and returns answers with server-validated references to retrieved source excerpts.

> **Scope note:** This is a working initial vertical slice, not a claim that every feature in the assignment brief is production-complete. Current limitations—including lack of OCR, S3-only cloud-native operations, processing queue guarantees, account deletion, and streaming responses—are called out below.

## What works

- Email/password registration and login with bcrypt hashes and an HTTP-only JWT cookie.
- Per-user ownership filters for document, conversation, message, version, and vector queries.
- Private local storage for development and private S3-compatible storage through the AWS SDK.
- PDF page-aware text extraction, DOCX text extraction, TXT and Markdown ingestion.
- Background ingestion, chunk embeddings, processing statuses, duplicate checksum checks, and replacement versions.
- Atlas `$vectorSearch` retrieval constrained by user, selected owned documents, and their active version IDs.
- Ollama and Gemini embedding/generation providers, configurable embedding dimension, abstention, and citation-reference validation.
- “Summarize my latest upload” targets the user's latest completed document version and returns its verified source references.
- Responsive landing, auth, dashboard, document library, conversation, and account-settings screens.
- Authenticated preview, document deletion, conversation history/deletion, and version list APIs.

## Stack and architecture

```text
Browser (Next.js App Router, React, TypeScript)
    │ credentialed REST requests
    ▼
Express + TypeScript ── JWT cookie / Zod / upload validation
    ├── Private storage (local filesystem or S3-compatible object store)
    ├── MongoDB Atlas / Mongoose (users, documents, versions, chunks, chats)
    └── Local Ollama or Gemini (embeddings + grounded generation)

Upload → validate/checksum → private object → extract → chunk → embed
       → MongoDB chunk records → activate processed version

Question → query embedding → Atlas $vectorSearch (ownership/current-version
          filters) → threshold → grounded model response → citation check
          → persist user and assistant messages
```

### Data model

`User`, `Document`, `DocumentVersion`, `DocumentChunk`, `Conversation`, and `Message` are Mongoose models in `apps/api/src/models/index.ts`. Sensitive reads filter by the verified `req.userId`; clients cannot supply an owner ID. A document replacement is ingested as a new version while the old current version stays searchable. Once the new version is embedded, a MongoDB transaction switches the current pointer and current flags. Atlas transactions require a replica set (Atlas provides this).

## Requirements and configuration

- Node.js 20.9+ and npm 10+.
- MongoDB Atlas cluster with network access from the API and Vector Search support.
- Local Ollama installation with the configured chat and embedding models (recommended for local use), or Gemini API keys.
- For production storage, an S3-compatible bucket and restricted credentials (optional for local development).

Copy `.env.example` to `.env`. Set these to start the API and use registration/login:

```dotenv
DATABASE_URL=mongodb+srv://...
JWT_SECRET=<at-least-32-random-bytes>
EMBEDDING_DIMENSIONS=768
```

For local AI without provider API keys, install Ollama and download the selected models:

```powershell
ollama pull gemma3:4b
ollama pull nomic-embed-text
```

The `.env.example` selects Ollama at `http://127.0.0.1:11434`; keep Ollama running while using ingestion or chat. `nomic-embed-text` returns 768-dimensional vectors, matching the example setting. If using Gemini instead, set both provider variables to `gemini` and provide `LLM_API_KEY` and `EMBEDDING_API_KEY`. Registration needs the database and JWT settings, not AI keys.

The embedding response is checked against `EMBEDDING_DIMENSIONS` before storage. Do not change the embedding model or dimensions while old vectors remain; re-embed all retained documents and update the Atlas index together. Keys are never sent to or embedded in the frontend.

## MongoDB Atlas Vector Search setup

Create a Search index on the `documentchunks` collection (Mongoose's default collection name). Name it to match `VECTOR_INDEX_NAME`. Example JSON definition for `nomic-embed-text` (768 dimensions):

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
    { "type": "filter", "path": "userId" },
    { "type": "filter", "path": "documentId" },
    { "type": "filter", "path": "versionId" }
  ]
}
```

The configured index dimension must equal the actual provider output and `EMBEDDING_DIMENSIONS`. Atlas index changes are asynchronous: wait for the index to become queryable before testing chat. This app deliberately does not pretend a local MongoDB instance provides Atlas Vector Search. Changing embedding models requires re-embedding every indexed document, even when dimensions happen to match.

## Run locally

```bash
npm install
cp .env.example .env
# Configure Atlas and provider credentials, and create the vector index.
npm run dev
```

Web: `http://localhost:3000` · API: `http://localhost:4000/api/health`

Build and checks:

```bash
npm run typecheck
npm test
npm run build
```

`docker compose up --build` runs web and API against the configured Atlas connection. The `.env` file is required for Compose. Local storage is mounted in a named volume when `STORAGE_DRIVER=local`; set `STORAGE_DRIVER=s3` and the S3 variables for private object storage. The web container currently uses the Next dev server command, so build a deployment-specific optimized image/server before public production deployment.

## REST endpoints

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `POST /api/documents/upload` (`file` multipart field), `GET /api/documents`, `GET /api/documents/:id/versions`
- `POST /api/documents/:id/replace`, `GET /api/documents/:id/preview`, `DELETE /api/documents/:id`
- `POST /api/chat` (`question`, optional `conversationId` and `documentIds`)
- `GET /api/chat/conversations`, `GET /api/chat/conversations/:id`, `DELETE /api/chat/conversations/:id`
- `GET /api/health`

API responses intentionally avoid returning storage keys, raw embeddings, or password hashes.

## Ingestion, retrieval, and evidence

Uploads stream to a private temporary directory with a strict size cap, receive a SHA-256 checksum, have their declared type checked against basic signatures, then move to private storage. Extraction creates page-numbered PDF text and whole-document text for DOCX/TXT/MD. Chunking targets about 800 tokens by a rough character-size approximation with overlap; it is not a tokenizer-aware semantic chunker. Embedding calls are validated and chunk records are stored in MongoDB. The upload returns `202` while ingestion continues.

At query time, the backend creates the vector filter only from the verified user and the database-loaded documents that are completed and owned by that user. It passes user/document/current-version constraints *inside* `$vectorSearch`, then rechecks version associations and the configured score threshold. Citations are generated by the server from retrieved chunks; generated reference labels are checked against the exact retrieved set, and answers containing uncited sentences are rejected. This validates citation identity and syntax, not the semantic entailment of every model-generated claim; human review remains important for consequential use.

## Privacy and security

- JWT is held in an HTTP-only, SameSite=Lax cookie, with Secure enabled in production.
- Credentialed CORS is restricted to `WEB_ORIGIN`; write requests with a different browser Origin are denied.
- Authentication and chat have rate limits; upload size/type, request shapes, and account inputs are validated.
- Object names are random IDs and never exposed. Preview requires ownership and no-store caching.
- Vector filters include the authenticated owner; active versions are rechecked after retrieval.
- Logs do not include document text, chat content, credentials, or provider responses.

## Versions and deletion

Replacement processing does not change the current pointer until the replacement finishes embedding. A failure leaves the prior current version intact. Document deletion first marks the record `DELETING`; searches filter to `COMPLETED`, so content is excluded immediately. It then deletes stored objects, chunks, and versions. If object removal fails, the document remains `DELETING` and the API returns `503` rather than claiming success. **A scheduled cleanup/retry worker is not yet included**, so operators must investigate and retry pending deletions. Atlas vector search index updates are asynchronous; the record-level filters prevent logically deleted or stale chunks being returned while physical index synchronization catches up.

Deletion from the active database/object bucket does not mean immediate erasure from provider backups, snapshots, or infrastructure-level backups. Retention depends on the configured vendors and backup policies.

## Tests

`npm test` currently runs focused citation-validation tests. The API can also be exercised against an isolated Atlas test database, but a full automated cross-user, upload, ingestion, version, deletion, and live-provider acceptance suite has not yet been implemented. Configure test credentials and isolate the test database before adding/running those workflows. Do not use a production database for tests.

## Sample PDF

The repository includes [Northstar-Demo-Leave-Policy.pdf](./sample-documents/Northstar-Demo-Leave-Policy.pdf), an original, fictional two-page policy for testing upload, page-aware extraction, citations, and abstention. Try asking how many annual-leave days employees receive (page 1), how many paid sick-leave days they receive (page 2), and a question about a policy the sample does not cover.

## Limitations, product risks, and next steps

- Scanned PDFs have no OCR; image-only pages will fail with a visible failed processing state.
- Complex PDF tables, columns, and DOCX page boundaries are not faithfully reconstructed.
- The in-process background execution has no durable job queue or retry/recovery worker; restart during ingestion can leave a version pending.
- Atlas transaction support is required for atomic version activation.
- Citation validation confirms source IDs and requires citation-bearing sentences, but cannot prove semantic entailment.
- No token-level response streaming, reranking, conversation follow-up context in prompts, editable profile, account deletion, or web document viewer with highlighting yet.
- A demo video is not included. The sample policy is fictional and must not be used as real HR or legal guidance.
- Highest product risks are extraction quality, prompt/model errors, live provider availability and cost, Atlas index drift, durable job recovery, backup erasure expectations, and secure secret/network configuration.

Future work: durable worker queue and retry outbox, OCR, tokenizer-aware/table-aware extraction, semantic entailment evaluation, reranking, streaming, complete integration/security tests, and account lifecycle controls.
