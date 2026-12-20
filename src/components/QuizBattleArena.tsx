import React, { useEffect } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Flame,
  Heart,
  ShieldCheck,
  Sparkles,
  Swords,
  Wand2,
  X,
} from 'lucide-react';
import {
  type ProtagonistAbility,
  type TriviaCategory,
} from '../shared/gameData';
import type { HeadToHeadSummary } from '../utils/firebaseMultiplayer';

export interface ArenaProtagonist {
  name: string;
  tagline: string;
  socialHandle?: string;
  avatar: string;
  avatarClass?: string;
  hearts: number;
  maxHearts: number;
  correctCount: number;
  streak: number;
  maxStreak: number;
  answeredIndex: number | null;
  ability: ProtagonistAbility;
  activeSkillUsed: boolean;
  shieldUsed: boolean;
  healUsed: boolean;
}

export interface ArenaTeacher {
  name: string;
  title: string;
  city: string;
  stageNumber: number;
  avatar: string;
  avatarClass?: string;
  comment: string;
}

export interface ArenaOpponent {
  name: string;
  tagline: string;
  socialHandle?: string;
  avatar: string;
  avatarClass?: string;
  hearts: number;
  maxHearts: number;
  correctCount: number;
  streak: number;
  remainingMs: number;
  questionDurationMs: number;
  answered: boolean;
  timedOut: boolean;
  answeredIndex?: number | null;
  lastOutcomeTag?: string;
  abilityName: string;
  activeSkillUsed: boolean;
}

