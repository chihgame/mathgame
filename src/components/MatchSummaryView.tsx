import React from 'react';
import { Trophy, RotateCcw, Home, Heart, ArrowRight, Swords, Scale, Sparkles } from 'lucide-react';
import {
  GAME_CONFIG,
  type BossProfile,
  type ProtagonistPunishStatus,
} from '../shared/gameData';
import type { MatchEndReason } from '../utils/firebaseMultiplayer';
import { WrongQuestionsReviewPanel, type MissedQuestionReview } from './PunishmentStage';

export interface RematchProtagonistOption {
  id: string;
  name: string;
  avatar: string;
  avatarClass?: string;
}

export interface MultiplayerMatchSummary {
  roomCode: string;
  outcome: 'WIN' | 'LOSS' | 'TIE';
  endReason: MatchEndReason;
  totalQuestions: number;
  myName: string;
  myAvatar: string;
  myAvatarClass?: string;
  myProtagonistId?: string;
  myHearts: number;
  myCorrect: number;
  oppName: string;
  oppAvatar: string;
  oppAvatarClass?: string;
  oppHearts: number;
  oppCorrect: number;
  lineupMessage?: string;
  wrongReviews?: MissedQuestionReview[];
  rematchRoomCode?: string;
  rematchBusy?: boolean;
  protagonistOptions?: RematchProtagonistOption[];
  selectedProtagonistId?: string;
  protagonistPunishMap?: Record<string, ProtagonistPunishStatus>;
  allProtagonistsDefeated?: boolean;
  onSelectProtagonist?: (protagonistId: string) => void;
  onRequestRematch?: (protagonistId: string) => void;
  onJoinRematch?: (roomCode: string, protagonistId: string) => void;
  onGoToAllDefeated?: () => void;
  onBackToMultiplayerLobby: () => void;
}

interface MatchSummaryViewProps {
  boss?: BossProfile;
  nextBoss?: BossProfile | null;
  protagonistName?: string;
  protagonistAvatar?: string;
  protagonistAvatarClass?: string;
  teacherAvatar?: string;
  teacherAvatarClass?: string;
  teacherClearLine?: string;
  correctCount?: number;
  totalQuestions?: number;
  maxStreak?: number;
  heartsRemaining?: number;
  maxHearts?: number;
  newlyUnlockedNextStage?: boolean;
  wrongReviews?: MissedQuestionReview[];
  onChallengeNextStage?: () => void;
  onRematch?: () => void;
  onBackToLobby?: () => void;
  multiplayerSummary?: MultiplayerMatchSummary;
}

