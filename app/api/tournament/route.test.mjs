import { strict as assert } from "node:assert";
import { registerHooks } from "node:module";
import { test } from "node:test";

process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";
process.env.KV_REST_API_URL = "";
process.env.KV_REST_API_TOKEN = "";
process.env.ADMIN_PASSWORD = "test-password";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server") {
      return next("data:text/javascript,export const connection = async () => {}", context);
    }
    if (specifier.startsWith("@/lib/")) {
      return next(new URL(`../../../lib/${specifier.slice(6)}.ts`, import.meta.url).href, context);
    }
    if ((specifier === "./tournament" || specifier === "./group-stage") && context.parentURL?.includes("/lib/")) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const { GET, POST } = await import("./route.ts");
const base = "http://localhost/api/tournament";
const get = async (query = "") => {
  const response = await GET(new Request(`${base}${query}`));
  assert.equal(response.status, 200);
  return response.json();
};
const post = async (query, action) => {
  const response = await POST(new Request(`${base}${query}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-admin-password": "test-password" },
    body: JSON.stringify(action),
  }));
  assert.equal(response.status, 200);
  return response.json();
};

test("new tournaments start empty without changing the existing tournament", async () => {
  const original = await get();
  const scored = await post("", {
    type: "setScore", matchId: original.matches[0].id, home: 3, away: 1,
  });
  const { id } = await post("", { type: "createTournament", name: "Giải mới" });
  assert.deepEqual(await get(`?id=${id}`), { name: "Giải mới", teams: [], matches: [] });
  assert.deepEqual(await get(), scored);
  assert.ok((await get("?list=1")).some((tournament) => tournament.id === id));

  await post(`?id=${id}`, { type: "addTeam", name: "Đội mới", manager: "Người chơi" });
  assert.equal((await get(`?id=${id}`)).teams.length, 1);
  assert.deepEqual(await get(), scored);
});
