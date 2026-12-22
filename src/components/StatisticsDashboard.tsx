import React, { useMemo } from 'react';
import {
  Award,
  BarChart3,
  GraduationCap,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  DEFAULT_LINEUP_LOG_TAB_NAME,
  EDUCATION_LEVELS,
  GENDER_OPTIONS,
  STUDY_STATUSES,
  type PlayerAccountRecord,
  type SheetLineupLogEntry,
  type SheetMatchLogEntry,
} from '../utils/googleSheetsSync';

interface StatisticsDashboardProps {
  players: PlayerAccountRecord[];
  matchLogs: SheetMatchLogEntry[];
  lineupLogs?: SheetLineupLogEntry[];
  sourceLabel: string;
}

interface GroupAgg {
  count: number;
  studyingCount: number;
  graduatedCount: number;
  totalAllDefeated: number;
  totalWins: number;
  totalLosses: number;
  totalSpankedBoss: number;
  totalSpankedByBoss: number;
  totalUltimateSpankedBoss: number;
  totalUltimateSpankedByBoss: number;
  totalStage: number;
}

function emptyAgg(): GroupAgg {
  return {
    count: 0,
    studyingCount: 0,
    graduatedCount: 0,
    totalAllDefeated: 0,
    totalWins: 0,
    totalLosses: 0,
    totalSpankedBoss: 0,
    totalSpankedByBoss: 0,
    totalUltimateSpankedBoss: 0,
    totalUltimateSpankedByBoss: 0,
    totalStage: 0,
  };
}

function addPlayerToAgg(agg: GroupAgg, p: PlayerAccountRecord): void {
  agg.count += 1;
  if (p.studyStatus === '正在就讀') agg.studyingCount += 1;
  if (p.studyStatus === '已經畢業') agg.graduatedCount += 1;
  agg.totalAllDefeated += p.allDefeatedCount ?? 0;
  agg.totalWins += p.totalWins;
  agg.totalLosses += p.totalLosses;
  agg.totalSpankedBoss += p.totalSpankedBoss;
  agg.totalSpankedByBoss += p.totalSpankedByBoss;
  agg.totalUltimateSpankedBoss += p.totalUltimateSpankedBoss ?? 0;
  agg.totalUltimateSpankedByBoss += p.totalUltimateSpankedByBoss ?? 0;
  agg.totalStage += p.highestUnlockedStage;
}

function calcWinRate(wins: number, losses: number): string {
  const total = wins + losses;
  if (total === 0) return '—';
  return `${Math.round((wins / total) * 100)}%`;
}

