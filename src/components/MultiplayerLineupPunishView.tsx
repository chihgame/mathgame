import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Hand, MessageSquareQuote, Send } from 'lucide-react';
import type { ProtagonistPunishStatus } from '../shared/gameData';
import type { ResolvedProtagonistItem } from './AllDefeatedGameOverView';
import { soundFX } from '../utils/sound';

export const LINEUP_PRESET_MESSAGES = [
  '全部主角都排隊被打屁股囉，下次再來挑戰吧♪',
  '一字排開挨打的樣子真難忘，記得多練練心算喔！',
  '這場對決我全收下囉～幫你在羞恥蓋章本蓋上一個可愛小章♪',
  '六位主角通通打完一輪，下次記得選好角色再來複仇♪',
];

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
];

interface MultiplayerLineupPunishViewProps {
  isWinner: boolean;
  winnerName: string;
  winnerAvatar: string;
  winnerAvatarClass?: string;
  loserName: string;
  protagonists: ResolvedProtagonistItem[];
  punishMap?: Record<string, ProtagonistPunishStatus>;
  syncedHits: number;
  syncedMessage: string;
  remainSec: number;
  isAutoTakeover: boolean;
  onDeliverStrike: (message: string) => void;
  onComplete: (finalMessage: string) => void;
}

