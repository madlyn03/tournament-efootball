import {
  generateFixtures,
  type Match,
  type Team,
  type TournamentState,
} from "./tournament";

export type Action =
  | { type: "setScore"; matchId: string; home: number; away: number }
  | { type: "clearScore"; matchId: string }
  | { type: "setLocked"; matchId: string; locked: boolean }
  | { type: "setName"; name: string }
  | { type: "addTeam"; name: string; manager: string }
  | { type: "removeTeam"; id: string }
  | { type: "toggleDone"; id: string }
  | { type: "generate"; doubleRound: boolean };

const PUBLIC_ACTIONS = new Set<Action["type"]>(["setScore", "clearScore"]);
const MAX_TEAMS = 64;

const isScore = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 99;

const cleanText = (v: unknown) =>
  typeof v === "string" ? v.trim().slice(0, 50) : "";

export function isPublicAction(a: Action) {
  return PUBLIC_ACTIONS.has(a.type);
}

// Returns the new state, or an error message.
export function applyAction(
  state: TournamentState,
  a: Action,
): TournamentState | string {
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

  switch (a.type) {
    case "setScore":
      if (!isScore(a.home) || !isScore(a.away)) return "Tỉ số không hợp lệ";
      return patchMatch(a.matchId, (m) =>
        m.locked
          ? "Trận đấu đã bị khóa"
          : { ...m, homeScore: a.home, awayScore: a.away },
      );
    case "clearScore":
      return patchMatch(a.matchId, (m) =>
        m.locked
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
    case "removeTeam":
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
    case "generate":
      return {
        ...state,
        matches: generateFixtures(state.teams, !!a.doubleRound),
      };
    default:
      return "Hành động không hợp lệ";
  }
}
