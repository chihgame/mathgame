import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Hand, Swords, Users, X } from 'lucide-react';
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
  const [dockExpanded, setDockExpanded] = useState<boolean>(true);

  const otherPlayers = onlinePlayers.filter((p) => p.uid !== sessionUid);
  const latestPoke = incomingPokes[0] ?? null;

  // During active gameplay (solo match or multiplayer duel), keep incoming poke notice very subtle and low-profile
  if (isActivelyPlaying) {
    if (!latestPoke) return null;
    return (
      <div
        className="fixed bottom-3 right-3 z-30 flex items-center gap-2 rounded-lg border border-slate-700/40 bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-400/90 opacity-60 backdrop-blur-sm transition-opacity hover:opacity-95"
        role="status"
        aria-live="polite"
      >
        <span className="truncate max-w-[210px]">
          {latestPoke.fromName} 邀請連線對戰
          {incomingPokes.length > 1 ? `（+${incomingPokes.length - 1}）` : ''}
        </span>
        <button
          type="button"
          onClick={() => onDismissPoke(latestPoke)}
          aria-label="關閉連線對戰提示"
          className="rounded p-0.5 text-slate-500 transition-colors hover:text-slate-200"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2.5">
      {/* Lobby Incoming Poke Invitations */}
      {incomingPokes.slice(0, 2).map((poke) => {
        const senderBase =
          PROTAGONIST_ROLES.find((r) => r.id === poke.fromProtagonistId) ??
          PROTAGONIST_ROLES[0];
        const senderRole = resolveProtagonistWithOverrides(senderBase, assetOverrides);

        return (
          <div
            key={poke.id}
            role="alert"
            className="w-80 max-w-full rounded-2xl border-2 border-amber-400/80 bg-[#162038]/95 p-3.5 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-start gap-3">
              <img
                src={senderRole.avatar}
                alt={poke.fromName}
                referrerPolicy="no-referrer"
                className={`h-12 w-10 shrink-0 rounded-lg border border-amber-400/50 object-cover ${senderRole.avatarClass}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-black text-amber-300">
                    「{poke.fromName}」戳了你一下！
                  </span>
                  <button
                    type="button"
                    onClick={() => onDismissPoke(poke)}
                    aria-label="關閉邀請"
                    className="shrink-0 rounded p-0.5 text-slate-400 transition-colors hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-200">
                  {poke.roomCode
                    ? `邀請你加入房間 #${poke.roomCode} 連線對戰！`
                    : '邀請你進行 1v1 數學連線對戰！'}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAcceptPoke(poke)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-400 px-3 py-1.5 text-xs font-black text-slate-950 transition-colors hover:bg-emerald-300"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    <span>{poke.roomCode ? '立即加入對戰' : '前往連線對戰'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissPoke(poke)}
                    className="whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-bold text-slate-300 transition-colors hover:bg-slate-700"
                  >
                    先不用
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Bottom-Right Lobby Online Players Poke Dock */}
      <div className="w-72 overflow-hidden rounded-2xl border border-slate-700/80 bg-[#162038]/95 shadow-2xl backdrop-blur-md sm:w-80">
        <button
          type="button"
          onClick={() => setDockExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-2 bg-[#0E1629]/90 px-3.5 py-2.5 text-left transition-colors hover:bg-[#121D36]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-sky-400" />
            <span className="truncate text-xs font-black text-white">
              在線玩家 · 戳戳邀戰
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono-num text-[11px] font-bold text-emerald-300 tabular-nums">
              {onlinePlayers.length} 人在線
            </span>
            {dockExpanded ? (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            )}
          </div>
        </button>

        {dockExpanded && (
          <div className="border-t border-slate-800 p-2.5">
            {otherPlayers.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-slate-400">
                目前暫無其他在線玩家，可邀請朋友一同上線對戰。
              </p>
            ) : (
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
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
                          className={`h-9 w-7 shrink-0 rounded-md border border-slate-700 object-cover ${role.avatarClass}`}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-white">
                            {player.displayName}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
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
        )}
      </div>
    </div>
  );
};