export const MultiplayerLineupPunishView: React.FC<MultiplayerLineupPunishViewProps> = ({
  isWinner,
  winnerName,
  winnerAvatar,
  winnerAvatarClass = 'object-top',
  loserName,
  protagonists,
  punishMap = {},
  syncedHits,
  syncedMessage,
  remainSec,
  isAutoTakeover,
  onDeliverStrike,
  onComplete,
}) => {
  const [customMessage, setCustomMessage] = useState<string>('');
  const [selectedPreset, setSelectedPreset] = useState<string>(LINEUP_PRESET_MESSAGES[0]);
  const [shaking, setShaking] = useState<boolean>(false);
  const [strikingIdx, setStrikingIdx] = useState<number | null>(null);
  const [printsByRole, setPrintsByRole] = useState<Record<string, TransientHandprint[]>>({});
  const [submittingFinish, setSubmittingFinish] = useState<boolean>(false);

  const prevHitsRef = useRef<number>(syncedHits);
  const printSeqRef = useRef<number>(1);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const outgoingMessageRef = useRef<string>('');
  outgoingMessageRef.current = isWinner
    ? customMessage.trim() || syncedMessage || selectedPreset || LINEUP_PRESET_MESSAGES[0]
    : syncedMessage || selectedPreset || LINEUP_PRESET_MESSAGES[0];

  const totalSlots = protagonists.length || 6;
  const clampedHits = Math.max(0, Math.min(totalSlots, syncedHits));
  const allHit = clampedHits >= totalSlots;

  const resolveOutgoingMessage = useCallback(() => {
    const trimmed = customMessage.trim();
    return trimmed || selectedPreset || LINEUP_PRESET_MESSAGES[0];
  }, [customMessage, selectedPreset]);

  const triggerVisualStrike = useCallback(
    (idx: number) => {
      const role = protagonists[idx];
      if (!role) return;
      const rear = role.specialPunish;

      soundFX.playSlap();
      setShaking(true);
      setStrikingIdx(idx);

      const off = HANDPRINT_OFFSETS[idx % HANDPRINT_OFFSETS.length];
      const pid = printSeqRef.current++;
      setPrintsByRole((prev) => ({
        ...prev,
        [role.id]: [
          ...(prev[role.id] ?? []),
          { id: pid, x: rear.cx + off.dx, y: rear.cy + off.dy, rot: off.rot, fading: false },
        ],
      }));

      const t1 = setTimeout(() => setShaking(false), 240);
      const t2 = setTimeout(() => setStrikingIdx((cur) => (cur === idx ? null : cur)), 420);
      const t3 = setTimeout(() => {
        setPrintsByRole((prev) => ({
          ...prev,
          [role.id]: (prev[role.id] ?? []).map((p) =>
            p.id === pid ? { ...p, fading: true } : p,
          ),
        }));
      }, 160);
      const t4 = setTimeout(() => {
        setPrintsByRole((prev) => ({
          ...prev,
          [role.id]: (prev[role.id] ?? []).filter((p) => p.id !== pid),
        }));
      }, 1100);
      timersRef.current.push(t1, t2, t3, t4);
    },
    [protagonists],
  );

  useEffect(() => {
    return () => {
      for (const t of timersRef.current) clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    if (clampedHits > prevHitsRef.current) {
      for (let i = prevHitsRef.current; i < clampedHits; i++) {
        triggerVisualStrike(i);
      }
      prevHitsRef.current = clampedHits;
    }
  }, [clampedHits, triggerVisualStrike]);

  const clampedHitsRef = useRef<number>(clampedHits);
  clampedHitsRef.current = clampedHits;
  const triggerVisualStrikeRef = useRef(triggerVisualStrike);
  triggerVisualStrikeRef.current = triggerVisualStrike;

  // Auto-takeover when winner goes idle so loser is never trapped — fast-completes atomically
  useEffect(() => {
    if (!isAutoTakeover) return;
    const startHit = clampedHitsRef.current;
    if (startHit < totalSlots) {
      for (let i = startHit; i < totalSlots; i++) {
        triggerVisualStrikeRef.current(i);
      }
      prevHitsRef.current = totalSlots;
    }
    const triggerFastFinish = () => {
      setSubmittingFinish(true);
      onCompleteRef.current(outgoingMessageRef.current);
    };
    const t = window.setTimeout(triggerFastFinish, 850);
    const retry = window.setInterval(triggerFastFinish, 2400);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(retry);
    };
  }, [isAutoTakeover, totalSlots]);

  const handleSlapNext = () => {
    if (!isWinner || allHit) return;
    onDeliverStrike(resolveOutgoingMessage());
  };

  const handleFinish = () => {
    if (submittingFinish) return;
    setSubmittingFinish(true);
    onComplete(resolveOutgoingMessage());
  };

  const displayedMessage = isWinner
    ? customMessage.trim() || syncedMessage || selectedPreset
    : syncedMessage || '勝方正在害羞偷寫要蓋進你排隊打屁股羞恥蓋章本的留言⋯⋯';

  return (
    <div className={`mx-auto max-w-6xl px-4 py-6 ${shaking ? 'animate-comic-shake' : ''}`}>
      <div
        className={`overflow-hidden rounded-2xl border-2 bg-[#162038] shadow-2xl ${
          isWinner
            ? 'border-emerald-400/90 ring-2 ring-emerald-500/25 shadow-[0_0_40px_rgba(16,185,129,0.2)]'
            : 'border-fuchsia-400/90 ring-2 ring-pink-500/35 shadow-[0_0_40px_rgba(217,70,239,0.24)]'
        }`}
      >
        <div
          className={`border-b px-6 py-5 text-center ${
            isWinner
              ? 'border-emerald-400/35 bg-gradient-to-r from-emerald-950/90 via-teal-900/75 to-emerald-950/90'
              : 'border-fuchsia-400/35 bg-gradient-to-r from-fuchsia-950/95 via-pink-900/80 to-purple-950/90'
          }`}
        >
          <p
            className={`text-xs font-black tracking-wider ${
              isWinner ? 'text-emerald-300' : 'text-fuchsia-300'
            }`}
          >
            {isWinner
              ? `特殊勝利 · 「${loserName}」全員已無可用角色`
              : `全軍覆沒 · 「${winnerName}」正在參與排隊打屁股`}
          </p>
          <h2 className="mt-1 text-2xl font-black text-white sm:text-3xl">
            {isWinner
              ? `參與「${loserName}」的排隊打屁股！`
              : `${loserName} 的全部主角排隊受罰中`}
          </h2>
          <p className="mt-2 text-xs text-slate-200 sm:text-sm">
            {isAutoTakeover
              ? '操作已逾時，系統正在快速完成全部排隊懲罰並寫入結算⋯⋯'
              : allHit
                ? `全員 6 位主角都已依序被打過屁股！請勝方確認羞恥蓋章留言並送出（剩餘 ${remainSec} 秒，逾時系統自動送出）`
                : `目前排隊進度：${clampedHits} / ${totalSlots} 位 · 剩餘操作時間 ${remainSec} 秒`}
          </p>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {/* Top bar: Winner portrait + parting message editor/viewer */}
          <div className="grid gap-4 rounded-2xl border border-slate-700/80 bg-[#0E1629] p-4 lg:grid-cols-12">
            <div className="flex items-center gap-3.5 lg:col-span-4">
              <img
                src={winnerAvatar}
                alt={winnerName}
                referrerPolicy="no-referrer"
                className={`h-24 w-[72px] shrink-0 rounded-xl object-cover ring-2 ${
                  isWinner ? 'ring-emerald-400' : 'ring-amber-400'
                } ${winnerAvatarClass}`}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-black text-amber-300">
                  {isWinner ? '你（執行勝方）' : '參與排隊懲罰的對手'}
                </div>
                <div className="truncate text-lg font-black text-white">{winnerName}</div>
                <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                  <MessageSquareQuote className="h-3.5 w-3.5 text-amber-300" />
                  <span>羞恥蓋章本留言</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-center gap-2.5 lg:col-span-8">
              {isWinner ? (
                <>
                  <label htmlFor="lineup-wall-message" className="text-xs font-black text-amber-300">
                    寫進「{loserName}」排隊打屁股羞恥蓋章本的一句話（留空將使用下方選取的預設留言）
                  </label>
                  <input
                    id="lineup-wall-message"
                    type="text"
                    maxLength={80}
                    value={customMessage}
                    onChange={(e) => setCustomMessage(e.target.value)}
                    placeholder="輸入你想蓋進對方排隊打屁股羞恥蓋章本的可愛紀念留言⋯⋯"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none sm:text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {LINEUP_PRESET_MESSAGES.map((preset) => {
                      const active = !customMessage.trim() && selectedPreset === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setSelectedPreset(preset);
                            setCustomMessage('');
                          }}
                          className={`rounded-md border px-2 py-1 text-[11px] font-bold transition-colors ${
                            active
                              ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                              : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:border-amber-400/60 hover:text-amber-100'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-fuchsia-400/45 bg-fuchsia-950/35 p-3.5">
                  <div className="text-[11px] font-black text-fuchsia-300">
                    「{winnerName}」寫進你排隊打屁股羞恥蓋章本的留言
                  </div>
                  <p className="mt-1.5 text-sm font-bold leading-relaxed text-white">
                    「{displayedMessage}」
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 6-character lineup cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {protagonists.map((role, idx) => {
              const rear = role.specialPunish;
              const punishCls = role.specialPunishClass;
              const isDone = idx < clampedHits;
              const isCurrent = idx === clampedHits && !allHit;
              const isStrikingNow = strikingIdx === idx;
              const prints = printsByRole[role.id] ?? [];

              return (
                <button
                  key={role.id}
                  type="button"
                  disabled={!isWinner || !isCurrent || isAutoTakeover}
                  onClick={handleSlapNext}
                  className={`flex flex-col overflow-hidden rounded-xl border-2 text-left transition-all ${
                    isStrikingNow || isCurrent
                      ? 'border-amber-400 bg-rose-950/50 ring-2 ring-amber-400/45 shadow-lg'
                      : isDone
                        ? 'border-rose-500/45 bg-[#0E1629]'
                        : 'border-slate-700/80 bg-[#0E1629]/80 opacity-85'
                  } ${isWinner && isCurrent && !isAutoTakeover ? 'cursor-pointer hover:scale-[1.02]' : 'cursor-default'}`}
                >
                  <div className="flex w-full items-center justify-between border-b border-slate-800 bg-[#121B31] px-2.5 py-1.5 text-[11px]">
                    <span className="font-mono-num font-black text-slate-200">第 {idx + 1} 位</span>
                    <span
                      className={`font-bold ${
                        isStrikingNow
                          ? 'text-amber-300'
                          : isDone
                            ? 'text-rose-300'
                            : isCurrent
                              ? 'text-amber-200'
                              : 'text-slate-400'
                      }`}
                    >
                      {isStrikingNow ? '拍打中！' : isDone ? '已挨打' : isCurrent ? '輪到她了' : '排隊等候'}
                    </span>
                  </div>

                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#0B1221]">
                    <img
                      src={rear.image}
                      alt={`第 ${idx + 1} 位 ${role.name} 排隊背影`}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full object-cover transition-transform duration-150 ${punishCls} ${
                        isStrikingNow ? 'scale-[1.04]' : ''
                      }`}
                    />
                    <svg
                      viewBox="0 0 300 400"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      aria-hidden="true"
                    >
                      {isDone && (
                        <ellipse
                          cx={rear.cx}
                          cy={rear.cy}
                          rx="48"
                          ry="30"
                          fill="#FB7185"
                          opacity="0.34"
                        />
                      )}
                      {prints.map((p) => (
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
                        </g>
                      ))}
                      {isStrikingNow && (
                        <g transform={`translate(${rear.cx}, ${rear.cy})`}>
                          <polygon
                            points="0,-46 11,-23 36,-30 20,-7 43,8 17,12 19,36 -1,19 -24,29 -16,4 -38,-10 -12,-19"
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
                      <div className="truncate text-sm font-black text-white">{role.name}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Footer Action Bar */}
          <div className="flex flex-col items-center justify-center gap-3 border-t border-slate-800 pt-5 sm:flex-row">
            {isWinner ? (
              !allHit ? (
                <button
                  type="button"
                  disabled={isAutoTakeover}
                  onClick={handleSlapNext}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-8 py-3.5 text-sm font-black text-white shadow-lg transition-colors hover:bg-rose-400 disabled:cursor-not-allowed disabled:bg-slate-700 sm:w-auto sm:text-base"
                >
                  <Hand className="h-5 w-5" />
                  <span>
                    親手打第 {clampedHits + 1} / {totalSlots} 位「
                    {protagonists[clampedHits]?.name ?? '主角'}」的屁股
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submittingFinish || isAutoTakeover}
                  onClick={handleFinish}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-8 py-3.5 text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto sm:text-base"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {submittingFinish || isAutoTakeover
                      ? '正在蓋章寫入⋯⋯'
                      : `蓋章寫入並檢視結算（剩 ${remainSec} 秒）`}
                  </span>
                </button>
              )
            ) : allHit ? (
              <div className="flex items-center gap-2 text-center text-sm font-bold text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>
                  {isAutoTakeover
                    ? '等待已逾時，系統正在自動蓋章寫入並進入結算⋯⋯'
                    : `排隊懲罰已完成！等待勝方送出留言進入結算⋯⋯（剩 ${remainSec} 秒）`}
                </span>
              </div>
            ) : (
              <div className="text-center text-sm font-bold text-fuchsia-200">
                {isAutoTakeover
                  ? '操作已逾時，系統正在快速完成排隊懲罰⋯⋯'
                  : `等待「${winnerName}」依序打完剩餘的 ${totalSlots - clampedHits} 位主角⋯⋯（剩 ${remainSec} 秒）`}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
