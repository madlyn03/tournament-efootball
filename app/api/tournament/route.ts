import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { Redis } from "@upstash/redis";
import { applyAction, isPublicAction, normalizeKnockoutBracket, type Action } from "@/lib/actions";
import { EMPTY_STATE, type TournamentState } from "@/lib/tournament";

const LEGACY_KEY = "tournament:state";
const INDEX_KEY = "tournament:ids";

const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token =
  process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;
const rawRedis = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;

// Local dev fallback when Redis is not configured.
const memory = new Map<string, TournamentState>();

function keyFor(id: string) {
  return id === "default" ? LEGACY_KEY : `tournament:state:${id}`;
}

async function load(id: string): Promise<TournamentState | null> {
  const state = redis ? await redis.get<TournamentState>(keyFor(id)) : memory.get(id);
  return state ? normalizeKnockoutBracket(state) : (id === "default" ? EMPTY_STATE : null);
}

function tournamentId(req: Request): string | null {
  const id = new URL(req.url).searchParams.get("id") ?? "default";
  return id === "default" || /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)
    ? id : null;
}

function checkAdmin(req: Request) {
  const expected = process.env.ADMIN_PASSWORD;
  const given = req.headers.get("x-admin-password") ?? "";
  if (!expected) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(given), h(expected));
}

export async function GET(req: Request) {
  await connection();
  if (new URL(req.url).searchParams.has("list")) {
    const ids = redis ? await redis.smembers(INDEX_KEY) : [...memory.keys()].filter((id) => id !== "default");
    const entries = await Promise.all(["default", ...ids].map(async (id) => {
      const state = await load(id);
      if (!state) throw new Error(`Không tìm thấy dữ liệu giải ${id}`);
      return { id, name: state.name };
    }));
    return Response.json(entries);
  }
  const id = tournamentId(req);
  if (!id) return Response.json({ error: "Mã giải không hợp lệ" }, { status: 400 });
  const state = await load(id);
  return state
    ? Response.json(state)
    : Response.json({ error: "Không tìm thấy giải" }, { status: 404 });
}

export async function POST(req: Request) {
  let body: { type?: string; name?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const admin = checkAdmin(req);

  if (body.type === "login") {
    return admin
      ? Response.json({ ok: true })
      : Response.json({ error: "Sai mật khẩu" }, { status: 401 });
  }

  const id = tournamentId(req);
  if (!id) return Response.json({ error: "Mã giải không hợp lệ" }, { status: 400 });
  if (body.type === "deleteTournament") {
    if (!admin) return Response.json({ error: "Cần quyền admin" }, { status: 401 });
    if (id === "default") return Response.json({ error: "Không thể xóa giải mặc định" }, { status: 400 });
    const state = await load(id);
    if (!state) return Response.json({ error: "Không tìm thấy giải" }, { status: 404 });
    if (redis) await redis.multi().del(keyFor(id)).srem(INDEX_KEY, id).exec();
    else memory.delete(id);
    return Response.json({ ok: true });
  }
  if (body.type === "createTournament") {
    if (!admin) return Response.json({ error: "Cần quyền admin" }, { status: 401 });
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 50) : "";
    if (!name) return Response.json({ error: "Tên giải không hợp lệ" }, { status: 400 });
    const source = await load(id);
    if (!source) return Response.json({ error: "Không tìm thấy giải" }, { status: 404 });
    const newId = randomUUID();
    const state: TournamentState = { name, teams: [], matches: [] };
    if (redis) await redis.multi().set(keyFor(newId), state).sadd(INDEX_KEY, newId).exec();
    else memory.set(newId, state);
    return Response.json({ id: newId });
  }
  const action = body as Action;
  if (!isPublicAction(action) && !admin) {
    return Response.json({ error: "Cần quyền admin" }, { status: 401 });
  }

  if (!redis || !rawRedis) {
    const current = memory.get(id) ?? (id === "default" ? EMPTY_STATE : null);
    if (!current) return Response.json({ error: "Không tìm thấy giải" }, { status: 404 });
    const result = applyAction(current, action);
    if (typeof result === "string") return Response.json({ error: result }, { status: 400 });
    memory.set(id, result);
    return Response.json(result);
  }

  for (let attempt = 0; attempt < 10; attempt++) {
    const raw = await rawRedis.get<string>(keyFor(id));
    if (raw === null && id !== "default") return Response.json({ error: "Không tìm thấy giải" }, { status: 404 });
    const current: TournamentState = raw === null ? EMPTY_STATE : JSON.parse(raw);
    const result = applyAction(current, action);
    if (typeof result === "string") return Response.json({ error: result }, { status: 400 });
    const saved = await redis.eval<string[], number>(
      `local current = redis.call("GET", KEYS[1])
       if (ARGV[1] == "0" and not current) or (ARGV[1] == "1" and current == ARGV[2]) then
         redis.call("SET", KEYS[1], ARGV[3])
         return 1
       end
       return 0`,
      [keyFor(id)],
      [raw === null ? "0" : "1", raw ?? "", JSON.stringify(result)],
    );
    if (saved === 1) return Response.json(result);
  }
  return Response.json({ error: "Dữ liệu đang thay đổi, vui lòng thử lại" }, { status: 409 });
}
