import { useSyncExternalStore } from "react";
import type { Action } from "./actions";
import { EMPTY_STATE, type TournamentState } from "./tournament";

const API = "/api/tournament";
const POLL_MS = 10_000;

const listeners = new Set<() => void>();
let cache: TournamentState = EMPTY_STATE;
let adminPassword = "";
let timer: ReturnType<typeof setInterval> | undefined;

function apiUrl() {
  const id = new URLSearchParams(window.location.search).get("id");
  return id ? `${API}?id=${encodeURIComponent(id)}` : API;
}

export function currentTournamentId() {
  return new URLSearchParams(window.location.search).get("id") ?? "default";
}

export async function listTournaments(): Promise<{ id: string; name: string }[]> {
  const res = await fetch(`${API}?list=1`, { cache: "no-store" });
  if (!res.ok) throw new Error("Không tải được danh sách giải");
  return res.json();
}

export async function openTournament(id: string) {
  const url = id === "default" ? API : `${API}?id=${encodeURIComponent(id)}`;
  try {
    const res = await fetch(url, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      window.alert(data.error ?? "Không mở được giải");
      return;
    }
    window.history.replaceState(null, "", id === "default" ? "/" : `/?id=${encodeURIComponent(id)}`);
    set(data);
    window.dispatchEvent(new Event("tournament-changed"));
  } catch {
    window.alert("Không kết nối được máy chủ");
  }
}

function set(next: TournamentState) {
  cache = next;
  listeners.forEach((l) => l());
}

async function refresh() {
  try {
    const url = apiUrl();
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (url === apiUrl()) set(data);
    }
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
  return fetch(apiUrl(), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-admin-password": adminPassword,
    },
    body: JSON.stringify(body),
  });
}

export async function createTournament(name: string) {
  try {
    const res = await post({ type: "createTournament", name });
    const data = await res.json();
    if (!res.ok) {
      window.alert(data.error ?? "Không tạo được giải");
      return;
    }
    await openTournament(data.id);
  } catch {
    window.alert("Không kết nối được máy chủ");
  }
}

export async function deleteTournament(): Promise<boolean> {
  try {
    const res = await post({ type: "deleteTournament" });
    const data = await res.json();
    if (!res.ok) {
      window.alert(data.error ?? "Không xóa được giải");
      return false;
    }
    await openTournament("default");
    return true;
  } catch {
    window.alert("Không kết nối được máy chủ");
    return false;
  }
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
    const url = apiUrl();
    const res = await post(action);
    const data = await res.json();
    if (res.ok && url === apiUrl()) {
      set(data);
      return true;
    } else if (res.ok) {
      return false;
    } else {
      window.alert(data.error ?? "Có lỗi xảy ra");
      refresh();
      return false;
    }
  } catch {
    window.alert("Không kết nối được máy chủ");
    return false;
  }
}
