import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, Hand, Swords, Users, X } from 'lucide-react';
import { PROTAGONIST_ROLES } from '../clientAssets';
import { resolveProtagonistWithOverrides, type AllAssetOverrides } from '../utils/customAssets';
import type { MultiplayerPoke, MultiplayerPresence } from '../utils/firebaseMultiplayer';

interface PokeDockAndToastProps {
  sessionUid: string;
  onlinePlayers: MultiplayerPresence[];
  incomingPokes: MultiplayerPoke[];
  pokedCooldownMap: Record<string, number>;
  nowMs: number;
  isActivelyPlaying: boolean;
  assetOverrides: AllAssetOverrides;
  onPokePlayer: (target: MultiplayerPresence) => void;
  onAcceptPoke: (poke: MultiplayerPoke) => void;
  onDismissPoke: (poke: MultiplayerPoke) => void;
}

const PEEK_DURATION_MS = 3200;

export const PokeDockAndToast: React.FC<PokeDockAndToastProps> = ({
  sessionUid,
  onlinePlayers,
  incomingPokes,
  pokedCooldownMap,
  nowMs,
  isActivelyPlaying,
  assetOverrides,
  onPokePlayer,
  onAcceptPoke,
  onDismissPoke,
}) => {
  // Collapsed by default so mobile viewports are never blocked
  const [dockExpanded, setDockExpanded] = useState<boolean>(false);
  const [playingNoticeOpen, setPlayingNoticeOpen] = useState<boolean>(false);
  const [activePeekKey, setActivePeekKey] = useState<string | null>(null);
  const seenPeekKeysRef = useRef<Set<string>>(new Set());

  const otherPlayers = onlinePlayers.filter((p) => p.uid !== sessionUid);
  const latestPoke = incomingPokes[0] ?? null;
  const latestPokeKey = latestPoke ? `${latestPoke.id}:${latestPoke.updatedAtMs}` : null;

  // Briefly display incoming poke for ~3.2s, then collapse into the corner red badge
  useEffect(() => {
    if (!latestPokeKey) {
      setActivePeekKey(null);
      return;
    }
    if (seenPeekKeysRef.current.has(latestPokeKey)) {
      return;
    }
    seenPeekKeysRef.current.add(latestPokeKey);

    if (dockExpanded || playingNoticeOpen) {
      return;
    }

    setActivePeekKey(latestPokeKey);
    const timer = window.setTimeout(() => {
      setActivePeekKey((current) => (current === latestPokeKey ? null : current));
    }, PEEK_DURATION_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [latestPokeKey, dockExpanded, playingNoticeOpen]);

  // Reset playing popover when leaving active gameplay
  useEffect(() => {
    if (!isActivelyPlaying) {
      setPlayingNoticeOpen(false);
    } else {
      setDockExpanded(false);
    }
  }, [isActivelyPlaying]);

  const showQuickPeek = Boolean(latestPoke && latestPokeKey && activePeekKey === latestPokeKey);
  const unreadCount = incomingPokes.length;

  // =========================================================
  // ACTIVE GAMEPLAY MODE: Low-profile brief whisper -> tiny badge
  // =========================================================
  if (isActivelyPlaying) {
    if (!latestPoke) return null;

    return (
      <div className="pointer-events-none fixed bottom-3 right-3 z-30 flex flex-col items-end gap-1.5">
        {playingNoticeOpen ? (
          <div
            role="dialog"
            aria-label="收到的連線對戰邀請"
            className="pointer-events-auto w-[min(16rem,calc(100vw-1.5rem))] rounded-xl border border-slate-700/60 bg-slate-950/85 p-2.5 text-xs text-slate-200 shadow-lg backdrop-blur-md"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-300">對戰邀請 ({unreadCount})</span>
              <button
                type="button"
                onClick={() => setPlayingNoticeOpen(false)}
                aria-label="收起邀請提示"
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="max-h-36 space-y-1.5 overflow-y-auto">
              {incomingPokes.map((poke) => (
                <div
                  key={poke.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2 py-1.5 text-[11px]"
                >
                  <span className="truncate text-slate-300">
                    {poke.fromName} 邀請連線對戰
                  </span>
                  <button
                    type="button"
                    onClick={() => onDismissPoke(poke)}
                    aria-label={`忽略來自 ${poke.fromName} 的邀請`}
                    className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    忽略
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          showQuickPeek && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-700/40 bg-slate-950/60 px-2.5 py-1 text-[11px] text-slate-300/90 opacity-75 backdrop-blur-sm"
            >
              <span className="max-w-[190px] truncate">
                {latestPoke.fromName} 邀請連線對戰
              </span>
              <button
                type="button"
                onClick={() => setActivePeekKey(null)}
                aria-label="收起提示"
                className="rounded p-0.5 text-slate-400 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )
        )}

        <button
          type="button"
          onClick={() => {
            setActivePeekKey(null);
            setPlayingNoticeOpen((v) => !v);
          }}
          aria-label={`有 ${unreadCount} 則連線對戰邀請`}
          className="pointer-events-auto relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/50 bg-slate-950/60 text-slate-300 opacity-65 backdrop-blur-sm transition-opacity hover:opacity-100"
        >
          <Bell className="h-4 w-4" />
          <span className="font-mono-num absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600/95 px-1 text-[10px] font-black leading-none text-white tabular-nums shadow">
            {unreadCount}
          </span>
        </button>
      </div>
    );
  }

  // =========================================================
  // LOBBY / POST-MATCH MODE: Compact corner button + quick peek
  // =========================================================
  return (
    <div className="pointer-events-none fixed bottom-3 right-3 z-40 flex flex-col items-end gap-2">
      {/* Compact Quick-Peek Notification (~3.2s, auto-collapses into red badge) */}
      {!dockExpanded && showQuickPeek && latestPoke && (
        <div
          role="alert"
          className="pointer-events-auto flex w-[min(17.5rem,calc(100vw-1.5rem))] items-center justify-between gap-2 rounded-xl border border-amber-400/75 bg-[#162038]/95 px-3 py-2 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              setActivePeekKey(null);
              setDockExpanded(true);
            }}
            className="min-w-0 flex-1 text-left"
          >
            <div className="truncate text-xs font-black text-amber-300">
              「{latestPoke.fromName}」戳了你一下！
            </div>
            <div className="truncate text-[11px] text-slate-300">
              {latestPoke.roomCode ? `邀請加入 #${latestPoke.roomCode}` : '邀請連線對戰'}
            </div>
          </button>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setActivePeekKey(null);
                setDockExpanded(false);
                onAcceptPoke(latestPoke);
              }}
              className="whitespace-nowrap rounded-lg bg-emerald-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 transition-colors hover:bg-emerald-300"
            >
              加入
            </button>
            <button
              type="button"
              onClick={() => setActivePeekKey(null)}
              aria-label="收起提示"
              className="rounded p-1 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Expanded Compact Drawer (Opened manually by tapping the corner button) */}
      {dockExpanded ? (
        <div className="pointer-events-auto flex max-h-[65vh] w-[min(19.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-700/85 bg-[#162038]/98 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => setDockExpanded(false)}
            className="flex w-full shrink-0 items-center justify-between gap-2 bg-[#0E1629]/95 px-3.5 py-2.5 text-left transition-colors hover:bg-[#121D36]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Users className="h-4 w-4 shrink-0 text-sky-400" />
              <span className="truncate text-xs font-black text-white">
                在線玩家 · 戳戳邀戰
              </span>
              {unreadCount > 0 && (
                <span className="font-mono-num inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="font-mono-num text-[11px] font-bold text-emerald-300 tabular-nums">
                {onlinePlayers.length} 人
              </span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </div>
          </button>

          <div className="space-y-2.5 overflow-y-auto border-t border-slate-800 p-2.5">
            {/* Pending Incoming Poke Invitations */}
            {incomingPokes.length > 0 && (
              <div className="space-y-1.5">
                <div className="px-0.5 text-[11px] font-bold text-amber-300">
                  收到的對戰邀請 ({incomingPokes.length})
                </div>
                {incomingPokes.map((poke) => {
                  const senderBase =
                    PROTAGONIST_ROLES.find((r) => r.id === poke.fromProtagonistId) ??
                    PROTAGONIST_ROLES[0];
                  const senderRole = resolveProtagonistWithOverrides(senderBase, assetOverrides);

                  return (
                    <div
                      key={poke.id}
                      className="rounded-xl border border-amber-400/60 bg-[#0E1629] p-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <img
                          src={senderRole.avatar}
                          alt={poke.fromName}
                          referrerPolicy="no-referrer"
                          className={`h-9 w-7 shrink-0 rounded border border-amber-400/40 object-cover ${senderRole.avatarClass}`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-black text-amber-300">
                            「{poke.fromName}」戳了你一下
                          </div>
                          <div className="truncate text-[11px] text-slate-300">
                            {poke.roomCode
                              ? `邀請加入房間 #${poke.roomCode}`
                              : '邀請 1v1 連線對戰'}
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDockExpanded(false);
                            onAcceptPoke(poke);
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-emerald-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 transition-colors hover:bg-emerald-300"
                        >
                          <Swords className="h-3.5 w-3.5" />
                          <span>{poke.roomCode ? '立即加入對戰' : '前往連線對戰'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDismissPoke(poke)}
                          className="whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-300 transition-colors hover:bg-slate-700"
                        >
                          先不用
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Online Players List */}
            <div>
              {otherPlayers.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-slate-400">
                  目前暫無其他在線玩家，可邀請朋友一同上線對戰。
                </p>
              ) : (
                <div className="space-y-1.5">
                  {otherPlayers.map((player) => {
                    const baseRole =
                      PROTAGONIST_ROLES.find((r) => r.id === player.protagonistId) ??
                      PROTAGONIST_ROLES[0];
                    const role = resolveProtagonistWithOverrides(baseRole, assetOverrides);
                    const cooldownUntil = pokedCooldownMap[player.uid] ?? 0;
                    const onCooldown = cooldownUntil > nowMs;
                    const statusText =
                      player.status === 'IN_MATCH'
                        ? '遊玩中'
                        : player.status === 'MATCHING'
                          ? '等待對手'
                          : '大廳中';

                    return (
                      <div
                        key={player.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-[#0E1629] px-2.5 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <img
                            src={role.avatar}
                            alt={player.displayName}
                            referrerPolicy="no-referrer"
                            className={`h-8 w-6 shrink-0 rounded border border-slate-700 object-cover ${role.avatarClass}`}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white">
                              {player.displayName}
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-slate-400">
                              <span className="truncate">{role.name}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  player.status === 'MATCHING'
                                    ? 'font-semibold text-amber-300'
                                    : player.status === 'IN_MATCH'
                                      ? 'text-slate-400'
                                      : 'font-semibold text-emerald-300'
                                }
                              >
                                {statusText}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={onCooldown}
                          onClick={() => onPokePlayer(player)}
                          title={
                            player.status === 'IN_MATCH'
                              ? '對方正在遊玩中，將以不打擾的小提示通知對方'
                              : `戳一下「${player.displayName}」邀請連線對戰`
                          }
                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-amber-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
                        >
                          <Hand className="h-3 w-3" />
                          <span>{onCooldown ? '已戳' : '戳一下'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Collapsed Compact Corner Launcher Button (44px+ touch target, tiny footprint) */
        <button
          type="button"
          onClick={() => {
            setActivePeekKey(null);
            setDockExpanded(true);
          }}
          aria-label={
            unreadCount > 0
              ? `展開在線玩家與戳戳邀戰（有 ${unreadCount} 則新邀請）`
              : `展開在線玩家與戳戳邀戰（目前 ${onlinePlayers.length} 人在線）`
          }
          className="pointer-events-auto relative flex h-11 min-w-[44px] items-center gap-1.5 rounded-xl border border-slate-700/85 bg-[#162038]/95 px-3 text-xs font-bold text-white shadow-xl backdrop-blur-md transition-colors hover:border-slate-500 hover:bg-[#1D2B4A]"
        >
          <Users className="h-4 w-4 shrink-0 text-sky-400" />
          <span className="font-mono-num whitespace-nowrap text-emerald-300 tabular-nums">
            {onlinePlayers.length}
          </span>
          <span className="hidden whitespace-nowrap text-[11px] text-slate-300 sm:inline">
            在線
          </span>
          {unreadCount > 0 && (
            <span className="font-mono-num absolute -top-2 -right-2 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-black leading-none text-white tabular-nums shadow-md ring-2 ring-[#0E1629]">
              {unreadCount}
            </span>
          )}
        </button>
      )}
    </div>
  );
};
