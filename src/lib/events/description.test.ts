import { describe, expect, it } from "vitest";
import { worthReading } from "./description";

describe("worthReading", () => {
  it("keeps a description that says more than the title", () => {
    expect(worthReading("Hawaii International Conference on System Sciences", "HICSS 2027")).toBe(
      "Hawaii International Conference on System Sciences",
    );
    expect(worthReading("Build things together.", "Long hackathon")).toBe("Build things together.");
  });

  it("leaves out one that only says the title again, whatever the case, marks and year", () => {
    expect(worthReading("Affordable Housing Forum 2027", "Affordable Housing Forum 2027")).toBeUndefined();
    expect(worthReading("Eurographics", "Eurographics 2027")).toBeUndefined();
    expect(worthReading("single-cell analyses.", "CSH Single Cell Analyses 2027")).toBeUndefined();
  });

  it("leaves out one that is missing or has no words", () => {
    expect(worthReading(null, "Talk")).toBeUndefined();
    expect(worthReading(undefined, "Talk")).toBeUndefined();
    expect(worthReading(" … ", "Talk")).toBeUndefined();
  });

  it("compares words of any script", () => {
    expect(worthReading("Конференција о подацима", "Подаци 2027")).toBe("Конференција о подацима");
    expect(worthReading("Подаци", "Подаци 2027")).toBeUndefined();
  });
});
