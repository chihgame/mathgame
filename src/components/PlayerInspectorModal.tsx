import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  History,
  Home,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  BOSS_PROFILES,
  GAME_CONFIG,
  getBossLobbyTaunt,
  getProtagonistAbility,
  getProtagonistLobbyMonologue,
  type BossRecordStats,
  type ProtagonistPunishStatus,
} from '../shared/gameData';
import { PROTAGONIST_ROLES } from '../clientAssets';
import {
  type AllAssetOverrides,
  resolveBossAssetsWithOverrides,
  resolveCharacterTexts,
  resolveProtagonistWithOverrides,
} from '../utils/customAssets';
import type { PlayerAccountRecord, SheetLineupLogEntry } from '../utils/googleSheetsSync';
import {
  fetchPlayerLineupWalls,
  normalizeAccountKey,
  type LineupWallEntry,
} from '../utils/firebaseMultiplayer';
import { PunishmentSummaryTable } from './PunishmentSummaryTable';

interface PlayerInspectorModalProps {
  open: boolean;
  players: PlayerAccountRecord[];
  initialUsername: string | null;
  lineupLogs?: SheetLineupLogEntry[];
  assetOverrides: AllAssetOverrides;
  onClose: () => void;
}

type InspectorTab = 'HOME' | 'WALLS';

