import { useSyncExternalStore } from "react";
import type { Action } from "./actions";
import { EMPTY_STATE, type TournamentState } from "./tournament";

const API = "/api/tournament";
const POLL_MS = 10_000;

const listeners = new Set<() => void>();
let cache: TournamentState = EMPTY_STATE;
let adminPassword = "";
let timer: ReturnType<typeof setInterval> | undefined;

function set(next: TournamentState) {
  cache = next;
  listeners.forEach((l) => l());
}

async function refresh() {
  try {
    const res = await fetch(API, { cache: "no-store" });
    if (res.ok) set(await res.json());
  } catch {
    // Keep the last known state when offline.
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (listeners.size === 1) {
    refresh();
    timer = setInterval(refresh, POLL_MS);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) clearInterval(timer);
  };
}

export function useTournament(): TournamentState {
  return useSyncExternalStore(
    subscribe,
    () => cache,
    () => EMPTY_STATE,
  );
}

async function post(body: object) {
  return fetch(API, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-admin-password": adminPassword,
    },
    body: JSON.stringify(body),
  });
}

export async function login(password: string): Promise<boolean> {
  adminPassword = password;
  const ok = (await post({ type: "login" })).ok;
  if (!ok) adminPassword = "";
  return ok;
}

export function logout() {
  adminPassword = "";
}

export async function dispatch(action: Action) {
  try {
    const res = await post(action);
    const data = await res.json();
    if (res.ok) set(data);
    else {
      window.alert(data.error ?? "Có lỗi xảy ra");
      refresh();
    }
  } catch {
    window.alert("Không kết nối được máy chủ");
  }
}
