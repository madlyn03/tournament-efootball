import { strict as assert } from "node:assert";
import { test } from "node:test";
import { getKnockoutLinks, getTeamMatchHistory, getTeamPendingMatches } from "./tournament.ts";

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

test("knockout links follow source matches, byes, and known winners without guessing", () => {
  const previous = [
    { id: "a", round: 1, homeId: "a", awayId: "b", homeScore: 0, awayScore: 1, bracketPosition: 0 },
    { id: "b", round: 1, homeId: "c", awayId: "", homeScore: null, awayScore: null, bye: true, bracketPosition: 1 },
    { id: "c", round: 1, homeId: "d", awayId: "e", homeScore: null, awayScore: null, bracketPosition: 2 },
    { id: "d", round: 1, homeId: "f", awayId: "g", homeScore: 2, awayScore: 1, bracketPosition: 3 },
  ];
  const next = [
    { id: "x", round: 2, homeId: "c", awayId: "", homeScore: null, awayScore: null, homeFromMatchId: undefined, awayFromMatchId: "c", bracketPosition: 0 },
    { id: "y", round: 2, homeId: "f", awayId: "b", homeScore: null, awayScore: null, bracketPosition: 1 },
    { id: "z", round: 2, homeId: "", awayId: "d", homeScore: null, awayScore: null, awayFromMatchId: "missing", bracketPosition: 2 },
  ];

  assert.deepEqual(getKnockoutLinks(previous, next), [
    { fromPosition: 1, toPosition: 0 },
    { fromPosition: 2, toPosition: 0 },
    { fromPosition: 3, toPosition: 1 },
    { fromPosition: 0, toPosition: 1 },
  ]);
});
