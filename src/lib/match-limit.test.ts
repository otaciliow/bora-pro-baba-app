import { describe, expect, it } from "vitest";
import { clampLimit } from "./match-limit";

describe("limite de participantes", () => {
  it("limita valores aos extremos", () => {
    expect(clampLimit(1)).toBe(4);
    expect(clampLimit(100)).toBe(40);
  });

  it("arredonda valores intermediários", () => {
    expect(clampLimit(24.6)).toBe(25);
  });
});
