import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Hand, Home, Pause, Play, RotateCcw } from 'lucide-react';
import {
  getProtagonistLobbyMonologue,
  type ProtagonistPunishStatus,
} from '../shared/gameData';
import type { ProtagonistRole } from '../clientAssets';
import { soundFX } from '../utils/sound';

export type ResolvedProtagonistItem = ProtagonistRole & {
  avatarClass: string;
  awkwardClass: string;
  punishClass: string;
  specialPunishClass: string;
};

export interface DefeatingTeacherOption {
  id: string;
  name: string;
  title: string;
  tauntImage: string;
  tauntClass: string;
  punishLine: string;
}

interface AllDefeatedGameOverViewProps {
  playerName?: string;
  protagonists: ResolvedProtagonistItem[];
  punishMap: Record<string, ProtagonistPunishStatus>;
  teachers: DefeatingTeacherOption[];
  initialTeacherId?: string;
  allDefeatedCount: number;
  highestUnlockedStage: number;
  onRestartAll: () => void;
  onBackToLobby: () => void;
}

interface TransientHandprint {
  id: number;
  x: number;
  y: number;
  rot: number;
  fading: boolean;
}

const HANDPRINT_OFFSETS = [
  { dx: -24, dy: 4, rot: -14 },
  { dx: 22, dy: -6, rot: 12 },
  { dx: -10, dy: 16, rot: -6 },
  { dx: 18, dy: 8, rot: 14 },
  { dx: 0, dy: -10, rot: -2 },
  { dx: -20, dy: -12, rot: -18 },
  { dx: 25, dy: 14, rot: 16 },
  { dx: 3, dy: 10, rot: 4 },
];

const EXTRA_SPANK_REACTIONS = [
  '「嗚哇！都已經排隊打過了怎麼還追加啦⋯⋯當眾這樣拍小屁股好丟臉！」',
  '「啪～⋯⋯隔著內褲被看光光還要這樣拍，真的好害羞好難為情⋯⋯饒了我吧！」',
  '「哎呀～又被補了一掌！小屁股紅撲撲的好丟人，快別再盯著看了啦！」',
  '「嗚⋯⋯不要再摸我小屁股確認手感了，下次數學題一定不會再粗心出糗了！」',
];