function mergeWallWithLogs(
  wallRows: LineupWallEntry[],
  logs: SheetLineupLogEntry[],
  direction: 'sent' | 'received',
  accountKey: string,
): LineupWallEntry[] {
  const byId = new Map<string, LineupWallEntry>();
  for (const w of wallRows) {
    byId.set(w.id, w);
  }
  for (const log of logs) {
    const matchKey =
      direction === 'sent'
        ? normalizeAccountKey(log.fromAccountKey)
        : normalizeAccountKey(log.targetAccountKey);
    if (!accountKey || matchKey !== accountKey) continue;
    if (!byId.has(log.id)) {
      byId.set(log.id, {
        id: log.id,
        targetAccountKey: normalizeAccountKey(log.targetAccountKey),
        targetName: log.targetName || undefined,
        targetProtagonistId: log.targetProtagonistId || undefined,
        fromAccountKey: normalizeAccountKey(log.fromAccountKey),
        fromName: log.fromName || '對手玩家',
        fromProtagonistId: log.fromProtagonistId || 'protag_1',
        message: log.message,
        roomCode: log.roomCode,
        createdAtMs: log.createdAtMs || Date.parse(log.recordedAt) || Date.now(),
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export const PlayerInspectorModal: React.FC<PlayerInspectorModalProps> = ({
  open,
  players,
  initialUsername,
  lineupLogs = [],
  assetOverrides,
  onClose,
}) => {
  const [selectedUsername, setSelectedUsername] = useState<string>(
    initialUsername || players[0]?.username || '',
  );
  const [tab, setTab] = useState<InspectorTab>('HOME');
  const [previewProtagId, setPreviewProtagId] = useState<string | null>(null);
  const [wallLoading, setWallLoading] = useState<boolean>(false);
  const [wallError, setWallError] = useState<string | null>(null);
  const [rawSentWalls, setRawSentWalls] = useState<LineupWallEntry[]>([]);
  const [rawReceivedWalls, setRawReceivedWalls] = useState<LineupWallEntry[]>([]);
  const [reloadTick, setReloadTick] = useState<number>(0);

  useEffect(() => {
    if (!open) return;
    if (initialUsername) {
      setSelectedUsername(initialUsername);
    } else if (!players.some((p) => p.username === selectedUsername)) {
      setSelectedUsername(players[0]?.username || '');
    }
    setPreviewProtagId(null);
  }, [open, initialUsername, players]);

  const player = useMemo(
    () =>
      players.find((p) => p.username.toLowerCase() === selectedUsername.toLowerCase()) ??
      players[0] ??
      null,
    [players, selectedUsername],
  );

  const accountKey = useMemo(
    () => (player ? normalizeAccountKey(player.username) : ''),
    [player],
  );

  const resolvedProtagonists = useMemo(
    () => PROTAGONIST_ROLES.map((role) => resolveProtagonistWithOverrides(role, assetOverrides)),
    [assetOverrides],
  );
  const defaultProtagonist = resolvedProtagonists[0];

  useEffect(() => {
    if (!open || !accountKey) {
      setRawSentWalls([]);
      setRawReceivedWalls([]);
      return;
    }
    let cancelled = false;
    setWallLoading(true);
    setWallError(null);
    void fetchPlayerLineupWalls(accountKey)
      .then((res) => {
        if (cancelled) return;
        setRawSentWalls(res.sent);
        setRawReceivedWalls(res.received);
      })
      .catch((err) => {
        if (cancelled) return;
        setWallError(err instanceof Error ? err.message : '無法讀取點名簿與羞恥蓋章本。');
      })
      .finally(() => {
        if (!cancelled) setWallLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, accountKey, reloadTick]);

  const sentWalls = useMemo(
    () => mergeWallWithLogs(rawSentWalls, lineupLogs, 'sent', accountKey),
    [rawSentWalls, lineupLogs, accountKey],
  );
  const receivedWalls = useMemo(
    () => mergeWallWithLogs(rawReceivedWalls, lineupLogs, 'received', accountKey),
    [rawReceivedWalls, lineupLogs, accountKey],
  );

  if (!open) return null;

  const punishMap: Record<string, ProtagonistPunishStatus> = player?.protagonistPunishMap ?? {};
  const bossStats: Record<string, BossRecordStats> = player?.bossStats ?? {};
  const history = player?.history ?? [];
  const allDefeatedCount = player?.allDefeatedCount ?? 0;

  const activeProtagId = previewProtagId || player?.selectedProtagonistId || defaultProtagonist.id;
  const activeProtag =
    resolvedProtagonists.find((r) => r.id === activeProtagId) ?? defaultProtagonist;
  const activeProtagStatus: ProtagonistPunishStatus = punishMap[activeProtag.id] ?? 'NORMAL';
  const activeProtagPortrait =
    activeProtagStatus === 'ULTIMATE_PUNISHED'
      ? { image: activeProtag.specialPunish.image, imgClass: activeProtag.specialPunishClass }
      : activeProtagStatus === 'PUNISHED'
        ? { image: activeProtag.rearPunish.image, imgClass: activeProtag.punishClass }
        : { image: activeProtag.avatar, imgClass: activeProtag.avatarClass };
  const activeAbility = getProtagonistAbility(activeProtag.id);
  const activeMonologue = getProtagonistLobbyMonologue(activeProtag.id, activeProtagStatus);

  const playerClearedSet = new Set<string>(player?.clearedStageIds ?? []);
  const highestUnlockedStage = Math.max(1, Number(player?.highestUnlockedStage ?? 1) || 1);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/90 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-inspector-title"
    >
      <div className="mx-auto my-2 max-w-6xl overflow-hidden rounded-2xl border-2 border-sky-400/60 bg-[#0B1221] shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#162038] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <Eye className="h-5 w-5" />
            </div>
            <div>
              <h2 id="player-inspector-title" className="text-base font-black text-white sm:text-lg">
                站長玩家檢視器（唯讀）
              </h2>
              <p className="text-[11px] font-bold text-amber-300">
                站長唯讀檢視模式 · 僅供檢視玩家首頁與紀錄，無法代替遊玩或修改任何資料
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
            <span>關閉檢視器</span>
          </button>
        </div>

        {/* Player Switcher & View Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0E1629] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="inspector-player-select" className="text-xs font-bold text-slate-300">
              切換玩家：
            </label>
            <select
              id="inspector-player-select"
              value={player?.username ?? ''}
              onChange={(e) => {
                setSelectedUsername(e.target.value);
                setPreviewProtagId(null);
              }}
              className="rounded-lg border border-slate-700 bg-[#162038] px-3 py-1.5 text-xs font-bold text-white focus:border-sky-400 focus:outline-none"
            >
              {players.map((p) => (
                <option key={p.username} value={p.username}>
                  {p.nickname} (@{p.username}) · {p.educationLevel}
                </option>
              ))}
            </select>
            {player && (
              <span className="text-[11px] text-slate-400">
                {player.educationLevel} · {player.studyStatus} · {player.gender} · 最高第{' '}
                {highestUnlockedStage} 關
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('HOME')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-black transition-colors ${
                tab === 'HOME'
                  ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                  : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              <span>首頁關卡畫面</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('WALLS')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-black transition-colors ${
                tab === 'WALLS'
                  ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
                  : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>點名簿・羞恥蓋章本與戰績</span>
            </button>
          </div>
        </div>

        {/* Body */}
        {!player ? (
          <div className="p-12 text-center text-sm text-slate-400">
            目前沒有可供檢視的玩家帳號資料。
          </div>
        ) : (
          <div className="max-h-[75vh] overflow-y-auto p-5">
            {/* Read-only Guard Notice */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/35 bg-sky-950/30 px-4 py-2.5 text-xs text-sky-100">
              <div className="flex items-center gap-2 font-bold">
                <ShieldCheck className="h-4 w-4 shrink-0 text-sky-300" />
                <span>
                  正在唯讀檢視「{player.nickname}（@{player.username}）」的畫面 · 總勝 {player.totalWins ?? 0} 場 / 總敗 {player.totalLosses ?? 0} 場 / 全員失敗 {allDefeatedCount} 次
                </span>
              </div>
              <span className="rounded bg-slate-900/90 px-2 py-0.5 text-[10px] font-black text-amber-300">
                唯讀・禁止遊玩操作
              </span>
            </div>

            {tab === 'HOME' ? (
              <div className="space-y-6">
                {/* Player Home Hero Card */}
                <div className="rounded-2xl border border-slate-700/80 bg-gradient-to-br from-[#1B2744] via-[#162038] to-[#0E1629] p-5">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-amber-300">
                        玩家目前出戰角色：{activeProtag.name}（點選下方頭像僅切換預覽，不會更改玩家設定）
                      </div>
                      <h3 className="mt-1 text-2xl font-black text-white">
                        {player.nickname} 的數學挑戰首頁
                      </h3>

                      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                        {resolvedProtagonists.map((role) => {
                          const st: ProtagonistPunishStatus = punishMap[role.id] ?? 'NORMAL';
                          const isDefeated = st !== 'NORMAL';
                          const isPreviewed = role.id === activeProtag.id;
                          const isPlayerSelected = role.id === player.selectedProtagonistId;
                          const portrait =
                            st === 'ULTIMATE_PUNISHED'
                              ? { image: role.specialPunish.image, imgClass: role.specialPunishClass }
                              : st === 'PUNISHED'
                                ? { image: role.rearPunish.image, imgClass: role.punishClass }
                                : { image: role.avatar, imgClass: role.avatarClass };
                          const roleAbility = getProtagonistAbility(role.id);
                          return (
                            <button
                              key={role.id}
                              type="button"
                              onClick={() => setPreviewProtagId(role.id)}
                              className={`flex flex-col items-center overflow-hidden rounded-xl border-2 p-1.5 text-center transition-colors ${
                                st === 'ULTIMATE_PUNISHED'
                                  ? isPreviewed
                                    ? 'border-fuchsia-400 bg-fuchsia-950/45'
                                    : 'border-fuchsia-500/60 bg-fuchsia-950/25'
                                  : isDefeated
                                    ? isPreviewed
                                      ? 'border-rose-400 bg-rose-950/40'
                                      : 'border-rose-500/60 bg-rose-950/20'
                                    : isPreviewed
                                      ? 'border-amber-400 bg-amber-400/15'
                                      : 'border-slate-700/80 bg-[#0E1629]/90 hover:border-slate-500'
                              }`}
                            >
                              <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg">
                                <img
                                  src={portrait.image}
                                  alt={role.name}
                                  referrerPolicy="no-referrer"
                                  className={`h-full w-full object-cover ${portrait.imgClass} ${
                                    isDefeated ? 'brightness-90' : ''
                                  }`}
                                />
                                {isPlayerSelected && (
                                  <div className="absolute left-1 top-1 rounded bg-amber-400 px-1 py-0.5 text-[9px] font-black text-slate-950">
                                    目前選用
                                  </div>
                                )}
                                {isDefeated && (
                                  <div
                                    className={`absolute inset-x-0 bottom-0 py-0.5 text-[10px] font-black ${
                                      st === 'ULTIMATE_PUNISHED'
                                        ? 'border-t border-fuchsia-500/50 bg-fuchsia-950/95 text-fuchsia-200'
                                        : 'bg-rose-950/90 text-rose-200'
                                    }`}
                                  >
                                    {st === 'ULTIMATE_PUNISHED' ? '終極打屁股' : '被打屁股了'}
                                  </div>
                                )}
                              </div>
                              <span className="mt-1.5 w-full truncate text-[11px] font-black text-white">
                                {role.name}
                              </span>
                              <span className="mt-0.5 w-full truncate text-[10px] font-bold text-sky-300">
                                {roleAbility.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div
                        className={`mt-3 rounded-xl border px-4 py-2.5 text-xs ${
                          activeProtagStatus === 'ULTIMATE_PUNISHED'
                            ? 'border-fuchsia-500/70 bg-fuchsia-950/30'
                            : activeProtagStatus !== 'NORMAL'
                              ? 'border-rose-500/70 bg-rose-950/30'
                              : 'border-slate-700/80 bg-[#0E1629]/90'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div>
                            <span className="font-bold text-sky-300">{activeAbility.name}：</span>
                            <span className="text-slate-300">{activeAbility.summary}</span>
                          </div>
                          <span className="text-[10px] font-black text-emerald-300">
                            {activeMonologue.moodLabel}
                          </span>
                        </div>
                        <p className="mt-1.5 border-t border-slate-800/80 pt-1.5 text-xs text-slate-100">
                          <span className="font-bold text-amber-300">{activeProtag.name}：</span>
                          {activeMonologue.monologue}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`shrink-0 self-center overflow-hidden rounded-2xl border-2 bg-[#0E1629] lg:self-start ${
                        activeProtagStatus !== 'NORMAL' ? 'border-rose-500' : 'border-amber-400/70'
                      }`}
                    >
                      <div className="h-56 w-[168px] overflow-hidden">
                        <img
                          src={activeProtagPortrait.image}
                          alt={player.nickname}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-cover ${activeProtagPortrait.imgClass}`}
                        />
                      </div>
                      <div className="border-t border-slate-800 bg-[#0E1629]/95 px-3 py-2 text-center">
                        <div className="text-xs font-black text-white">{player.nickname}</div>
                        <div className="text-[11px] text-amber-300">{activeProtag.name}</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Boss Stage Cards (Strictly Read-Only) */}
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="text-lg font-black text-white">
                      數學老師關卡進度與嘲諷（共 {BOSS_PROFILES.length} 關）
                    </h4>
                    <span className="text-xs text-slate-400">
                      每關 {GAME_CONFIG.QUESTIONS_PER_MATCH} 題 · {GAME_CONFIG.INITIAL_HEARTS} 顆愛心
                    </span>
                  </div>

                  <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {BOSS_PROFILES.map((boss) => {
                      const stats = bossStats[boss.id] ?? {
                        wins: 0,
                        losses: 0,
                        spankedBoss: 0,
                        spankedByBoss: 0,
                      };
                      const resolvedAssets = resolveBossAssetsWithOverrides(boss.id, assetOverrides);
                      const resolvedTexts = resolveCharacterTexts(boss.id, assetOverrides);
                      const reqBoss = boss.unlockRequirementBossId
                        ? BOSS_PROFILES.find((b) => b.id === boss.unlockRequirementBossId) ?? null
                        : null;
                      const isUnlocked =
                        !reqBoss ||
                        playerClearedSet.has(reqBoss.id) ||
                        (bossStats[reqBoss.id]?.wins ?? 0) > 0 ||
                        boss.stageNumber <= highestUnlockedStage;
                      const isClearedInCurrentRun =
                        playerClearedSet.has(boss.id) ||
                        (bossStats[boss.id]?.wins ?? 0) > 0 ||
                        boss.stageNumber < highestUnlockedStage;
                      const stageSec = Math.round(boss.questionTimeMs / 1000);
                      const ultimateCount = stats.ultimateSpankedByBoss ?? 0;
                      const normalSpankCount = stats.spankedByBoss;
                      const hasAnyRecord =
                        stats.wins > 0 || normalSpankCount > 0 || ultimateCount > 0;
                      const lobbyTaunt = getBossLobbyTaunt(
                        boss,
                        stats,
                        resolvedTexts.catchphrase,
                      );

                      let statusBadge: { label: string; style: string } | null = null;
                      if (!isUnlocked) {
                        statusBadge = {
                          label: `第 ${boss.stageNumber} 關未解鎖`,
                          style: 'bg-slate-950/90 text-slate-400 border border-slate-700',
                        };
                      } else if (isClearedInCurrentRun) {
                        statusBadge = {
                          label: '本輪已通關',
                          style: 'bg-emerald-500 text-slate-950',
                        };
                      } else if (stats.wins > 0) {
                        statusBadge = {
                          label: '曾通關',
                          style: 'bg-sky-400 text-slate-950',
                        };
                      } else if (normalSpankCount === 0 && ultimateCount === 0) {
                        statusBadge = {
                          label: '尚未挑戰',
                          style: 'bg-slate-900/85 text-slate-300 border border-slate-700/80',
                        };
                      }

                      return (
                        <div
                          key={boss.id}
                          className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-[#162038] ${
                            isUnlocked ? 'border-slate-700/80' : 'border-slate-800/90 opacity-90'
                          }`}
                        >
                          <div>
                            <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900">
                              <img
                                src={resolvedAssets.avatar}
                                alt={boss.name}
                                referrerPolicy="no-referrer"
                                className={`h-full w-full object-cover ${resolvedAssets.avatarClass} ${
                                  !isUnlocked ? 'grayscale-[45%] brightness-65' : ''
                                }`}
                              />
                              <div className="absolute left-2.5 top-2.5 flex flex-col items-start gap-1">
                                {statusBadge && (
                                  <div
                                    className={`rounded-md px-2 py-1 text-[11px] font-black shadow ${statusBadge.style}`}
                                  >
                                    {statusBadge.label}
                                  </div>
                                )}
                                {ultimateCount > 0 && (
                                  <div className="rounded-md border border-fuchsia-400/50 bg-fuchsia-600/95 px-2 py-1 text-[11px] font-black text-white shadow">
                                    曾被終極打屁股
                                  </div>
                                )}
                                {normalSpankCount > 0 && (
                                  <div className="rounded-md bg-rose-500/95 px-2 py-1 text-[11px] font-black text-white shadow">
                                    曾被打屁股
                                  </div>
                                )}
                              </div>
                              <div className="absolute right-2.5 top-2.5 rounded-md border border-amber-400/50 bg-slate-950/85 px-2 py-1 font-mono-num text-[11px] font-black text-amber-300 shadow tabular-nums">
                                每題 {stageSec} 秒
                              </div>
                              {(isUnlocked || hasAnyRecord || Boolean(!isUnlocked && reqBoss)) && (
                                <div className="absolute inset-x-0 bottom-0 space-y-1 border-t border-slate-800/80 bg-slate-950/85 px-2.5 py-2 backdrop-blur-sm">
                                  {(isUnlocked || hasAnyRecord) && (
                                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono-num text-[10px] font-bold leading-tight tabular-nums">
                                      <span className="text-emerald-300">通關 {stats.wins} 次</span>
                                      <span className="text-rose-300">
                                        被打屁股 {normalSpankCount} 次
                                      </span>
                                      <span className="text-fuchsia-300">
                                        被終極打屁股 {ultimateCount} 次
                                      </span>
                                    </div>
                                  )}
                                  {!isUnlocked && reqBoss && (
                                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-200">
                                      <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                                      <span>
                                        通過第 {reqBoss.stageNumber} 關「{reqBoss.name}」後開放
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="p-3.5">
                              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                                <span>
                                  第 {boss.stageNumber} 關 · {boss.city}
                                </span>
                                {isClearedInCurrentRun && (
                                  <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    已過關
                                  </span>
                                )}
                              </div>
                              <h5 className="mt-1 text-base font-black text-white">
                                {boss.name} · {boss.title}
                              </h5>
                              <div
                                className={`mt-2 rounded-lg border px-2.5 py-2 text-xs leading-relaxed ${
                                  lobbyTaunt.variant === 'ULTIMATE'
                                    ? 'border-fuchsia-400/50 bg-fuchsia-950/40 text-fuchsia-100'
                                    : lobbyTaunt.variant === 'SPANKED'
                                      ? 'border-rose-400/45 bg-rose-950/35 text-rose-100'
                                      : 'border-slate-700/70 bg-[#0E1629] text-slate-200'
                                }`}
                              >
                                {lobbyTaunt.badgeLabel && (
                                  <div
                                    className={`mb-1 text-[10px] font-black ${
                                      lobbyTaunt.variant === 'ULTIMATE'
                                        ? 'text-fuchsia-300'
                                        : 'text-rose-300'
                                    }`}
                                  >
                                    {boss.name}的嘲諷 · {lobbyTaunt.badgeLabel}
                                  </div>
                                )}
                                <p>「{lobbyTaunt.text}」</p>
                              </div>
                            </div>
                          </div>

                          <div className="border-t border-slate-800 px-3.5 py-2.5">
                            <div className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs font-bold text-slate-400">
                              <Eye className="h-3.5 w-3.5" />
                              <span>站長唯讀檢視（不可代替遊玩）</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
                {/* Left: Match History & Summary Table */}
                <div className="space-y-6 lg:col-span-8">
                  <div className="rounded-2xl border border-slate-700/80 bg-[#162038] p-5">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div className="flex items-center gap-2">
                        <History className="h-5 w-5 text-amber-400" />
                        <h3 className="text-lg font-black text-white">
                          {player.nickname} 的數學闖關與懲罰戰績簿
                        </h3>
                      </div>
                      <span className="text-xs text-slate-400 tabular-nums">
                        共 {history.length} 筆明細 · 全員失敗 {allDefeatedCount} 次
                      </span>
                    </div>

                    {history.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-400">
                        此玩家目前在本機資料中沒有逐場對戰明細（累計統計請參考下方總表，完整明細亦可在試算表分頁檢視）。
                      </div>
                    ) : (
                      <div className="mt-3 divide-y divide-slate-800">
                        {history.map((item) => (
                          <div key={item.id} className="space-y-1 py-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-num text-slate-400">
                                  {item.timestamp}
                                </span>
                                <span className="text-slate-400">{item.mode}</span>
                                <span className="font-bold text-white">{item.opponentName}</span>
                                {item.bankruptPunished && (
                                  <span
                                    className={`font-black ${
                                      item.result === 'WIN'
                                        ? 'text-emerald-300'
                                        : item.isUltimatePunishment
                                          ? 'text-fuchsia-300'
                                          : 'text-rose-400'
                                    }`}
                                  >
                                    {item.result === 'WIN'
                                      ? '· 懲罰對手'
                                      : item.isUltimatePunishment
                                        ? '· 終極打屁股'
                                        : '· 打屁股'}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`font-bold ${
                                  item.result === 'WIN'
                                    ? 'text-emerald-400'
                                    : item.result === 'TIE'
                                      ? 'text-amber-300'
                                      : 'text-rose-400'
                                }`}
                              >
                                {item.result === 'WIN'
                                  ? '通關／獲勝'
                                  : item.result === 'TIE'
                                    ? '雙方平手'
                                    : '挑戰失敗'}
                              </span>
                            </div>
                            <p className="text-slate-300">戰況／評語：{item.tauntComment}</p>
                            {item.failedQuestions && item.failedQuestions !== '全部答對（無錯題）' && (
                              <p className="text-rose-300/90">失敗題目：{item.failedQuestions}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <PunishmentSummaryTable
                    bossStats={bossStats}
                    allDefeatedCount={allDefeatedCount}
                    accountTotals={{
                      totalWins: player.totalWins ?? 0,
                      totalLosses: player.totalLosses ?? 0,
                      totalSpankedBoss: player.totalSpankedBoss ?? 0,
                      totalUltimateSpankedBoss: player.totalUltimateSpankedBoss ?? 0,
                      totalSpankedByBoss: player.totalSpankedByBoss ?? 0,
                      totalUltimateSpankedByBoss: player.totalUltimateSpankedByBoss ?? 0,
                    }}
                  />
                </div>

                {/* Right: Dual Record Books (Live from Firestore + Sheet Merge) */}
                <aside className="space-y-5 lg:col-span-4">
                  <div className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-[#162038] px-3.5 py-2 text-[11px]">
                    <span className="text-slate-300">
                      {wallLoading
                        ? '正在讀取雲端紀錄⋯⋯'
                        : wallError
                          ? `讀取提醒：${wallError}`
                          : `已載入點名簿 ${sentWalls.length} 則 / 羞恥蓋章本 ${receivedWalls.length} 則`}
                    </span>
                    <button
                      type="button"
                      disabled={wallLoading}
                      onClick={() => setReloadTick((n) => n + 1)}
                      className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2 py-0.5 font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${wallLoading ? 'animate-spin' : ''}`} />
                      <span>重新整理</span>
                    </button>
                  </div>

                  {/* Sent Book */}
                  <section className="rounded-2xl border-2 border-emerald-400/45 bg-[#162038] p-4 shadow-xl">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div>
                        <h4 className="text-base font-black text-emerald-200">
                          排隊打屁股點名簿
                        </h4>
                        <p className="mt-0.5 text-[11px] font-bold text-emerald-300/90">
                          {sentWalls.length === 0
                            ? '目前還沒把對手送進排隊打屁股過喔～'
                            : `哈哈～已經成功送對手進排隊打屁股 ${sentWalls.length} 次啦！`}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-emerald-500/20 px-2 py-0.5 font-mono-num text-[11px] font-black text-emerald-200">
                        {sentWalls.length} 則
                      </span>
                    </div>
                    {sentWalls.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        目前還沒有成功送對手進排隊打屁股的紀錄。
                      </div>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {sentWalls.map((entry) => {
                          const targetProtag =
                            resolvedProtagonists.find((r) => r.id === entry.targetProtagonistId) ??
                            defaultProtagonist;
                          const dateStr = new Date(entry.createdAtMs).toLocaleString('zh-TW', {
                            month: 'numeric',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                          });
                          return (
                            <div
                              key={entry.id}
                              className="rounded-xl border border-emerald-400/35 bg-[#0E1629] p-3"
                            >
                              <div className="flex items-center gap-2">
                                <img
                                  src={targetProtag.avatar}
                                  alt={entry.targetName || '對手'}
                                  referrerPolicy="no-referrer"
                                  className={`h-9 w-7 shrink-0 rounded-md object-cover ring-1 ring-emerald-400/60 ${targetProtag.avatarClass}`}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-xs font-black text-white">
                                    成功送「{entry.targetName || '連線對手'}」進排隊打屁股
                                  </div>
                                  <div className="font-mono-num text-[10px] text-slate-400">
                                    {dateStr} · 房號 #{entry.roomCode}
                                  </div>
                                </div>
                              </div>
                              <p className="mt-2 rounded-lg border border-emerald-500/25 bg-emerald-950/30 px-2.5 py-1.5 text-xs font-bold text-emerald-100">
                                留言：「{entry.message}」
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Received Shy Shame Stamp Book */}
                  <section className="rounded-2xl border-2 border-fuchsia-400/45 bg-[#162038] p-4 shadow-xl">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div>
                        <h4 className="text-base font-black text-fuchsia-200">
                          排隊打屁股羞恥蓋章本
                        </h4>
                        <p className="mt-0.5 text-[11px] font-bold text-fuchsia-300/95">
                          {receivedWalls.length === 0
                            ? '目前還沒有被對手送進排隊打屁股過，小屁股安全守住中～'
                            : `哈哈～已經被對手羞羞送進排隊打屁股 ${receivedWalls.length} 次啦！`}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-fuchsia-500/20 px-2 py-0.5 font-mono-num text-[11px] font-black text-fuchsia-200">
                        {receivedWalls.length} 則
                      </span>
                    </div>
                    {receivedWalls.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        目前羞恥蓋章本乾乾淨淨的，還沒被對手蓋章過喔～
                      </div>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {receivedWalls.map((entry) => {
                          const fromProtag =
                            resolvedProtagonists.find((r) => r.id === entry.fromProtagonistId) ??
                            defaultProtagonist;
                          const dateStr = new Date(entry.createdAtMs).toLocaleString('zh-TW', {
                            month: 'numeric',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                          });
                          return (
                            <div
                              key={entry.id}
                              className="rounded-xl border border-fuchsia-400/35 bg-[#0E1629] p-3"
                            >
                              <div className="flex items-center gap-2">
                                <img
                                  src={fromProtag.avatar}
                                  alt={entry.fromName}
                                  referrerPolicy="no-referrer"
                                  className={`h-9 w-7 shrink-0 rounded-md object-cover ring-1 ring-fuchsia-400/60 ${fromProtag.avatarClass}`}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-xs font-black text-white">
                                    被「{entry.fromName}」羞羞送進排隊打屁股
                                  </div>
                                  <div className="font-mono-num text-[10px] text-slate-400">
                                    {dateStr} · 房號 #{entry.roomCode}
                                  </div>
                                </div>
                              </div>
                              <p className="mt-2 rounded-lg border border-fuchsia-500/25 bg-fuchsia-950/30 px-2.5 py-1.5 text-xs font-bold text-fuchsia-100">
                                「{entry.message}」
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </aside>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
