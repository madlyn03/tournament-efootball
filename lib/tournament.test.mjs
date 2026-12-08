import { strict as assert } from "node:assert";
import { test } from "node:test";
import { getTeamMatchHistory, getTeamPendingMatches } from "./tournament.ts";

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

test("pending matches include only the team's incomplete games in round order", () => {
  const matches = [
    { id: "3", round: 3, homeId: "a", awayId: "b", homeScore: null, awayScore: null },
    { id: "1", round: 1, homeId: "b", awayId: "a", homeScore: 0, awayScore: null },
    { id: "2", round: 2, homeId: "a", awayId: "b", homeScore: 0, awayScore: 0 },
    { id: "4", round: 4, homeId: "b", awayId: "c", homeScore: null, awayScore: null },
  ];
  const before = structuredClone(matches);

  assert.deepEqual(getTeamPendingMatches(matches, "a").map((m) => m.id), ["1", "3"]);
  assert.deepEqual(getTeamPendingMatches(matches, "unknown"), []);
  assert.deepEqual(matches, before);
});
