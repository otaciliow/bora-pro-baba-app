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
  if (!Number.isInteger(teamCount) || teamCount < 1) {
    throw new Error("O número de times deve ser positivo.");
  }
  if (!Number.isInteger(perTeam) || perTeam < 1) {
    throw new Error("O número de atletas por time deve ser positivo.");
  }

  const pool = all.slice(0, teamCount * perTeam);
  const totalPlayers = pool.length;

  const getAvg = (players: DrawPlayer[]) =>
    players.length
      ? players.reduce((sum, item) => sum + item.rating, 0) / players.length
      : 0;

  const overallAvg = totalPlayers ? getAvg(pool) : 0;

  const teams: { players: DrawPlayer[]; capacity: number }[] = Array.from(
    { length: teamCount },
    (_, index) => ({
      players: [],
      capacity: Math.max(0, Math.min(perTeam, totalPlayers - index * perTeam)),
    }),
  );

  const assignGroup = (predicate: (player: DrawPlayer) => boolean) => {
    const group = pool
      .filter(predicate)
      .map((player) => ({ player, key: player.rating + random() * 0.9 }))
      .sort((a, b) => b.key - a.key);

    for (const { player } of group) {
      let bestTeam: (typeof teams)[number] | null = null;
      let bestScore = Infinity;

      for (const team of teams) {
        if (team.players.length >= team.capacity) continue;

        const nextPlayers = [...team.players, player];
        const nextAvg = getAvg(nextPlayers);
        const distFromOverall = Math.abs(nextAvg - overallAvg);
        const score = distFromOverall + nextAvg * 0.01 + team.players.length * 0.001;

        if (score < bestScore) {
          bestScore = score;
          bestTeam = team;
        }
      }

      if (!bestTeam) break;
      bestTeam.players.push(player);
    }
  };

  assignGroup((player) => player.pos === "Goleiro");
  assignGroup((player) => player.pos !== "Goleiro");

  const activeTeams = teams.filter((team) => team.capacity > 0);
  const getSpread = () => {
    const avgs = activeTeams.map((team) => getAvg(team.players));
    return Math.max(...avgs) - Math.min(...avgs);
  };

  for (let pass = 0; pass < 150; pass++) {
    let improved = false;
    let currentSpread = getSpread();

    for (let i = 0; i < activeTeams.length; i++) {
      for (let j = i + 1; j < activeTeams.length; j++) {
        const teamA = activeTeams[i];
        const teamB = activeTeams[j];
        if (!teamA || !teamB) continue;

        for (let idxA = 0; idxA < teamA.players.length; idxA++) {
          for (let idxB = 0; idxB < teamB.players.length; idxB++) {
            const playerA = teamA.players[idxA];
            const playerB = teamB.players[idxB];
            if (!playerA || !playerB) continue;

            if ((playerA.pos === "Goleiro") !== (playerB.pos === "Goleiro")) {
              continue;
            }

            teamA.players[idxA] = playerB;
            teamB.players[idxB] = playerA;

            const nextSpread = getSpread();
            if (nextSpread + 1e-9 < currentSpread) {
              currentSpread = nextSpread;
              improved = true;
            } else {
              teamA.players[idxA] = playerA;
              teamB.players[idxB] = playerB;
            }
          }
        }
      }
    }

    if (!improved) break;
  }

  return teams.map((team, index) => {
    const players = [...team.players].sort((a, b) => {
      if (a.pos !== b.pos) return a.pos === "Goleiro" ? -1 : 1;
      return b.rating - a.rating;
    });
    const avg = getAvg(players);
    return { letter: String.fromCharCode(65 + index), players, avg };
  });
}