import {
  generateFixtures,
  MAX_LOGO_DATA_URL_LENGTH,
  getCurrentKnockoutRound,
  type Match,
  type Team,
  type TournamentState,
} from "./tournament";
import {
  createGroupFixtures,
  qualifiedTeams,
  seededKnockoutRound,
  validateGroupStage,
  type GroupStage,
} from "./group-stage";

export type Action =
  | { type: "setScore"; matchId: string; home: number; away: number }
  | { type: "clearScore"; matchId: string }
  | { type: "setLocked"; matchId: string; locked: boolean }
  | { type: "setName"; name: string }
  | { type: "addTeam"; name: string; manager: string }
  | { type: "editTeam"; id: string; name: string; manager: string }
  | { type: "removeTeam"; id: string }
  | { type: "toggleDone"; id: string }
  | { type: "setTeamLogo"; id: string; logo: string | null }
  | { type: "generateGroups"; stage: GroupStage }
  | { type: "startKnockout" }
  | { type: "advanceKnockout" }
  | { type: "generate"; doubleRound: boolean };

const PUBLIC_ACTIONS = new Set<Action["type"]>(["setScore", "clearScore"]);
const MAX_TEAMS = 64;

const isScore = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 99;

const cleanText = (v: unknown) =>
  typeof v === "string" ? v.trim().slice(0, 50) : "";

type BracketNode = { teamId: string } | { matchId: string };

function pairKey(first: string, second: string) {
  return [first, second].sort().join("\u0000");
}

function bracketSeedOrder(size: number) {
  let order = [1, 2];
  while (order.length < size) {
    const nextSize = order.length * 2;
    order = order.flatMap((seed) => [seed, nextSize + 1 - seed]);
  }
  return order;
}

function createContinuationBracket(
  entrants: BracketNode[],
  firstKnockoutRound: number,
  firstRound: number,
): Match[] {
  let nodes = bracketSeedOrder(entrants.length).map((seed) => entrants[seed - 1]);
  const matches: Match[] = [];
  let knockoutRound = firstKnockoutRound;

  while (nodes.length > 1) {
    const nextNodes: BracketNode[] = [];
    for (let position = 0; position < nodes.length / 2; position++) {
      const home = nodes[position * 2];
      const away = nodes[position * 2 + 1];
      const id = `knockout-${knockoutRound}-${position}`;
      matches.push({
        id,
        round: firstRound + knockoutRound - firstKnockoutRound,
        knockoutRound,
        bracketPosition: position,
        homeId: "teamId" in home ? home.teamId : "",
        awayId: "teamId" in away ? away.teamId : "",
        homeFromMatchId: "matchId" in home ? home.matchId : undefined,
        awayFromMatchId: "matchId" in away ? away.matchId : undefined,
        homeScore: null,
        awayScore: null,
      });
      nextNodes.push({ matchId: id });
    }
    nodes = nextNodes;
    knockoutRound++;
  }

  return matches;
}

function createKnockoutBracket(seeds: string[], firstRound: number): {
  byes: string[];
  matches: Match[];
} {
  const { byes, pairs } = seededKnockoutRound(seeds);
  const pairOrder = new Map(pairs.map(([home, away], index) => [pairKey(home, away), index]));
  let size = 2;
  while (size < seeds.length) size *= 2;

  let nodes: (BracketNode | null)[] = bracketSeedOrder(size).map((seed) =>
    seeds[seed - 1] ? { teamId: seeds[seed - 1] } : null,
  );
  const matches: Match[] = [];
  let knockoutRound = 1;

  while (nodes.length > 1) {
    const nextNodes: (BracketNode | null)[] = [];
    for (let position = 0; position < nodes.length / 2; position++) {
      const home = nodes[position * 2];
      const away = nodes[position * 2 + 1];
      const homeTeam = home && "teamId" in home ? home.teamId : undefined;
      const awayTeam = away && "teamId" in away ? away.teamId : undefined;

      if (knockoutRound === 1 && (!!homeTeam !== !!awayTeam)) {
        const teamId = homeTeam ?? awayTeam!;
        matches.push({
          id: `knockout-1-bye-${position}`,
          round: firstRound,
          knockoutRound,
          bracketPosition: position,
          homeId: teamId,
          awayId: "",
          homeScore: null,
          awayScore: null,
          bye: true,
        });
        nextNodes.push({ teamId });
        continue;
      }

      if (!home || !away) {
        nextNodes.push(home ?? away ?? null);
        continue;
      }

      const id = knockoutRound === 1
        ? `knockout-1-${pairOrder.get(pairKey(homeTeam!, awayTeam!))!}`
        : `knockout-${knockoutRound}-${position}`;
      matches.push({
        id,
        round: firstRound + knockoutRound - 1,
        knockoutRound,
        bracketPosition: position,
        homeId: homeTeam ?? "",
        awayId: awayTeam ?? "",
        homeFromMatchId: "matchId" in home ? home.matchId : undefined,
        awayFromMatchId: "matchId" in away ? away.matchId : undefined,
        homeScore: null,
        awayScore: null,
      });
      nextNodes.push({ matchId: id });
    }
    nodes = nextNodes;
    knockoutRound++;
  }

  return { byes, matches };
}

