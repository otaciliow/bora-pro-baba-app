import { describe, expect, it } from "vitest";
import { formatBRL, formatDateToMonthLabel } from "./finance";

describe("utilidades financeiras", () => {
  it("formata valores em reais", () => {
    expect(formatBRL(1250)).toBe("R$ 1.250,00");
    expect(formatBRL(0)).toBe("R$ 0,00");
  });
  it("trata valores inválidos", () => {
    expect(formatBRL(Number.NaN)).toBe("R$ 0,00");
  });
  it("converte mês de referência", () => {
    expect(formatDateToMonthLabel("2026-12-01", "fallback")).toBe("Dezembro 2026");
  });
  it("usa fallback para mês inválido", () => {
    expect(formatDateToMonthLabel("2026-13-01", "fallback")).toBe("fallback");
  });
});
