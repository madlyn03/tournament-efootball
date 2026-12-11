import {
  generateFixtures,
  MAX_LOGO_DATA_URL_LENGTH,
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
  const scoreEditable = (m: Match) =>
    !state.knockout ||
    (m.knockoutRound !== undefined &&
      !state.matches.some((other) => (other.knockoutRound ?? 0) > m.knockoutRound!));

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
      const { byes, pairs } = seededKnockoutRound(seeds);
      const round = Math.max(...state.matches.map((match) => match.round)) + 1;
      return {
        ...state,
        knockout: { seeds, byes },
        matches: [
          ...state.matches,
          ...pairs.map(([homeId, awayId], i) => ({
            id: `knockout-1-${i}`, round, knockoutRound: 1,
            homeId, awayId, homeScore: null, awayScore: null,
          })),
        ],
      };
    }
    case "advanceKnockout": {
      if (!state.knockout) return "Chưa bắt đầu vòng loại trực tiếp";
      const currentRound = Math.max(...state.matches.map((match) => match.knockoutRound ?? 0));
      const current = state.matches.filter((match) => match.knockoutRound === currentRound);
      if (!current.length || current.some((match) =>
        match.homeScore === null || match.awayScore === null || match.homeScore === match.awayScore
      )) return "Cần hoàn thành tất cả trận loại trực tiếp";
      const winners = current.map((match) =>
        match.homeScore! > match.awayScore! ? match.homeId : match.awayId,
      );
      if (currentRound === 1) winners.push(...state.knockout.byes);
      if (winners.length < 2) return "Giải đấu đã hoàn thành";
      const seeds = state.knockout.seeds.filter((id) => winners.includes(id));
      const { byes, pairs } = seededKnockoutRound(seeds);
      if (byes.length) return "Số đội vòng tiếp theo không hợp lệ";
      const round = Math.max(...state.matches.map((match) => match.round)) + 1;
      return {
        ...state,
        matches: [
          ...state.matches,
          ...pairs.map(([homeId, awayId], i) => ({
            id: `knockout-${currentRound + 1}-${i}`, round, knockoutRound: currentRound + 1,
            homeId, awayId, homeScore: null, awayScore: null,
          })),
        ],
      };
    }
    default:
      return "Hành động không hợp lệ";
  }
}
