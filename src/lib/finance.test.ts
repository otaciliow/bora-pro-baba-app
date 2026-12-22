import { describe, expect, it } from "vitest";
import { formatBRL, formatDateToMonthLabel } from "./finance";

describe("utilidades financeiras", () => {
  it("formata valores em reais", () => {
    expect(formatBRL(1250)).toBe("R$ 1.250,00");
    expect(formatBRL(0)).toBe("R$ 0,00");
    expect(formatBRL(1234567.89)).toBe("R$ 1.234.567,89");
    expect(formatBRL(-45.5)).toBe("R$ -45,50");
  });
  it("trata valores inválidos", () => {
    expect(formatBRL(Number.NaN)).toBe("R$ 0,00");
    expect(formatBRL(Number.POSITIVE_INFINITY)).toBe("R$ 0,00");
  });
  it("converte mês de referência", () => {
    expect(formatDateToMonthLabel("2026-12-01", "fallback")).toBe("Dezembro 2026");
    expect(formatDateToMonthLabel("2026-01", "fallback")).toBe("Janeiro 2026");
  });
  it("usa fallback para mês inválido ou ausente", () => {
    expect(formatDateToMonthLabel("2026-13-01", "fallback")).toBe("fallback");
    expect(formatDateToMonthLabel("2026-abc-01", "fallback")).toBe("fallback");
    expect(formatDateToMonthLabel("", "fallback")).toBe("fallback");
  });
  it("preserva referências sem separador de mês", () => {
    expect(formatDateToMonthLabel("Mês atual", "fallback")).toBe("Mês atual");
  });
});