interface QuizBattleArenaProps {
  phase: 'COUNTDOWN' | 'QUESTION' | 'REVEAL';
  questionIndex: number;
  totalQuestions: number;
  remainingMs: number;
  questionDurationMs: number;
  question: {
    category: TriviaCategory;
    question: string;
    options: [string, string, string, string];
    isTrapWarning?: boolean;
    isGiveaway?: boolean;
  } | null;
  eliminatedIndices: number[];
  revealData: {
    correctIndex: number;
    explanation: string;
    isCorrect: boolean;
    wasTimeout: boolean;
    shieldBlocked: boolean;
    healedHeart: boolean;
    triggeredImmediateFail: boolean;
  } | null;
  protagonist: ArenaProtagonist;
  teacher: ArenaTeacher;
  opponent?: ArenaOpponent | null;
  roomCode?: string;
  headToHead?: HeadToHeadSummary | null;
  onSelectAnswer: (index: number) => void;
  onTriggerActiveAbility: () => void;
  onAdvanceReveal?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const QuizBattleArena: React.FC<QuizBattleArenaProps> = ({
  phase,
  questionIndex,
  totalQuestions,
  remainingMs,
  questionDurationMs,
  question,
  eliminatedIndices,
  revealData,
  protagonist,
  teacher,
  opponent = null,
  roomCode,
  headToHead = null,
  onSelectAnswer,
  onTriggerActiveAbility,
  onAdvanceReveal,
}) => {
  const maxSec = Math.max(1, Math.round(questionDurationMs / 1000));
  const secondsLeft = Math.max(0, Math.min(maxSec, Math.ceil(remainingMs / 1000)));
  const timerProgress = Math.max(0, Math.min(1, remainingMs / Math.max(1000, questionDurationMs)));
  const circumference = 2 * Math.PI * 30;
  const dashOffset = circumference * (1 - timerProgress);
  const isTrapQuestion = Boolean(question?.isTrapWarning);
  const isMultiplayer = Boolean(opponent);

  useEffect(() => {
    if (phase !== 'QUESTION' || protagonist.answeredIndex !== null) return;
    const handleKey = (e: KeyboardEvent) => {
      const key = e.key.toUpperCase();
      const tryPick = (idx: number) => {
        if (!eliminatedIndices.includes(idx)) {
          onSelectAnswer(idx);
        }
      };
      if (key === '1' || key === 'A') tryPick(0);
      if (key === '2' || key === 'B') tryPick(1);
      if (key === '3' || key === 'C') tryPick(2);
      if (key === '4' || key === 'D') tryPick(3);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [phase, protagonist.answeredIndex, eliminatedIndices, onSelectAnswer]);

  const canUseActiveSkill =
    phase === 'QUESTION' &&
    protagonist.ability.isActiveSkill &&
    !protagonist.activeSkillUsed &&
    protagonist.answeredIndex === null;

  const activeButtonLabel = protagonist.activeSkillUsed
    ? '本場已使用'
    : protagonist.ability.kind === 'ELIMINATE_TWO'
      ? '刪去2錯項'
      : protagonist.ability.kind === 'TIME_BOOST'
        ? '凍結 +3 秒'
        : '排1錯 +2 秒';

  const oppSecondsLeft = opponent
    ? Math.max(
        0,
        Math.min(
          Math.max(1, Math.round(opponent.questionDurationMs / 1000)),
          Math.ceil(opponent.remainingMs / 1000),
        ),
      )
    : 0;

  const oppPickedIndex =
    phase === 'REVEAL' &&
    opponent &&
    typeof opponent.answeredIndex === 'number' &&
    opponent.answeredIndex >= 0 &&
    opponent.answeredIndex <= 3
      ? opponent.answeredIndex
      : null;
  const oppIsCorrectInReveal =
    phase === 'REVEAL' && Boolean(revealData) && oppPickedIndex === revealData?.correctIndex;

  return (
    <div className="mx-auto max-w-4xl px-4 py-5">
      {/* Top Action Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          {isMultiplayer ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
              <Swords className="h-3.5 w-3.5" />
              <span>1v1 連線對戰 · 房號 #{roomCode}</span>
            </span>
          ) : (
            <span className="font-bold text-amber-300">
              第 {teacher.stageNumber} 關 · {teacher.city}
            </span>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">
            你的當題時限 {Math.round(questionDurationMs / 1000)} 秒
          </span>
          <span aria-hidden="true">·</span>
          <span>共 {totalQuestions} 題</span>
        </div>
      </div>

      {/* Protagonist vs Opponent OR Stage Teacher Header */}
      <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
        {/* Protagonist Card */}
        <div className="flex flex-1 items-center gap-3 rounded-xl border border-slate-700/70 bg-[#162038] px-4 py-3">
          <div className="relative shrink-0">
            <img
              src={protagonist.avatar}
              alt={protagonist.name}
              referrerPolicy="no-referrer"
              className={`h-24 w-[72px] rounded-xl object-cover ring-2 ring-amber-400 ${
                protagonist.avatarClass || 'object-top'
              }`}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2 truncate">
              <span className="truncate text-sm font-black text-white">{protagonist.name}</span>
              {protagonist.socialHandle && (
                <span className="shrink-0 truncate text-[11px] font-medium text-amber-200/80">
                  {protagonist.socialHandle}
                </span>
              )}
              <span className="truncate text-xs text-slate-400">{protagonist.tagline}</span>
            </div>

            {/* Hearts HP Display */}
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1" aria-label={`剩餘愛心 ${protagonist.hearts} 顆`}>
                {Array.from({ length: protagonist.maxHearts }).map((_, i) => {
                  const alive = i < protagonist.hearts;
                  return (
                    <Heart
                      key={i}
                      className={`h-5 w-5 transition-all ${
                        alive
                          ? 'fill-rose-500 text-rose-400 drop-shadow-[0_0_6px_rgba(244,63,94,0.45)]'
                          : 'fill-slate-800 text-slate-700'
                      }`}
                    />
                  );
                })}
                <span className="ml-1 font-mono-num text-xs font-black text-rose-300">
                  {protagonist.hearts}/{protagonist.maxHearts} 心
                </span>
              </div>

              <span className="text-slate-600" aria-hidden="true">·</span>

              <span className="font-mono-num text-xs font-bold text-slate-300">
                答對 {protagonist.correctCount}/{totalQuestions} 題
              </span>

              {protagonist.streak > 0 && (
                <span className="inline-flex items-center gap-1 font-mono-num text-xs font-bold text-amber-300">
                  <Flame className="h-3.5 w-3.5" />
                  {protagonist.streak} 連對
                </span>
              )}
            </div>

            {/* Protagonist Ability Bar */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700/70 bg-[#0E1629] px-2.5 py-1.5 text-[11px]">
              <div className="min-w-0">
                <span className="font-bold text-sky-300">{protagonist.ability.name}</span>
                <span className="mx-1 text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-300">{protagonist.ability.shortLabel}</span>
              </div>

              {protagonist.ability.isActiveSkill ? (
                <button
                  type="button"
                  disabled={!canUseActiveSkill}
                  onClick={onTriggerActiveAbility}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-black transition-colors ${
                    canUseActiveSkill
                      ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                      : 'cursor-not-allowed bg-slate-800 text-slate-500'
                  }`}
                >
                  <Wand2 className="h-3 w-3" />
                  <span>{activeButtonLabel}</span>
                </button>
              ) : (
                <span
                  className={`inline-flex shrink-0 items-center gap-1 font-bold ${
                    protagonist.ability.kind === 'HEART_SHIELD'
                      ? protagonist.shieldUsed
                        ? 'text-slate-500'
                        : 'text-emerald-400'
                      : protagonist.ability.kind === 'STREAK_HEAL'
                        ? protagonist.healUsed
                          ? 'text-slate-500'
                          : 'text-amber-300'
                        : 'text-sky-300'
                  }`}
                >
                  <ShieldCheck className="h-3 w-3" />
                  {protagonist.ability.kind === 'HEART_SHIELD'
                    ? protagonist.shieldUsed
                      ? '護盾已發動'
                      : '護盾待命'
                    : protagonist.ability.kind === 'STREAK_HEAL'
                      ? protagonist.healUsed
                        ? '已回復 1 心'
                        : `${protagonist.streak}/4 連對回心`
                      : '時間裕度生效'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center Countdown Timer */}
        <div className="flex shrink-0 flex-col items-center justify-center px-2">
          <div className="relative flex h-20 w-20 items-center justify-center">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 72 72">
              <circle cx="36" cy="36" r="30" fill="#0F172A" stroke="#1E293B" strokeWidth="5" />
              <circle
                cx="36"
                cy="36"
                r="30"
                fill="none"
                stroke={secondsLeft <= 3 ? '#EF4444' : '#F59E0B'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={phase === 'COUNTDOWN' ? 0 : dashOffset}
                className="transition-[stroke-dashoffset] duration-100"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={`font-mono-num text-2xl font-black leading-none ${
                  secondsLeft <= 3 && phase === 'QUESTION' ? 'text-rose-400' : 'text-white'
                }`}
              >
                {phase === 'COUNTDOWN' ? '準備' : secondsLeft}
              </span>
              <span className="mt-0.5 font-mono-num text-[10px] font-bold text-slate-400">
                Q{questionIndex + 1}/{totalQuestions}
              </span>
            </div>
          </div>
        </div>

        {/* Right Card: Multiplayer Opponent OR Stage Teacher */}
        {opponent ? (
          <div className="flex flex-1 flex-row-reverse items-center gap-3 rounded-xl border border-slate-700/70 bg-[#162038] px-4 py-3 text-right">
            <div className="relative shrink-0">
              <img
                src={opponent.avatar}
                alt={opponent.name}
                referrerPolicy="no-referrer"
                className={`h-24 w-[72px] rounded-xl object-cover ring-2 ring-sky-400 ${
                  opponent.avatarClass || 'object-top'
                }`}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-row-reverse items-baseline gap-2 truncate">
                <span className="truncate text-sm font-black text-white">{opponent.name}</span>
                {opponent.socialHandle && (
                  <span className="shrink-0 truncate text-[11px] font-medium text-sky-200/85">
                    {opponent.socialHandle}
                  </span>
                )}
                <span className="truncate text-xs text-sky-300">連線對手</span>
              </div>

              <div className="mt-1.5 flex flex-row-reverse flex-wrap items-center gap-2">
                <div className="flex items-center gap-1" aria-label={`對手愛心 ${opponent.hearts} 顆`}>
                  {Array.from({ length: opponent.maxHearts }).map((_, i) => {
                    const alive = i < opponent.hearts;
                    return (
                      <Heart
                        key={i}
                        className={`h-5 w-5 transition-all ${
                          alive
                            ? 'fill-rose-500 text-rose-400'
                            : 'fill-slate-800 text-slate-700'
                        }`}
                      />
                    );
                  })}
                  <span className="ml-1 font-mono-num text-xs font-black text-rose-300">
                    {opponent.hearts}/{opponent.maxHearts} 心
                  </span>
                </div>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono-num text-xs font-bold text-slate-300">
                  答對 {opponent.correctCount}/{totalQuestions} 題
                </span>
              </div>

              <div className="mt-2 flex flex-row-reverse flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700/70 bg-[#0E1629] px-2.5 py-1.5 text-[11px]">
                <span className="font-bold text-slate-300">
                  技能：{opponent.abilityName}
                  {opponent.activeSkillUsed ? '（已發動）' : ''}
                </span>
                <span
                  className={`font-mono-num font-black ${
                    phase === 'REVEAL' && revealData
                      ? oppIsCorrectInReveal
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                      : opponent.timedOut
                        ? 'text-rose-400'
                        : opponent.answered
                          ? 'text-emerald-400'
                          : oppSecondsLeft <= 3
                            ? 'text-amber-300'
                            : 'text-sky-300'
                  }`}
                >
                  {phase === 'COUNTDOWN'
                    ? `對手限時 ${Math.round(opponent.questionDurationMs / 1000)} 秒`
                    : phase === 'REVEAL' && revealData
                      ? oppPickedIndex !== null
                        ? `選 ${OPTION_LETTERS[oppPickedIndex]} · ${
                            oppIsCorrectInReveal
                              ? '答對'
                              : opponent.lastOutcomeTag === 'SHIELD_BLOCK'
                                ? '護盾抵銷'
                                : '答錯'
                          }`
                        : '超時未作答'
                      : opponent.timedOut
                        ? '對手已超時'
                        : opponent.answered
                          ? '對手已作答'
                          : `對手剩 ${oppSecondsLeft} 秒`}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-row-reverse items-center gap-3 rounded-xl border border-slate-700/70 bg-[#162038] px-4 py-3 text-right">
            <div className="relative shrink-0">
              <img
                src={teacher.avatar}
                alt={teacher.name}
                referrerPolicy="no-referrer"
                className={`h-24 w-[72px] rounded-xl object-cover ring-2 ring-sky-400 ${
                  teacher.avatarClass || 'object-top'
                }`}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-row-reverse items-baseline gap-2">
                <span className="truncate text-sm font-black text-white">{teacher.name}</span>
                <span className="truncate text-xs text-sky-300">關主出題老師</span>
              </div>
              <div className="mt-0.5 truncate text-xs font-semibold text-slate-400">
                {teacher.title}
              </div>
              <p className="mt-2 line-clamp-2 rounded-lg border border-slate-700/70 bg-[#0E1629] px-2.5 py-1.5 text-xs leading-relaxed text-slate-200">
                {teacher.comment}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Countdown Intro State */}
      {phase === 'COUNTDOWN' && (
        <div className="mt-6 rounded-2xl border border-amber-400/30 bg-[#162038] p-8 text-center shadow-xl sm:p-10">
          <p className="text-sm font-semibold text-amber-300">
            國小數學綜合測驗 · {protagonist.maxHearts} 顆愛心生存挑戰
          </p>
          <h2 className="mt-2 text-3xl font-black text-white">
            {isMultiplayer
              ? '1v1 即時數學對決即將開始！'
              : `第 ${teacher.stageNumber} 關測驗即將開始！`}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            {isMultiplayer ? (
              <>
                雙方共作答 {totalQuestions} 道國小數學題，你的基礎與技能合計時限為{' '}
                <span className="font-mono-num font-bold text-amber-300">
                  {Math.round(questionDurationMs / 1000)} 秒
                </span>
                。先用完愛心者敗北並依規則受罰；若 10 題答完同答對數（包含十題全對）則雙方平手！
              </>
            ) : (
              <>
                本關由「{teacher.name}」出題，共 {totalQuestions} 題，每題限時{' '}
                <span className="font-mono-num font-bold text-amber-300">
                  {Math.round(questionDurationMs / 1000)} 秒
                </span>
                。答錯或超時扣 1 顆愛心，若愛心歸零或誤觸紅框警示題將立即挑戰失敗並接受老師懲罰！
              </>
            )}
          </p>

          {isMultiplayer && opponent && (
            <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-sky-400/35 bg-[#0E1629] p-4 text-center shadow-inner">
              <div className="text-xs font-black tracking-wide text-sky-300">
                與「{opponent.name}」帳號的歷史交戰紀錄
              </div>
              {headToHead && headToHead.totalMatches > 0 ? (
                <div className="mt-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-center gap-4 text-base font-black">
                    <span className="font-mono-num text-emerald-400">
                      {headToHead.wins} 勝
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-mono-num text-rose-400">
                      {headToHead.losses} 敗
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-mono-num text-amber-300">
                      {headToHead.ties} 平
                    </span>
                  </div>
                  <div className="flex items-center justify-center">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-black ${
                        headToHead.lastOutcome === 'SENT_TO_LINEUP'
                          ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                          : headToHead.lastOutcome === 'WIN'
                            ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                            : headToHead.lastOutcome === 'PUT_IN_LINEUP'
                              ? 'border-fuchsia-400/80 bg-fuchsia-600/25 text-fuchsia-100'
                              : headToHead.lastOutcome === 'LOSS'
                                ? 'border-rose-400/60 bg-rose-500/15 text-rose-200'
                                : 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      <span>
                        {headToHead.lastOutcome === 'SENT_TO_LINEUP'
                          ? '前次結果：勝利（將對方送進排隊打屁股！）'
                          : headToHead.lastOutcome === 'WIN'
                            ? '前次結果：勝利'
                            : headToHead.lastOutcome === 'PUT_IN_LINEUP'
                              ? '前次結果：落敗（被打進排隊打屁股）'
                              : headToHead.lastOutcome === 'LOSS'
                                ? '前次結果：失敗'
                                : '前次結果：平手'}
                      </span>
                    </span>
                  </div>
                </div>
              ) : (
                <div className="mt-2 text-xs font-bold text-slate-300">
                  首度交手！尚未有歷史對戰紀錄，這場就來分出勝負吧！
                </div>
              )}
              <div className="mt-3 text-[11px] font-semibold text-amber-300/90">
                即將進入第 1 題，請做好準備⋯⋯
              </div>
            </div>
          )}
        </div>
      )}

      {/* Question & Options Stage */}
      {(phase === 'QUESTION' || phase === 'REVEAL') && question && (
        <div className="mt-5 space-y-4">
          {/* Trap Warning Banner (only concise caution warning) */}
          {isTrapQuestion && (
            <div className="flex items-center gap-2 rounded-xl border-2 border-rose-500 bg-rose-950/85 px-4 py-2.5 text-sm font-black text-rose-100 shadow-lg">
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
              <span>請小心作答，答錯就失敗了</span>
            </div>
          )}

          {/* Waiting for opponent banner in Multiplayer */}
          {isMultiplayer &&
            phase === 'QUESTION' &&
            protagonist.answeredIndex !== null &&
            opponent &&
            !opponent.answered && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/50 bg-sky-950/60 px-4 py-2.5 text-xs font-bold text-sky-100">
                <span>已鎖定你的答案，正在等待「{opponent.name}」完成作答或倒數⋯⋯</span>
                <span className="font-mono-num text-sky-300">對手剩 {oppSecondsLeft} 秒</span>
              </div>
            )}

          <div
            className={`rounded-2xl bg-white p-6 text-slate-950 shadow-2xl sm:p-8 ${
              isTrapQuestion
                ? 'border-4 border-rose-500 ring-4 ring-rose-500/30'
                : 'border border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-indigo-700">{question.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-bold text-slate-700">
                  第 {questionIndex + 1} / {totalQuestions} 題
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  <span>{Math.round(questionDurationMs / 1000)} 秒作答</span>
                </span>
              </div>

              {protagonist.streak >= 2 && (
                <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>目前連續答對 {protagonist.streak} 題</span>
                </span>
              )}
            </div>

            <h3
              className="mt-3 text-xl font-black leading-snug text-slate-950 sm:text-2xl"
              style={{ textWrap: 'balance' }}
            >
              {question.question}
            </h3>

            {phase === 'REVEAL' && revealData && (
              <div
                className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
                  revealData.isCorrect
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-rose-300 bg-rose-50 text-rose-950'
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`font-black ${
                      revealData.isCorrect ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {revealData.isCorrect
                      ? revealData.healedHeart
                        ? '答對了！觸發暖陽補心，回復 1 顆愛心！'
                        : '答對了！'
                      : revealData.triggeredImmediateFail
                        ? revealData.wasTimeout
                          ? '時間到未作答，直接挑戰失敗！'
                          : '答錯了，直接挑戰失敗！'
                        : revealData.shieldBlocked
                          ? revealData.wasTimeout
                            ? '時間到！心靈守護護盾幫你抵銷了一次扣愛心！'
                            : '答錯了！心靈守護護盾幫你抵銷了一次扣愛心！'
                          : revealData.wasTimeout
                            ? '時間到未作答（-1 顆愛心）'
                            : '答錯了（-1 顆愛心）'}
                  </span>
                  {onAdvanceReveal && (
                    <button
                      type="button"
                      onClick={onAdvanceReveal}
                      className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      繼續
                    </button>
                  )}
                </div>
                <div className="whitespace-pre-line leading-relaxed text-slate-800">
                  <span className="font-bold text-slate-950">解析：</span>
                  {revealData.explanation}
                </div>

                {isMultiplayer && opponent && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300/70 pt-2 text-xs font-bold text-slate-800">
                    <span>
                      對手「{opponent.name}」的作答：
                      {oppPickedIndex !== null ? (
                        <span className="ml-1 font-mono-num text-slate-950">
                          {OPTION_LETTERS[oppPickedIndex]}. {question.options[oppPickedIndex]}
                        </span>
                      ) : (
                        <span className="ml-1 text-rose-700">超時未作答</span>
                      )}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-black ${
                        oppIsCorrectInReveal
                          ? 'bg-emerald-600 text-white'
                          : opponent.lastOutcomeTag === 'SHIELD_BLOCK'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-rose-600 text-white'
                      }`}
                    >
                      {oppIsCorrectInReveal
                        ? opponent.lastOutcomeTag === 'STREAK_HEAL'
                          ? '對方答對（+1 心）'
                          : '對方答對'
                        : opponent.lastOutcomeTag === 'SHIELD_BLOCK'
                          ? '對方答錯（護盾抵銷）'
                          : opponent.lastOutcomeTag === 'TRAP_FAIL'
                            ? '對方答錯（警示題失敗）'
                            : opponent.timedOut || oppPickedIndex === null
                              ? '對方超時（-1 心）'
                              : '對方答錯（-1 心）'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 4 Answer Buttons */}
          <div className="grid gap-3 sm:grid-cols-2">
            {question.options.map((optText, idx) => {
              const isEliminated = eliminatedIndices.includes(idx);
              const isYouPicked = protagonist.answeredIndex === idx;
              const isOppPicked = phase === 'REVEAL' && isMultiplayer && oppPickedIndex === idx;
              const isCorrect = phase === 'REVEAL' && revealData?.correctIndex === idx;
              const isWrongPicked =
                phase === 'REVEAL' && isYouPicked && revealData?.correctIndex !== idx;

              let btnStyle =
                'border-slate-700/80 bg-[#162038] text-white hover:border-amber-400/70 hover:bg-[#1D2B4B]';
              if (isEliminated && phase === 'QUESTION') {
                btnStyle =
                  'cursor-not-allowed border-slate-800 bg-[#0D1424] text-slate-600 line-through opacity-45';
              } else if (phase === 'QUESTION' && isYouPicked) {
                btnStyle = 'border-amber-400 bg-amber-400/20 text-amber-200 ring-2 ring-amber-400/50';
              } else if (phase === 'REVEAL') {
                if (isCorrect) {
                  btnStyle = 'border-emerald-400 bg-emerald-500/20 text-emerald-100 ring-2 ring-emerald-400';
                } else if (isWrongPicked) {
                  btnStyle = 'border-rose-500 bg-rose-500/20 text-rose-100';
                } else if (isOppPicked) {
                  btnStyle = 'border-sky-400/80 bg-sky-500/15 text-sky-100';
                } else {
                  btnStyle = 'border-slate-800 bg-[#11192E] text-slate-400 opacity-75';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={
                    phase !== 'QUESTION' ||
                    protagonist.answeredIndex !== null ||
                    isEliminated
                  }
                  onClick={() => onSelectAnswer(idx)}
                  className={`group flex min-h-[72px] items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-all active:scale-[0.99] disabled:cursor-default ${btnStyle}`}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono-num text-sm font-black ${
                        isCorrect
                          ? 'bg-emerald-500 text-slate-950'
                          : isWrongPicked
                            ? 'bg-rose-500 text-white'
                            : isYouPicked
                              ? 'bg-amber-400 text-slate-950'
                              : isOppPicked
                                ? 'bg-sky-400 text-slate-950'
                                : isEliminated
                                  ? 'bg-slate-900 text-slate-600'
                                  : 'bg-slate-800 text-slate-200 group-hover:bg-amber-400 group-hover:text-slate-950'
                      }`}
                    >
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="text-base font-bold leading-snug">{optText}</span>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {isEliminated && phase === 'QUESTION' && (
                      <span className="text-[11px] font-bold text-slate-500">已排除</span>
                    )}
                    {isYouPicked && (
                      <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[11px] font-black text-slate-950">
                        你的選擇
                      </span>
                    )}
                    {isOppPicked && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-black ${
                          isCorrect
                            ? 'bg-sky-400 text-slate-950'
                            : 'bg-rose-400 text-slate-950'
                        }`}
                      >
                        {isCorrect ? '對手答對' : '對手選錯'}
                      </span>
                    )}
                    {phase === 'REVEAL' && isCorrect && (
                      <Check className="h-5 w-5 text-emerald-400" />
                    )}
                    {phase === 'REVEAL' && isWrongPicked && (
                      <X className="h-5 w-5 text-rose-400" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
