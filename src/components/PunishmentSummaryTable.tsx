import React from 'react';
import { BOSS_PROFILES, type BossRecordStats } from '../shared/gameData';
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

  const hasDetail = detailTotals.wins + detailTotals.losses > 0;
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
  const useFallback = !hasDetail && fallbackWins + fallbackLosses > 0;

  const totals = useFallback
    ? {
        wins: fallbackWins,
        losses: fallbackLosses,
        spankedOthers: fallbackSpankedOthers,
        ultimateSpankedOthers: fallbackUltimateSpankedOthers,
        normalPunished: fallbackNormalPunished,
        ultimatePunished: fallbackUltimatePunished,
        totalPunished: fallbackNormalPunished + fallbackUltimatePunished,
      }
    : detailTotals;

  const totalMatches = totals.wins + totals.losses;
  const winRate = totalMatches > 0 ? Math.round((totals.wins / totalMatches) * 100) : 0;

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-[#162038] p-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-black text-white">個人闖關與懲罰統計總計</h2>
        <p className="mt-1 text-xs text-slate-400">
          統計全部 {BOSS_PROFILES.length} 關老師與真人連線的累計勝敗、一般／終極打屁股與一般／終極受罰次數（分開計算）
        </p>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-5 py-4">
          <div className="text-xs font-bold text-emerald-300">總勝場／懲罰對手</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-emerald-400 tabular-nums">
            {totals.wins} 勝
          </div>
          <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
            打屁股 {totals.spankedOthers} 次 · 終極打屁股 {totals.ultimateSpankedOthers} 次
          </div>
        </div>

        <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 px-5 py-4">
          <div className="text-xs font-bold text-rose-300">被打屁股（一般懲罰）</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-rose-400 tabular-nums">
            {totals.normalPunished} 次
          </div>
          <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
            累計 {totalMatches} 場 · 勝率 {winRate}% · 總敗 {totals.losses}
          </div>
        </div>

        <div className="rounded-xl border border-fuchsia-500/35 bg-fuchsia-950/20 px-5 py-4">
          <div className="text-xs font-bold text-fuchsia-300">被終極打屁股累計</div>
          <div className="font-mono-num mt-1.5 text-3xl font-black text-fuchsia-300 tabular-nums">
            {totals.ultimatePunished} 次
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            與一般被打屁股分開獨立紀錄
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
