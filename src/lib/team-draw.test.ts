import { describe, expect, it } from "vitest";
import { drawTeams, type DrawPlayer } from "./team-draw";

const makeOutfield = (count: number, startRating = 6): DrawPlayer[] => {
  const positions= ["Defensor", "Meia", "Atacante"] as const;
  return Array.from({ length: count }, (_, i) => ({
    name: `Linha${i + 1}`,
    pos: positions[i % positions.length]!,
    rating: Number((startRating + ((i * 7) % 4) * 0.5).toFixed(1)),
  }));
}

describe("sorteio de times", () => {
  it("valida parâmetros inválidos ou não inteiros", () => {
    expect(() => drawTeams(0, 6, [])).toThrow();
    expect(() => drawTeams(-1, 6, [])).toThrow();
    expect(() => drawTeams(1.5, 6, [])).toThrow();
    expect(() => drawTeams(2, 0, [])).toThrow();
    expect(() => drawTeams(2, -3, [])).toThrow();
  })

  it("retorna times vazios quando não há atletas", () => {
    const teams = drawTeams(4, 8, [], () => 0.5);
    expect(teams).toHaveLength(4);
    expect(teams.every((t) => t.players.length === 0 && t.avg === 0)).toBe(true);
  })

  it("preenche os times sequencialmente (A -> B -> C -> D) sem abrir time extra antes da hora", () => {
    const players = makeOutfield(10);
    const teams = drawTeams(4, 8, players, () => 0.5);

    const outfieldCount = (letter: string) => teams.find((t) => t.letter === letter)?.players.filter((p) => p.pos !== "Goleiro").length ?? 0;

    expect(outfieldCount("A")).toBe(8);
    expect(outfieldCount("B")).toBe(2);
    expect(outfieldCount("C")).toBe(0);
    expect(outfieldCount("D")).toBe(0);
  })

  it("não conta goleiros no limite perTeam de linha", () => {
    const players: DrawPlayer[] = [
      { name: "GK1", pos: "Goleiro", rating: 7 },
      { name: "GK2", pos: "Goleiro", rating: 6 },
      ...makeOutfield(10),
    ];

    const teams = drawTeams(2, 8, players, () => 0.5);
    const totalAllocated = teams.reduce((sum, t) => sum + t.players.length, 0);

    expect(totalAllocated).toBe(12);
    expect(teams[0]?.players.filter((p) => p.pos !== "Goleiro")).toHaveLength(8);
    expect(teams[0]?.players.filter((p) => p.pos === "Goleiro")).toHaveLength(1);
    expect(teams[1]?.players.filter((p) => p.pos === "Goleiro")).toHaveLength(1);
  })

  it("respeita o limite máximo de 3 atletas da mesma posição por time", () => {
    const players: DrawPlayer[] = [
      ...Array.from({ length: 6 }, (_, i) => ({
        name: `ATK${i + 1}`,
        pos: "Atacante" as const,
        rating: 7,
      })),
      ...Array.from({ length: 2 }, (_, i) => ({
        name: `MID${i + 1}`,
        pos: "Meia" as const,
        rating: 7,
      })),
    ];

    const teams = drawTeams(2, 4, players, () => 0.5);

    for (const team of teams) {
      const attackers = team.players.filter((p) => p.pos === "Atacante").length;
      expect(attackers).toBeLessThanOrEqual(3);
    }
  });

  it("mantém as médias dos times ativos equilibradas", () => {
    const players: DrawPlayer[] = [
      { name: "P1", pos: "Atacante", rating: 9.0 },
      { name: "P2", pos: "Atacante", rating: 8.5 },
      { name: "P3", pos: "Meia", rating: 8.0 },
      { name: "P4", pos: "Meia", rating: 7.5 },
      { name: "P5", pos: "Defensor", rating: 6.0 },
      { name: "P6", pos: "Defensor", rating: 5.5 },
      { name: "P7", pos: "Atacante", rating: 5.0 },
      { name: "P8", pos: "Defensor", rating: 4.5 },
    ]

    const teams = drawTeams(2, 4, players, () => 0.2);
    const avgs = teams.map((t) => t.avg);
    const spread = Math.max(...avgs) - Math.min(...avgs);

    expect(spread).toBeLessThan(0.8);
  });

  it("ordena os jogadores por posição (Goleiro -> Defensor -> Meia -> Atacante) e depois por rating", () => {
    const players: DrawPlayer[] = [
      { name: "A_Baixo", pos: "Atacante", rating: 6 },
      { name: "A_Alto", pos: "Atacante", rating: 9 },
      { name: "M_Unico", pos: "Meia", rating: 7 },
      { name: "D_Unico", pos: "Defensor", rating: 8 },
      { name: "G_Unico", pos: "Goleiro", rating: 7 },
    ];

    const teams = drawTeams(1, 5, players, () => 0.1);
    const namesInOrder = teams[0]?.players.map((p) => p.name);

    expect(namesInOrder).toEqual([
      "G_Unico",
      "D_Unico",
      "M_Unico",
      "A_Alto",
      "A_Baixo",
    ])
  })
});
