export type DrawPosition = "Goleiro" | "Defensor" | "Meia" | "Atacante" | "Linha" | string;

export type DrawPlayer = {
  name: string;
  pos: DrawPosition;
  rating: number;
  guest?: boolean;
};

export type DrawTeam = {
  letter: string;
  players: DrawPlayer[];
  avg: number;
};

export function drawTeams(
  teamCount: number,
  perTeam: number,
  all: DrawPlayer[],
  random: () => number = Math.random,
): DrawTeam[] {
  if (!Number.isInteger(teamCount) || teamCount < 1) throw new Error("O número de times deve ser positivo.");
  if (!Number.isInteger(perTeam) || perTeam < 1) throw new Error("O número de atletas por time deve ser positivo.");

  const pool = all.slice(0, teamCount * perTeam);
  const teams: { players: DrawPlayer[] }[] = Array.from({ length: teamCount }, () => ({ players: [] }));

  pool.filter((player) => player.pos === "Goleiro").forEach((keeper, index) => {
    const team = teams[index % teamCount];
    if (team && team.players.length < perTeam) team.players.push(keeper);
  });

  const others = pool
    .filter((player) => player.pos !== "Goleiro")
    .map((player) => ({ player, key: player.rating + random() * 0.9 }))
    .sort((a, b) => b.key - a.key);

  for (const { player } of others) {
    let target: { players: DrawPlayer[] } | null = null;
    let targetAvg = 0;
    for (const team of teams) {
      if (team.players.length >= perTeam) continue;
      const avg = team.players.length
        ? team.players.reduce((sum, item) => sum + item.rating, 0) / team.players.length
        : 0;
      if (
        target === null ||
        team.players.length < target.players.length ||
        (team.players.length === target.players.length && avg < targetAvg)
      ) {
        target = team;
        targetAvg = avg;
      }
    }
    if (!target) break;
    target.players.push(player);
  }

  return teams.map((team, index) => {
    const players = [...team.players].sort((a, b) => {
      if (a.pos !== b.pos) return a.pos === "Goleiro" ? -1 : 1;
      return b.rating - a.rating;
    });
    const avg = players.length
      ? players.reduce((sum, player) => sum + player.rating, 0) / players.length
      : 0;
    return { letter: String.fromCharCode(65 + index), players, avg };
  });
}
