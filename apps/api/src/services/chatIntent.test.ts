import { describe, expect, it } from "vitest";
import { isLatestUploadSummary } from "./chatIntent";

describe("latest upload summary intent", () => {
  it("recognizes the suggested summary request", () => {
    expect(isLatestUploadSummary("Summarize my latest upload")).toBe(true);
    expect(isLatestUploadSummary("Give me an overview of my most recent document")).toBe(true);
  });

  it("does not redirect specific questions to the latest document", () => {
    expect(isLatestUploadSummary("How many sick-leave days are allowed?")).toBe(false);
  });
});
