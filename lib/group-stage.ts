import { computeStandings, generateFixtures, type Match, type Standing, type Team } from "./tournament";

export type Group = {
  id: string;
  name: string;
  teamIds: string[];
};

export type GroupStage = {
  groups: Group[];
  advancePerGroup: number;
  extraQualifiers: number;
  doubleRound: boolean;
};

export type GroupStanding = {
  group: Group;
  standings: Standing[];
};

export function createGroupFixtures(groups: Group[], teams: Team[], doubleRound: boolean): Match[] {
  const teamById = new Map(teams.map((team) => [team.id, team]));
  return groups.flatMap((group) => {
    const members = group.teamIds.map((id) => {
      const team = teamById.get(id);
      if (!team) throw new Error("Không tìm thấy đội trong bảng");
      return team;
    });
    return generateFixtures(members, doubleRound).map((match) => ({
      ...match,
      id: `${group.id}-${match.id}`,
      groupId: group.id,
    }));
  });
}

export function validateGroupStage(stage: GroupStage, teams: Team[]): string | null {
  if (!Array.isArray(stage.groups) || stage.groups.length < 1) return "Cần ít nhất một bảng";
  if (typeof stage.doubleRound !== "boolean" || stage.groups.some((group) =>
    !group || typeof group.id !== "string" || !/^g[1-9]\d*$/.test(group.id) ||
    typeof group.name !== "string" || !group.name.trim() || !Array.isArray(group.teamIds)
  )) return "Dữ liệu bảng đấu không hợp lệ";
  const size = stage.groups[0].teamIds.length;
  if (size < 2 || stage.groups.some((group) => group.teamIds.length !== size)) {
    return "Các bảng phải có cùng số đội và ít nhất hai đội";
  }
  const ids = stage.groups.flatMap((group) => group.teamIds);
  if (
    new Set(stage.groups.map((group) => group.id)).size !== stage.groups.length ||
    ids.length !== teams.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !teams.some((team) => team.id === id))
  ) return "Mỗi đội phải thuộc đúng một bảng";
  if (
    !Number.isInteger(stage.advancePerGroup) ||
    stage.advancePerGroup < 1 ||
    stage.advancePerGroup > size ||
    !Number.isInteger(stage.extraQualifiers) ||
    stage.extraQualifiers < 0 ||
    stage.extraQualifiers > stage.groups.length ||
    (stage.extraQualifiers > 0 && stage.advancePerGroup === size) ||
    stage.advancePerGroup * stage.groups.length + stage.extraQualifiers < 2
  ) return "Số đội đi tiếp không hợp lệ";
  return null;
}

export function groupStandings(stage: GroupStage, teams: Team[], matches: Match[]): GroupStanding[] {
  return stage.groups.map((group) => {
    const ids = new Set(group.teamIds);
    return {
      group,
      standings: computeStandings({
        name: group.name,
        teams: teams.filter((team) => ids.has(team.id)),
        matches: matches.filter((match) => ids.has(match.homeId) && ids.has(match.awayId)),
      }),
    };
  });
}

export function qualifiedTeams(stage: GroupStage, teams: Team[], matches: Match[]): Standing[] {
  const error = validateGroupStage(stage, teams);
  if (error) throw new Error(error);
  const expected = createGroupFixtures(stage.groups, teams, stage.doubleRound);
  const byId = new Map(matches.map((match) => [match.id, match]));
  if (
    matches.length !== expected.length ||
    byId.size !== matches.length ||
    expected.some((fixture) => {
      const match = byId.get(fixture.id);
      return !match || match.homeId !== fixture.homeId || match.awayId !== fixture.awayId ||
        match.homeScore === null || match.awayScore === null;
    })
  ) {
    throw new Error("Cần hoàn thành tất cả trận vòng bảng");
  }
  const tables = groupStandings(stage, teams, matches);
  const compare = (a: Standing, b: Standing) =>
    b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.team.name.localeCompare(b.team.name);
  const direct = tables.flatMap(({ standings }) => standings.slice(0, stage.advancePerGroup));
  const extra = tables
    .map(({ standings }) => standings[stage.advancePerGroup])
    .filter((standing): standing is Standing => standing !== undefined)
    .sort(compare)
    .slice(0, stage.extraQualifiers);
  return [...direct, ...extra].sort(compare);
}

export function seededKnockoutRound(seeds: string[]): { byes: string[]; pairs: [string, string][] } {
  if (seeds.length < 2 || new Set(seeds).size !== seeds.length) {
    throw new Error("Danh sách đội đi tiếp không hợp lệ");
  }
  let size = 1;
  while (size < seeds.length) size *= 2;
  const byeCount = size - seeds.length;
  const byes = seeds.slice(0, byeCount);
  const playing = seeds.slice(byeCount);
  const pairs: [string, string][] = [];
  for (let i = 0; i < playing.length / 2; i++) {
    pairs.push([playing[i], playing[playing.length - 1 - i]]);
  }
  return { byes, pairs };
}
