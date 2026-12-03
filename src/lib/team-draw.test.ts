import { describe, expect, it } from "vitest";
import { drawTeams } from "./team-draw";

describe("sorteio de times", () => {
  it("coloca um goleiro em cada time", () => {
    const teams = drawTeams(2, 6, [
      { name: "G1", pos: "Goleiro", rating: 6 },
      { name: "G2", pos: "Goleiro", rating: 7 },
      { name: "A1", pos: "Atacante", rating: 8 },
    ], () => 0.5);
    expect(teams[0]?.players.map((player) => player.name)).toContain("G1");
    expect(teams[1]?.players.map((player) => player.name)).toContain("G2");
  });
  it("não excede a capacidade total", () => {
    const players = Array.from({ length: 20 }, (_, index) => ({
      name: `P${index}`,
      pos: index % 2 ? "Meia" : "Defensor",
      rating: 5,
    }));
    const teams = drawTeams(2, 5, players, () => 0.5);
    expect(teams.reduce((total, team) => total + team.players.length, 0)).toBe(10);
  });
  it("valida parâmetros", () => {
    expect(() => drawTeams(0, 6, [])).toThrow();
    expect(() => drawTeams(2, 0, [])).toThrow();
  });
});
