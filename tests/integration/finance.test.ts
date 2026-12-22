import { describe, expect, it } from "vitest";
import { formatBRL, formatDateToMonthLabel } from "../../src/lib/finance";

describe("exibição do histórico financeiro", () => {
  it("formata referências e valores dos pagamentos para exibição", () => {
    const payments = [
      { referenceMonth: "2026-01-01", amount: 1250 },
      { referenceMonth: "2026-02-01", amount: 99.9 },
    ];

    const rows = payments.map(
      ({ referenceMonth, amount }) =>
        `${formatDateToMonthLabel(referenceMonth, "Mês atual")} · ${formatBRL(amount)}`,
    );

    expect(rows).toEqual([
      "Janeiro 2026 · R$ 1.250,00",
      "Fevereiro 2026 · R$ 99,90",
    ]);
  });
});
