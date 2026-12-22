import React from 'react';
import { type BossRecordStats } from '../shared/gameData';
import { computeAggregateStats } from '../utils/googleSheetsSync';

interface AccountFallbackTotals {
  totalWins: number;
  totalLosses: number;
  totalSpankedBoss?: number;
  totalUltimateSpankedBoss?: number;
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
  const agg = computeAggregateStats(bossStats);
  const detailTotals = {
    wins: agg.totalWins,
    losses: agg.totalLosses,
    spankedOthers: agg.totalSpankedBoss,
    ultimateSpankedOthers: agg.totalUltimateSpankedBoss,
    normalPunished: agg.totalSpankedByBoss,
    ultimatePunished: agg.totalUltimateSpankedByBoss,
    totalPunished: agg.totalSpankedByBoss + agg.totalUltimateSpankedByBoss,
  };

  const fallbackWins = Math.max(0, Number(accountTotals?.totalWins ?? 0) || 0);
  const fallbackLosses = Math.max(0, Number(accountTotals?.totalLosses ?? 0) || 0);
  const fallbackSpankedOthers = Math.max(0, Number(accountTotals?.totalSpankedBoss ?? 0) || 0);
  const fallbackUltimateSpankedOthers = Math.max(
    0,
    Number(accountTotals?.totalUltimateSpankedBoss ?? 0) || 0,
  );
  const fallbackNormalPunished = Math.max(0, Number(accountTotals?.totalSpankedByBoss ?? 0) || 0);
  const fallbackUltimatePunished = Math.max(
    0,
    Number(accountTotals?.totalUltimateSpankedByBoss ?? 0) || 0,
  );

  const totals = {
    wins: Math.max(detailTotals.wins, fallbackWins),
    losses: Math.max(detailTotals.losses, fallbackLosses),
    spankedOthers: Math.max(detailTotals.spankedOthers, fallbackSpankedOthers),
    ultimateSpankedOthers: Math.max(
      detailTotals.ultimateSpankedOthers,
      fallbackUltimateSpankedOthers,
    ),
    normalPunished: Math.max(detailTotals.normalPunished, fallbackNormalPunished),
    ultimatePunished: Math.max(detailTotals.ultimatePunished, fallbackUltimatePunished),
    totalPunished:
      Math.max(detailTotals.normalPunished, fallbackNormalPunished) +
      Math.max(detailTotals.ultimatePunished, fallbackUltimatePunished),
  };

  const totalMatches = totals.wins + totals.losses;
  const winRate = totalMatches > 0 ? Math.round((totals.wins / totalMatches) * 100) : 0;

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-[#162038] p-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-black text-white">個人對戰統計</h2>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-5 py-4">
          <div className="text-xs font-bold text-emerald-300">總勝場</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-emerald-400 tabular-nums">
            {totals.wins}
          </div>
          <div className="mt-1 font-mono-num text-[11px] text-slate-400 tabular-nums">
            {totals.losses} 敗 · 勝率 {winRate}%
          </div>
        </div>

        <div className="rounded-xl border border-teal-500/35 bg-teal-950/20 px-5 py-4">
          <div className="text-xs font-bold text-teal-300">打屁股次數</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-teal-300 tabular-nums">
            {totals.spankedOthers}
          </div>
        </div>

        <div className="rounded-xl border border-amber-400/35 bg-amber-950/20 px-5 py-4">
          <div className="text-xs font-bold text-amber-300">終極打屁股次數</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-amber-300 tabular-nums">
            {totals.ultimateSpankedOthers}
          </div>
        </div>

        <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 px-5 py-4">
          <div className="text-xs font-bold text-rose-300">被打屁股次數</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-rose-400 tabular-nums">
            {totals.normalPunished}
          </div>
        </div>

        <div className="rounded-xl border border-fuchsia-500/35 bg-fuchsia-950/20 px-5 py-4">
          <div className="text-xs font-bold text-fuchsia-300">被終極打屁股次數</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-fuchsia-300 tabular-nums">
            {totals.ultimatePunished}
          </div>
        </div>

        <div className="rounded-xl border border-slate-600/60 bg-slate-900/40 px-5 py-4">
          <div className="text-xs font-bold text-slate-300">全員戰敗次數</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-amber-400 tabular-nums">
            {allDefeatedCount}
          </div>
        </div>
      </div>
    </section>
  );
};
