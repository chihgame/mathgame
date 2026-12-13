import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Hand, Home, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import {
  GAME_CONFIG,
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
  protagonists: ResolvedProtagonistItem[];
  punishMap: Record<string, ProtagonistPunishStatus>;
  teachers: DefeatingTeacherOption[];
  initialTeacherId?: string;
  allDefeatedCount: number;
  highestUnlockedStage: number;
  onRestartAll: () => void;
  onBackToLobby: () => void;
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
  '「嗚哇！都已經打完一輪了怎麼還追加啦⋯⋯我的小屁股好燙！」',
  '「啪的一聲好響亮⋯⋯隔著內褲都覺得好燙好疼⋯⋯饒了我吧！」',
  '「哎呀～又被補了一掌！小屁股真的快要腫起來了啦！」',
  '「嗚⋯⋯不要再打我的小屁股了，下次數學題一定不會再粗心了！」',
];

export const AllDefeatedGameOverView: React.FC<AllDefeatedGameOverViewProps> = ({
  protagonists,
  punishMap,
  teachers,
  initialTeacherId,
  allDefeatedCount,
  highestUnlockedStage,
  onRestartAll,
  onBackToLobby,
}) => {
  const [activeTeacherId, setActiveTeacherId] = useState<string>(
    initialTeacherId || teachers[0]?.id || '',
  );
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [autoPlaying, setAutoPlaying] = useState<boolean>(true);
  const [sequenceHitsMap, setSequenceHitsMap] = useState<Record<string, number>>({});
  const [extraHitsMap, setExtraHitsMap] = useState<Record<string, number>>({});
  const [shaking, setShaking] = useState<boolean>(false);
  const [impactVisible, setImpactVisible] = useState<boolean>(false);
  const [transientPrints, setTransientPrints] = useState<
    { id: number; x: number; y: number; rot: number; fading: boolean }[]
  >([]);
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

  const currentTeacher =
    teachers.find((t) => t.id === activeTeacherId) ?? teachers[0];

  const currentProtag = protagonists[activeIndex] ?? protagonists[0];
  const currentStatus: ProtagonistPunishStatus =
    (currentProtag ? punishMap[currentProtag.id] : undefined) ?? 'PUNISHED';
  const isCurrentUltimate = currentStatus === 'ULTIMATE_PUNISHED';
  const currentRear = currentProtag
    ? isCurrentUltimate
      ? currentProtag.specialPunish
      : currentProtag.rearPunish
    : { image: '', cx: 150, cy: 280 };
  const currentRearClass = currentProtag
    ? isCurrentUltimate
      ? currentProtag.specialPunishClass
      : currentProtag.punishClass
    : 'object-center';

  const baseTargetHits = 1;
  const currentBaseHits = currentProtag ? sequenceHitsMap[currentProtag.id] ?? 0 : 0;
  const currentExtraHits = currentProtag ? extraHitsMap[currentProtag.id] ?? 0 : 0;
  const currentTotalHits = currentBaseHits + currentExtraHits;

  const triggerSpankEffect = useCallback(
    (cx: number, cy: number, hitIndex: number) => {
      soundFX.playSlap();
      setShaking(true);
      setImpactVisible(true);
      const t1 = setTimeout(() => setShaking(false), 240);
      const t2 = setTimeout(() => setImpactVisible(false), 420);

      const off = HANDPRINT_OFFSETS[hitIndex % HANDPRINT_OFFSETS.length];
      const pid = printSeqRef.current++;
      setTransientPrints((prev) => [
        ...prev,
        { id: pid, x: cx + off.dx, y: cy + off.dy, rot: off.rot, fading: false },
      ]);
      const t3 = setTimeout(() => {
        setTransientPrints((prev) =>
          prev.map((p) => (p.id === pid ? { ...p, fading: true } : p)),
        );
      }, 150);
      const t4 = setTimeout(() => {
        setTransientPrints((prev) => prev.filter((p) => p.id !== pid));
      }, 1050);

      timersRef.current.push(t1, t2, t3, t4);
    },
    [],
  );

  // Auto-sequential spanking through all defeated protagonists one-by-one
  useEffect(() => {
    if (!autoPlaying || !currentProtag) return;

    if (currentBaseHits < baseTargetHits) {
      const t = setTimeout(() => {
        const nextHit = currentBaseHits + 1;
        setSequenceHitsMap((prev) => ({
          ...prev,
          [currentProtag.id]: nextHit,
        }));
        setLastExtraReaction(null);
        triggerSpankEffect(currentRear.cx, currentRear.cy, nextHit - 1);
      }, 650);
      return () => clearTimeout(t);
    }

    if (activeIndex < protagonists.length - 1) {
      const advanceTimer = setTimeout(() => {
        setTransientPrints([]);
        setLastExtraReaction(null);
        setActiveIndex((idx) => Math.min(protagonists.length - 1, idx + 1));
      }, 950);
      return () => clearTimeout(advanceTimer);
    }

    setAutoPlaying(false);
  }, [
    autoPlaying,
    currentProtag,
    currentBaseHits,
    baseTargetHits,
    activeIndex,
    protagonists.length,
    currentRear.cx,
    currentRear.cy,
    triggerSpankEffect,
  ]);

  const handleSelectProtagonistIndex = (idx: number) => {
    setTransientPrints([]);
    setLastExtraReaction(null);
    setActiveIndex(idx);
  };

  const handleExtraSpank = () => {
    if (!currentProtag) return;
    const nextExtra = currentExtraHits + 1;
    setExtraHitsMap((prev) => ({
      ...prev,
      [currentProtag.id]: nextExtra,
    }));
    const reaction =
      EXTRA_SPANK_REACTIONS[(nextExtra - 1) % EXTRA_SPANK_REACTIONS.length];
    setLastExtraReaction(reaction);
    triggerSpankEffect(currentRear.cx, currentRear.cy, currentTotalHits);
  };

  const allSequenceDone = protagonists.every(
    (role) => (sequenceHitsMap[role.id] ?? 0) >= 1,
  );

  const mono = currentProtag
    ? getProtagonistLobbyMonologue(currentProtag.id, currentStatus)
    : null;

  return (
    <div className={`mx-auto max-w-6xl px-4 py-8 ${shaking ? 'animate-comic-shake' : ''}`}>
      <div className="overflow-hidden rounded-2xl border border-rose-500/45 bg-[#162038] shadow-2xl">
        {/* Header with Peach emblem */}
        <div className="border-b border-rose-500/25 bg-gradient-to-r from-rose-950/95 via-rose-900/80 to-slate-900 px-6 py-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/20 text-3xl">
            <span role="img" aria-label="全員失敗水蜜桃">
              🍑
            </span>
          </div>
          <p className="mt-3 text-xs font-bold tracking-wider text-rose-300">
            全員戰敗結算 · 老師嘲笑與全員逐一打屁股實況
          </p>
          <h2 className="mt-1 text-3xl font-black text-white">遊戲結束：全體主角挑戰失敗</h2>
          <p className="mt-2 text-sm text-rose-100/90">
            {protagonists.length} 位主角都已經被打屁股了。本次進度最高到達第{' '}
            <span className="font-mono-num font-black text-amber-300">{highestUnlockedStage}</span>{' '}
            關 · 累計全員失敗次數{' '}
            <span className="font-mono-num font-black text-rose-300">{allDefeatedCount}</span> 次。
          </p>
        </div>

        <div className="space-y-6 p-6">
          {/* Interactive Sequential Spanking + Teacher Mocking Stage */}
          {currentProtag && currentTeacher && (
            <div className="grid gap-6 rounded-2xl border border-rose-500/35 bg-[#0E1629] p-5 lg:grid-cols-12 lg:items-start">
              {/* Left: Teacher Mocking Panel */}
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-400/45 bg-[#141E36] p-4 lg:col-span-4">
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-black text-amber-300">老師嘲笑畫面</span>
                    <span className="font-bold text-amber-200">嘻嘻♪ 得意嘲笑中</span>
                  </div>
                  <div className="relative mx-auto w-full max-w-[230px] overflow-hidden rounded-xl ring-2 ring-amber-400/75 shadow-xl">
                    <img
                      src={currentTeacher.tauntImage}
                      alt={`${currentTeacher.name}嘲笑畫面`}
                      referrerPolicy="no-referrer"
                      className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${currentTeacher.tauntClass} ${
                        impactVisible ? 'scale-[1.04] brightness-105' : ''
                      }`}
                    />
                    <div className="pointer-events-none absolute right-2 top-2 rounded-lg bg-amber-400/95 px-2 py-0.5 text-xs font-black text-slate-950 shadow">
                      {impactVisible ? '哈哈！啪♪' : '全軍覆沒♪'}
                    </div>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2.5 text-left">
                      <div className="text-[11px] font-semibold text-amber-300">
                        {currentTeacher.title}
                      </div>
                      <div className="text-sm font-black text-white">{currentTeacher.name}</div>
                    </div>
                  </div>
                  <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-xs font-medium leading-relaxed text-amber-100">
                    {currentTeacher.punishLine}
                  </p>
                </div>

                {teachers.length > 1 && (
                  <div>
                    <label
                      htmlFor="gameover-teacher-select"
                      className="mb-1 block text-[11px] font-bold text-slate-400"
                    >
                      切換執行嘲笑的老師
                    </label>
                    <select
                      id="gameover-teacher-select"
                      value={currentTeacher.id}
                      onChange={(e) => setActiveTeacherId(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#0B1221] px-2.5 py-1.5 text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}（{t.title}）
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Center: Interactive Rear Spanking Target */}
              <div className="flex flex-col items-center rounded-xl border border-slate-700/70 bg-[#141E36] p-4 lg:col-span-4">
                <div className="mb-2 flex w-full items-center justify-between text-xs">
                  <span className="font-bold text-rose-300">
                    逐一打屁股實況（第 {activeIndex + 1}/{protagonists.length} 位）
                  </span>
                  <span className="font-bold text-amber-300">
                    {currentBaseHits >= 1 ? '已拍打' : '準備拍打'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleExtraSpank}
                  title="點擊這裡直接追加打屁股！"
                  className="group relative w-full max-w-[260px] cursor-pointer overflow-hidden rounded-xl border-2 border-rose-500/60 bg-[#0B1221] shadow-xl transition-transform active:scale-[0.98]"
                >
                  <img
                    src={currentRear.image}
                    alt={`${currentProtag.name}受罰背影`}
                    referrerPolicy="no-referrer"
                    className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${currentRearClass} ${
                      impactVisible ? 'scale-[1.03]' : ''
                    }`}
                  />
                  <svg
                    viewBox="0 0 300 400"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    aria-label="打屁股拍打特效"
                  >
                    {currentTotalHits > 0 && (
                      <g>
                        <ellipse
                          cx={currentRear.cx}
                          cy={currentRear.cy}
                          rx="56"
                          ry="34"
                          fill="#FB7185"
                          opacity={Math.min(0.48, 0.14 + currentTotalHits * 0.04)}
                        />
                        <ellipse
                          cx={currentRear.cx}
                          cy={currentRear.cy}
                          rx="38"
                          ry="22"
                          fill="#F43F5E"
                          opacity={Math.min(0.42, 0.1 + currentTotalHits * 0.04)}
                        />
                      </g>
                    )}

                    {transientPrints.map((p) => (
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
                      style={{
                        transformOrigin: '24px 290px',
                        transform: impactVisible
                          ? `translate(${currentRear.cx - 58}px, ${currentRear.cy - 289}px) rotate(10deg) scale(1.06)`
                          : `translate(-20px, ${currentRear.cy - 331}px) rotate(-32deg) scale(0.95)`,
                        transition: 'transform 110ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    >
                      <rect x="-24" y="278" width="52" height="18" rx="9" fill="#FCD34D" stroke="#0F172A" strokeWidth="2.4" />
                      <ellipse cx="38" cy="287" rx="16" ry="15" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.4" />
                      <rect x="46" y="270" width="22" height="6.5" rx="3.2" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                      <rect x="50" y="278" width="24" height="6.5" rx="3.2" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                      <rect x="50" y="286" width="23" height="6.5" rx="3.2" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                      <rect x="45" y="294" width="19" height="6" rx="3" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                      <rect x="30" y="264" width="6.5" height="15" rx="3.2" transform="rotate(-28 30 264)" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                    </g>

                    {impactVisible && (
                      <g transform={`translate(${currentRear.cx}, ${currentRear.cy})`}>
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
                </button>

                {/* Player Interactive Controls */}
                <div className="mt-3 flex w-full flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleExtraSpank}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-4 py-3 text-sm font-black text-white shadow-lg transition-colors hover:bg-rose-400 active:scale-[0.98]"
                  >
                    <Hand className="h-4 w-4" />
                    <span>追加打「{currentProtag.name}」的屁股</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (allSequenceDone) {
                          setSequenceHitsMap({});
                          setActiveIndex(0);
                          setAutoPlaying(true);
                        } else {
                          setAutoPlaying((v) => !v);
                        }
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                    >
                      {autoPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>暫停逐一輪播</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 text-emerald-400" />
                          <span>{allSequenceDone ? '重新全員逐一打屁股' : '繼續逐一打屁股'}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleSelectProtagonistIndex((activeIndex + 1) % protagonists.length)
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                    >
                      <span>下一位</span>
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Current Protagonist Closeup & Reaction */}
              <div className="flex flex-col items-center rounded-xl border border-rose-500/35 bg-[#141E36] p-4 lg:col-span-4">
                <div className="mb-2 flex w-full items-center justify-between text-xs">
                  <span className="font-bold text-rose-300">
                    {isCurrentUltimate ? '終極打屁股受罰主角' : '打屁股受罰主角'}
                  </span>
                  <span className="font-black text-white">{currentProtag.name}</span>
                </div>

                <div className="relative w-full max-w-[230px] overflow-hidden rounded-xl ring-2 ring-rose-500/80 shadow-xl">
                  <img
                    src={currentProtag.awkwardAvatar}
                    alt={`${currentProtag.name}哭笑特寫`}
                    referrerPolicy="no-referrer"
                    className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${currentProtag.awkwardClass} ${
                      impactVisible ? 'scale-[1.03] brightness-95' : ''
                    }`}
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-3 text-left">
                    <div className="text-[11px] font-bold text-rose-300">
                      {isCurrentUltimate ? '終極打屁股' : '打屁股'}
                    </div>
                    <div className="text-base font-black text-white">
                      {currentProtag.name} · {currentProtag.tagline}
                    </div>
                  </div>
                </div>

                <div className="mt-3 w-full rounded-xl border border-rose-400/50 bg-rose-950/55 px-3.5 py-3 text-left shadow-inner">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-black text-rose-300">
                    <span>{currentProtag.name} 的反應</span>
                    <span>{isCurrentUltimate ? '終極懲罰' : '被打屁股'}</span>
                  </div>
                  <p className="text-xs font-bold leading-relaxed text-rose-100">
                    {lastExtraReaction || mono?.monologue}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* All 6 Protagonists Queue Strip */}
          <div>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black text-white">
                點擊任一主角切換鏡頭或追加打屁股（全 {protagonists.length} 位）
              </span>
              <span className="text-slate-400">可隨時點選下方角色並按「追加打屁股」懲罰</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
              {protagonists.map((role, idx) => {
                const status = punishMap[role.id] ?? 'PUNISHED';
                const isUltimate = status === 'ULTIMATE_PUNISHED';
                const punishImg = isUltimate ? role.specialPunish.image : role.rearPunish.image;
                const punishCls = isUltimate ? role.specialPunishClass : role.punishClass;
                const isActive = idx === activeIndex;
                const baseHits = sequenceHitsMap[role.id] ?? 0;

                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => handleSelectProtagonistIndex(idx)}
                    className={`flex flex-col overflow-hidden rounded-xl border-2 text-left transition-all ${
                      isActive
                        ? 'border-amber-400 bg-rose-950/40 ring-2 ring-amber-400/35'
                        : 'border-rose-500/40 bg-[#0E1629] hover:border-rose-400'
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900">
                      <img
                        src={punishImg}
                        alt={`${role.name}受罰樣式`}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover ${punishCls}`}
                      />
                      {baseHits >= 1 && (
                        <div className="absolute right-2 top-2 rounded-md bg-rose-950/90 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
                          已拍打
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2.5">
                        <span
                          className={`inline-block text-[10px] font-black ${
                            isUltimate ? 'text-fuchsia-300' : 'text-rose-300'
                          }`}
                        >
                          {isUltimate ? '終極打屁股' : '打屁股'}
                        </span>
                        <div className="text-sm font-black text-white">{role.name}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center gap-3 border-t border-slate-800 pt-6 sm:flex-row">
            <button
              type="button"
              onClick={onRestartAll}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-8 py-3.5 text-base font-black text-slate-950 shadow-lg transition-colors hover:bg-amber-300 sm:w-auto"
            >
              <RotateCcw className="h-5 w-5" />
              <span>全部重來（重置關卡與主角狀態，保留歷史紀錄）</span>
            </button>
            <button
              type="button"
              onClick={onBackToLobby}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-6 py-3.5 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-700 sm:w-auto"
            >
              <Home className="h-4 w-4" />
              <span>返回關卡大廳</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
