"use client";

import { useState } from "react";
import { dispatch, login, logout, useTournament } from "@/lib/store";
import { computeStandings, type Match, type Team } from "@/lib/tournament";

type Tab = "standings" | "fixtures" | "admin";

// [primary, secondary, abbreviation] — stylised crests, not official logos.
const CLUBS: Record<string, [string, string, string]> = {
  "Inter Milan": ["#0a3a8c", "#111111", "INT"],
  Chelsea: ["#034694", "#ffffff", "CHE"],
  Juventus: ["#111111", "#ffffff", "JUV"],
  Arsenal: ["#ef0107", "#ffffff", "ARS"],
  "Manchester City": ["#6cabdd", "#1c2c5b", "MCI"],
  "Bayern Munich": ["#dc052d", "#0066b2", "FCB"],
  Liverpool: ["#c8102e", "#f6eb61", "LIV"],
  "AC Milan": ["#fb090b", "#111111", "MIL"],
  PSG: ["#004170", "#da291c", "PSG"],
  Barca: ["#a50044", "#004d98", "BAR"],
  Tottenham: ["#ffffff", "#132257", "TOT"],
  "Real Madrid": ["#ffffff", "#febe10", "RMA"],
  "Manchester United": ["#da291c", "#fbe122", "MUN"],
  Roma: ["#8e1f2f", "#f0bc42", "ROM"],
};

function Crest({ name, size = 28 }: { name: string; size?: number }) {
  const known = CLUBS[name];
  const hue = [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 360;
  const [c1, c2, abbr] = known ?? [
    `hsl(${hue} 55% 40%)`,
    "#ffffff",
    name.slice(0, 3).toUpperCase(),
  ];
  return (
    <svg
      width={size}
      height={size * 1.15}
      viewBox="0 0 40 46"
      className="shrink-0"
      aria-hidden
    >
      <path
        d="M20 1 L38 6 V22 C38 33 30 41 20 45 C10 41 2 33 2 22 V6 Z"
        fill={c1}
        stroke={c2}
        strokeWidth="2.5"
      />
      <text
        x="20"
        y="26"
        textAnchor="middle"
        fontSize="11"
        fontWeight="800"
        fill={c2}
        stroke={c1}
        strokeWidth="0.3"
      >
        {abbr}
      </text>
    </svg>
  );
}

const btn =
  "rounded-full bg-[#8ab4f8] px-4 py-2 text-sm font-medium text-[#202124] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40";
const input =
  "rounded-lg border border-[#5f6368] bg-transparent px-3 py-2 text-sm text-[#e8eaed] placeholder:text-[#9aa0a6] outline-none focus:border-[#8ab4f8]";
const card = "rounded-2xl border border-[#3c4043] bg-[#292a2d]";

export default function TournamentApp() {
  const state = useTournament();
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState<Tab>("standings");

  const tabs: [Tab, string][] = [
    ["standings", "Bảng xếp hạng"],
    ["fixtures", "Lịch thi đấu"],
    ...(isAdmin ? ([["admin", "Quản trị"]] as [Tab, string][]) : []),
  ];

  const toggleAdmin = async () => {
    if (isAdmin) {
      logout();
      setIsAdmin(false);
      setTab("standings");
      return;
    }
    const pw = window.prompt("Mật khẩu admin:");
    if (pw === null) return;
    if (await login(pw)) setIsAdmin(true);
    else window.alert("Sai mật khẩu");
  };

  return (
    <div className="min-h-screen bg-[#202124] text-[#e8eaed]">
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
        <header className="mb-4 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-normal sm:text-3xl">{state.name}</h1>
          <button
            onClick={toggleAdmin}
            className="rounded-full border border-[#5f6368] px-3 py-1.5 text-xs text-[#8ab4f8] hover:bg-[#8ab4f8]/10"
          >
            {isAdmin ? "Đăng xuất" : "Đăng nhập admin"}
          </button>
        </header>

        <nav className="mb-5 flex gap-6 border-b border-[#3c4043]">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`-mb-px border-b-[3px] pb-3 text-sm font-medium transition ${tab === id
                  ? "border-[#8ab4f8] text-[#8ab4f8]"
                  : "border-transparent text-[#9aa0a6] hover:text-[#e8eaed]"
                }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === "standings" && <Standings />}
        {tab === "fixtures" && <Fixtures isAdmin={isAdmin} />}
        {tab === "admin" && isAdmin && <AdminPanel />}
      </div>
    </div>
  );
}

function FormDots({ results }: { results: ("W" | "D" | "L")[] }) {
  const color = { W: "bg-[#81c995]", D: "bg-[#9aa0a6]", L: "bg-[#f28b82]" };
  return (
    <div className="flex justify-center gap-1">
      {results.map((r, i) => (
        <span
          key={i}
          className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-[#202124] ${color[r]}`}
        >
          {r === "W" ? "T" : r === "D" ? "H" : "B"}
        </span>
      ))}
    </div>
  );
}