export const StatisticsDashboard: React.FC<StatisticsDashboardProps> = ({
  players,
  matchLogs,
  lineupLogs = [],
  sourceLabel,
}) => {
  const summary = useMemo(() => {
    const overall = emptyAgg();
    const byStatus: Record<(typeof STUDY_STATUSES)[number], GroupAgg> = {
      正在就讀: emptyAgg(),
      已經畢業: emptyAgg(),
    };
    const byEducation: Record<string, GroupAgg> = {};
    for (const lv of EDUCATION_LEVELS) {
      byEducation[lv] = emptyAgg();
    }
    const byGender: Record<string, GroupAgg> = {};
    for (const g of GENDER_OPTIONS) {
      byGender[g] = emptyAgg();
    }

    for (const p of players) {
      addPlayerToAgg(overall, p);
      addPlayerToAgg(byStatus[p.studyStatus], p);
      if (!byEducation[p.educationLevel]) byEducation[p.educationLevel] = emptyAgg();
      addPlayerToAgg(byEducation[p.educationLevel], p);
      if (!byGender[p.gender]) byGender[p.gender] = emptyAgg();
      addPlayerToAgg(byGender[p.gender], p);
    }

    return { overall, byStatus, byEducation, byGender };
  }, [players]);

  const totalPlayers = summary.overall.count;
  const studyingPct =
    totalPlayers > 0 ? Math.round((summary.overall.studyingCount / totalPlayers) * 100) : 0;
  const graduatedPct =
    totalPlayers > 0 ? Math.round((summary.overall.graduatedCount / totalPlayers) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-sky-300">
        <div className="flex items-center gap-2 font-bold">
          <BarChart3 className="h-4 w-4" />
          <span>{sourceLabel}</span>
        </div>
        <span className="text-slate-400">共彙整 {totalPlayers} 名玩家比較資料</span>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span>登錄玩家總數</span>
            <Users className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-black text-white">
            {totalPlayers}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            全員失敗{' '}
            <span className="font-mono-num font-bold text-rose-300">
              {summary.overall.totalAllDefeated}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-sky-500/40 bg-[#0E1629] p-5">
          <div className="flex items-center justify-between text-xs font-bold text-sky-300">
            <span>正在就讀 / 已經畢業</span>
            <GraduationCap className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono-num text-2xl font-black">
            <span className="text-sky-300">{summary.overall.studyingCount}</span>
            <span className="text-slate-500">/</span>
            <span className="text-emerald-300">{summary.overall.graduatedCount}</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="flex h-full w-full">
              <div className="bg-sky-400" style={{ width: `${studyingPct}%` }} />
              <div className="bg-emerald-400" style={{ width: `${graduatedPct}%` }} />
            </div>
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-slate-400">
            <span>{studyingPct}%</span>
            <span>{graduatedPct}%</span>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-500/35 bg-[#0E1629] p-5">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
            <span>總勝場 / 總敗場</span>
            <Swords className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono-num text-2xl font-black">
            <span className="text-emerald-400">{summary.overall.totalWins}</span>
            <span className="text-slate-500">/</span>
            <span className="text-rose-400">{summary.overall.totalLosses}</span>
          </div>
          <div className="mt-1 font-mono-num text-xs text-slate-300">
            勝率 {calcWinRate(summary.overall.totalWins, summary.overall.totalLosses)}
          </div>
        </div>

        <div className="rounded-2xl border border-teal-500/35 bg-[#0E1629] p-5">
          <div className="flex items-center justify-between text-xs font-bold text-teal-300">
            <span>打屁股 / 終極打屁股</span>
            <Award className="h-4 w-4 text-teal-300" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono-num text-2xl font-black">
            <span className="text-teal-300">{summary.overall.totalSpankedBoss}</span>
            <span className="text-slate-500">/</span>
            <span className="text-amber-300">{summary.overall.totalUltimateSpankedBoss}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-fuchsia-500/35 bg-[#0E1629] p-5">
          <div className="flex items-center justify-between text-xs font-bold text-fuchsia-300">
            <span>被打屁股 / 被終極打屁股</span>
            <Award className="h-4 w-4 text-fuchsia-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono-num text-2xl font-black">
            <span className="text-rose-400">{summary.overall.totalSpankedByBoss}</span>
            <span className="text-slate-500">/</span>
            <span className="text-fuchsia-300">{summary.overall.totalUltimateSpankedByBoss}</span>
          </div>
        </div>
      </div>

      {/* Studying vs Graduated Direct Comparison */}
      <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <GraduationCap className="h-5 w-5 text-amber-400" />
          <h3 className="text-base font-black text-white">
            「正在就讀」vs「已經畢業」表現比較
          </h3>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {STUDY_STATUSES.map((status) => {
            const g = summary.byStatus[status];
            const isStudying = status === '正在就讀';
            const avgStage = g.count > 0 ? (g.totalStage / g.count).toFixed(1) : '—';
            return (
              <div
                key={status}
                className={`rounded-xl border p-4 ${
                  isStudying
                    ? 'border-sky-500/40 bg-sky-950/20'
                    : 'border-emerald-500/40 bg-emerald-950/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-black ${
                      isStudying
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {status}
                  </span>
                  <span className="font-mono-num text-lg font-black text-white">
                    {g.count} 位玩家
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg bg-[#162038] p-2.5">
                    <div className="text-slate-400">累計全員失敗</div>
                    <div className="mt-0.5 font-mono-num text-sm font-black text-rose-300">
                      {g.totalAllDefeated} 次
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#162038] p-2.5">
                    <div className="text-slate-400">群體總通關率</div>
                    <div className="mt-0.5 font-mono-num text-sm font-black text-white">
                      {calcWinRate(g.totalWins, g.totalLosses)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#162038] p-2.5">
                    <div className="text-slate-400">平均突破關卡</div>
                    <div className="mt-0.5 font-mono-num text-sm font-black text-sky-300">
                      第 {avgStage} 關
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#162038] p-2.5">
                    <div className="text-slate-400">打屁股 / 終極打屁股</div>
                    <div className="mt-0.5 font-mono-num text-sm font-black">
                      <span className="text-teal-300">{g.totalSpankedBoss}</span>
                      <span className="mx-1 text-slate-500">/</span>
                      <span className="text-amber-300">{g.totalUltimateSpankedBoss}</span>
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#162038] p-2.5">
                    <div className="text-slate-400">被打屁股 / 被終極打屁股</div>
                    <div className="mt-0.5 font-mono-num text-sm font-black">
                      <span className="text-rose-400">{g.totalSpankedByBoss}</span>
                      <span className="mx-1 text-slate-500">/</span>
                      <span className="text-fuchsia-300">{g.totalUltimateSpankedByBoss}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Education x StudyStatus + Gender Tables */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
          <h3 className="text-sm font-black text-white">學歷 × 就學狀態比較表</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-bold">學歷</th>
                  <th className="py-2 px-2 text-right font-bold">人數</th>
                  <th className="py-2 px-2 text-right font-bold text-sky-300">正在就讀</th>
                  <th className="py-2 px-2 text-right font-bold text-emerald-300">已經畢業</th>
                  <th className="py-2 pl-2 text-right font-bold">勝率</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {EDUCATION_LEVELS.map((lv) => {
                  const row = summary.byEducation[lv] ?? emptyAgg();
                  return (
                    <tr key={lv} className="text-slate-200">
                      <td className="py-2 pr-3 font-bold text-white">{lv}</td>
                      <td className="py-2 px-2 text-right font-mono-num">{row.count}</td>
                      <td className="py-2 px-2 text-right font-mono-num text-sky-300">
                        {row.studyingCount}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num text-emerald-300">
                        {row.graduatedCount}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono-num text-amber-300">
                        {calcWinRate(row.totalWins, row.totalLosses)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
          <h3 className="text-sm font-black text-white">性別與勝負比較表</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-bold">性別</th>
                  <th className="py-2 px-2 text-right font-bold">人數</th>
                  <th className="py-2 px-2 text-right font-bold text-sky-300">正在就讀</th>
                  <th className="py-2 px-2 text-right font-bold text-emerald-300">已經畢業</th>
                  <th className="py-2 pl-2 text-right font-bold">勝率</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {GENDER_OPTIONS.map((g) => {
                  const row = summary.byGender[g] ?? emptyAgg();
                  return (
                    <tr key={g} className="text-slate-200">
                      <td className="py-2 pr-3 font-bold text-white">{g}</td>
                      <td className="py-2 px-2 text-right font-mono-num">{row.count}</td>
                      <td className="py-2 px-2 text-right font-mono-num text-sky-300">
                        {row.studyingCount}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num text-emerald-300">
                        {row.graduatedCount}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono-num text-amber-300">
                        {calcWinRate(row.totalWins, row.totalLosses)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Player Roster Progress Table */}
      <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h3 className="text-base font-black text-white">所有玩家資料與勝負比較表</h3>
          </div>
          <span className="text-xs text-slate-400">依通關勝場與最高突破關卡排序</span>
        </div>

        {players.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            目前尚無任何玩家資料。
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-bold">暱稱（帳號）</th>
                  <th className="py-2 px-2 font-bold">學歷</th>
                  <th className="py-2 px-2 font-bold">就學狀態</th>
                  <th className="py-2 px-2 font-bold">性別</th>
                  <th className="py-2 px-2 text-right font-bold text-emerald-300">勝場</th>
                  <th className="py-2 px-2 text-right font-bold text-rose-300">敗場</th>
                  <th className="py-2 px-2 text-right font-bold">勝率</th>
                  <th className="py-2 px-2 text-right font-bold text-teal-300">打屁股</th>
                  <th className="py-2 px-2 text-right font-bold text-amber-300">終極打屁股</th>
                  <th className="py-2 px-2 text-right font-bold text-rose-400">被打屁股</th>
                  <th className="py-2 px-2 text-right font-bold text-fuchsia-300">被終極打屁股</th>
                  <th className="py-2 px-2 text-right font-bold">最高關卡</th>
                  <th className="py-2 pl-2 text-right font-bold">全員失敗</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {[...players]
                  .sort(
                    (a, b) =>
                      b.highestUnlockedStage - a.highestUnlockedStage ||
                      b.totalWins - a.totalWins,
                  )
                  .map((p) => (
                    <tr key={p.username} className="hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3">
                        <div className="font-black text-white">{p.nickname}</div>
                        <div className="text-[11px] text-slate-400">@{p.username}</div>
                      </td>
                      <td className="py-2.5 px-2 text-slate-200">{p.educationLevel}</td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-black ${
                            p.studyStatus === '正在就讀'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {p.studyStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-300">{p.gender}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-bold text-emerald-400">
                        {p.totalWins}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-bold text-rose-400">
                        {p.totalLosses}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-200">
                        {calcWinRate(p.totalWins, p.totalLosses)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-bold text-teal-300">
                        {p.totalSpankedBoss}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-bold text-amber-300">
                        {p.totalUltimateSpankedBoss ?? 0}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-bold text-rose-400">
                        {p.totalSpankedByBoss}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-bold text-fuchsia-300">
                        {p.totalUltimateSpankedByBoss ?? 0}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-sky-300">
                        {p.highestUnlockedStage}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono-num font-black text-amber-400">
                        {p.allDefeatedCount ?? 0}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Match & Spank Detail Log Table */}
      <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-rose-400" />
            <h3 className="text-base font-black text-white">
              每場比賽與打屁股對象明細（對應分頁：對戰與懲罰紀錄）
            </h3>
          </div>
          <span className="text-xs text-slate-400">共 {matchLogs.length} 筆對戰紀錄</span>
        </div>

        {matchLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            尚無對戰紀錄，玩家打完比賽後會自動寫入「對戰與懲罰紀錄」分頁。
          </div>
        ) : (
          <div className="mt-3 max-h-96 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#0E1629]">
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-bold">對戰時間</th>
                  <th className="py-2 px-2 font-bold">玩家</th>
                  <th className="py-2 px-2 font-bold">對手（模式）</th>
                  <th className="py-2 px-2 font-bold">勝負</th>
                  <th className="py-2 px-2 font-bold">懲罰狀態</th>
                  <th className="py-2 px-2 font-bold">被誰打屁股／打誰屁股</th>
                  <th className="py-2 px-2 text-right font-bold">剩餘愛心數</th>
                  <th className="py-2 px-2 font-bold">測驗評語</th>
                  <th className="py-2 pl-2 font-bold">失敗題目</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {matchLogs.slice(0, 100).map((log) => {
                  const status = log.punishmentStatus || (log.isUltimatePunishment ? '終極懲罰' : log.bankruptPunished ? '普通懲罰' : '無懲罰');
                  return (
                  <tr key={`${log.matchId}_${log.username}`} className="hover:bg-slate-800/40">
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono-num text-[11px] text-slate-400">
                      {log.recordedAt || '—'}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="font-bold text-white">{log.nickname}</div>
                      <div className="text-[11px] text-slate-400">@{log.username}</div>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="font-bold text-slate-200">{log.opponentName}</div>
                      <div className="text-[11px] text-slate-400">{log.mode}</div>
                    </td>
                    <td className="py-2.5 px-2 font-bold">
                      <span
                        className={
                          log.result === 'WIN'
                            ? 'text-emerald-400'
                            : log.result === 'LOSS'
                              ? 'text-rose-400'
                              : 'text-slate-300'
                        }
                      >
                        {log.result === 'WIN' ? '過關' : log.result === 'LOSS' ? '失敗' : '平手'}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      {status === '終極懲罰' ? (
                        <span className="inline-block rounded bg-fuchsia-500/20 px-2 py-0.5 text-[11px] font-black text-fuchsia-300">
                          終極懲罰
                        </span>
                      ) : status === '普通懲罰' ? (
                        <span className="inline-block rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-300">
                          普通懲罰
                        </span>
                      ) : (
                        <span className="text-slate-500">無懲罰</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      {status !== '無懲罰' && log.result !== 'TIE' ? (
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[11px] font-black ${
                            log.result === 'LOSS'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {log.spankDetail}
                        </span>
                      ) : (
                        <span className="text-slate-500">無懲罰</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num font-bold text-rose-300">
                      {log.cashAfter} 顆
                    </td>
                    <td className="max-w-[200px] truncate py-2.5 px-2 text-[11px] text-slate-300" title={log.tauntComment}>
                      {log.tauntComment || '—'}
                    </td>
                    <td
                      className="min-w-[220px] max-w-sm whitespace-normal py-2.5 pl-2 text-[11px] leading-relaxed text-rose-200/90"
                      title={log.failedQuestions}
                    >
                      {log.failedQuestions || '—'}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Lineup Punishment Log Table */}
      <section className="rounded-2xl border border-fuchsia-500/40 bg-[#0E1629] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-fuchsia-400" />
            <h3 className="text-base font-black text-white">
              排隊打屁股紀錄（對應分頁：{DEFAULT_LINEUP_LOG_TAB_NAME}）
            </h3>
          </div>
          <span className="text-xs text-slate-400">共 {lineupLogs.length} 筆排隊打屁股紀錄</span>
        </div>

        {lineupLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            尚無排隊打屁股紀錄，當玩家在真人連線把對手送進排隊打屁股後，會自動記錄於此並同步至「{DEFAULT_LINEUP_LOG_TAB_NAME}」分頁。
          </div>
        ) : (
          <div className="mt-3 max-h-96 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#0E1629]">
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-bold">紀錄時間</th>
                  <th className="py-2 px-2 font-bold">房號</th>
                  <th className="py-2 px-2 font-bold">執行者</th>
                  <th className="py-2 px-2 font-bold">被送進排隊的玩家</th>
                  <th className="py-2 pl-2 font-bold">懲罰留言</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {lineupLogs.slice(0, 100).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/40">
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono-num text-[11px] text-slate-400">
                      {log.recordedAt || '—'}
                    </td>
                    <td className="whitespace-nowrap py-2.5 px-2 font-mono-num text-[11px] text-amber-300">
                      #{log.roomCode || '—'}
                    </td>
                    <td className="py-2.5 px-2 font-bold text-emerald-300">
                      {log.fromName || '—'}
                    </td>
                    <td className="py-2.5 px-2 font-bold text-fuchsia-300">
                      {log.targetName || '（未記錄暱稱）'}
                    </td>
                    <td className="min-w-[200px] max-w-md whitespace-normal py-2.5 pl-2 text-[11px] leading-relaxed text-slate-200">
                      {log.message || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
