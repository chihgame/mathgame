import React, { useEffect, useState, useCallback, useRef } from 'react';
import { BookOpen, Check, Hand, Home, X } from 'lucide-react';
import type { SettlementDetail, TriviaQuestion } from '../shared/gameData';
import { CHALLENGER_PUNISH_REAR } from '../clientAssets';
import { soundFX } from '../utils/sound';

export interface MissedQuestionReview {
  question: TriviaQuestion;
  questionNumber: number;
  selectedOptionIndex: number | null; // null = timeout
  formattedExplanation: string;
}

interface PunishmentStageProps {
  punisherName: string;
  victimName: string;
  victimAvatar: string;
  teacherTauntImage: string;
  victimAvatarClass?: string;
  teacherTauntClass?: string;
  rearSceneImage?: string;
  rearSceneClass?: string;
  buttockTarget?: { cx: number; cy: number };
  hits: number;
  maxHits: number;
  punishLog: string[];
  settlementDetail: SettlementDetail | null;
  bossPunishLine?: string;
  victimSpeechLine?: string;
  presetDescriptions?: string[];
  missedReview: MissedQuestionReview | null;
  wrongReviews?: MissedQuestionReview[];
  allProtagonistsDefeated: boolean;
  autoStrikeEnabled?: boolean;
  autoStrikeDelayMs?: number;
  canManualStrike?: boolean;
  isMultiplayerMode?: boolean;
  isMultiplayerWinnerView?: boolean;
  multiplayerRemainSec?: number | null;
  isAutoTakeoverActive?: boolean;
  backButtonLabel?: string;
  onStrike: (description?: string) => void;
  onBackToLobby: () => void;
}

const PRESET_DESCRIPTIONS = [
  '「啪～」手掌落下輕拍在小屁股上，讓人羞得臉紅到耳根！',
  '確認手感後又「啪～」地落下一掌，這下真的太丟臉了！',
  '掌心隔著內褲輕輕貼上小屁股，提醒下次計算千萬別再出糗！',
  '最後一掌「啪～」地落定在小屁股上，快去複習剛剛那題的詳解吧！',
];