function unorderedPairKey(match: Match) {
  return pairKey(match.homeId, match.awayId);
}

export function normalizeKnockoutBracket(state: TournamentState): TournamentState {
  if (!state.knockout || state.knockout.currentRound !== undefined) return state;
  const knockoutMatches = state.matches.filter((match) => match.knockoutRound !== undefined);
  if (knockoutMatches.some((match) => match.bracketPosition !== undefined)) {
    const rounds = [...new Set(knockoutMatches.map((match) => match.knockoutRound!))]
      .sort((a, b) => a - b);
    let currentRound = 0;
    for (const round of rounds) {
      const activeMatches = knockoutMatches.filter(
        (match) => match.knockoutRound === round && !match.bye,
      );
      if (
        activeMatches.length === 0 ||
        activeMatches.some((match) => match.homeId === "" || match.awayId === "")
      ) break;
      currentRound = round;
    }
    if (currentRound > 0) {
      return { ...state, knockout: { ...state.knockout, currentRound } };
    }
  }
  const latestRound = Math.max(0, ...knockoutMatches.map((match) => match.knockoutRound ?? 0));
  const firstRoundMatches = knockoutMatches.filter((match) => match.knockoutRound === 1);
  if (firstRoundMatches.length === 0) return state;
  const previousByPair = new Map(firstRoundMatches.map((match) => [unorderedPairKey(match), match]));
  const { byes, matches } = createKnockoutBracket(
    state.knockout.seeds,
    Math.min(...firstRoundMatches.map((match) => match.round)),
  );
  if (
    firstRoundMatches.length !==
    matches.filter((match) => match.knockoutRound === 1 && !match.bye).length
  ) return state;
  const firstRoundFixtures = matches.filter((match) => match.knockoutRound === 1).map((match) => {
    if (match.knockoutRound !== 1 || match.bye) return match;
    const previous = previousByPair.get(unorderedPairKey(match));
    if (!previous) return null;
    return {
      ...match,
      homeScore: previous.homeScore,
      awayScore: previous.awayScore,
      locked: previous.locked,
    };
  });
  if (firstRoundFixtures.some((match) => match === null)) return state;
  const validFirstRound = firstRoundFixtures.filter((match): match is Match => match !== null);
  if (latestRound === 1) {
    return {
      ...state,
      knockout: { ...state.knockout, byes, currentRound: 1 },
      matches: [
        ...state.matches.filter((match) => match.knockoutRound === undefined),
        ...validFirstRound,
        ...matches.filter((match) => (match.knockoutRound ?? 0) > 1),
      ],
    };
  }

  const seeds = state.knockout.seeds;
  const seedRank = (id: string) => {
    const rank = seeds.indexOf(id);
    return rank < 0 ? seeds.length : rank;
  };
  const rankMatch = (match: Match) => Math.min(seedRank(match.homeId), seedRank(match.awayId));
  const previousRounds = knockoutMatches
    .filter((match) => (match.knockoutRound ?? 0) > 1)
    .sort((a, b) =>
      (a.knockoutRound ?? 0) - (b.knockoutRound ?? 0) ||
      rankMatch(a) - rankMatch(b),
    );
  const positions = new Map<number, number>();
  const positionedPreviousRounds = previousRounds.map((match) => {
    const round = match.knockoutRound ?? 0;
    const position = positions.get(round) ?? 0;
    positions.set(round, position + 1);
    return { ...match, bracketPosition: position };
  });
  const currentRoundMatches = knockoutMatches.filter((match) => match.knockoutRound === latestRound);
  if (currentRoundMatches.length > 1 && !Number.isInteger(Math.log2(currentRoundMatches.length))) {
    return state;
  }
  const entrants = [...currentRoundMatches]
    .sort((a, b) => rankMatch(a) - rankMatch(b))
    .map((match) => ({ matchId: match.id }));
  const nextBracket = entrants.length > 1
    ? createContinuationBracket(
        entrants,
        latestRound + 1,
        Math.max(...state.matches.map((match) => match.round)) + 1,
      )
    : [];

  return {
    ...state,
    knockout: { ...state.knockout, byes, currentRound: latestRound },
    matches: [
      ...state.matches.filter((match) => match.knockoutRound === undefined),
      ...validFirstRound,
      ...positionedPreviousRounds,
      ...nextBracket,
    ],
  };
}

