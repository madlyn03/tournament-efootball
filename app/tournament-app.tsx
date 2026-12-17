"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import {
  createTournament,
  currentTournamentId,
  deleteTournament,
  dispatch,
  listTournaments,
  login,
  logout,
  openTournament,
  useTournament,
} from "@/lib/store";
import { groupStandings, validateGroupStage, type GroupStage } from "@/lib/group-stage";
import {
  computeStandings,
  getCurrentKnockoutRound,
  getTeamMatchHistory,
  getTeamPendingMatches,
  MAX_LOGO_DATA_URL_LENGTH,
  type Match,
  type Team,
} from "@/lib/tournament";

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

function Crest({ name, logo, size = 34 }: { name: string; logo?: string; size?: number }) {
  const known = CLUBS[name];
  const hue = [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 360;
  const [c1, c2, abbr] = known ?? [
    `hsl(${hue} 55% 40%)`,
    "#ffffff",
    name.slice(0, 3).toUpperCase(),
  ];
  if (logo) {
    return (
      <Image
        src={logo}
        alt=""
        width={size}
        height={Math.round(size * 1.15)}
        unoptimized
        className="shrink-0 object-contain"
      />
    );
  }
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
  "rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--button-text)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40";
const input =
  "rounded-lg border border-[var(--border-strong)] bg-transparent px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--accent)]";
const card = "rounded-2xl border border-[var(--border)] bg-[var(--surface)]";

export default function TournamentApp() {
  const state = useTournament();
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState<Tab>("standings");
  const [tournaments, setTournaments] = useState<{ id: string; name: string }[]>([]);
  const [selectedTournament, setSelectedTournament] = useState("default");
  const [listError, setListError] = useState("");
  const themeSelectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("tournament-theme");
      if (savedTheme === "light" || savedTheme === "dark") {
        document.documentElement.dataset.theme = savedTheme;
        if (themeSelectRef.current) themeSelectRef.current.value = savedTheme;
      }
    } catch (error) {
      console.warn("Không thể tải giao diện đã lưu.", error);
    }
  }, []);

  useEffect(() => {
    const updateList = () => {
      setSelectedTournament(currentTournamentId());
      listTournaments().then((items) => {
        setTournaments(items);
        setListError("");
      }).catch(() => setListError("Không tải được danh sách giải."));
    };
    window.addEventListener("tournament-changed", updateList);
    listTournaments().then((items) => {
      setSelectedTournament(currentTournamentId());
      setTournaments(items);
    }).catch(() => {
      setSelectedTournament(currentTournamentId());
      setListError("Không tải được danh sách giải.");
    });
    return () => window.removeEventListener("tournament-changed", updateList);
  }, []);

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
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Image
              src="/kf-solo-logo.png"
              alt="KF Solo Football Gaming"
              width={52}
              height={52}
              priority
              className="h-12 w-12 rounded-xl object-cover shadow-sm"
            />
            <h1 className="text-2xl font-normal sm:text-3xl">{state.name}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="theme-select" className="text-sm text-[var(--muted)]">Giao diện:</label>
            <select
              id="theme-select"
              ref={themeSelectRef}
              className={`${input} bg-[var(--surface)]`}
              defaultValue="dark"
              onChange={(event) => {
                const theme = event.target.value;
                document.documentElement.dataset.theme = theme;
                try {
                  localStorage.setItem("tournament-theme", theme);
                } catch (error) {
                  console.warn("Không thể lưu lựa chọn giao diện.", error);
                }
              }}
            >
              <option value="light">Sáng</option>
              <option value="dark">Tối</option>
            </select>
            <button
              onClick={toggleAdmin}
              className="rounded-full border border-[var(--border-strong)] px-3 py-1.5 text-xs text-[var(--accent)] hover:bg-[var(--accent)]/10"
            >
              {isAdmin ? "Đăng xuất" : "Đăng nhập admin"}
            </button>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label htmlFor="tournament-select" className="text-sm text-[var(--muted)]">Giải đấu:</label>
          <select
            id="tournament-select"
            className={`${input} bg-[var(--surface)]`}
            value={selectedTournament}
            onChange={(event) => void openTournament(event.target.value)}
          >
            {!tournaments.some((tournament) => tournament.id === selectedTournament) && (
              <option value={selectedTournament}>{state.name}</option>
            )}
            {tournaments.map((tournament) => (
              <option key={tournament.id} value={tournament.id}>{tournament.name}</option>
            ))}
          </select>
          {listError && <span role="alert" className="text-sm text-[var(--danger)]">{listError}</span>}
          {isAdmin && (
            <>
              <button type="button" className={btn} onClick={() => {
                const name = window.prompt("Tên giải mới (bắt đầu với danh sách đội trống):");
                if (name !== null) void createTournament(name);
              }}>
                Tạo giải mới
              </button>
              {selectedTournament !== "default" && (
                <button
                  type="button"
                  className="rounded-full border border-[var(--danger)] px-4 py-2 text-sm font-medium text-[var(--danger)] transition hover:bg-[var(--danger)]/10"
                  onClick={() => {
                    if (window.confirm(`Xóa giải "${state.name}"? Thao tác này không thể hoàn tác.`)) {
                      void deleteTournament();
                    }
                  }}
                >
                  Xóa giải
                </button>
              )}
            </>
          )}
        </div>

        <nav className="mb-5 flex gap-6 border-b border-[var(--border)]">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`-mb-px border-b-[3px] pb-3 text-sm font-medium transition ${tab === id
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
                }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === "standings" && <Standings key={selectedTournament} />}
        {tab === "fixtures" && <Fixtures key={selectedTournament} isAdmin={isAdmin} />}
        {tab === "admin" && isAdmin && <AdminPanel key={selectedTournament} />}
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
  const tables = state.groupStage
    ? groupStandings(state.groupStage, state.teams, state.matches.filter((match) => !match.knockoutRound))
        .map(({ group, standings }) => ({ name: group.name, standings }))
    : [{ name: "", standings }];
  const directIds = new Set(
    state.groupStage ? tables.flatMap((table) => table.standings.slice(0, state.groupStage!.advancePerGroup).map((standing) => standing.team.id)) : [],
  );
  const extraIds = new Set(
    state.groupStage ? tables
      .map((table) => table.standings[state.groupStage!.advancePerGroup])
      .filter((standing) => standing !== undefined)
      .sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.team.name.localeCompare(b.team.name))
      .slice(0, state.groupStage.extraQualifiers)
      .map((standing) => standing.team.id) : [],
  );
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const historyDialogRef = useRef<HTMLDialogElement>(null);
  const selectedTeam = state.teams.find((team) => team.id === selectedTeamId);
  const teamById = new Map(state.teams.map((team) => [team.id, team]));
  const matchHistory = selectedTeam
    ? getTeamMatchHistory(state.matches, selectedTeam.id)
    : [];
  const pendingMatches = selectedTeam
    ? getTeamPendingMatches(state.matches, selectedTeam.id)
    : [];
  const lastKnockoutRound = Math.max(0, ...state.matches.map((match) => match.knockoutRound ?? 0));
  const lastKnockoutMatches = state.matches.filter((match) => match.knockoutRound === lastKnockoutRound && lastKnockoutRound > 0);
  const finalMatch = lastKnockoutMatches.length === 1 &&
    (lastKnockoutRound > 1 || state.knockout?.byes.length === 0)
    ? lastKnockoutMatches[0] : undefined;
  const championId = finalMatch && finalMatch.homeScore !== null && finalMatch.awayScore !== null
    ? finalMatch.homeScore > finalMatch.awayScore ? finalMatch.homeId : finalMatch.awayId
    : undefined;

  useEffect(() => {
    const dialog = historyDialogRef.current;
    if (!dialog) return;
    if (selectedTeam && !dialog.open) dialog.showModal();
    else if (!selectedTeam && dialog.open) dialog.close();
  }, [selectedTeam]);

  const form = new Map<string, ("W" | "D" | "L")[]>();
  [...state.matches]
    .filter((m) => !m.knockoutRound && m.homeScore !== null && m.awayScore !== null)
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
    return <p className="text-[var(--muted)]">Chưa có đội nào.</p>;

  return (
    <>
    {tables.map((table) => (
    <div key={table.name} className={`${card} mb-4 overflow-x-auto`}>
      {table.name && <h2 className="px-4 pt-4 text-lg">{table.name}</h2>}
      <table className="w-full min-w-[640px] text-sm">
        <thead className="text-xs text-[var(--muted)]">
          <tr className="border-b border-[var(--border)] text-center">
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
          {table.standings.map((s, i) => (
            <tr
              key={s.team.id}
              onClick={(event) => {
                event.currentTarget.querySelector("button")?.focus({ preventScroll: true });
                setSelectedTeamId(s.team.id);
              }}
              className="cursor-pointer border-b border-[var(--border)] text-center last:border-0 hover:bg-[var(--row-hover)]"
            >
              <td className="relative py-3 pl-4 text-left">
                {(state.groupStage ? directIds.has(s.team.id) || extraIds.has(s.team.id) : i < 4) && (
                  <span className="absolute left-0 top-2 h-[calc(100%-1rem)] w-1 rounded-r bg-[var(--accent)]" />
                )}
                {i + 1}
              </td>
              <td className="py-3 text-left">
                <button
                  type="button"
                  className="flex items-center gap-3 rounded text-left hover:text-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  aria-haspopup="dialog"
                  aria-controls="match-history"
                  aria-label={`Xem lịch sử trận đấu của ${s.team.name}`}
                >
                  <Crest name={s.team.name} logo={s.team.logo} />
                  <div>
                    <div className="font-medium">{s.team.name}</div>
                    <div className="text-xs text-[var(--muted)]">
                      {s.team.manager}
                    </div>
                  </div>
                </button>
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
      <div className="flex items-center gap-2 border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--muted)]">
        <span className="h-3 w-1 rounded bg-[var(--accent)]" /> {state.groupStage ? "Vị trí đi tiếp (tạm tính cho đến khi chốt)" : "Top 4"}
      </div>
    </div>
    ))}
    {state.knockout && (
      <section className={`${card} mb-4 p-4`}>
        <h2 className="text-lg">Đội đi tiếp</h2>
        {championId && <p className="mt-2 font-medium text-[var(--success)]">Vô địch: {teamById.get(championId)?.name ?? "Đội không xác định"}</p>}
        <p className="mt-1 text-xs text-[var(--muted)]">Theo thứ tự hạt giống từ thành tích vòng bảng.</p>
        <ol className="mt-2 list-inside list-decimal text-sm">
          {state.knockout.seeds.map((id) => (
            <li key={id} className="py-1">
              {teamById.get(id)?.name ?? "Đội không xác định"}
              {state.knockout?.byes.includes(id) && <span className="ml-2 text-xs text-[var(--accent)]">Miễn vòng đầu</span>}
            </li>
          ))}
        </ol>
      </section>
    )}
    <dialog
      id="match-history"
      ref={historyDialogRef}
      aria-labelledby="match-history-title"
      onClose={() => setSelectedTeamId(null)}
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.target === event.currentTarget &&
          (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom)
        ) {
          event.currentTarget.close();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.currentTarget.close();
        }
      }}
      className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-[var(--foreground)] backdrop:bg-black/70 sm:p-6"
    >
      {selectedTeam && (
        <>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="match-history-title" className="text-lg">Lịch sử trận đấu: {selectedTeam.name}</h2>
              <p className="text-sm text-[var(--muted)]">{selectedTeam.manager}</p>
            </div>
            <button
              type="button"
              onClick={() => historyDialogRef.current?.close()}
              className="rounded-full px-3 py-1 text-sm text-[var(--accent)] hover:bg-[var(--accent)]/10"
            >
              Đóng
            </button>
          </div>
          <p className="mt-1 text-xs text-[var(--muted)]">Trận đã có tỉ số được sắp xếp theo vòng đấu, vòng mới nhất trước.</p>
          {matchHistory.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--muted)]">Đội này chưa có trận đấu có tỉ số.</p>
          ) : (
            <TeamMatchList matches={matchHistory} teamById={teamById} />
          )}
          <section aria-labelledby="pending-matches-title" className="mt-6">
            <h3 id="pending-matches-title" className="text-base font-medium">Các trận chưa đá</h3>
            <p className="mt-1 text-xs text-[var(--muted)]">Sắp xếp theo vòng đấu, vòng gần nhất trước.</p>
            {pendingMatches.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--muted)]">Không có trận nào đang chờ.</p>
            ) : (
              <TeamMatchList matches={pendingMatches} teamById={teamById} />
            )}
          </section>
        </>
      )}
    </dialog>
    </>
  );
}

function TeamMatchList({ matches, teamById }: { matches: Match[]; teamById: Map<string, Team> }) {
  return (
    <ul className="mt-4 grid grid-cols-1 gap-x-8 border-t border-[var(--border)] sm:grid-cols-2">
      {matches.map((match) => {
        const home = teamById.get(match.homeId);
        const away = teamById.get(match.awayId);
        const homeName = home?.name ?? "Đội không xác định";
        const awayName = away?.name ?? "Đội không xác định";
        const complete = match.homeScore !== null && match.awayScore !== null;
        const unplayed = match.homeScore === null && match.awayScore === null;
        return (
          <li
            key={match.id}
            className="grid grid-cols-[minmax(0,1fr)_2.5rem_4.5rem] items-center gap-y-3 border-b border-[var(--border)] py-5 text-sm sm:text-base"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Crest name={homeName} logo={home?.logo} size={30} />
              <div className="min-w-0 break-words">
                <div>{homeName}</div>
                {home && <div className="text-xs text-[var(--muted)]">{home.manager}</div>}
              </div>
            </div>
            <span className="text-center font-medium">{match.homeScore ?? "–"}</span>
            <div className="row-span-2 flex h-full flex-col items-center justify-center border-l border-[var(--border)] pl-2 text-center">
              <span className={complete ? "" : "text-xs"}>{complete ? "KT" : unplayed ? "Chưa đá" : "Chưa đủ tỉ số"}</span>
              <span className="text-xs text-[var(--muted)]">Vòng {match.round}</span>
            </div>
            <div className="flex min-w-0 items-center gap-3">
              <Crest name={awayName} logo={away?.logo} size={30} />
              <div className="min-w-0 break-words">
                <div>{awayName}</div>
                {away && <div className="text-xs text-[var(--muted)]">{away.manager}</div>}
              </div>
            </div>
            <span className="text-center font-medium">{match.awayScore ?? "–"}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Fixtures({ isAdmin }: { isAdmin: boolean }) {
  const state = useTournament();
  const teamById = new Map(state.teams.map((t) => [t.id, t]));
  const rounds = [...new Set(state.matches.map((m) => m.round))];
  const [round, setRound] = useState<number | null>(null);
  const currentKnockoutRound = getCurrentKnockoutRound(state);
  const activeKnockoutFixture = state.matches.find(
    (match) => match.knockoutRound === currentKnockoutRound,
  );
  const defaultRound = state.knockout
    ? activeKnockoutFixture?.round ?? rounds[0] ?? 1
    : rounds[0] ?? 1;
  const requestedRound = round ?? defaultRound;
  const current = rounds.includes(requestedRound) ? requestedRound : (rounds[0] ?? 1);

  if (rounds.length === 0)
    return (
      <p className="text-[var(--muted)]">Admin cần tạo lịch thi đấu trước.</p>
    );

  const idx = rounds.indexOf(current);
  const nav =
    "flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--accent)] hover:bg-[var(--accent)]/10 disabled:opacity-30";

  return (
    <div className="space-y-4">
      {state.knockout && (
        <KnockoutBracket matches={state.matches} teamById={teamById} />
      )}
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
          <div className="text-xs text-[var(--muted)]">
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

      <ul className={`${card} divide-y divide-[var(--border)]`}>
        {state.matches
          .filter((m) => m.round === current)
          .map((m) => (
            <MatchRow
              key={`${m.id}-${m.homeScore}-${m.awayScore}-${m.locked}`}
              match={m}
              isAdmin={isAdmin}
              home={teamById.get(m.homeId)}
              away={teamById.get(m.awayId)}
              label={m.knockoutRound
                ? `Loại trực tiếp - vòng ${m.knockoutRound}`
                : state.groupStage?.groups.find((group) => group.id === m.groupId)?.name}
              frozen={!!state.knockout && (
                !m.knockoutRound ||
                m.knockoutRound !== currentKnockoutRound ||
                !!m.bye
              )}
            />
          ))}
      </ul>
    </div>
  );
}

function knockoutRoundTitle(round: number, totalRounds: number) {
  const remaining = totalRounds - round;
  if (remaining === 0) return "Chung kết";
  if (remaining === 1) return "Bán kết";
  if (remaining === 2) return "Tứ kết";
  return `Vòng ${2 ** (remaining + 1)} đội`;
}

function KnockoutBracket({
  matches,
  teamById,
}: {
  matches: Match[];
  teamById: Map<string, Team>;
}) {
  const knockoutMatches = matches.filter((match) => match.knockoutRound !== undefined);
  const rounds = [...new Set(knockoutMatches.map((match) => match.knockoutRound!))]
    .sort((a, b) => a - b);
  if (rounds.length === 0) return null;

  const firstRoundSlots = 2 ** (rounds.length - 1);
  const sideRows = Math.max(1, firstRoundSlots / 2);
  const outerRounds = rounds.slice(0, -1);
  const finalRound = rounds[rounds.length - 1];

  return (
    <section className={`${card} overflow-hidden`}>
      <header className="border-b border-[var(--border)] px-4 py-3">
        <h2 className="text-lg font-semibold">Nhánh loại trực tiếp</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Theo thứ tự hạt giống · Đội thắng đi tiếp theo nhánh cố định
        </p>
      </header>
      <div className="bg-[var(--background)]/40 p-3 sm:p-5">
        <div className="overflow-x-auto pb-3">
          <div className="mx-auto flex w-max items-stretch gap-2 sm:gap-3">
            <div className="flex items-stretch gap-2 sm:gap-3">
              {outerRounds.map((round) => (
                <BracketRoundColumn
                  key={`left-${round}`}
                  matches={knockoutMatches}
                  teamById={teamById}
                  round={round}
                  totalRounds={rounds.length}
                  sideRows={sideRows}
                  side="left"
                />
              ))}
            </div>

            <section className="w-60 shrink-0">
              <h3 className="mb-3 flex h-8 items-end justify-center text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
                Chung kết
              </h3>
              <ol
                className="grid"
                style={{ gridTemplateRows: `repeat(${sideRows}, minmax(4.75rem, auto))` }}
              >
                {knockoutMatches
                  .filter((match) => match.knockoutRound === finalRound)
                  .map((match) => (
                    <BracketMatchCard
                      key={match.id}
                      match={match}
                      teamById={teamById}
                      className="border-[var(--accent)]/50 bg-[var(--surface)] shadow-lg shadow-[var(--accent)]/5"
                      style={{ gridRow: `1 / span ${sideRows}` }}
                    />
                  ))}
              </ol>
            </section>

            <div className="flex items-stretch gap-2 sm:gap-3">
              {[...outerRounds].reverse().map((round) => (
                <BracketRoundColumn
                  key={`right-${round}`}
                  matches={knockoutMatches}
                  teamById={teamById}
                  round={round}
                  totalRounds={rounds.length}
                  sideRows={sideRows}
                  side="right"
                />
              ))}
            </div>
          </div>
        </div>
        <p className="text-center text-xs text-[var(--muted)]">
          Các ô “Chưa xác định” sẽ được cập nhật sau khi chốt kết quả vòng trước.
        </p>
      </div>
    </section>
  );
}

function BracketRoundColumn({
  matches,
  teamById,
  round,
  totalRounds,
  sideRows,
  side,
}: {
  matches: Match[];
  teamById: Map<string, Team>;
  round: number;
  totalRounds: number;
  sideRows: number;
  side: "left" | "right";
}) {
  const rowSpan = 2 ** (round - 1);
  const positionsInRound = sideRows * 2 / rowSpan;
  const matchesPerSide = positionsInRound / 2;
  const roundMatches = matches
    .filter((match) => match.knockoutRound === round)
    .sort((a, b) => (a.bracketPosition ?? 0) - (b.bracketPosition ?? 0))
    .filter((match, index) => {
      const position = match.bracketPosition ?? index;
      return side === "left"
        ? position < matchesPerSide
        : position >= matchesPerSide && position < positionsInRound;
    });

  return (
    <section className="w-52 shrink-0 sm:w-56">
      <h3 className="mb-3 flex h-8 items-end justify-center text-xs font-semibold text-[var(--muted)]">
        {knockoutRoundTitle(round, totalRounds)}
      </h3>
      <ol
        className="grid gap-y-2"
        style={{ gridTemplateRows: `repeat(${sideRows}, minmax(4.75rem, auto))` }}
      >
        {roundMatches.map((match, index) => {
          const position = match.bracketPosition ?? index;
          const localPosition = side === "left" ? position : position - matchesPerSide;
          return (
            <BracketMatchCard
              key={match.id}
              match={match}
              teamById={teamById}
              className="border-[var(--border)] bg-[var(--surface)]"
              style={{ gridRow: `${localPosition * rowSpan + 1} / span ${rowSpan}` }}
              connector={side}
            />
          );
        })}
      </ol>
    </section>
  );
}

function BracketMatchCard({
  match,
  teamById,
  className,
  style,
  connector,
}: {
  match: Match;
  teamById: Map<string, Team>;
  className: string;
  style?: CSSProperties;
  connector?: "left" | "right";
}) {
  const home = teamById.get(match.homeId);
  const away = teamById.get(match.awayId);
  const complete = match.homeScore !== null && match.awayScore !== null;
  const homeWinner = complete && match.homeScore! > match.awayScore!;
  const awayWinner = complete && match.awayScore! > match.homeScore!;

  return (
    <li
      className={`relative flex flex-col justify-center rounded-xl border px-2.5 py-2 shadow-sm ${className} ${
        connector === "left"
          ? "after:absolute after:-right-3 after:top-1/2 after:h-px after:w-3 after:bg-[var(--border-strong)]"
          : connector === "right"
          ? "before:absolute before:-left-3 before:top-1/2 before:h-px before:w-3 before:bg-[var(--border-strong)]"
          : ""
      }`}
      style={style}
    >
      <BracketTeamRow
        team={home}
        score={match.homeScore}
        winner={homeWinner}
      />
      <div className="my-1 border-t border-[var(--border)]" />
      <BracketTeamRow
        team={away}
        score={match.awayScore}
        winner={awayWinner}
        placeholder={match.bye ? "Miễn vòng đầu" : undefined}
      />
    </li>
  );
}

function BracketTeamRow({
  team,
  score,
  winner,
  placeholder,
}: {
  team?: Team;
  score: number | null;
  winner: boolean;
  placeholder?: string;
}) {
  return (
    <div className={`flex min-w-0 items-center gap-2 text-xs ${winner ? "font-semibold text-[var(--accent)]" : ""}`}>
      {team ? (
        <Crest name={team.name} logo={team.logo} size={24} />
      ) : (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--border-strong)] text-[10px] text-[var(--muted)]">
          ?
        </span>
      )}
      <span className={`min-w-0 flex-1 truncate ${team ? "" : "text-[var(--muted)]"}`}>
        {team?.name ?? placeholder ?? "Chưa xác định"}
      </span>
      <span className={`min-w-4 text-right tabular-nums ${score === null ? "text-[var(--muted)]" : ""}`}>
        {score ?? "–"}
      </span>
    </div>
  );
}

function MatchRow({
  match,
  isAdmin,
  home,
  away,
  label,
  frozen = false,
}: {
  match: Match;
  isAdmin: boolean;
  home?: Team;
  away?: Team;
  label?: string;
  frozen?: boolean;
}) {
  const [h, setH] = useState(match.homeScore?.toString() ?? "");
  const [a, setA] = useState(match.awayScore?.toString() ?? "");
  const played = match.homeScore !== null;
  const unresolved = !home || !away;
  const locked = !!match.locked || frozen || unresolved || !!match.bye;
  const valid = !unresolved && /^\d{1,2}$/.test(h) && /^\d{1,2}$/.test(a) &&
    (!match.knockoutRound || Number(h) !== Number(a));

  const save = () =>
    dispatch({
      type: "setScore",
      matchId: match.id,
      home: Number(h),
      away: Number(a),
    });

  const score =
    "w-10 rounded-md border border-[var(--border-strong)] bg-transparent py-1 text-center text-base font-semibold text-[var(--foreground)] outline-none focus:border-[var(--accent)]";

  return (
    <li className="p-4">
      {label && <div className="mb-3 text-center text-xs text-[var(--muted)]">{label}</div>}
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3 text-right">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{home?.name ?? "Chưa xác định"}</div>
            <div className="truncate text-xs text-[var(--muted)]">
              {home?.manager}
            </div>
          </div>
          {home && <Crest name={home.name} logo={home.logo} size={36} />}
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
          <span className="text-[var(--muted)]">-</span>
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
          {away && <Crest name={away.name} logo={away.logo} size={36} />}
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{away?.name ?? "Chưa xác định"}</div>
            <div className="truncate text-xs text-[var(--muted)]">
              {away?.manager}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-center gap-3 text-xs">
        <span className={played ? "text-[var(--success)]" : "text-[var(--muted)]"}>
          {match.bye
            ? "Miễn vòng đầu"
            : unresolved
            ? "Chưa xác định"
            : frozen
            ? "Đã chốt"
            : locked
            ? "🔒 Đã khóa"
            : played
            ? "Đã lưu"
            : "Chưa đá"}
        </span>
        {!locked && (
          <button
            className="rounded-full px-3 py-1 text-[var(--accent)] hover:bg-[var(--accent)]/10 disabled:opacity-40"
            disabled={!valid}
            onClick={save}
          >
            {played ? "Cập nhật tỉ số" : "Lưu tỉ số"}
          </button>
        )}
        {isAdmin && played && !frozen && (
          <button
            className="rounded-full px-3 py-1 text-[var(--warning)] hover:bg-[var(--warning)]/10"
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
            className="rounded-full px-3 py-1 text-[var(--danger)] hover:bg-[var(--danger)]/10"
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
      {match.knockoutRound && h && a && Number(h) === Number(a) && (
        <p className="mt-2 text-center text-xs text-[var(--danger)]">Trận loại trực tiếp không được hòa.</p>
      )}
    </li>
  );
}

function AdminPanel() {
  const state = useTournament();
  const [name, setName] = useState("");
  const [manager, setManager] = useState("");
  const [doubleRound, setDoubleRound] = useState(false);
  const [title, setTitle] = useState(state.name);
  const [uploadingTeamId, setUploadingTeamId] = useState<string | null>(null);
  const [editingTeam, setEditingTeam] = useState<{ id: string; name: string; manager: string } | null>(null);
  const [savingTeam, setSavingTeam] = useState(false);
  const lastKnockoutRound = Math.max(0, ...state.matches.map((match) => match.knockoutRound ?? 0));
  const currentKnockoutRound = getCurrentKnockoutRound(state);
  const knockoutMatches = state.matches.filter(
    (match) => match.knockoutRound === currentKnockoutRound && !match.bye,
  );
  const knockoutComplete = knockoutMatches.length > 0 && knockoutMatches.every(
    (match) => match.homeScore !== null && match.awayScore !== null,
  );
  const champion = knockoutComplete && currentKnockoutRound === lastKnockoutRound &&
    knockoutMatches.length === 1
    ? state.teams.find((team) => team.id === (knockoutMatches[0].homeScore! > knockoutMatches[0].awayScore!
      ? knockoutMatches[0].homeId : knockoutMatches[0].awayId))
    : undefined;

  const addTeam = () => {
    if (!name.trim() || !manager.trim()) return;
    dispatch({ type: "addTeam", name, manager });
    setName("");
    setManager("");
  };

  const removeTeam = (id: string) => dispatch({ type: "removeTeam", id });
  const toggleDone = (id: string) => dispatch({ type: "toggleDone", id });
  const saveTeam = async () => {
    if (!editingTeam || !editingTeam.name.trim() || !editingTeam.manager.trim()) {
      window.alert("Vui lòng nhập tên đội và tên người chơi.");
      return;
    }
    setSavingTeam(true);
    try {
      if (await dispatch({ type: "editTeam", ...editingTeam })) setEditingTeam(null);
    } finally {
      setSavingTeam(false);
    }
  };

  const uploadLogo = async (id: string, file: File) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      window.alert("Chọn ảnh PNG, JPEG hoặc WebP.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      window.alert("Ảnh phải nhỏ hơn hoặc bằng 5 MB.");
      return;
    }
    setUploadingTeamId(id);
    try {
      const bitmap = await createImageBitmap(file);
      let logo: string;
      try {
        const scale = Math.min(1, 128 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Không thể xử lý ảnh.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        logo = canvas.toDataURL("image/webp", 0.8);
      } finally {
        bitmap.close();
      }
      if (!logo.startsWith("data:image/webp;base64,") || logo.length > MAX_LOGO_DATA_URL_LENGTH) {
        throw new Error("Không thể xử lý ảnh WebP hoặc ảnh sau khi thu nhỏ vẫn quá lớn.");
      }
      await dispatch({ type: "setTeamLogo", id, logo });
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Không thể xử lý ảnh.");
    } finally {
      setUploadingTeamId(null);
    }
  };

  return (
    <section className={`${card} space-y-5 p-5`}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm text-[var(--muted)]">Tên giải:</label>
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
          disabled={!!state.groupStage}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className={input}
          placeholder="Người chơi"
          value={manager}
          disabled={!!state.groupStage}
          onChange={(e) => setManager(e.target.value)}
        />
        <button className={btn} type="submit" disabled={!!state.groupStage}>
          Thêm đội
        </button>
      </form>

      <ul className="grid gap-2 sm:grid-cols-2">
        {state.teams.map((t) => (
          <li
            key={t.id}
            className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-2"
          >
            <Crest name={t.name} logo={t.logo} size={30} />
            <div className="min-w-0 flex-1">
              {editingTeam?.id === t.id ? (
                <form className="space-y-2" onSubmit={(event) => {
                  event.preventDefault();
                  void saveTeam();
                }}>
                  <input
                    className={`${input} w-full`}
                    aria-label="Tên đội"
                    maxLength={50}
                    required
                    disabled={savingTeam}
                    value={editingTeam.name}
                    onChange={(event) => setEditingTeam({ ...editingTeam, name: event.target.value })}
                  />
                  <input
                    className={`${input} w-full`}
                    aria-label="Tên người chơi"
                    maxLength={50}
                    required
                    disabled={savingTeam}
                    value={editingTeam.manager}
                    onChange={(event) => setEditingTeam({ ...editingTeam, manager: event.target.value })}
                  />
                  <div className="flex gap-2">
                    <button className={btn} type="submit" disabled={savingTeam}>Lưu</button>
                    <button type="button" className="text-sm text-[var(--muted)]" disabled={savingTeam} onClick={() => setEditingTeam(null)}>Hủy</button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="truncate text-sm font-medium">{t.name}</div>
                  <div className="truncate text-xs text-[var(--muted)]">
                    {t.manager}
                  </div>
                  <button
                    type="button"
                    aria-label={`Sửa tên đội và người chơi của ${t.name}`}
                    disabled={savingTeam}
                    className="rounded-full px-2 py-1 text-xs text-[var(--accent)] hover:bg-[var(--accent)]/10 disabled:opacity-40"
                    onClick={() => setEditingTeam({ id: t.id, name: t.name, manager: t.manager })}
                  >
                    Sửa
                  </button>
                  <label className={`rounded-full px-2 py-1 text-xs text-[var(--accent)] focus-within:outline-2 focus-within:outline-[var(--accent)] ${uploadingTeamId !== null ? "cursor-not-allowed opacity-40" : "cursor-pointer hover:bg-[var(--accent)]/10"}`}>
                    {uploadingTeamId === t.id ? "Đang tải..." : "Logo"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      aria-label={`Tải logo cho ${t.name}`}
                      className="sr-only"
                      disabled={uploadingTeamId !== null}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) void uploadLogo(t.id, file);
                      }}
                    />
                  </label>
                  {t.logo && (
                    <button
                      type="button"
                      aria-label={`Xóa logo của ${t.name}`}
                      disabled={uploadingTeamId !== null}
                      className="text-xs text-[var(--danger)] disabled:opacity-40"
                      onClick={() => dispatch({ type: "setTeamLogo", id: t.id, logo: null })}
                    >
                      Xóa logo
                    </button>
                  )}
                </>
              )}
            </div>
            <button
              onClick={() => toggleDone(t.id)}
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${t.done
                  ? "bg-[var(--success)]/20 text-[var(--success)]"
                  : "bg-[var(--border)] text-[var(--muted)]"
                }`}
            >
              {t.done ? "Done" : "Chưa"}
            </button>
            <button
              aria-label="Xóa đội"
              className="text-[var(--danger)] disabled:opacity-40"
              disabled={!!state.groupStage || savingTeam}
              onClick={() => removeTeam(t.id)}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>

      {state.groupStage ? (
        <div className="space-y-3 border-t border-[var(--border)] pt-4">
          <p className="text-sm">Vòng bảng: lấy {state.groupStage.advancePerGroup} đội mỗi bảng
            {state.groupStage.extraQualifiers > 0 && ` và ${state.groupStage.extraQualifiers} đội cùng hạng kế tiếp có thành tích tốt nhất`}.
          </p>
          {state.knockout ? (
            <>
              {state.knockout.byes.length > 0 && (
                <p className="text-sm text-[var(--muted)]">Miễn vòng đầu: {state.knockout.byes.map((id) => state.teams.find((team) => team.id === id)?.name ?? id).join(", ")}</p>
              )}
              {champion ? <p className="font-medium text-[var(--success)]">Vô địch: {champion.name}</p> : (
                <button className={btn} disabled={!knockoutComplete} onClick={() => dispatch({ type: "advanceKnockout" })}>
                  Xác định các đội vào vòng tiếp theo
                </button>
              )}
            </>
          ) : (
            <button className={btn} disabled={state.matches.some((match) => match.homeScore === null || match.awayScore === null)} onClick={() => {
              if (window.confirm("Chốt đội đi tiếp sẽ khóa kết quả vòng bảng. Tiếp tục?")) dispatch({ type: "startKnockout" });
            }}>
              Chốt đội đi tiếp và tạo vòng loại trực tiếp
            </button>
          )}
        </div>
      ) : state.matches.length === 0 && (
        <GroupSetup teams={state.teams} />
      )}

      {!state.groupStage && (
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
      )}
    </section>
  );
}