export const MatchSummaryView: React.FC<MatchSummaryViewProps> = ({
  boss,
  nextBoss = null,
  protagonistName = '',
  protagonistAvatar = '',
  protagonistAvatarClass = 'object-top',
  teacherAvatar = '',
  teacherAvatarClass = 'object-top',
  teacherClearLine = '',
  correctCount = 0,
  totalQuestions = GAME_CONFIG.QUESTIONS_PER_MATCH,
  maxStreak = 0,
  heartsRemaining = 0,
  maxHearts = GAME_CONFIG.INITIAL_HEARTS,
  newlyUnlockedNextStage = false,
  wrongReviews = [],
  onChallengeNextStage,
  onRematch,
  onBackToLobby,
  multiplayerSummary,
}) => {
  if (multiplayerSummary) {
    const mp = multiplayerSummary;
    const isBothTen =
      mp.outcome === 'TIE' &&
      mp.myCorrect === mp.totalQuestions &&
      mp.oppCorrect === mp.totalQuestions;
    const titleText =
      mp.outcome === 'TIE'
        ? isBothTen
          ? '十題全數答對 · 雙方平手！'
          : '10 題作答結束 · 雙方平手！'
        : mp.outcome === 'WIN'
          ? '勝利！1v1 連線對決獲勝！'
          : '失敗！1v1 連線對決落敗';

    const subtitleText =
      mp.outcome === 'TIE'
        ? '雙方勢均力敵，均保有平手榮譽且無人受罰！'
        : mp.endReason === 'FORFEIT'
          ? mp.outcome === 'WIN'
            ? '對手提前撤退，由你獲勝！'
            : `${mp.myName}的小屁股因提前撤退被懲罰了。`
          : mp.endReason === 'HEARTS_DEPLETED'
            ? mp.outcome === 'WIN'
              ? '對手的愛心率先歸零，懲罰執行完成！'
              : `${mp.myName}的愛心率先歸零，小屁股已被懲罰完畢！`
            : mp.outcome === 'WIN'
              ? '雙方皆完成 10 題且保有愛心，你的答對題數領先獲勝！'
              : `${mp.myName}答對題數落後對手，小屁股已經被好好懲罰一番！`;

    const frameCls =
      mp.outcome === 'WIN'
        ? 'border-2 border-emerald-400/90 bg-gradient-to-b from-emerald-950/45 via-[#162038] to-[#162038] ring-2 ring-emerald-500/25 shadow-[0_0_40px_rgba(16,185,129,0.22)]'
        : mp.outcome === 'TIE'
          ? 'border-2 border-amber-400/75 bg-gradient-to-b from-amber-950/30 via-[#162038] to-[#162038] shadow-2xl'
          : 'border-2 border-fuchsia-400/90 bg-gradient-to-b from-fuchsia-950/45 via-[#162038] to-[#162038] ring-2 ring-pink-500/35 shadow-[0_0_40px_rgba(217,70,239,0.24)]';

    const statusStripCls =
      mp.outcome === 'WIN'
        ? 'border-b border-emerald-400/35 bg-emerald-500/20 text-emerald-200'
        : mp.outcome === 'TIE'
          ? 'border-b border-amber-400/30 bg-amber-500/15 text-amber-200'
          : 'border-b border-fuchsia-400/35 bg-gradient-to-r from-fuchsia-600/30 via-pink-600/25 to-purple-600/30 text-fuchsia-100';

    const statusStripText =
      mp.outcome === 'WIN'
        ? `挑戰勝利 · ${mp.myName} 成功拿下對決勝利`
        : mp.outcome === 'TIE'
          ? '對決平手 · 雙方均免受懲罰'
          : `挑戰失敗 · ${mp.myName}的小屁股已被懲罰！`;

    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div
          className={`overflow-hidden rounded-2xl ${frameCls} text-center`}
        >
          <div className={`px-6 py-2.5 text-sm font-black tracking-wide ${statusStripCls}`}>
            {statusStripText}
          </div>

          <div className="p-6 sm:p-8">
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
                mp.outcome === 'WIN'
                  ? 'bg-emerald-400/20 text-emerald-300 ring-2 ring-emerald-400/50'
                  : mp.outcome === 'TIE'
                    ? 'bg-amber-400/15 text-amber-300 ring-2 ring-amber-400/40'
                    : 'bg-fuchsia-500/20 text-fuchsia-200 ring-2 ring-fuchsia-400/60'
              }`}
            >
              {mp.outcome === 'WIN' ? (
                <Trophy className="h-8 w-8" />
              ) : mp.outcome === 'TIE' ? (
                <Scale className="h-8 w-8" />
              ) : (
                <span className="text-3xl leading-none" role="img" aria-label="落敗水蜜桃">
                  🍑
                </span>
              )}
            </div>

            <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
              <Swords className="h-3.5 w-3.5" />
              <span>
                1v1 真人連線 · 房號 #{mp.roomCode} · 共 {mp.totalQuestions} 題
              </span>
            </p>
            <h2
              className={`mt-1 text-3xl font-black ${
                mp.outcome === 'WIN'
                  ? 'text-emerald-300'
                  : mp.outcome === 'TIE'
                    ? 'text-amber-200'
                    : 'text-fuchsia-200'
              }`}
            >
              {titleText}
            </h2>
            <p className="mt-2 text-sm text-slate-200">{subtitleText}</p>

          <div className="mt-6 grid grid-cols-2 gap-4">
            <div
              className={`rounded-xl border-2 p-4 ${
                mp.outcome === 'WIN'
                  ? 'border-emerald-400/75 bg-emerald-500/10'
                  : mp.outcome === 'TIE'
                    ? 'border-amber-400/50 bg-amber-400/10'
                    : 'border-fuchsia-400/75 bg-fuchsia-950/35'
              }`}
            >
              <img
                src={mp.myAvatar}
                alt={mp.myName}
                referrerPolicy="no-referrer"
                className={`mx-auto h-28 w-[84px] rounded-xl object-cover ${mp.myAvatarClass || 'object-top'}`}
              />
              <div className="mt-2 font-bold text-white">{mp.myName}（你）</div>
              <div className="mt-1 font-mono-num text-xl font-black text-emerald-300">
                答對 {mp.myCorrect} / {mp.totalQuestions} 題
              </div>
              <div className="mt-1 flex items-center justify-center gap-1 text-xs font-bold text-rose-300">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-400" />
                <span className="font-mono-num">
                  剩餘 {mp.myHearts}/{GAME_CONFIG.INITIAL_HEARTS} 心
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-700 bg-[#0E1629] p-4">
              <img
                src={mp.oppAvatar}
                alt={mp.oppName}
                referrerPolicy="no-referrer"
                className={`mx-auto h-28 w-[84px] rounded-xl object-cover ${mp.oppAvatarClass || 'object-top'}`}
              />
              <div className="mt-2 font-bold text-white">{mp.oppName}（對手）</div>
              <div className="mt-1 font-mono-num text-xl font-black text-sky-300">
                答對 {mp.oppCorrect} / {mp.totalQuestions} 題
              </div>
              <div className="mt-1 flex items-center justify-center gap-1 text-xs font-bold text-rose-300">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-400" />
                <span className="font-mono-num">
                  剩餘 {mp.oppHearts}/{GAME_CONFIG.INITIAL_HEARTS} 心
                </span>
              </div>
            </div>
          </div>

          {mp.lineupMessage && (
            <div className="mt-5 rounded-xl border border-fuchsia-400/50 bg-fuchsia-950/35 px-4 py-3 text-left">
              <div className="text-[11px] font-black text-fuchsia-300">
                排隊打屁股羞恥蓋章本留言
              </div>
              <p className="mt-1 text-sm font-bold text-white">「{mp.lineupMessage}」</p>
            </div>
          )}

          {/* Rematch & Quick Character Picker */}
          {(mp.onRequestRematch || mp.onJoinRematch || mp.onGoToAllDefeated) && (() => {
            const selectedProtagStatus: ProtagonistPunishStatus = mp.selectedProtagonistId
              ? (mp.protagonistPunishMap?.[mp.selectedProtagonistId] ?? 'NORMAL')
              : 'NORMAL';
            const selectedIsDefeated = selectedProtagStatus !== 'NORMAL';
            const selectedOption = mp.protagonistOptions?.find(
              (r) => r.id === mp.selectedProtagonistId,
            );
            const hasOtherAvailableRole = (mp.protagonistOptions ?? []).some(
              (r) =>
                r.id !== mp.myProtagonistId &&
                (mp.protagonistPunishMap?.[r.id] ?? 'NORMAL') === 'NORMAL',
            );
            const mustSwitchFromLostRole =
              mp.outcome === 'LOSS' &&
              Boolean(mp.myProtagonistId) &&
              mp.selectedProtagonistId === mp.myProtagonistId &&
              hasOtherAvailableRole;
            const needsSwitchCharacter = selectedIsDefeated || mustSwitchFromLostRole;
            const canClickRematch = Boolean(mp.selectedProtagonistId) && !needsSwitchCharacter;

            return (
              <div className="mt-6 space-y-3 rounded-xl border border-sky-400/35 bg-[#0E1629] p-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-sky-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>再對戰一次 · 快速選角</span>
                  </div>
                  {mp.rematchRoomCode && (
                    <span className="font-mono-num text-[11px] font-black text-emerald-300">
                      對方已開房 #{mp.rematchRoomCode}
                    </span>
                  )}
                </div>

                {mp.protagonistOptions && mp.protagonistOptions.length > 0 && !mp.allProtagonistsDefeated && (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {mp.protagonistOptions.map((role) => {
                      const st = mp.protagonistPunishMap?.[role.id] ?? 'NORMAL';
                      const isDefeated = st !== 'NORMAL';
                      const isLostPrevRole =
                        mp.outcome === 'LOSS' &&
                        mp.myProtagonistId === role.id &&
                        hasOtherAvailableRole;
                      const isBlocked = isDefeated || isLostPrevRole;
                      const isSelected = mp.selectedProtagonistId === role.id;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          disabled={isBlocked}
                          onClick={() => mp.onSelectProtagonist?.(role.id)}
                          className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 text-center transition-all ${
                            isBlocked
                              ? 'cursor-not-allowed border-slate-800 bg-slate-900/50 opacity-45'
                              : isSelected
                                ? 'border-amber-400 bg-amber-400/15 ring-1 ring-amber-400/50'
                                : needsSwitchCharacter
                                  ? 'border-sky-400/70 bg-slate-900/80 ring-1 ring-sky-400/35 hover:border-amber-300'
                                  : 'border-slate-700 bg-slate-900/70 hover:border-sky-400/70'
                          }`}
                        >
                          <img
                            src={role.avatar}
                            alt={role.name}
                            referrerPolicy="no-referrer"
                            className={`h-11 w-9 rounded object-cover ${role.avatarClass || 'object-top'}`}
                          />
                          <span className="w-full truncate text-[10px] font-bold text-slate-200">
                            {role.name}
                          </span>
                          <span
                            className={`text-[9px] font-bold ${
                              isBlocked ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {isDefeated ? '受罰中' : isLostPrevRole ? '上局落敗' : '可出戰'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!mp.allProtagonistsDefeated && needsSwitchCharacter && (
                  <div className="rounded-lg border border-rose-500/45 bg-rose-950/40 px-3 py-2 text-xs font-bold text-rose-200">
                    {selectedIsDefeated
                      ? `「${selectedOption?.name ?? '目前角色'}」目前受罰中，請先在上方切換其他可出戰的角色再點再戰！`
                      : `剛剛使用「${selectedOption?.name ?? '前一個角色'}」落敗了，請先在上方切換其他可出戰的角色再點再戰！`}
                  </div>
                )}

                {mp.allProtagonistsDefeated ? (
                  <button
                    type="button"
                    onClick={mp.onGoToAllDefeated}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-fuchsia-500 px-5 py-3 text-sm font-black text-white transition-colors hover:bg-fuchsia-400"
                  >
                    <span>全體主角已受罰 · 前往重置角色後再戰</span>
                  </button>
                ) : mp.rematchRoomCode && mp.onJoinRematch ? (
                  <button
                    type="button"
                    disabled={mp.rematchBusy || !canClickRematch}
                    onClick={() => {
                      if (!canClickRematch) return;
                      mp.onJoinRematch?.(mp.rematchRoomCode!, mp.selectedProtagonistId!);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Swords className="h-4 w-4" />
                    <span>
                      {mp.rematchBusy
                        ? '正在加入再戰房⋯⋯'
                        : needsSwitchCharacter
                          ? '請先切換其他角色再接受再戰'
                          : `接受再戰！加入房間 #${mp.rematchRoomCode}`}
                    </span>
                  </button>
                ) : mp.onRequestRematch ? (
                  <button
                    type="button"
                    disabled={mp.rematchBusy || !canClickRematch}
                    onClick={() => {
                      if (!canClickRematch) return;
                      mp.onRequestRematch?.(mp.selectedProtagonistId!);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-400 px-5 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>
                      {mp.rematchBusy
                        ? '正在建立再戰房間⋯⋯'
                        : needsSwitchCharacter
                          ? '請先切換其他角色再點再戰'
                          : '再對戰一次（開新房邀請對手）'}
                    </span>
                  </button>
                ) : null}
              </div>
            );
          })()}

          <button
            type="button"
            onClick={mp.onBackToMultiplayerLobby}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-700"
          >
            <Home className="h-4 w-4" />
            <span>返回連線對戰大廳</span>
          </button>
          </div>
        </div>

        <WrongQuestionsReviewPanel
          reviews={mp.wrongReviews ?? []}
          title="本場你的錯題與詳解檢視"
          showPerfectNote
        />
      </div>
    );
  }

  if (!boss) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="overflow-hidden rounded-2xl border-2 border-emerald-400/90 bg-gradient-to-b from-emerald-950/45 via-[#162038] to-[#162038] text-center shadow-[0_0_40px_rgba(16,185,129,0.22)] ring-2 ring-emerald-500/25">
        <div className="border-b border-emerald-400/35 bg-emerald-500/20 px-6 py-2.5 text-sm font-black tracking-wide text-emerald-200">
          挑戰勝利 · {protagonistName} 成功過關！
        </div>

        <div className="p-6 sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-400/20 text-emerald-300 ring-2 ring-emerald-400/50">
            <Trophy className="h-8 w-8" />
          </div>

          <p className="mt-4 text-xs font-semibold text-emerald-300">
            第 {boss.stageNumber} 關 · {boss.city} · {totalQuestions} 題全數作答完成
          </p>

          <h2 className="mt-1 text-3xl font-black text-emerald-300">
            {boss.stageNumber === GAME_CONFIG.STAGE_COUNT
              ? `勝利！全 ${GAME_CONFIG.STAGE_COUNT} 關數學殿堂與鏡像終極試煉制霸！`
              : `勝利！第 ${boss.stageNumber} 關通關成功！`}
          </h2>

          {newlyUnlockedNextStage && nextBoss && (
            <div className="mt-4 rounded-xl border border-amber-400/45 bg-amber-400/10 px-4 py-2.5 text-sm font-bold text-amber-200">
              已成功解鎖第 {nextBoss.stageNumber} 關「{nextBoss.name}」（每題限時{' '}
              {Math.round(nextBoss.questionTimeMs / 1000)} 秒
              {nextBoss.stageMechanicLabel ? ` · ${nextBoss.stageMechanicLabel}` : ''}）！
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 gap-4">
            <div className="rounded-xl border-2 border-emerald-400/75 bg-emerald-500/10 p-4">
            <img
              src={protagonistAvatar}
              alt={protagonistName}
              referrerPolicy="no-referrer"
              className={`mx-auto h-28 w-[84px] rounded-xl object-cover ${protagonistAvatarClass}`}
            />
            <div className="mt-2 font-bold text-white">{protagonistName}</div>
            <div className="mt-1 font-mono-num text-xl font-black text-emerald-300">
              答對 {correctCount} / {totalQuestions} 題
            </div>
            <div className="mt-1 flex items-center justify-center gap-1 text-xs font-bold text-rose-300">
              <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-400" />
              <span className="font-mono-num">
                剩餘 {heartsRemaining}/{maxHearts} 顆愛心
              </span>
            </div>
            <div className="mt-1 font-mono-num text-xs text-slate-300">
              最高 {maxStreak} 連對
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-700 bg-[#0E1629] p-4">
            <div>
              <img
                src={teacherAvatar}
                alt={boss.name}
                referrerPolicy="no-referrer"
                className={`mx-auto h-28 w-[84px] rounded-xl object-cover ${teacherAvatarClass}`}
              />
              <div className="mt-2 font-bold text-white">{boss.name}</div>
              <div className="text-xs text-slate-400">{boss.title}</div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{teacherClearLine}</p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {nextBoss && onChallengeNextStage && (
            <button
              type="button"
              onClick={onChallengeNextStage}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-emerald-300"
            >
              <span>挑戰第 {nextBoss.stageNumber} 關</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
          {onRematch && (
            <button
              type="button"
              onClick={onRematch}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300"
            >
              <RotateCcw className="h-4 w-4" />
              <span>重刷本關</span>
            </button>
          )}
          {onBackToLobby && (
            <button
              type="button"
              onClick={onBackToLobby}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-700"
            >
              <Home className="h-4 w-4" />
              <span>返回大廳</span>
            </button>
          )}
          </div>
        </div>
      </div>

      <WrongQuestionsReviewPanel
        reviews={wrongReviews}
        title="本場答錯題目與詳解檢視"
        showPerfectNote
      />
    </div>
  );
};
