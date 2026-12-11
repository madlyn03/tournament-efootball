import { strict as assert } from "node:assert";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./tournament" && (context.parentURL?.endsWith("/lib/actions.ts") || context.parentURL?.endsWith("/lib/group-stage.ts"))) {
      return next("./tournament.ts", context);
    }
    if (specifier === "./group-stage" && context.parentURL?.endsWith("/lib/actions.ts")) {
      return next("./group-stage.ts", context);
    }
    return next(specifier, context);
  },
});

const { applyAction, isPublicAction } = await import("./actions.ts");
const logo = "data:image/webp;base64,UklGRkAAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAIAAAAAAFZQOCAYAAAAMAEAnQEqAQABAAFAJiWkAANwAP79NmgA";
const state = {
  name: "Giải",
  teams: [
    { id: "a", name: "A", manager: "A", done: false },
    { id: "b", name: "B", manager: "B", done: false },
  ],
  matches: [{ id: "1", round: 1, homeId: "a", awayId: "b", homeScore: 2, awayScore: 1 }],
};

test("editing team and player names preserves tournament data at any stage", () => {
  const action = { type: "editTeam", id: "a", name: "  Đội mới  ", manager: "  Người chơi mới  " };
  const existing = {
    ...state,
    teams: [{ ...state.teams[0], done: true, logo }, state.teams[1]],
    groupStage: { groups: [{ id: "g1", name: "Bảng 1", teamIds: ["a", "b"] }], advancePerGroup: 2, extraQualifiers: 0, doubleRound: false },
    knockout: { seeds: ["a", "b"], byes: [] },
  };
  assert.equal(isPublicAction(action), false);
  const updated = applyAction(existing, action);
  assert.deepEqual(updated.teams[0], { ...existing.teams[0], name: "Đội mới", manager: "Người chơi mới" });
  assert.deepEqual(updated.teams[1], existing.teams[1]);
  assert.deepEqual(updated.matches, existing.matches);
  assert.deepEqual(updated.groupStage, existing.groupStage);
  assert.deepEqual(updated.knockout, existing.knockout);
  assert.equal(existing.teams[0].name, "A");
});

test("editing rejects unknown teams and empty or invalid names", () => {
  const action = { type: "editTeam", id: "a", name: "A", manager: "B" };
  assert.equal(applyAction(state, { ...action, id: "missing" }), "Không tìm thấy đội");
  for (const change of [{ name: "  " }, { manager: "" }, { name: null }, { manager: 12 }]) {
    assert.equal(applyAction(state, { ...action, ...change }), "Thiếu tên đội hoặc người chơi");
  }
});

test("updating and removing a logo preserves teams and match results", () => {
  const action = { type: "setTeamLogo", id: "a", logo };
  assert.equal(isPublicAction(action), false);
  const updated = applyAction(state, action);
  assert.equal(updated.teams[0].logo, logo);
  assert.deepEqual(updated.teams[1], state.teams[1]);
  assert.deepEqual(updated.matches, state.matches);
  assert.equal(state.teams[0].logo, undefined);
  const removed = applyAction(updated, { ...action, logo: null });
  assert.equal(removed.teams[0].logo, undefined);
  assert.deepEqual(removed.matches, state.matches);
});

test("rejects unknown teams and invalid or oversized logos", () => {
  assert.equal(typeof applyAction(state, { type: "setTeamLogo", id: "missing", logo }), "string");
  for (const invalid of ["data:image/webp;base64,abc", "data:image/svg+xml;base64,AAAA", `${logo}${"A".repeat(65536)}`]) {
    assert.equal(typeof applyAction(state, { type: "setTeamLogo", id: "a", logo: invalid }), "string");
  }
});

test("group stage advances twelve qualified teams through seeded knockout without changing prior results", () => {
  const teams = Array.from({ length: 20 }, (_, i) => ({
    id: `t${i}`, name: `Đội ${String(i).padStart(2, "0")}`, manager: `M${i}`, done: false,
  }));
  const groups = Array.from({ length: 5 }, (_, i) => ({
    id: `g${i + 1}`, name: `Bảng ${i + 1}`, teamIds: teams.slice(i * 4, i * 4 + 4).map((team) => team.id),
  }));
  const initial = { name: "Giải", teams, matches: [] };
  let current = applyAction(initial, {
    type: "generateGroups",
    stage: { groups, advancePerGroup: 2, extraQualifiers: 2, doubleRound: false },
  });
  assert.equal(current.matches.length, 30);
  assert.equal(typeof applyAction(current, { type: "startKnockout" }), "string");
  for (const match of current.matches) {
    current = applyAction(current, { type: "setScore", matchId: match.id, home: 2, away: 1 });
  }
  const oldResults = structuredClone(current.matches);
  current = applyAction(current, { type: "startKnockout" });
  assert.equal(current.knockout.seeds.length, 12);
  assert.equal(current.knockout.byes.length, 4);
  assert.deepEqual(current.matches.slice(0, 30), oldResults);
  assert.equal(typeof applyAction(current, { type: "clearScore", matchId: oldResults[0].id }), "string");
  let knockout = current.matches.filter((match) => match.knockoutRound === 1);
  assert.equal(knockout.length, 4);
  assert.equal(typeof applyAction(current, { type: "setScore", matchId: knockout[0].id, home: 1, away: 1 }), "string");
  assert.equal(typeof applyAction(current, { type: "advanceKnockout" }), "string");
  for (const expected of [4, 4, 2, 1]) {
    knockout = current.matches.filter((match) => match.knockoutRound === (current.matches.at(-1).knockoutRound));
    assert.equal(knockout.length, expected);
    for (const match of knockout) {
      current = applyAction(current, { type: "setScore", matchId: match.id, home: 1, away: 0 });
    }
    if (expected !== 1) {
      const previousMatchId = knockout[0].id;
      current = applyAction(current, { type: "advanceKnockout" });
      assert.equal(typeof applyAction(current, { type: "clearScore", matchId: previousMatchId }), "string");
    }
  }
  assert.equal(typeof applyAction(current, { type: "advanceKnockout" }), "string");
  assert.deepEqual(current.matches.slice(0, 30), oldResults);
  assert.deepEqual(initial.matches, []);
});
