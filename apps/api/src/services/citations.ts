export const ABSTENTION = "I couldn't find sufficient information in your uploaded documents to answer this question.";

export function validateCitationRefs(answer: string, retrievedRefs: string[]) {
  const matches = [...answer.matchAll(/\[(S\d+)\]/g)].map((match) => match[1]!);
  if (!matches.length || !matches.every((reference) => retrievedRefs.includes(reference))) return false;
  const sentences = answer.split(/(?<=[.!?])\s+/).map((sentence) => sentence.trim()).filter(Boolean);
  return sentences.every((sentence) => /\[S\d+\]/.test(sentence));
}
