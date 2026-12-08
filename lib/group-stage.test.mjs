import { strict as assert } from "node:assert";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./tournament" && context.parentURL?.endsWith("/lib/group-stage.ts")) {
      return next("./tournament.ts", context);
    }
    return next(specifier, context);
  },
});

const { createGroupFixtures, validateGroupStage, qualifiedTeams, seededKnockoutRound } =
  await import("./group-stage.ts");
const groups = Array.from({ length: 5 }, (_, group) => ({
  id: `g${group + 1}`,
  name: `Bảng ${group + 1}`,
  teamIds: Array.from({ length: 4 }, (_, team) => `${group}-${team}`),
}));
const teams = groups.flatMap((group) => group.teamIds.map((id) => ({
  id, name: id, manager: id, done: false,
})));
const stage = { groups, advancePerGroup: 2, extraQualifiers: 2, doubleRound: false };

test("generates unique fixtures only within equally sized groups", () => {
  assert.equal(validateGroupStage(stage, teams), null);
  const matches = createGroupFixtures(groups, teams, false);
  assert.equal(matches.length, 30);
  assert.equal(new Set(matches.map((match) => match.id)).size, 30);
  assert.ok(matches.every((match) => match.homeId[0] === match.awayId[0]));
  assert.equal(createGroupFixtures(groups, teams, true).length, 60);
  assert.ok(validateGroupStage({ ...stage, groups: [...groups, groups[0]] }, teams));
  assert.ok(validateGroupStage({ ...stage, extraQualifiers: 6 }, teams));
});

test("qualifies top two per group plus two best third-placed teams after completion", () => {
  const fixtures = createGroupFixtures(groups, teams, false);
  assert.throws(() => qualifiedTeams(stage, teams, fixtures), /hoàn thành/);
  const results = fixtures.map((match) => {
    const home = Number(match.homeId.split("-")[1]);
    const away = Number(match.awayId.split("-")[1]);
    return { ...match, homeScore: home < away ? 1 : 0, awayScore: away < home ? 1 : 0 };
  });
  const qualified = qualifiedTeams(stage, teams, results).map((standing) => standing.team.id);
  assert.equal(qualified.length, 12);
  assert.deepEqual(qualified.slice(0, 5), ["0-0", "1-0", "2-0", "3-0", "4-0"]);
  assert.deepEqual(qualified.slice(-2), ["0-2", "1-2"]);
  assert.throws(() => qualifiedTeams({ ...stage, doubleRound: true }, teams, results), /hoàn thành/);
});

test("awards byes to best seeds and pairs the remaining twelve-team entrants", () => {
  const seeds = Array.from({ length: 12 }, (_, i) => `${i + 1}`);
  const { byes, pairs } = seededKnockoutRound(seeds);
  assert.deepEqual(byes, ["1", "2", "3", "4"]);
  assert.deepEqual(pairs, [["5", "12"], ["6", "11"], ["7", "10"], ["8", "9"]]);
  assert.throws(() => seededKnockoutRound(["a", "a"]), /không hợp lệ/);
});
