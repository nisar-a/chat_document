export const SUMMARY_RETRIEVAL_QUERY =
  "Main topics, key facts, important dates, requirements, decisions, and summary points in the document";

export function isLatestUploadSummary(question: string) {
  return /\b(?:summari[sz]e|summary|overview|key points)\b/i.test(question) &&
    /\b(?:latest|most recent|recent|last)\b/i.test(question) &&
    /\b(?:upload|document|file)\b/i.test(question);
}
