import { describe, expect, it } from "vitest";
import { clampLimit, DEFAULT_LIMIT, MAX_LIMIT, MIN_LIMIT } from "./match-limit";

describe("limite de participantes", () => {
  it("define o limite padrão entre os valores mínimo e máximo", () => {
    expect(DEFAULT_LIMIT).toBe(24);
    expect(clampLimit(DEFAULT_LIMIT)).toBe(DEFAULT_LIMIT);
    expect(clampLimit(MIN_LIMIT)).toBe(MIN_LIMIT);
    expect(clampLimit(MAX_LIMIT)).toBe(MAX_LIMIT);
  });

  it("limita valores aos extremos", () => {
    expect(clampLimit(1)).toBe(4);
    expect(clampLimit(0)).toBe(MIN_LIMIT);
    expect(clampLimit(-10)).toBe(MIN_LIMIT);
    expect(clampLimit(100)).toBe(40);
  });

  it("arredonda valores intermediários", () => {
    expect(clampLimit(24.6)).toBe(25);
    expect(clampLimit(24.4)).toBe(24);
  });
});