function Standings() {
  const state = useTournament();
  const standings = computeStandings(state);

  const form = new Map<string, ("W" | "D" | "L")[]>();
  [...state.matches]
    .filter((m) => m.homeScore !== null && m.awayScore !== null)
    .sort((a, b) => a.round - b.round)
    .forEach((m) => {
      const h = m.homeScore!;
      const a = m.awayScore!;
      const push = (id: string, r: "W" | "D" | "L") =>
        form.set(id, [...(form.get(id) ?? []), r].slice(-5));
      push(m.homeId, h > a ? "W" : h < a ? "L" : "D");
      push(m.awayId, a > h ? "W" : a < h ? "L" : "D");
    });

  if (standings.length === 0)
    return <p className="text-[#9aa0a6]">Chưa có đội nào.</p>;

  return (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full min-w-[640px] text-sm">
        <thead className="text-xs text-[#9aa0a6]">
          <tr className="border-b border-[#3c4043] text-center">
            <th className="w-10 py-3 pl-4 text-left font-normal">#</th>
            <th className="py-3 text-left font-normal">Đội</th>
            {["Trận", "T", "H", "B", "BT", "BB", "HS", "Điểm", "Phong độ"].map(
              (h) => (
                <th key={h} className="px-2 py-3 font-normal">
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {standings.map((s, i) => (
            <tr
              key={s.team.id}
              className="border-b border-[#3c4043] text-center last:border-0 hover:bg-white/5"
            >
              <td className="relative py-3 pl-4 text-left">
                {i < 4 && (
                  <span className="absolute left-0 top-2 h-[calc(100%-1rem)] w-1 rounded-r bg-[#8ab4f8]" />
                )}
                {i + 1}
              </td>
              <td className="py-3 text-left">
                <div className="flex items-center gap-3">
                  <Crest name={s.team.name} />
                  <div>
                    <div className="font-medium">{s.team.name}</div>
                    <div className="text-xs text-[#9aa0a6]">
                      {s.team.manager}
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-2">{s.played}</td>
              <td className="px-2">{s.won}</td>
              <td className="px-2">{s.drawn}</td>
              <td className="px-2">{s.lost}</td>
              <td className="px-2">{s.gf}</td>
              <td className="px-2">{s.ga}</td>
              <td className="px-2">{s.gd > 0 ? `+${s.gd}` : s.gd}</td>
              <td className="px-2 font-bold">{s.points}</td>
              <td className="px-2">
                <FormDots results={form.get(s.team.id) ?? []} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-2 border-t border-[#3c4043] px-4 py-3 text-xs text-[#9aa0a6]">
        <span className="h-3 w-1 rounded bg-[#8ab4f8]" /> Top 4
      </div>
    </div>
  );
}

function Fixtures({ isAdmin }: { isAdmin: boolean }) {
  const state = useTournament();
  const teamById = new Map(state.teams.map((t) => [t.id, t]));
  const rounds = [...new Set(state.matches.map((m) => m.round))];
  const [round, setRound] = useState(1);
  const current = rounds.includes(round) ? round : (rounds[0] ?? 1);

  if (rounds.length === 0)
    return (
      <p className="text-[#9aa0a6]">Admin cần tạo lịch thi đấu trước.</p>
    );

  const idx = rounds.indexOf(current);
  const nav =
    "flex h-9 w-9 items-center justify-center rounded-full border border-[#5f6368] text-[#8ab4f8] hover:bg-[#8ab4f8]/10 disabled:opacity-30";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          aria-label="Vòng trước"
          className={nav}
          disabled={idx <= 0}
          onClick={() => setRound(rounds[idx - 1])}
        >
          ‹
        </button>
        <div className="text-center">
          <div className="text-lg">Vòng {current}</div>
          <div className="text-xs text-[#9aa0a6]">
            {rounds.length} vòng đấu
          </div>
        </div>
        <button
          aria-label="Vòng sau"
          className={nav}
          disabled={idx >= rounds.length - 1}
          onClick={() => setRound(rounds[idx + 1])}
        >
          ›
        </button>
      </div>

      <ul className={`${card} divide-y divide-[#3c4043]`}>
        {state.matches
          .filter((m) => m.round === current)
          .map((m) => (
            <MatchRow
              key={`${m.id}-${m.homeScore}-${m.awayScore}-${m.locked}`}
              match={m}
              isAdmin={isAdmin}
              home={teamById.get(m.homeId)}
              away={teamById.get(m.awayId)}
            />
          ))}
      </ul>
    </div>
  );
}

function MatchRow({
  match,
  isAdmin,
  home,
  away,
}: {
  match: Match;
  isAdmin: boolean;
  home?: Team;
  away?: Team;
}) {
  const [h, setH] = useState(match.homeScore?.toString() ?? "");
  const [a, setA] = useState(match.awayScore?.toString() ?? "");
  const played = match.homeScore !== null;
  const locked = !!match.locked;
  const valid = /^\d{1,2}$/.test(h) && /^\d{1,2}$/.test(a);

  const save = () =>
    dispatch({
      type: "setScore",
      matchId: match.id,
      home: Number(h),
      away: Number(a),
    });

  const score =
    "w-10 rounded-md border border-[#5f6368] bg-transparent py-1 text-center text-base font-semibold text-[#e8eaed] outline-none focus:border-[#8ab4f8]";

  return (
    <li className="p-4">
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3 text-right">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{home?.name}</div>
            <div className="truncate text-xs text-[#9aa0a6]">
              {home?.manager}
            </div>
          </div>
          <Crest name={home?.name ?? "?"} size={30} />
        </div>

        <div className="flex items-center gap-1.5">
          <input
            aria-label="Tỉ số đội nhà"
            className={score}
            inputMode="numeric"
            disabled={locked}
            value={h}
            onChange={(e) => setH(e.target.value)}
          />
          <span className="text-[#9aa0a6]">-</span>
          <input
            aria-label="Tỉ số đội khách"
            className={score}
            inputMode="numeric"
            disabled={locked}
            value={a}
            onChange={(e) => setA(e.target.value)}
          />
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Crest name={away?.name ?? "?"} size={30} />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{away?.name}</div>
            <div className="truncate text-xs text-[#9aa0a6]">
              {away?.manager}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-center gap-3 text-xs">
        <span className={played ? "text-[#81c995]" : "text-[#9aa0a6]"}>
          {locked ? "🔒 Đã khóa" : played ? "Đã lưu" : "Chưa đá"}
        </span>
        {!locked && (
          <button
            className="rounded-full px-3 py-1 text-[#8ab4f8] hover:bg-[#8ab4f8]/10 disabled:opacity-40"
            disabled={!valid}
            onClick={save}
          >
            {played ? "Cập nhật tỉ số" : "Lưu tỉ số"}
          </button>
        )}
        {isAdmin && played && (
          <button
            className="rounded-full px-3 py-1 text-[#fdd663] hover:bg-[#fdd663]/10"
            onClick={() =>
              dispatch({
                type: "setLocked",
                matchId: match.id,
                locked: !locked,
              })
            }
          >
            {locked ? "Mở khóa" : "Khóa"}
          </button>
        )}
        {played && !locked && (
          <button
            className="rounded-full px-3 py-1 text-[#f28b82] hover:bg-[#f28b82]/10"
            onClick={() => {
              setH("");
              setA("");
              dispatch({ type: "clearScore", matchId: match.id });
            }}
          >
            Xóa
          </button>
        )}
      </div>
    </li>
  );
}

function AdminPanel() {
  const state = useTournament();
  const [name, setName] = useState("");
  const [manager, setManager] = useState("");
  const [doubleRound, setDoubleRound] = useState(false);
  const [title, setTitle] = useState(state.name);

  const addTeam = () => {
    if (!name.trim() || !manager.trim()) return;
    dispatch({ type: "addTeam", name, manager });
    setName("");
    setManager("");
  };

  const removeTeam = (id: string) => dispatch({ type: "removeTeam", id });
  const toggleDone = (id: string) => dispatch({ type: "toggleDone", id });

  return (
    <section className={`${card} space-y-5 p-5`}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm text-[#9aa0a6]">Tên giải:</label>
        <input
          className={`${input} w-72`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => dispatch({ type: "setName", name: title })}
        />
      </div>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addTeam();
        }}
      >
        <input
          className={input}
          placeholder="Tên CLB (vd: MU)"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className={input}
          placeholder="Người chơi"
          value={manager}
          onChange={(e) => setManager(e.target.value)}
        />
        <button className={btn} type="submit">
          Thêm đội
        </button>
      </form>

      <ul className="grid gap-2 sm:grid-cols-2">
        {state.teams.map((t) => (
          <li
            key={t.id}
            className="flex items-center gap-3 rounded-xl border border-[#3c4043] p-2"
          >
            <Crest name={t.name} size={24} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{t.name}</div>
              <div className="truncate text-xs text-[#9aa0a6]">
                {t.manager}
              </div>
            </div>
            <button
              onClick={() => toggleDone(t.id)}
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${t.done
                  ? "bg-[#81c995]/20 text-[#81c995]"
                  : "bg-[#3c4043] text-[#9aa0a6]"
                }`}
            >
              {t.done ? "Done" : "Chưa"}
            </button>
            <button
              aria-label="Xóa đội"
              className="text-[#f28b82]"
              onClick={() => removeTeam(t.id)}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={doubleRound}
            onChange={(e) => setDoubleRound(e.target.checked)}
          />
          Đá lượt đi và về
        </label>
        <button
          className={btn}
          disabled={state.teams.length < 2}
          onClick={() => {
            if (
              state.matches.every((m) => m.homeScore === null) ||
              window.confirm("Tạo lại lịch sẽ xóa toàn bộ kết quả. Tiếp tục?")
            ) {
              dispatch({ type: "generate", doubleRound });
            }
          }}
        >
          Tạo lịch xoay tua
        </button>
      </div>
    </section>
  );
}
