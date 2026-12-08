import { strict as assert } from "node:assert";
import { test } from "node:test";
import { getTeamMatchHistory } from "./tournament.ts";

test("match history includes all completed games for the team, newest rounds first", () => {
  const match = (round, homeId, awayId, homeScore, awayScore) => ({
    id: `round-${round}`,
    round,
    homeId,
    awayId,
    homeScore,
    awayScore,
  });
  const matches = [
    match(2, "a", "b", 0, 0),
    match(7, "b", "a", 1, 2),
    match(1, "a", "b", 1, 0),
    match(5, "a", "b", 3, 1),
    match(4, "b", "a", 0, 2),
    match(3, "a", "b", 1, 1),
    match(8, "a", "b", null, null),
    match(9, "a", "b", 1, null),
    match(10, "b", "c", 2, 1),
  ];
  const before = structuredClone(matches);

  assert.deepEqual(getTeamMatchHistory(matches, "a").map((m) => m.round), [7, 5, 4, 3, 2, 1]);
  assert.deepEqual(matches, before);
  assert.deepEqual(getTeamMatchHistory(matches, "unknown"), []);
});