const HANDPRINT_OFFSETS = [
  { dx: -26, dy: 3, rot: -14 },
  { dx: 22, dy: -8, rot: 10 },
  { dx: -12, dy: 16, rot: -5 },
  { dx: 16, dy: 6, rot: 14 },
  { dx: 0, dy: -10, rot: -2 },
  { dx: -20, dy: -12, rot: -18 },
  { dx: 26, dy: 14, rot: 16 },
  { dx: 2, dy: 12, rot: 4 },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const WINNER_QUICK_TAUNTS = [
  '算太慢啦♪',
  '這題明明超簡單！',
  '乖乖翹好小屁股吧～',
  '下次看清楚題目喔！',
];

export const PunishmentStage: React.FC<PunishmentStageProps> = ({
  punisherName,
  victimName,
  victimAvatar,
  teacherTauntImage,
  victimAvatarClass = 'object-top',
  teacherTauntClass = 'object-top',
  rearSceneImage = CHALLENGER_PUNISH_REAR.image,
  rearSceneClass = 'object-center',
  buttockTarget = { cx: CHALLENGER_PUNISH_REAR.cx, cy: CHALLENGER_PUNISH_REAR.cy },
  hits,
  maxHits,
  punishLog,
  settlementDetail,
  bossPunishLine,
  victimSpeechLine,
  presetDescriptions,
  missedReview,
  wrongReviews,
  allProtagonistsDefeated,
  autoStrikeEnabled = true,
  autoStrikeDelayMs = 750,
  canManualStrike = false,
  isMultiplayerMode = false,
  isMultiplayerWinnerView = false,
  multiplayerRemainSec = null,
  isAutoTakeoverActive = false,
  backButtonLabel,
  onStrike,
  onBackToLobby,
}) => {
  const activePresets =
    presetDescriptions && presetDescriptions.length > 0
      ? presetDescriptions
      : PRESET_DESCRIPTIONS;
  const [shaking, setShaking] = useState(false);
  const [impactVisible, setImpactVisible] = useState(false);
  const [customTaunt, setCustomTaunt] = useState('');
  const [transientPrints, setTransientPrints] = useState<
    { id: number; x: number; y: number; rot: number; fading: boolean }[]
  >([]);
  const prevHitsRef = useRef<number>(hits);
  const printTimeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const onStrikeRef = useRef(onStrike);
  onStrikeRef.current = onStrike;
  const activePresetsRef = useRef(activePresets);
  activePresetsRef.current = activePresets;

  useEffect(() => {
    return () => {
      for (const t of printTimeoutsRef.current) clearTimeout(t);
      printTimeoutsRef.current = [];
    };
  }, []);

  const triggerHitVisual = useCallback(() => {
    setShaking(true);
    setImpactVisible(true);
    soundFX.playSlap();
    const t1 = setTimeout(() => setShaking(false), 260);
    const t2 = setTimeout(() => setImpactVisible(false), 450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    if (hits === 0) {
      prevHitsRef.current = 0;
      setTransientPrints([]);
      return;
    }
    if (hits > prevHitsRef.current) {
      const off = HANDPRINT_OFFSETS[(hits - 1) % HANDPRINT_OFFSETS.length];
      const newId = hits;
      const newPrint = {
        id: newId,
        x: buttockTarget.cx + off.dx,
        y: buttockTarget.cy + off.dy,
        rot: off.rot,
        fading: false,
      };
      setTransientPrints((prev) => [...prev, newPrint]);

      const fadeTimer = setTimeout(() => {
        setTransientPrints((prev) =>
          prev.map((p) => (p.id === newId ? { ...p, fading: true } : p)),
        );
      }, 150);
      const removeTimer = setTimeout(() => {
        setTransientPrints((prev) => prev.filter((p) => p.id !== newId));
      }, 1050);
      printTimeoutsRef.current.push(fadeTimer, removeTimer);
    }
    prevHitsRef.current = hits;
    if (hits > 0) {
      return triggerHitVisual();
    }
  }, [hits, buttockTarget.cx, buttockTarget.cy, triggerHitVisual]);

  useEffect(() => {
    if (!autoStrikeEnabled || hits >= maxHits) return;
    const timer = setTimeout(() => {
      const presets = activePresetsRef.current;
      const autoLine = presets[hits % presets.length];
      onStrikeRef.current(autoLine);
    }, autoStrikeDelayMs);
    return () => clearTimeout(timer);
  }, [autoStrikeEnabled, autoStrikeDelayMs, hits, maxHits]);

  const completed = hits >= maxHits;
  const progressPct = Math.min(100, Math.round((hits / maxHits) * 100));
  const latestLog = punishLog.length > 0 ? punishLog[punishLog.length - 1] : null;
  const targetCx = buttockTarget.cx;
  const targetCy = buttockTarget.cy;
  const isUltimate = Boolean(settlementDetail?.isUltimateDefeat);

  const triggerManualStrike = () => {
    if (!canManualStrike || completed) return;
    const trimmed = customTaunt.trim();
    const strikeLine = trimmed
      ? `${punisherName}：「${trimmed}」（啪！第 ${hits + 1} 掌）`
      : activePresets[hits % activePresets.length];
    onStrike(strikeLine);
    if (trimmed) {
      setCustomTaunt('');
    }
  };

  const isWinnerPunishing = isMultiplayerMode && isMultiplayerWinnerView;

  return (
    <div className={`mx-auto max-w-6xl space-y-6 px-4 py-6 ${shaking ? 'animate-comic-shake' : ''}`}>
      <div
        className={`overflow-hidden rounded-2xl border-2 bg-[#162038] ${
          isWinnerPunishing
            ? 'border-emerald-400/90 ring-2 ring-emerald-500/25 shadow-[0_0_40px_rgba(16,185,129,0.22)]'
            : 'border-fuchsia-400/90 ring-2 ring-pink-500/35 shadow-[0_0_40px_rgba(217,70,239,0.24)]'
        }`}
      >
        {/* Top Banner */}
        <div
          className={`border-b px-6 py-4 ${
            isWinnerPunishing
              ? 'border-emerald-400/35 bg-gradient-to-r from-emerald-950/95 via-teal-900/75 to-slate-900/90'
              : 'border-fuchsia-400/35 bg-gradient-to-r from-fuchsia-950/95 via-pink-900/80 to-purple-950/90'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p
                className={`text-xs font-black tracking-wider ${
                  isWinnerPunishing ? 'text-emerald-300' : 'text-fuchsia-300'
                }`}
              >
                {isWinnerPunishing
                  ? `對戰勝利 · 執行${isUltimate ? '終極打屁股' : '打屁股'}懲罰`
                  : `${isMultiplayerMode ? '對戰失敗' : '挑戰失敗'} · ${
                      isUltimate ? '終極打屁股懲罰' : '打屁股懲罰'
                    }`}
              </p>
              <h2 className="mt-1 text-2xl font-black text-white sm:text-3xl">
                {isWinnerPunishing
                  ? `勝利！由 ${punisherName} 親手懲罰「${victimName}」的小屁股`
                  : isUltimate
                    ? `失敗！${victimName}的小屁股要被「終極打屁股」懲罰了！`
                    : `失敗！${victimName}的小屁股要被 ${punisherName} 懲罰了！`}
              </h2>
              <p
                className={`mt-1 text-xs ${
                  isWinnerPunishing ? 'text-emerald-100/90' : 'text-fuchsia-100/90'
                }`}
              >
                {settlementDetail?.ultimateReason === 'TRAP_QUESTION'
                  ? `第 ${(settlementDetail.failedQuestionIndex ?? 0) + 1} 題警示考題作答失誤，立即觸發終極打屁股！`
                  : settlementDetail?.isEarlyFailure
                    ? `在第 ${(settlementDetail.failedQuestionIndex ?? 0) + 1} 題（第 6 題前含第 6 題）愛心歸零，進入終極打屁股！`
                    : `在第 ${(settlementDetail?.failedQuestionIndex ?? 6) + 1} 題（第 6 題後）愛心歸零，進入打屁股！`}
              </p>
            </div>
            <div className="text-right">
              <div className="font-mono-num text-2xl font-black text-amber-400">
                {hits} / {maxHits} 掌
              </div>
              <p className="text-xs text-slate-300">懲罰進度 {progressPct}%</p>
            </div>
          </div>

          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-900/80">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* 3-Column Stage */}
        <div className="grid gap-6 p-6 lg:grid-cols-12 lg:items-start">
          {/* Left: Victim Closeup */}
          <div className="flex flex-col items-center rounded-xl border border-fuchsia-400/45 bg-[#0E1629] p-4 lg:col-span-4">
            <div className="mb-2 flex w-full items-center justify-between text-xs">
              <span className="font-bold text-fuchsia-300">主角受罰特寫</span>
              <span className="font-bold text-white">{victimName}</span>
            </div>

            <div className="relative w-full max-w-[270px] overflow-hidden rounded-xl ring-2 ring-fuchsia-400/80 shadow-xl">
              <img
                src={victimAvatar}
                alt={`${victimName}受罰特寫`}
                referrerPolicy="no-referrer"
                className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${victimAvatarClass} ${
                  impactVisible ? 'scale-[1.03] brightness-95' : ''
                }`}
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 text-left">
                <div className="text-xs font-semibold text-fuchsia-300">
                  {isUltimate ? '失敗 · 終極打屁股' : '失敗 · 打屁股'}
                </div>
                <div className="text-base font-black text-white">{victimName}</div>
              </div>
            </div>

            <div className="mt-3 w-full rounded-xl border border-fuchsia-400/50 bg-fuchsia-950/50 px-3.5 py-3 text-left shadow-inner">
              <div className="mb-1 flex items-center justify-between text-[11px] font-black text-fuchsia-300">
                <span>{victimName} 的受罰感言</span>
                <span>挑戰失敗</span>
              </div>
              <p className="text-sm font-bold leading-relaxed text-fuchsia-100">
                {victimSpeechLine || '「嗚⋯⋯剛剛算錯題目挑戰失敗了⋯⋯好丟臉啊⋯⋯」'}
              </p>
            </div>
          </div>

          {/* Center: Rear Target Spanking Animation */}
          <div className="flex flex-col items-center rounded-xl border border-slate-700/60 bg-[#0E1629] p-4 lg:col-span-4">
            <div className="mb-2 flex w-full items-center justify-between text-xs">
              <span className="font-bold text-amber-300">背影落點拍打動畫</span>
              {canManualStrike && !completed && (
                <span className="font-bold text-rose-300">可直接點擊圖面打屁股</span>
              )}
            </div>

            <div
              onClick={canManualStrike && !completed ? triggerManualStrike : undefined}
              role={canManualStrike && !completed ? 'button' : undefined}
              tabIndex={canManualStrike && !completed ? 0 : undefined}
              onKeyDown={
                canManualStrike && !completed
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        triggerManualStrike();
                      }
                    }
                  : undefined
              }
              className={`relative w-full max-w-[270px] overflow-hidden rounded-xl border bg-[#0B1221] shadow-xl ${
                canManualStrike && !completed
                  ? 'cursor-pointer border-rose-400/70 ring-2 ring-rose-500/35 hover:ring-rose-400/70'
                  : 'border-slate-700/80'
              }`}
            >
              <img
                src={rearSceneImage || CHALLENGER_PUNISH_REAR.image}
                alt={`${victimName}懲罰背影實況`}
                referrerPolicy="no-referrer"
                className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${rearSceneClass} ${
                  impactVisible ? 'scale-[1.03]' : ''
                }`}
              />
              <svg
                viewBox="0 0 300 400"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-label="打屁股特效疊層"
              >
                {hits > 0 && (
                  <g>
                    <ellipse
                      cx={targetCx}
                      cy={targetCy}
                      rx="56"
                      ry="34"
                      fill="#FB7185"
                      opacity={Math.min(0.45, 0.12 + hits * 0.05)}
                      className="transition-opacity duration-500"
                    />
                    <ellipse
                      cx={targetCx}
                      cy={targetCy}
                      rx="38"
                      ry="22"
                      fill="#F43F5E"
                      opacity={Math.min(0.4, 0.08 + hits * 0.05)}
                      className="transition-opacity duration-500"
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
                      ? `translate(${targetCx - 58}px, ${targetCy - 289}px) rotate(10deg) scale(1.06)`
                      : `translate(-20px, ${targetCy - 331}px) rotate(-32deg) scale(0.95)`,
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
                  <g transform={`translate(${targetCx}, ${targetCy})`}>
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
            </div>

            <div className="mt-3 min-h-[48px] w-full rounded-lg border border-slate-700/70 bg-slate-900/90 px-4 py-2.5 text-center text-sm font-medium text-amber-200">
              {latestLog || bossPunishLine || '「挑戰失敗就要乖乖接受老師的打屁股懲罰！」'}
            </div>

            {punishLog.length > 0 && (
              <div className="mt-3 w-full rounded-xl border border-slate-800 bg-[#0A101F] p-3">
                <div className="mb-1.5 text-xs font-bold text-slate-400">懲罰實況紀錄</div>
                <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-slate-200">
                  {punishLog.map((entry, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {entry}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Right: Punisher Taunt & Action Button */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-4">
            <div className="rounded-xl border border-amber-400/45 bg-[#0E1629] p-4 shadow-lg">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-black text-amber-300">
                  {isMultiplayerWinnerView
                    ? '勝方執行懲罰視角'
                    : isMultiplayerMode
                      ? '勝方嘲諷畫面'
                      : '老師嘲笑畫面'}
                </span>
                <span className="font-bold text-amber-200">嘻嘻♪ 得意嘲笑中</span>
              </div>
              <div className="relative mx-auto w-full max-w-[230px] overflow-hidden rounded-xl ring-2 ring-amber-400/75 shadow-xl">
                <img
                  src={teacherTauntImage}
                  alt={`${punisherName}嘲笑畫面`}
                  referrerPolicy="no-referrer"
                  className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${teacherTauntClass} ${
                    impactVisible ? 'scale-[1.05] brightness-105' : ''
                  }`}
                />
                <div className="pointer-events-none absolute right-2 top-2 rounded-lg bg-amber-400/95 px-2 py-0.5 text-xs font-black text-slate-950 shadow">
                  {impactVisible ? '哈哈！啪♪' : '嘻嘻～♪'}
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2.5 text-left">
                  <div className="text-[11px] font-semibold text-amber-300">
                    執行懲罰・{isMultiplayerMode ? '1v1 對決勝方' : '關主視角'}
                  </div>
                  <div className="text-sm font-black text-white">{punisherName}</div>
                </div>
              </div>
              <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-xs font-medium leading-relaxed text-amber-100">
                {(isMultiplayerMode && latestLog) ||
                  bossPunishLine ||
                  '「挑戰失敗就乖乖領受懲罰吧～」'}
              </div>
            </div>

            {canManualStrike && !completed && (
              <div className="space-y-2.5 rounded-xl border border-rose-400/45 bg-[#0E1629] p-3.5 shadow-lg">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="mp-winner-taunt" className="font-black text-amber-300">
                    自由輸入嘲笑「{victimName}」的話語
                  </label>
                  {typeof multiplayerRemainSec === 'number' && !isAutoTakeoverActive && (
                    <span className="font-mono-num font-black text-rose-300">
                      剩 {multiplayerRemainSec} 秒
                    </span>
                  )}
                </div>

                <input
                  id="mp-winner-taunt"
                  type="text"
                  maxLength={80}
                  value={customTaunt}
                  onChange={(e) => setCustomTaunt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      triggerManualStrike();
                    }
                  }}
                  placeholder="自由發揮你想嘲笑對方的話，打下去立刻顯示⋯⋯"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />

                <div className="flex flex-wrap gap-1.5">
                  {WINNER_QUICK_TAUNTS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCustomTaunt(preset)}
                      className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-bold text-slate-200 transition-colors hover:border-amber-400/70 hover:text-amber-200"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={triggerManualStrike}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 py-3 text-sm font-black text-white shadow-lg transition-colors hover:bg-rose-400 active:scale-[0.99]"
                >
                  <Hand className="h-4 w-4" />
                  <span>
                    {customTaunt.trim()
                      ? `送出嘲諷並打第 ${hits + 1} / ${maxHits} 掌`
                      : `親手執行打屁股（第 ${hits + 1} / ${maxHits} 掌）`}
                  </span>
                </button>
              </div>
            )}

            <div
              className={`rounded-xl border p-4 text-sm ${
                isWinnerPunishing
                  ? 'border-emerald-400/40 bg-emerald-950/35 text-emerald-100'
                  : 'border-fuchsia-400/40 bg-fuchsia-950/35 text-fuchsia-100'
              }`}
            >
              <p className={`font-bold ${isWinnerPunishing ? 'text-emerald-200' : 'text-fuchsia-100'}`}>
                {completed
                  ? isMultiplayerMode && isAutoTakeoverActive
                    ? '操作逾時，系統已快速完成全部懲罰！'
                    : allProtagonistsDefeated
                      ? '所有主角皆已挑戰失敗！'
                      : `${victimName} 的小屁股已受罰完畢！`
                  : isMultiplayerMode
                    ? isAutoTakeoverActive
                      ? '操作已逾時，系統正在快速完成懲罰⋯⋯'
                      : isMultiplayerWinnerView
                        ? `輪到你親手執行打屁股懲罰（剩 ${multiplayerRemainSec ?? 0} 秒）`
                        : `等待勝方「${punisherName}」親手懲罰你的小屁股⋯⋯（剩 ${multiplayerRemainSec ?? 0} 秒）`
                    : `${punisherName} 正在懲罰 ${victimName} 的小屁股，請稍候⋯⋯`}
              </p>
              <p
                className={`mt-1 text-xs ${
                  isWinnerPunishing ? 'text-emerald-200/85' : 'text-fuchsia-200/85'
                }`}
              >
                {completed
                  ? isMultiplayerMode && isAutoTakeoverActive
                    ? '即將自動進入結算畫面，或可直接點擊下方按鈕。'
                    : backButtonLabel
                      ? '點擊下方按鈕進入最終戰果結算。'
                      : allProtagonistsDefeated
                        ? '請先返回關卡大廳，點擊大廳的按鈕進入全員結算畫面。'
                        : '請返回大廳，挑選其他尚能應戰的主角繼續闖關！'
                  : isMultiplayerMode
                    ? isAutoTakeoverActive
                      ? '系統將立即完成所有剩餘懲罰，完成後自動前往結算。'
                      : isMultiplayerWinnerView
                        ? '若倒數結束仍未完成，系統將自動快速完成剩餘懲罰。'
                        : '勝方執行中，必須等親手打完或超時系統快速打完後才能退出。'
                    : '請稍候懲罰執行完成'}
              </p>
            </div>

            <button
              type="button"
              disabled={!completed}
              onClick={onBackToLobby}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
            >
              <Home className="h-4 w-4" />
              <span>
                {!completed
                  ? isMultiplayerMode && !isMultiplayerWinnerView
                    ? '等待懲罰完成中（無法退出）...'
                    : '執行懲罰中...'
                  : backButtonLabel
                    ? backButtonLabel
                    : allProtagonistsDefeated
                      ? '返回關卡大廳'
                      : '返回大廳選擇其他主角'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* All Missed / Wrong Questions & Explanations Review */}
      <WrongQuestionsReviewPanel
        reviews={
          wrongReviews && wrongReviews.length > 0
            ? wrongReviews
            : missedReview
              ? [missedReview]
              : []
        }
        title="本場答錯題目與詳解檢視"
      />
    </div>
  );
};

