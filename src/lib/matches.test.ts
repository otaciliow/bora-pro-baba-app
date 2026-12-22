import { describe, expect, it } from "vitest";
import { matchDate, validateMatch } from "./matches";

describe("regras de partidas", () => {
  const now = new Date("2026-12-03T12:00:00");

  it("valida uma partida futura", () => {
    expect(validateMatch({ date: "2026-12-04", time: "20:30", location: "  Arena  " }, now)).toEqual({
      date: "2026-12-04",
      time: "20:30",
      location: "Arena",
    });
  });

  it("rejeita data ou horário no passado", () => {
    expect(() => validateMatch({ date: "2026-12-02", time: "20:30", location: "Arena" }, now))
      .toThrow("Escolha uma data e um horário futuros.");
  });

  it("rejeita partida no mesmo instante de referência", () => {
    expect(() => validateMatch({ date: "2026-12-03", time: "12:00", location: "Arena" }, now))
      .toThrow("Escolha uma data e um horário futuros.");
  });

  it("rejeita data, horário e local fora do formato esperado", () => {
    expect(() => validateMatch({ date: "04/12/2026", time: "20:30", location: "Arena" }, now)).toThrow();
    expect(() => validateMatch({ date: "2026-12-04", time: "25:30", location: "Arena" }, now)).toThrow();
    expect(() => validateMatch({ date: "2026-12-04", time: "20:30", location: "   " }, now)).toThrow();
    expect(() => validateMatch({ date: "2026-12-04", time: "20:30", location: "A".repeat(161) }, now)).toThrow();
  });

  it("constrói a data a partir da data e hora", () => {
    expect(matchDate({ date: "2026-12-04", time: "20:30", location: "Arena" }).getHours()).toBe(20);
  });
});