export const AllDefeatedGameOverView: React.FC<AllDefeatedGameOverViewProps> = ({
  playerName,
  protagonists,
  punishMap,
  teachers,
  initialTeacherId,
  allDefeatedCount,
  highestUnlockedStage,
  onRestartAll,
  onBackToLobby,
}) => {
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [queueRunning, setQueueRunning] = useState<boolean>(true);
  const [sequenceHitsMap, setSequenceHitsMap] = useState<Record<string, number>>({});
  const [extraHitsMap, setExtraHitsMap] = useState<Record<string, number>>({});
  const [shaking, setShaking] = useState<boolean>(false);
  const [strikingRoleMap, setStrikingRoleMap] = useState<Record<string, boolean>>({});
  const [printsByRole, setPrintsByRole] = useState<Record<string, TransientHandprint[]>>({});
  const [lastExtraReaction, setLastExtraReaction] = useState<string | null>(null);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const printSeqRef = useRef<number>(1);

  const clearEffectTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearEffectTimers();
  }, [clearEffectTimers]);

  // Locked strictly to the teacher who delivered the final defeat
  const defeatingTeacher =
    teachers.find((t) => t.id === initialTeacherId) ?? teachers[0];

  const anyImpactVisible = Object.values(strikingRoleMap).some(Boolean);

  const triggerCardSlapEffect = useCallback(
    (role: ResolvedProtagonistItem, hitIndex: number) => {
      const status = punishMap[role.id] ?? 'PUNISHED';
      const rear = status === 'ULTIMATE_PUNISHED' ? role.specialPunish : role.rearPunish;

      soundFX.playSlap();
      setShaking(true);
      setStrikingRoleMap((prev) => ({ ...prev, [role.id]: true }));

      const t1 = setTimeout(() => setShaking(false), 240);
      const t2 = setTimeout(() => {
        setStrikingRoleMap((prev) => {
          if (!prev[role.id]) return prev;
          const next = { ...prev };
          delete next[role.id];
          return next;
        });
      }, 420);

      const off = HANDPRINT_OFFSETS[hitIndex % HANDPRINT_OFFSETS.length];
      const pid = printSeqRef.current++;
      setPrintsByRole((prev) => ({
        ...prev,
        [role.id]: [
          ...(prev[role.id] ?? []),
          { id: pid, x: rear.cx + off.dx, y: rear.cy + off.dy, rot: off.rot, fading: false },
        ],
      }));

      const t3 = setTimeout(() => {
        setPrintsByRole((prev) => ({
          ...prev,
          [role.id]: (prev[role.id] ?? []).map((p) =>
            p.id === pid ? { ...p, fading: true } : p,
          ),
        }));
      }, 150);

      const t4 = setTimeout(() => {
        setPrintsByRole((prev) => ({
          ...prev,
          [role.id]: (prev[role.id] ?? []).filter((p) => p.id !== pid),
        }));
      }, 1050);

      timersRef.current.push(t1, t2, t3, t4);
    },
    [punishMap],
  );

  // One-pass sequential queue punishment (1 -> 2 -> ... -> N), NOT a looping carousel
  useEffect(() => {
    if (!queueRunning || protagonists.length === 0) return;

    if (queueIndex >= protagonists.length) {
      setQueueRunning(false);
      return;
    }

    const targetRole = protagonists[queueIndex];
    if (!targetRole) {
      setQueueRunning(false);
      return;
    }

    const baseHits = sequenceHitsMap[targetRole.id] ?? 0;

    if (baseHits < 1) {
      const strikeTimer = setTimeout(() => {
        setFocusedIndex(queueIndex);
        setLastExtraReaction(null);
        setSequenceHitsMap((prev) => ({
          ...prev,
          [targetRole.id]: 1,
        }));
        triggerCardSlapEffect(targetRole, extraHitsMap[targetRole.id] ?? 0);
      }, queueIndex === 0 ? 520 : 480);

      return () => clearTimeout(strikeTimer);
    }

    const advanceTimer = setTimeout(() => {
      if (queueIndex + 1 < protagonists.length) {
        setQueueIndex((idx) => idx + 1);
      } else {
        setQueueRunning(false);
      }
    }, 780);

    return () => clearTimeout(advanceTimer);
  }, [
    queueRunning,
    queueIndex,
    protagonists,
    sequenceHitsMap,
    extraHitsMap,
    triggerCardSlapEffect,
  ]);

  const handleExtraSpankRole = (role: ResolvedProtagonistItem, idx: number) => {
    setFocusedIndex(idx);
    const nextExtra = (extraHitsMap[role.id] ?? 0) + 1;
    const baseHits = sequenceHitsMap[role.id] ?? 0;
    setExtraHitsMap((prev) => ({
      ...prev,
      [role.id]: nextExtra,
    }));
    const reaction =
      EXTRA_SPANK_REACTIONS[(nextExtra - 1) % EXTRA_SPANK_REACTIONS.length];
    setLastExtraReaction(reaction);
    triggerCardSlapEffect(role, baseHits + nextExtra - 1);
  };

  const handleReplayQueue = () => {
    clearEffectTimers();
    setSequenceHitsMap({});
    setStrikingRoleMap({});
    setPrintsByRole({});
    setLastExtraReaction(null);
    setFocusedIndex(0);
    setQueueIndex(0);
    setQueueRunning(true);
  };

  const queueDoneCount = protagonists.filter(
    (role) => (sequenceHitsMap[role.id] ?? 0) >= 1,
  ).length;
  const allSequenceDone =
    protagonists.length > 0 && queueDoneCount >= protagonists.length;
  const queueProgressPct =
    protagonists.length > 0
      ? Math.round((queueDoneCount / protagonists.length) * 100)
      : 0;

  const focusedProtag = protagonists[focusedIndex] ?? protagonists[0];
  const focusedStatus: ProtagonistPunishStatus =
    (focusedProtag ? punishMap[focusedProtag.id] : undefined) ?? 'PUNISHED';
  const isFocusedUltimate = focusedStatus === 'ULTIMATE_PUNISHED';
  const focusedStriking = focusedProtag ? Boolean(strikingRoleMap[focusedProtag.id]) : false;
  const mono = focusedProtag
    ? getProtagonistLobbyMonologue(focusedProtag.id, focusedStatus)
    : null;

  return (
    <div className={`mx-auto max-w-6xl px-4 py-8 ${shaking ? 'animate-comic-shake' : ''}`}>
      <div className="overflow-hidden rounded-2xl border-2 border-fuchsia-400/90 bg-[#162038] ring-2 ring-pink-500/35 shadow-[0_0_40px_rgba(217,70,239,0.24)]">
        {/* Header with Peach emblem */}
        <div className="border-b border-fuchsia-400/35 bg-gradient-to-r from-fuchsia-950/95 via-pink-900/80 to-purple-950/90 px-6 py-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-fuchsia-500/25 text-3xl ring-2 ring-fuchsia-400/50">
            <span role="img" aria-label="全員失敗水蜜桃">
              🍑
            </span>
          </div>
          <p className="mt-3 text-xs font-black tracking-wider text-fuchsia-300">
            全員挑戰失敗 · 最後關主嘲笑與排隊一個一個打屁股實況
          </p>
          <h2
            className="mt-1 text-3xl font-black text-white"
            style={{ textWrap: 'balance' }}
          >
            失敗！{playerName ? `${playerName} 的小屁股全員排隊受罰中` : '全體主角排隊受罰中'}
          </h2>
          <p className="mt-2 text-sm text-fuchsia-100/90">
            {protagonists.length} 位主角都已經挑戰失敗，全部排成一列依序被打屁股。本次最高到達第{' '}
            <span className="font-mono-num font-black text-amber-300 tabular-nums">
              {highestUnlockedStage}
            </span>{' '}
            關 · 累計全員失敗{' '}
            <span className="font-mono-num font-black text-fuchsia-300 tabular-nums">
              {allDefeatedCount}
            </span>{' '}
            次。
          </p>
        </div>

        <div className="space-y-6 p-6">
          {/* Top Stage: Last Defeating Teacher Mocking + Focused Protagonist Closeup Reaction */}
          {focusedProtag && defeatingTeacher && (
            <div className="grid gap-5 rounded-2xl border border-rose-500/35 bg-[#0E1629] p-5 lg:grid-cols-12 lg:items-stretch">
              {/* Left: Locked to the Last Defeating Teacher */}
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-400/45 bg-[#141E36] p-4 lg:col-span-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black text-amber-300">最後擊敗你的關主老師</span>
                  <span className="font-bold text-amber-200">
                    {anyImpactVisible ? '哈哈！啪♪' : '嘻嘻♪ 得意嘲笑中'}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                  <div className="relative w-36 shrink-0 overflow-hidden rounded-xl ring-2 ring-amber-400/75 shadow-xl sm:w-40">
                    <img
                      src={defeatingTeacher.tauntImage}
                      alt={`${defeatingTeacher.name}嘲笑畫面`}
                      referrerPolicy="no-referrer"
                      className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${defeatingTeacher.tauntClass} ${
                        anyImpactVisible ? 'scale-[1.04] brightness-105' : ''
                      }`}
                    />
                    <div className="pointer-events-none absolute right-2 top-2 rounded-lg bg-amber-400/95 px-2 py-0.5 text-[11px] font-black text-slate-950 shadow">
                      {anyImpactVisible ? '啪♪' : '全軍覆沒♪'}
                    </div>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2 text-left">
                      <div className="text-[10px] font-semibold text-amber-300">
                        {defeatingTeacher.title}
                      </div>
                      <div className="text-sm font-black text-white">{defeatingTeacher.name}</div>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2.5 text-left">
                    <div className="rounded-lg border border-amber-400/30 bg-amber-950/30 px-3 py-2.5 text-xs font-medium leading-relaxed text-amber-100">
                      {defeatingTeacher.punishLine}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">
                      由最後擊敗你的「{defeatingTeacher.name}」親自點名，讓全部 {protagonists.length} 位主角排成一列，從第 1 位到第 {protagonists.length} 位一個一個被打屁股。
                    </p>
                  </div>
                </div>
              </div>

              {/* Right: Queue Progress + Current / Selected Protagonist Reaction Closeup */}
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-rose-500/35 bg-[#141E36] p-4 lg:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-black text-rose-300">
                      受罰焦點特寫 · 第 {focusedIndex + 1} 位「{focusedProtag.name}」
                    </span>
                    <span className="font-mono-num font-bold text-amber-300 tabular-nums">
                      列隊進度 {queueDoneCount} / {protagonists.length} 位
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-900/90">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-300"
                      style={{ width: `${queueProgressPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-stretch">
                  <div className="relative w-36 shrink-0 overflow-hidden rounded-xl ring-2 ring-rose-500/80 shadow-xl sm:w-40">
                    <img
                      src={focusedProtag.awkwardAvatar}
                      alt={`${focusedProtag.name}受罰特寫`}
                      referrerPolicy="no-referrer"
                      className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${focusedProtag.awkwardClass} ${
                        focusedStriking ? 'scale-[1.04] brightness-95' : ''
                      }`}
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2.5 text-left">
                      <div className="text-[10px] font-bold text-rose-300">
                        {isFocusedUltimate ? '終極打屁股' : '打屁股'}
                      </div>
                      <div className="text-sm font-black text-white">{focusedProtag.name}</div>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-3">
                    <div className="rounded-xl border border-rose-400/50 bg-rose-950/55 px-3.5 py-3 text-left shadow-inner">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-black text-rose-300">
                        <span>
                          {focusedProtag.name} · {focusedProtag.tagline}
                        </span>
                        <span>{isFocusedUltimate ? '終極懲罰' : '被打屁股'}</span>
                      </div>
                      <p className="text-xs font-bold leading-relaxed text-rose-100">
                        {lastExtraReaction || mono?.monologue}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleExtraSpankRole(focusedProtag, focusedIndex)}
                        className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-black text-white shadow-lg transition-colors hover:bg-rose-400 active:scale-[0.98]"
                      >
                        <Hand className="h-4 w-4 shrink-0" />
                        <span>追加打「{focusedProtag.name}」的屁股</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (allSequenceDone) {
                            handleReplayQueue();
                          } else {
                            setQueueRunning((v) => !v);
                          }
                        }}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-200 transition-colors hover:bg-slate-700"
                      >
                        {queueRunning && !allSequenceDone ? (
                          <>
                            <Pause className="h-3.5 w-3.5 shrink-0" />
                            <span>暫停排隊懲罰</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{allSequenceDone ? '重新排隊依序打一輪' : '繼續排隊懲罰'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Main Lineup Queue: All 6 Protagonists Lined Up & Spanked One By One */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-black text-white">
                  受罰排隊列隊（第 1 位 → 第 {protagonists.length} 位依序挨打）
                </span>
                <span className="text-slate-400">·</span>
                <span className="font-semibold text-amber-300">
                  {allSequenceDone
                    ? '全員已依序挨打完畢'
                    : queueRunning
                      ? `目前排隊拍打到第 ${Math.min(queueIndex + 1, protagonists.length)} 位`
                      : '已暫停排隊'}
                </span>
              </div>
              <span className="text-slate-400">
                點擊列隊中任一位主角卡片，即可直接對她追加打屁股
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {protagonists.map((role, idx) => {
                const status = punishMap[role.id] ?? 'PUNISHED';
                const isUltimate = status === 'ULTIMATE_PUNISHED';
                const rear = isUltimate ? role.specialPunish : role.rearPunish;
                const punishCls = isUltimate ? role.specialPunishClass : role.punishClass;

                const baseHits = sequenceHitsMap[role.id] ?? 0;
                const extraHits = extraHitsMap[role.id] ?? 0;
                const totalHits = baseHits + extraHits;
                const isStrikingNow = Boolean(strikingRoleMap[role.id]);
                const isQueuedCurrent = queueRunning && !allSequenceDone && idx === queueIndex;
                const isFocused = idx === focusedIndex;
                const rolePrints = printsByRole[role.id] ?? [];

                const queueStateLabel = isStrikingNow
                  ? '拍打中！'
                  : extraHits > 0
                    ? '已追加拍打'
                    : baseHits >= 1
                      ? '已拍打'
                      : isQueuedCurrent
                        ? '準備挨打'
                        : '排隊等候';

                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => handleExtraSpankRole(role, idx)}
                    title={`點擊直接追加打「${role.name}」的屁股`}
                    className={`group flex flex-col overflow-hidden rounded-xl border-2 text-left transition-all active:scale-[0.98] ${
                      isStrikingNow || isQueuedCurrent
                        ? 'border-amber-400 bg-rose-950/50 ring-2 ring-amber-400/45 shadow-lg'
                        : isFocused
                          ? 'border-rose-400 bg-rose-950/35 shadow-md'
                          : baseHits >= 1
                            ? 'border-rose-500/45 bg-[#0E1629] hover:border-rose-400'
                            : 'border-slate-700/80 bg-[#0E1629]/80 opacity-85 hover:border-rose-400/70 hover:opacity-100'
                    }`}
                  >
                    {/* Queue Number + Status Strip */}
                    <div className="flex w-full items-center justify-between border-b border-slate-800/80 bg-[#121B31] px-2.5 py-1.5 text-[11px]">
                      <span className="font-mono-num font-black text-slate-200 tabular-nums">
                        第 {idx + 1} 位
                      </span>
                      <span
                        className={`font-bold ${
                          isStrikingNow
                            ? 'text-amber-300'
                            : totalHits > 0
                              ? 'text-rose-300'
                              : isQueuedCurrent
                                ? 'text-amber-200'
                                : 'text-slate-400'
                        }`}
                      >
                        {queueStateLabel}
                      </span>
                    </div>

                    {/* Direct Per-Card Rear Image + Spank SVG Overlay */}
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#0B1221]">
                      <img
                        src={rear.image}
                        alt={`第 ${idx + 1} 位 ${role.name} 受罰背影`}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover transition-transform duration-150 ${punishCls} ${
                          isStrikingNow ? 'scale-[1.04]' : 'group-hover:scale-[1.02]'
                        }`}
                      />

                      <svg
                        viewBox="0 0 300 400"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                        aria-hidden="true"
                      >
                        {totalHits > 0 && (
                          <g>
                            <ellipse
                              cx={rear.cx}
                              cy={rear.cy}
                              rx="56"
                              ry="34"
                              fill="#FB7185"
                              opacity={Math.min(0.48, 0.16 + totalHits * 0.05)}
                            />
                            <ellipse
                              cx={rear.cx}
                              cy={rear.cy}
                              rx="38"
                              ry="22"
                              fill="#F43F5E"
                              opacity={Math.min(0.42, 0.12 + totalHits * 0.05)}
                            />
                          </g>
                        )}

                        {rolePrints.map((p) => (
                          <g
                            key={p.id}
                            transform={`translate(${p.x}, ${p.y}) rotate(${p.rot})`}
                            opacity={p.fading ? 0 : 0.92}
                            fill="#F43F5E"
                            stroke="#FFF1F2"
                            strokeWidth="0.9"
                            className="transition-opacity duration-700 ease-out"
                          >
                            <ellipse cx="0" cy="4" rx="10" ry="11" />
                            <rect x="-10.5" y="-14" width="3.8" height="12" rx="1.9" />
                            <rect x="-4.8" y="-17" width="3.8" height="14" rx="1.9" />
                            <rect x="0.8" y="-16" width="3.8" height="13.5" rx="1.9" />
                            <rect x="6.2" y="-12.5" width="3.5" height="11" rx="1.75" />
                            <rect
                              x="-15.5"
                              y="-3"
                              width="3.6"
                              height="10"
                              rx="1.8"
                              transform="rotate(-32 -15.5 -3)"
                            />
                          </g>
                        ))}

                        <g
                          opacity={isStrikingNow ? 1 : 0}
                          style={{
                            transformOrigin: '24px 290px',
                            transform: isStrikingNow
                              ? `translate(${rear.cx - 58}px, ${rear.cy - 289}px) rotate(10deg) scale(1.06)`
                              : `translate(-20px, ${rear.cy - 331}px) rotate(-32deg) scale(0.95)`,
                            transition:
                              'transform 110ms cubic-bezier(0.16, 1, 0.3, 1), opacity 100ms ease-out',
                          }}
                        >
                          <rect
                            x="-24"
                            y="278"
                            width="52"
                            height="18"
                            rx="9"
                            fill="#FCD34D"
                            stroke="#0F172A"
                            strokeWidth="2.4"
                          />
                          <ellipse
                            cx="38"
                            cy="287"
                            rx="16"
                            ry="15"
                            fill="#FDE68A"
                            stroke="#0F172A"
                            strokeWidth="2.4"
                          />
                          <rect
                            x="46"
                            y="270"
                            width="22"
                            height="6.5"
                            rx="3.2"
                            fill="#FDE68A"
                            stroke="#0F172A"
                            strokeWidth="1.8"
                          />
                          <rect
                            x="50"
                            y="278"
                            width="24"
                            height="6.5"
                            rx="3.2"
                            fill="#FDE68A"
                            stroke="#0F172A"
                            strokeWidth="1.8"
                          />
                          <rect
                            x="50"
                            y="286"
                            width="23"
                            height="6.5"
                            rx="3.2"
                            fill="#FDE68A"
                            stroke="#0F172A"
                            strokeWidth="1.8"
                          />
                          <rect
                            x="45"
                            y="294"
                            width="19"
                            height="6"
                            rx="3"
                            fill="#FDE68A"
                            stroke="#0F172A"
                            strokeWidth="1.8"
                          />
                          <rect
                            x="30"
                            y="264"
                            width="6.5"
                            height="15"
                            rx="3.2"
                            transform="rotate(-28 30 264)"
                            fill="#FDE68A"
                            stroke="#0F172A"
                            strokeWidth="1.8"
                          />
                        </g>

                        {isStrikingNow && (
                          <g transform={`translate(${rear.cx}, ${rear.cy})`}>
                            <circle
                              cx="0"
                              cy="0"
                              r="36"
                              fill="none"
                              stroke="#FACC15"
                              strokeWidth="4.5"
                              strokeDasharray="8 5"
                            />
                            <polygon
                              points="0,-48 11,-24 37,-32 21,-8 45,8 17,12 19,38 -1,20 -25,30 -17,4 -39,-10 -13,-20"
                              fill="#FACC15"
                              stroke="#DC2626"
                              strokeWidth="3.5"
                            />
                            <text
                              x="1"
                              y="8"
                              textAnchor="middle"
                              fill="#991B1B"
                              fontSize="24"
                              fontWeight="900"
                            >
                              啪！
                            </text>
                          </g>
                        )}
                      </svg>

                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2.5">
                        <div
                          className={`text-[10px] font-black ${
                            isUltimate ? 'text-fuchsia-300' : 'text-rose-300'
                          }`}
                        >
                          {isUltimate ? '終極打屁股' : '打屁股'}
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-sm font-black text-white">
                            {role.name}
                          </span>
                          <span className="shrink-0 text-[10px] font-bold text-rose-200/80 opacity-0 transition-opacity group-hover:opacity-100">
                            點此追加
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-col items-center justify-center gap-3 border-t border-slate-800 pt-6 sm:flex-row">
            <button
              type="button"
              onClick={onRestartAll}
              className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-amber-400 px-8 py-3.5 text-base font-black text-slate-950 shadow-lg transition-colors hover:bg-amber-300 sm:w-auto"
            >
              <RotateCcw className="h-5 w-5 shrink-0" />
              <span>全部重來（重置關卡與主角狀態，保留歷史紀錄）</span>
            </button>
            <button
              type="button"
              onClick={onBackToLobby}
              className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800 px-6 py-3.5 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-700 sm:w-auto"
            >
              <Home className="h-4 w-4 shrink-0" />
              <span>返回關卡大廳</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