function GroupSetup({ teams }: { teams: Team[] }) {
  const [size, setSize] = useState(4);
  const [advancePerGroup, setAdvancePerGroup] = useState(2);
  const [extraQualifiers, setExtraQualifiers] = useState(0);
  const [doubleRound, setDoubleRound] = useState(false);
  const [assignments, setAssignments] = useState<Record<string, number>>({});
  const validSize = Number.isInteger(size) && size >= 2 && teams.length >= size && teams.length % size === 0;
  const groupCount = validSize ? teams.length / size : 0;
  const groups = Array.from({ length: groupCount }, (_, index) => ({
    id: `g${index + 1}`,
    name: `Bảng ${index + 1}`,
    teamIds: teams.filter((team, i) => (assignments[team.id] ?? Math.floor(i / size)) === index).map((team) => team.id),
  }));
  const stage: GroupStage = { groups, advancePerGroup, extraQualifiers, doubleRound };
  const validation = validSize ? validateGroupStage(stage, teams) : "Số đội phải chia đều cho các bảng, mỗi bảng ít nhất 2 đội.";

  const shuffle = () => {
    const shuffled = [...teams];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setAssignments(Object.fromEntries(shuffled.map((team, i) => [team.id, Math.floor(i / size)])));
  };

  return (
    <div className="space-y-4 border-t border-[var(--border)] pt-4">
      <h2 className="text-lg">Tạo vòng bảng</h2>
      <p className="text-sm text-[var(--muted)]">Chia đội vào các bảng bằng nhau; đội cùng hạng kế tiếp được so sánh theo điểm, hiệu số, bàn thắng và tên.</p>
      <div className="flex flex-wrap gap-3">
        <label className="text-sm">Đội mỗi bảng
          <input type="number" min={2} max={64} className={`${input} ml-2 w-20`} value={size} onChange={(event) => {
            setSize(Number(event.target.value));
            setAssignments({});
          }} />
        </label>
        <label className="text-sm">Đi tiếp mỗi bảng
          <input type="number" min={1} max={size} className={`${input} ml-2 w-20`} value={advancePerGroup} onChange={(event) => setAdvancePerGroup(Number(event.target.value))} />
        </label>
        <label className="text-sm">Đội cùng hạng kế tiếp tốt nhất
          <input type="number" min={0} max={groupCount} className={`${input} ml-2 w-20`} value={extraQualifiers} onChange={(event) => setExtraQualifiers(Number(event.target.value))} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={doubleRound} onChange={(event) => setDoubleRound(event.target.checked)} />
        Đá lượt đi và về trong bảng
      </label>
      {validSize && (
        <>
          <button type="button" className={btn} onClick={shuffle}>Chia ngẫu nhiên</button>
          <div className="grid gap-2 sm:grid-cols-2">
            {teams.map((team, index) => (
              <label key={team.id} className="flex items-center justify-between gap-2 text-sm">
                <span>{team.name}</span>
                <select
                  className={`${input} bg-[var(--surface)]`}
                  value={assignments[team.id] ?? Math.floor(index / size)}
                  onChange={(event) => setAssignments((current) => ({ ...current, [team.id]: Number(event.target.value) }))}
                >
                  {groups.map((group, i) => <option key={group.id} value={i}>{group.name}</option>)}
                </select>
              </label>
            ))}
          </div>
          <p className="text-xs text-[var(--muted)]">{groups.map((group) => `${group.name}: ${group.teamIds.length}/${size}`).join(" · ")}</p>
        </>
      )}
      {validation && <p className="text-sm text-[var(--danger)]">{validation}</p>}
      <button type="button" className={btn} disabled={!!validation} onClick={() => dispatch({ type: "generateGroups", stage })}>
        Tạo lịch vòng bảng
      </button>
    </div>
  );
}
