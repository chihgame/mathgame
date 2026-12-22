import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, RotateCcw, Trophy } from 'lucide-react';
import type { ResolvedProtagonistItem } from './AllDefeatedGameOverView';

interface AllStagesClearedCelebrationProps {
  playerName: string;
  championRole: ResolvedProtagonistItem;
  protagonists: ResolvedProtagonistItem[];
  totalStages: number;
  finalStageCorrectCount: number;
  finalStageTotalQuestions: number;
  finalStageHearts: number;
  finalStageMaxHearts: number;
  onContinueToSummary: () => void;
}

interface ConfettiPiece {
  id: number;
  leftPct: number;
  width: number;
  height: number;
  color: string;
  dx: string;
  rot: string;
  dur: string;
  delay: string;
}

const CONFETTI_COLORS = [
  '#FBBF24', // Gold
  '#34D399', // Emerald
  '#38BDF8', // Sky
  '#FB7185', // Rose
  '#FDE047', // Bright Yellow
  '#A7F3D0', // Mint
];

const CONFETTI_PIECES: ConfettiPiece[] = Array.from({ length: 32 }, (_, idx) => {
  const leftPct = ((idx * 37 + 11) % 94) + 3;
  const width = idx % 3 === 0 ? 10 : idx % 2 === 0 ? 8 : 6;
  const height = idx % 3 === 0 ? 18 : 13;
  const dxVal = ((idx % 7) - 3) * 18;
  const rotVal = 360 + (idx % 5) * 120;
  const durVal = (3.4 + (idx % 5) * 0.45).toFixed(2);
  const delayVal = ((idx % 8) * 0.22).toFixed(2);
  return {
    id: idx,
    leftPct,
    width,
    height,
    color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
    dx: `${dxVal}px`,
    rot: `${rotVal}deg`,
    dur: `${durVal}s`,
    delay: `${delayVal}s`,
  };
});

