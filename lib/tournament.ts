import type { GroupStage } from "./group-stage";

export type Team = {
  id: string;
  name: string;
  manager: string;
  done: boolean;
  logo?: string;
};

export const MAX_LOGO_DATA_URL_LENGTH = 65536;

export type Match = {
  id: string;
  round: number;
  homeId: string;
  awayId: string;
  homeScore: number | null;
  awayScore: number | null;
  locked?: boolean;
  groupId?: string;
  knockoutRound?: number;
  bracketPosition?: number;
  homeFromMatchId?: string;
  awayFromMatchId?: string;
  bye?: boolean;
};

export type TournamentState = {
  name: string;
  teams: Team[];
  matches: Match[];
  groupStage?: GroupStage;
  knockout?: { seeds: string[]; byes: string[]; currentRound?: number };
};

export type Standing = {
  team: Team;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
};

const SEED: [string, string, boolean][] = [
  ["Inter Milan", "Tien Anh", false],
  ["Chelsea", "Quỳnh Vinhomes", true],
  ["Juventus", "Nguyên", true],
  ["Arsenal", "Phát", false],
  ["Manchester City", "Phạm Phước Thành", false],
  ["Bayern Munich", "Capyboiz", false],
  ["Liverpool", "H Dương", false],
  ["AC Milan", "Nguyễn Hoàng Quốc Việt", true],
  ["PSG", "Bảo Ân", false],
  ["Barca", "Trần Hoài Nam", true],
  ["Tottenham", "Nguyễn Mạnh Hồng", true],
  ["Real Madrid", "Vũ Đình Tiến", false],
  ["Manchester United", "Nguyễn Hiếu", true],
  ["Roma", "Tấn Luân", false],
];

const SEED_TEAMS: Team[] = SEED.map(([name, manager, done], i) => ({
  id: `seed-${i}`,
  name,
  manager,
  done,
}));

export const EMPTY_STATE: TournamentState = {
  name: "Giải đấu bóng đá",
  teams: SEED_TEAMS,
  matches: generateFixtures(SEED_TEAMS, false),
};

export function getTeamMatchHistory(matches: Match[], teamId: string): Match[] {
  return matches
    .filter(
      (match) =>
        (match.homeId === teamId || match.awayId === teamId) &&
        match.homeScore !== null &&
        match.awayScore !== null,
    )
    .sort((a, b) => b.round - a.round);
}

export function getTeamPendingMatches(matches: Match[], teamId: string): Match[] {
  return matches
    .filter(
      (match) =>
        !match.bye &&
        (match.homeId === teamId || match.awayId === teamId) &&
        (match.homeScore === null || match.awayScore === null),
    )
    .sort((a, b) => a.round - b.round);
}

export function getCurrentKnockoutRound(state: TournamentState): number {
  return state.knockout?.currentRound ??
    Math.max(0, ...state.matches.map((match) => match.knockoutRound ?? 0));
}

export function getKnockoutLinks(
  previous: Match[],
  next: Match[],
): { fromPosition: number; toPosition: number }[] {
  const winners = previous.map((match) => {
    if (match.bye) return match.homeId;
    if (match.homeScore === null || match.awayScore === null || match.homeScore === match.awayScore) {
      return null;
    }
    return match.homeScore > match.awayScore ? match.homeId : match.awayId;
  });

  return next.flatMap((match, nextIndex) =>
    ([ [match.homeFromMatchId, match.homeId], [match.awayFromMatchId, match.awayId] ] as const)
      .flatMap(([sourceId, teamId]) => {
        const candidates = previous
          .map((source, index) => ({ source, index }))
          .filter(({ source, index }) =>
            sourceId ? source.id === sourceId : !!teamId && winners[index] === teamId
          );
        if (candidates.length !== 1) return [];
        const { source, index } = candidates[0];
        return [{
          fromPosition: source.bracketPosition ?? index,
          toPosition: match.bracketPosition ?? nextIndex,
        }];
      }),
  );
}

// Circle method: every team plays every other team once; odd counts get a bye.
export function generateFixtures(teams: Team[], doubleRound: boolean): Match[] {
  const ids: (string | null)[] = teams.map((t) => t.id);
  if (ids.length < 2) return [];
  if (ids.length % 2 === 1) ids.push(null);

  const n = ids.length;
  const rounds: [string, string][][] = [];
  let arr = [...ids];

  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a === null || b === null) continue;
      // Alternate home/away to keep it balanced.
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }

  const all = doubleRound
    ? [...rounds, ...rounds.map((p) => p.map(([h, a]): [string, string] => [a, h]))]
    : rounds;

  const matches: Match[] = [];
  all.forEach((pairs, idx) => {
    pairs.forEach(([homeId, awayId], i) => {
      matches.push({
        id: `r${idx + 1}-${i}`,
        round: idx + 1,
        homeId,
        awayId,
        homeScore: null,
        awayScore: null,
      });
    });
  });
  return matches;
}

export function computeStandings(state: TournamentState): Standing[] {
  const map = new Map<string, Standing>();
  for (const team of state.teams) {
    map.set(team.id, {
      team,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
    });
  }

  for (const m of state.matches) {
    if (m.homeScore === null || m.awayScore === null) continue;
    const h = map.get(m.homeId);
    const a = map.get(m.awayId);
    if (!h || !a) continue;
    h.played++;
    a.played++;
    h.gf += m.homeScore;
    h.ga += m.awayScore;
    a.gf += m.awayScore;
    a.ga += m.homeScore;
    if (m.homeScore > m.awayScore) {
      h.won++;
      a.lost++;
      h.points += 3;
    } else if (m.homeScore < m.awayScore) {
      a.won++;
      h.lost++;
      a.points += 3;
    } else {
      h.drawn++;
      a.drawn++;
      h.points++;
      a.points++;
    }
  }

  const list = [...map.values()];
  for (const s of list) s.gd = s.gf - s.ga;
  return list.sort(
    (x, y) =>
      y.points - x.points ||
      y.gd - x.gd ||
      y.gf - x.gf ||
      x.team.name.localeCompare(y.team.name),
  );
}
