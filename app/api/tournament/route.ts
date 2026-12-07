import { createHash, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { Redis } from "@upstash/redis";
import { applyAction, isPublicAction, type Action } from "@/lib/actions";
import { EMPTY_STATE, type TournamentState } from "@/lib/tournament";

const KEY = "tournament:state";

const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token =
  process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

// Local dev fallback when Redis is not configured.
let memory: TournamentState | null = null;

async function load(): Promise<TournamentState> {
  if (!redis) return memory ?? EMPTY_STATE;
  return (await redis.get<TournamentState>(KEY)) ?? EMPTY_STATE;
}

async function save(state: TournamentState) {
  if (!redis) memory = state;
  else await redis.set(KEY, state);
}

function checkAdmin(req: Request) {
  const expected = process.env.ADMIN_PASSWORD;
  const given = req.headers.get("x-admin-password") ?? "";
  if (!expected) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(given), h(expected));
}

export async function GET() {
  await connection();
  return Response.json(await load());
}

export async function POST(req: Request) {
  let body: { type?: string };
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

  const action = body as Action;
  if (!isPublicAction(action) && !admin) {
    return Response.json({ error: "Cần quyền admin" }, { status: 401 });
  }

  const result = applyAction(await load(), action);
  if (typeof result === "string") {
    return Response.json({ error: result }, { status: 400 });
  }
  await save(result);
  return Response.json(result);
}
