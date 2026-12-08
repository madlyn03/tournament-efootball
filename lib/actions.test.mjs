import { strict as assert } from "node:assert";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./tournament" && context.parentURL?.endsWith("/lib/actions.ts")) {
      return next("./tournament.ts", context);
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