export function isPublicAction(a: Action) {
  return PUBLIC_ACTIONS.has(a.type);
}

// Returns the new state, or an error message.
export function applyAction(
  state: TournamentState,
  a: Action,
): TournamentState | string {
  state = normalizeKnockoutBracket(state);
  const patchMatch = (id: string, fn: (m: Match) => Match | string) => {
    const m = state.matches.find((x) => x.id === id);
    if (!m) return "Không tìm thấy trận đấu";
    const next = fn(m);
    if (typeof next === "string") return next;
    return {
      ...state,
      matches: state.matches.map((x) => (x.id === id ? next : x)),
    };
  };
  const scoreEditable = (m: Match) =>
    !state.knockout ||
    (m.knockoutRound === getCurrentKnockoutRound(state) &&
      !m.bye &&
      m.homeId !== "" &&
      m.awayId !== "");

  switch (a.type) {
    case "setScore":
      if (!isScore(a.home) || !isScore(a.away)) return "Tỉ số không hợp lệ";
      return patchMatch(a.matchId, (m) =>
        !scoreEditable(m)
          ? "Không thể sửa trận đã dùng để xác định vòng tiếp theo"
          : m.knockoutRound && a.home === a.away
          ? "Trận loại trực tiếp không được hòa"
          : m.locked
          ? "Trận đấu đã bị khóa"
          : { ...m, homeScore: a.home, awayScore: a.away },
      );
    case "clearScore":
      return patchMatch(a.matchId, (m) =>
        !scoreEditable(m)
          ? "Không thể sửa trận đã dùng để xác định vòng tiếp theo"
          : m.locked
          ? "Trận đấu đã bị khóa"
          : { ...m, homeScore: null, awayScore: null },
      );
    case "setLocked":
      return patchMatch(a.matchId, (m) =>
        m.homeScore === null ? "Trận chưa có tỉ số" : { ...m, locked: !!a.locked },
      );
    case "setName": {
      const name = cleanText(a.name);
      return name ? { ...state, name } : "Tên giải không hợp lệ";
    }
    case "addTeam": {
      if (state.groupStage) return "Không thể đổi đội sau khi đã tạo vòng bảng";
      const name = cleanText(a.name);
      const manager = cleanText(a.manager);
      if (!name || !manager) return "Thiếu tên đội hoặc người chơi";
      if (state.teams.length >= MAX_TEAMS) return "Quá nhiều đội";
      const team: Team = {
        id: crypto.randomUUID(),
        name,
        manager,
        done: false,
      };
      // Changing the team list invalidates the schedule.
      return { ...state, teams: [...state.teams, team], matches: [] };
    }
    case "editTeam": {
      if (!state.teams.some((team) => team.id === a.id)) return "Không tìm thấy đội";
      const name = cleanText(a.name);
      const manager = cleanText(a.manager);
      if (!name || !manager) return "Thiếu tên đội hoặc người chơi";
      return {
        ...state,
        teams: state.teams.map((team) =>
          team.id === a.id ? { ...team, name, manager } : team,
        ),
      };
    }
    case "removeTeam":
      if (state.groupStage) return "Không thể đổi đội sau khi đã tạo vòng bảng";
      return {
        ...state,
        teams: state.teams.filter((t) => t.id !== a.id),
        matches: [],
      };
    case "toggleDone":
      return {
        ...state,
        teams: state.teams.map((t) =>
          t.id === a.id ? { ...t, done: !t.done } : t,
        ),
      };
    case "setTeamLogo": {
      if (!state.teams.some((team) => team.id === a.id)) {
        return "Không tìm thấy đội";
      }
      if (a.logo !== null) {
        if (
          typeof a.logo !== "string" ||
          a.logo.length > MAX_LOGO_DATA_URL_LENGTH ||
          !/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(a.logo)
        ) {
          return "Logo không hợp lệ hoặc quá lớn";
        }
        const bytes = Buffer.from(a.logo.slice("data:image/webp;base64,".length), "base64");
        if (
          bytes.length < 12 ||
          bytes.toString("ascii", 0, 4) !== "RIFF" ||
          bytes.toString("ascii", 8, 12) !== "WEBP"
        ) {
          return "Logo không hợp lệ hoặc quá lớn";
        }
      }
      return {
        ...state,
        teams: state.teams.map((team) =>
          team.id === a.id ? { ...team, logo: a.logo ?? undefined } : team,
        ),
      };
    }
    case "generate":
      if (state.groupStage) return "Không thể thay lịch vòng bảng";
      return {
        ...state,
        matches: generateFixtures(state.teams, !!a.doubleRound),
      };
    case "generateGroups": {
      if (state.matches.length || state.groupStage) return "Hãy tạo giải mới để lập vòng bảng";
      if (!a.stage || typeof a.stage !== "object") return "Dữ liệu bảng đấu không hợp lệ";
      const error = validateGroupStage(a.stage, state.teams);
      if (error) return error;
      return {
        ...state,
        groupStage: a.stage,
        matches: createGroupFixtures(a.stage.groups, state.teams, a.stage.doubleRound),
      };
    }
    case "startKnockout": {
      if (!state.groupStage || state.knockout) return "Không thể bắt đầu vòng loại trực tiếp";
      let seeds: string[];
      try {
        seeds = qualifiedTeams(state.groupStage, state.teams, state.matches).map((standing) => standing.team.id);
      } catch (error) {
        if (error instanceof Error) return error.message;
        throw error;
      }
      const firstRound = Math.max(...state.matches.map((match) => match.round)) + 1;
      const { byes, matches } = createKnockoutBracket(seeds, firstRound);
      return {
        ...state,
        knockout: { seeds, byes, currentRound: 1 },
        matches: [
          ...state.matches,
          ...matches,
        ],
      };
    }
    case "advanceKnockout": {
      if (!state.knockout) return "Chưa bắt đầu vòng loại trực tiếp";
      const currentRound = getCurrentKnockoutRound(state);
      const current = state.matches.filter((match) =>
        match.knockoutRound === currentRound && !match.bye
      );
      if (!current.length || current.some((match) =>
        match.homeScore === null || match.awayScore === null || match.homeScore === match.awayScore
      )) return "Cần hoàn thành tất cả trận loại trực tiếp";
      const winners = new Map(current.map((match) => [
        match.id,
        match.homeScore! > match.awayScore! ? match.homeId : match.awayId,
      ]));
      const nextRound = state.matches.filter((match) => match.knockoutRound === currentRound + 1);
      if (nextRound.length === 0) {
        if (state.knockout.currentRound !== undefined) return "Giải đấu đã hoàn thành";
        const winnerIds = [...winners.values()];
        if (currentRound === 1) winnerIds.push(...state.knockout.byes);
        if (winnerIds.length < 2) return "Giải đấu đã hoàn thành";
        const seeds = state.knockout.seeds.filter((id) => winnerIds.includes(id));
        const { byes, pairs } = seededKnockoutRound(seeds);
        if (byes.length) return "Số đội vòng tiếp theo không hợp lệ";
        const round = Math.max(...state.matches.map((match) => match.round)) + 1;
        return {
          ...state,
          matches: [
            ...state.matches,
            ...pairs.map(([homeId, awayId], index) => ({
              id: `knockout-${currentRound + 1}-${index}`,
              round,
              knockoutRound: currentRound + 1,
              homeId,
              awayId,
              homeScore: null,
              awayScore: null,
            })),
          ],
        };
      }
      let invalidBracket = false;
      const matches = state.matches.map((match) => {
        if (match.knockoutRound !== currentRound + 1) return match;
        const homeId = match.homeFromMatchId
          ? winners.get(match.homeFromMatchId)
          : match.homeId;
        const awayId = match.awayFromMatchId
          ? winners.get(match.awayFromMatchId)
          : match.awayId;
        if (!homeId || !awayId) invalidBracket = true;
        return { ...match, homeId: homeId ?? "", awayId: awayId ?? "" };
      });
      if (invalidBracket) return "Không thể xác định các đội trong nhánh đấu";
      return {
        ...state,
        knockout: { ...state.knockout, currentRound: currentRound + 1 },
        matches,
      };
    }
    default:
      return "Hành động không hợp lệ";
  }
}
