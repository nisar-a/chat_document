import { describe, expect, it } from "vitest";
import { validateCitationRefs } from "./citations";

describe("citation reference validation", () => {
  it("accepts citations only when every reference is retrieved", () => {
    expect(validateCitationRefs("Notice is 60 days [S1].", ["S1"])).toBe(true);
    expect(validateCitationRefs("Notice is 60 days [S2].", ["S1"])).toBe(false);
    expect(validateCitationRefs("No cited support.", ["S1"])).toBe(false);
    expect(validateCitationRefs("Notice is 60 days [S1]. The agreement is recent.", ["S1"])).toBe(false);
  });
});