export const AllStagesClearedCelebration: React.FC<AllStagesClearedCelebrationProps> = ({
  playerName,
  championRole,
  protagonists,
  totalStages,
  finalStageCorrectCount,
  finalStageTotalQuestions,
  finalStageHearts,
  finalStageMaxHearts,
  onContinueToSummary,
}) => {
  const [replayNonce, setReplayNonce] = useState<number>(0);
  const [stageStep, setStageStep] = useState<number>(1);

  useEffect(() => {
    setStageStep(1);
    const t1 = window.setTimeout(() => setStageStep(2), 320);
    const t2 = window.setTimeout(() => setStageStep(3), 680);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [replayNonce]);

  return (
    <div
      key={replayNonce}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#070D19]/92 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="all-stages-cleared-title"
    >
      {/* GPU-composited Confetti Layer */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {CONFETTI_PIECES.map((c) => (
          <span
            key={c.id}
            className="animate-finale-confetti absolute top-0 rounded-sm"
            style={
              {
                left: `${c.leftPct}%`,
                width: `${c.width}px`,
                height: `${c.height}px`,
                backgroundColor: c.color,
                '--confetti-dx': c.dx,
                '--confetti-rot': c.rot,
                '--confetti-dur': c.dur,
                '--confetti-delay': c.delay,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Main Finale Card */}
      <div className="animate-finale-pop relative my-auto w-full max-w-4xl overflow-hidden rounded-2xl border-2 border-amber-400/85 bg-[#121B30] shadow-[0_0_70px_rgba(251,191,36,0.28)]">
        {/* Top Banner Strip */}
        <div className="border-b border-amber-400/35 bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-amber-500/20 px-6 py-3 text-center text-xs font-black tracking-widest text-amber-200">
          全 {totalStages} 關初次制霸達成 · 數學殿堂榮耀通關
        </div>

        <div className="relative p-6 text-center sm:p-8">
          {/* Spinning Radial Halo + Champion Emblem */}
          <div className="relative mx-auto flex h-32 w-32 items-center justify-center">
            <svg
              viewBox="0 0 120 120"
              className="animate-finale-halo pointer-events-none absolute inset-0 h-full w-full text-amber-400/45"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="54"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray="10 8"
              />
              <circle
                cx="60"
                cy="60"
                r="44"
                fill="none"
                stroke="#34D399"
                strokeOpacity="0.45"
                strokeWidth="1.5"
                strokeDasharray="5 7"
              />
            </svg>

            <div className="relative h-24 w-24 overflow-hidden rounded-2xl border-2 border-amber-300 bg-[#0B1221] shadow-xl">
              <img
                src={championRole.avatar}
                alt={championRole.name}
                referrerPolicy="no-referrer"
                className={`h-full w-full object-cover ${championRole.avatarClass}`}
              />
              <div className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-tl-xl bg-amber-400 text-slate-950 shadow">
                <Trophy className="h-4 w-4" />
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs font-bold tracking-wide text-emerald-300">
            恭喜 {playerName}（代表出戰：{championRole.name}）
          </p>

          <h2
            id="all-stages-cleared-title"
            className="mt-1.5 text-2xl font-black tracking-tight text-white sm:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            全 {totalStages} 關突破成功，完成所有數學挑戰！
          </h2>

          <p className="mx-auto mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-300">
            從第 1 關一路闖到最終鏡像試煉，每一位出題老師的考驗都被你成功克服了！
          </p>

          {/* Summary KPI Strip */}
          <div
            className={`mt-6 grid grid-cols-3 gap-3 transition-all duration-300 ${
              stageStep >= 2 ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
            }`}
          >
            <div className="rounded-xl border border-amber-400/35 bg-[#0B1221] px-3 py-3">
              <div className="text-[11px] font-bold text-amber-300">關卡突破進度</div>
              <div className="font-mono-num mt-1 text-2xl font-black text-white tabular-nums">
                {totalStages} / {totalStages}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-400/35 bg-[#0B1221] px-3 py-3">
              <div className="text-[11px] font-bold text-emerald-300">最終關答對題數</div>
              <div className="font-mono-num mt-1 text-2xl font-black text-emerald-300 tabular-nums">
                {finalStageCorrectCount} / {finalStageTotalQuestions}
              </div>
            </div>
            <div className="rounded-xl border border-rose-400/35 bg-[#0B1221] px-3 py-3">
              <div className="text-[11px] font-bold text-rose-300">剩餘愛心數</div>
              <div className="font-mono-num mt-1 text-2xl font-black text-rose-300 tabular-nums">
                {finalStageHearts} / {finalStageMaxHearts}
              </div>
            </div>
          </div>

          {/* All 6 Protagonists Celebration Parade */}
          <div
            className={`mt-6 transition-all duration-300 ${
              stageStep >= 3 ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
            }`}
          >
            <div className="mb-2.5 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-300">
              <Award className="h-4 w-4 text-amber-400" />
              <span>全體出戰夥伴共同歡慶通關</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {protagonists.map((role, idx) => {
                const isChampion = role.id === championRole.id;
                return (
                  <div
                    key={role.id}
                    className={`animate-finale-pop overflow-hidden rounded-xl border bg-[#0B1221] p-1.5 ${
                      isChampion
                        ? 'border-amber-400 ring-2 ring-amber-400/40'
                        : 'border-slate-700/80'
                    }`}
                    style={{ animationDelay: `${idx * 75}ms` }}
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-slate-900">
                      <img
                        src={role.avatar}
                        alt={role.name}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover ${role.avatarClass}`}
                      />
                    </div>
                    <div className="mt-1.5 truncate text-[11px] font-black text-white">
                      {role.name}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="mt-7 flex flex-col items-center justify-center gap-3 border-t border-slate-800 pt-5 sm:flex-row">
            <button
              type="button"
              onClick={onContinueToSummary}
              className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-amber-400 px-6 py-3 text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-amber-300 sm:w-auto"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>檢視通關戰績</span>
            </button>
            <button
              type="button"
              onClick={() => setReplayNonce((n) => n + 1)}
              className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-xs font-bold text-slate-200 transition-colors hover:bg-slate-700 sm:w-auto"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span>重播慶祝動畫</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
