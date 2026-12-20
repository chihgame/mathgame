import React from 'react';
import { BOSS_PROFILES, type BossRecordStats } from '../shared/gameData';

interface AccountFallbackTotals {
  totalWins: number;
  totalLosses: number;
  totalSpankedByBoss: number;
  totalUltimateSpankedByBoss: number;
}

interface PunishmentSummaryTableProps {
  bossStats: Record<string, BossRecordStats>;
  allDefeatedCount: number;
  accountTotals?: AccountFallbackTotals;
}

export const PunishmentSummaryTable: React.FC<PunishmentSummaryTableProps> = ({
  bossStats,
  allDefeatedCount,
  accountTotals,
}) => {
  const detailTotals = BOSS_PROFILES.reduce(
    (acc, boss) => {
      const s = bossStats[boss.id];
      if (!s) return acc;
      return {
        wins: acc.wins + s.wins,
        losses: acc.losses + s.losses,
        normalPunished: acc.normalPunished + Math.max(0, s.spankedByBoss - (s.ultimateSpankedByBoss ?? 0)),
        ultimatePunished: acc.ultimatePunished + (s.ultimateSpankedByBoss ?? 0),
        totalPunished: acc.totalPunished + s.spankedByBoss,
      };
    },
    { wins: 0, losses: 0, normalPunished: 0, ultimatePunished: 0, totalPunished: 0 },
  );

  const hasDetail = detailTotals.wins + detailTotals.losses > 0;
  const fallbackWins = Math.max(0, Number(accountTotals?.totalWins ?? 0) || 0);
  const fallbackLosses = Math.max(0, Number(accountTotals?.totalLosses ?? 0) || 0);
  const fallbackTotalPunished = Math.max(0, Number(accountTotals?.totalSpankedByBoss ?? 0) || 0);
  const fallbackUltimatePunished = Math.max(0, Number(accountTotals?.totalUltimateSpankedByBoss ?? 0) || 0);
  const useFallback = !hasDetail && fallbackWins + fallbackLosses > 0;

  const totals = useFallback
    ? {
        wins: fallbackWins,
        losses: fallbackLosses,
        normalPunished: Math.max(0, fallbackTotalPunished - fallbackUltimatePunished),
        ultimatePunished: fallbackUltimatePunished,
        totalPunished: fallbackTotalPunished,
      }
    : detailTotals;

  const totalMatches = totals.wins + totals.losses;
  const winRate = totalMatches > 0 ? Math.round((totals.wins / totalMatches) * 100) : 0;

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-[#162038] p-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-black text-white">個人闖關與懲罰統計總計</h2>
        <p className="mt-1 text-xs text-slate-400">
          統計歷屆挑戰全部 {BOSS_PROFILES.length} 關老師的累計通關率、打屁股／終極打屁股受罰次數與全員戰敗次數
        </p>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-5 py-4">
          <div className="text-xs font-bold text-emerald-300">總通關次數</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-emerald-400 tabular-nums">
            {totals.wins} 勝
          </div>
          <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
            累計 {totalMatches} 場 · 通關率 {winRate}%
          </div>
        </div>

        <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 px-5 py-4">
          <div className="text-xs font-bold text-rose-300">總失敗與受罰次數</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-rose-400 tabular-nums">
            {totals.losses} 敗
          </div>
          <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
            打屁股 {totals.normalPunished} 次 · 終極打屁股 {totals.ultimatePunished} 次
          </div>
        </div>

        <div className="rounded-xl border border-fuchsia-500/35 bg-fuchsia-950/20 px-5 py-4">
          <div className="text-xs font-bold text-fuchsia-300">終極打屁股累計</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-fuchsia-300 tabular-nums">
            {totals.ultimatePunished} 次
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            含第 6 題前敗北或觸發警示紅框題
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 px-5 py-4">
          <div className="text-xs font-bold text-amber-300">全員戰敗累計次數</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-amber-400 tabular-nums">
            {allDefeatedCount} 次
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            點擊「全部重來」後仍持續累積
          </div>
        </div>
      </div>
    </section>
  );
};
