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

const MAX_SAME_POSITION_PER_TEAM = 3;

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

  const keepers = all.filter((player) => player.pos === "Goleiro").slice(0, teamCount);
  const outfieldPool = all
    .filter((player) => player.pos !== "Goleiro")
    .slice(0, teamCount * perTeam);

  const consideredPool = [...keepers, ...outfieldPool];

  const getAvg = (players: DrawPlayer[]) =>
    players.length
      ? players.reduce((sum, item) => sum + item.rating, 0) / players.length
      : 0;

  const countOutfield = (players: DrawPlayer[]) =>
    players.filter((player) => player.pos !== "Goleiro").length;

  const countPosition = (players: DrawPlayer[], pos: DrawPosition) =>
    players.filter((player) => player.pos === pos).length;

  const overallAvg = consideredPool.length ? getAvg(consideredPool) : 0;

  const teams: { players: DrawPlayer[]; outfieldCapacity: number }[] = Array.from(
    { length: teamCount },
    (_, index) => ({
      players: [],
      outfieldCapacity: Math.max(
        0,
        Math.min(perTeam, outfieldPool.length - index * perTeam),
      ),
    }),
  );

  const shuffledKeepers = keepers
    .map((player) => ({ player, key: player.rating + random() * 0.9 }))
    .sort((a, b) => b.key - a.key);

  for (const { player } of shuffledKeepers) {
    const activeWithoutKeeper = teams.filter(
      (team) => team.outfieldCapacity > 0 && countPosition(team.players, "Goleiro") === 0,
    );
    const fallbackWithoutKeeper = teams.filter(
      (team) => countPosition(team.players, "Goleiro") === 0,
    );

    const target = activeWithoutKeeper[0] ?? fallbackWithoutKeeper[0];
    if (!target) break;
    target.players.push(player);
  }

  const shuffledOutfield = outfieldPool
    .map((player) => ({ player, key: player.rating + random() * 0.9 }))
    .sort((a, b) => b.key - a.key);

  for (const { player } of shuffledOutfield) {
    const eligibleTeams = teams.filter(
      (team) =>
        countOutfield(team.players) < team.outfieldCapacity &&
        countPosition(team.players, player.pos) < MAX_SAME_POSITION_PER_TEAM,
    );

    const candidates =
      eligibleTeams.length > 0
        ? eligibleTeams
        : teams.filter((team) => countOutfield(team.players) < team.outfieldCapacity);

    let bestTeam: (typeof teams)[number] | null = null;
    let bestScore = Infinity;

    for (const team of candidates) {
      const nextPlayers = [...team.players, player];
      const nextAvg = getAvg(nextPlayers);
      const distFromOverall = Math.abs(nextAvg - overallAvg);
      const score = distFromOverall + nextAvg * 0.01 + countOutfield(team.players) * 0.001;

      if (score < bestScore) {
        bestScore = score;
        bestTeam = team;
      }
    }

    if (!bestTeam) break;
    bestTeam.players.push(player);
  }

  const activeTeams = teams.filter((team) => team.players.length > 0);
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

            if (playerA.pos !== playerB.pos) {
              const nextA = [...teamA.players];
              const nextB = [...teamB.players];
              nextA[idxA] = playerB;
              nextB[idxB] = playerA;

              const exceedsCapA =
                playerB.pos !== "Goleiro" &&
                countPosition(nextA, playerB.pos) > MAX_SAME_POSITION_PER_TEAM;
              const exceedsCapB =
                playerA.pos !== "Goleiro" &&
                countPosition(nextB, playerA.pos) > MAX_SAME_POSITION_PER_TEAM;

              if (exceedsCapA || exceedsCapB) continue;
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

  const positionOrder = (pos: DrawPosition): number => {
    switch (pos) {
      case "Goleiro":
        return 0;
      case "Defensor":
        return 1;
      case "Meia":
        return 2;
      case "Atacante":
        return 3;
      default:
        return 4;
    }
  };

  return teams.map((team, index) => {
    const players = [...team.players].sort((a, b) => {
      const orderDiff = positionOrder(a.pos) - positionOrder(b.pos);
      if (orderDiff !== 0) return orderDiff;
      return b.rating - a.rating;
    });
    const avg = getAvg(players);
    return { letter: String.fromCharCode(65 + index), players, avg };
  });
}