interface WrongQuestionsReviewPanelProps {
  reviews: MissedQuestionReview[];
  title?: string;
  showPerfectNote?: boolean;
}

export const WrongQuestionsReviewPanel: React.FC<WrongQuestionsReviewPanelProps> = ({
  reviews,
  title = '本場答錯題目與詳解檢視',
  showPerfectNote = false,
}) => {
  if (reviews.length === 0) {
    if (!showPerfectNote) return null;
    return (
      <section className="rounded-2xl border border-emerald-500/30 bg-[#162038] p-5 text-center shadow-xl">
        <div className="flex items-center justify-center gap-2 text-emerald-300">
          <Check className="h-5 w-5" />
          <h3 className="text-base font-black">全題答對，沒有任何錯題！</h3>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-[#162038] p-6 text-left shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-sky-400" />
          <h3 className="text-lg font-black text-white">{title}</h3>
        </div>
        <span className="font-mono-num text-xs font-bold text-rose-300">
          共 {reviews.length} 題失誤
        </span>
      </div>

      <div className="mt-4 space-y-4">
        {reviews.map((item, rIdx) => (
          <div
            key={`${item.questionNumber}_${rIdx}`}
            className="rounded-xl border border-slate-700/70 bg-[#0E1629] p-5"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sky-300">{item.question.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-bold text-slate-200">
                  第 {item.questionNumber} 題
                </span>
              </div>
              <span className="font-bold text-rose-400">
                {item.selectedOptionIndex === null ? '超時未作答' : '作答錯誤'}
              </span>
            </div>

            <p className="text-base font-black leading-relaxed text-white sm:text-lg">
              {item.question.question}
            </p>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {item.question.options.map((opt, idx) => {
                const isCorrect = idx === item.question.correctIndex;
                const isWrongPick = item.selectedOptionIndex === idx && !isCorrect;
                return (
                  <div
                    key={idx}
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm ${
                      isCorrect
                        ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-100'
                        : isWrongPick
                          ? 'border-rose-500/60 bg-rose-950/40 text-rose-100'
                          : 'border-slate-800 bg-slate-900/50 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num font-black">{OPTION_LETTERS[idx]}.</span>
                      <span className="font-bold">{opt}</span>
                    </div>
                    {isCorrect && (
                      <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-300">
                        <Check className="h-4 w-4" /> 正確答案
                      </span>
                    )}
                    {isWrongPick && (
                      <span className="inline-flex items-center gap-1 text-xs font-black text-rose-300">
                        <X className="h-4 w-4" /> 你的選擇
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl border border-sky-500/30 bg-sky-950/25 px-4 py-3 text-sm leading-relaxed text-slate-100">
              <div className="mb-1 text-xs font-black text-sky-300">算術詳解</div>
              <div className="whitespace-pre-line">{item.formattedExplanation}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
