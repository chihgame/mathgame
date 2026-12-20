import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Hand,
  Lock,
  MessageCircle,
  Play,
  Plus,
  Sparkles,
  Swords,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { PROTAGONIST_ROLES } from '../clientAssets';
import {
  GAME_CONFIG,
  getProtagonistAbility,
  type ProtagonistPunishStatus,
} from '../shared/gameData';
import {
  resolveProtagonistWithOverrides,
  type AllAssetOverrides,
} from '../utils/customAssets';
import {
  cleanUpAllTestRooms,
  createMatchRoom,
  deleteStaleWaitingRoom,
  joinMatchRoom,
  leaveWaitingRoom,
  MULTIPLAYER_PRESETS,
  quickMatchOrCreateRoom,
  subscribeOnlinePresence,
  subscribeWaitingRooms,
  upsertPresence,
  WAITING_ROOM_MAX_AGE_MS,
  WAITING_ROOM_PRESENCE_GRACE_MS,
  WAITING_ROOM_PRESENCE_STALE_MS,
  type MultiplayerPresence,
  type MultiplayerPreset,
  type MultiplayerRoom,
} from '../utils/firebaseMultiplayer';

interface MultiplayerLobbyViewProps {
  sessionUid: string;
  accountKey?: string;
  playerName: string;
  playerSocialHandle?: string;
  selectedProtagonistId: string;
  onSelectProtagonist: (protagonistId: string) => void;
  protagonistPunishMap: Record<string, ProtagonistPunishStatus>;
  allProtagonistsDefeated: boolean;
  onGoToAllDefeated: () => void;
  assetOverrides: AllAssetOverrides;
  activeWaitingRoom: MultiplayerRoom | null;
  sharedOnlinePlayers?: MultiplayerPresence[];
  sharedPresenceLoaded?: boolean;
  pokedCooldownMap?: Record<string, number>;
  pokeNowMs?: number;
  onPokePlayer?: (target: MultiplayerPresence) => void;
  onMessagePlayer?: (target: MultiplayerPresence) => void;
  onRoomJoined: (room: MultiplayerRoom) => void;
  onRoomCancelled: () => void;
  onBackToSolo: () => void;
}

export const MultiplayerLobbyView: React.FC<MultiplayerLobbyViewProps> = ({
  sessionUid,
  accountKey = '',
  playerName,
  playerSocialHandle = '',
  selectedProtagonistId,
  onSelectProtagonist,
  protagonistPunishMap,
  allProtagonistsDefeated,
  onGoToAllDefeated,
  assetOverrides,
  activeWaitingRoom,
  sharedOnlinePlayers,
  sharedPresenceLoaded,
  pokedCooldownMap = {},
  pokeNowMs,
  onPokePlayer,
  onMessagePlayer,
  onRoomJoined,
  onRoomCancelled,
  onBackToSolo,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<MultiplayerPreset>(MULTIPLAYER_PRESETS[0]);
  const [isPublicRoom, setIsPublicRoom] = useState<boolean>(true);
  const [joinCode, setJoinCode] = useState<string>('');
  const [localOnlinePlayers, setLocalOnlinePlayers] = useState<MultiplayerPresence[]>([]);
  const [localPresenceLoaded, setLocalPresenceLoaded] = useState<boolean>(false);
  const [waitingRooms, setWaitingRooms] = useState<MultiplayerRoom[]>([]);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const onlinePlayers = sharedOnlinePlayers ?? localOnlinePlayers;
  const presenceLoaded = sharedPresenceLoaded ?? localPresenceLoaded;

  useEffect(() => {
    if (sharedOnlinePlayers !== undefined) return;
    const status = activeWaitingRoom ? 'MATCHING' : 'LOBBY';
    void upsertPresence(sessionUid, playerName, selectedProtagonistId, status, accountKey).catch(() => {});
    const timer = window.setInterval(() => {
      void upsertPresence(sessionUid, playerName, selectedProtagonistId, status, accountKey).catch(() => {});
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [sharedOnlinePlayers, sessionUid, accountKey, playerName, selectedProtagonistId, activeWaitingRoom]);

  useEffect(() => {
    void cleanUpAllTestRooms();
    const unsubPresence =
      sharedOnlinePlayers === undefined
        ? subscribeOnlinePresence((players) => {
            setLocalOnlinePlayers(players);
            setLocalPresenceLoaded(true);
          })
        : () => {};
    const unsubRooms = subscribeWaitingRooms(setWaitingRooms);
    const tickId = window.setInterval(() => {
      setNowTick(Date.now());
    }, 10_000);
    return () => {
      unsubPresence();
      unsubRooms();
      window.clearInterval(tickId);
    };
  }, [sharedOnlinePlayers]);

  const visibleWaitingRooms = waitingRooms.filter((room) => {
    const createdAtMs = room.createdAtMs ?? nowTick;
    const ageMs = Math.max(0, nowTick - createdAtMs);
    if (ageMs > WAITING_ROOM_MAX_AGE_MS) return false;
    if (presenceLoaded && ageMs >= WAITING_ROOM_PRESENCE_GRACE_MS) {
      const hostPresence = onlinePlayers.find((p) => p.uid === room.hostUid);
      const hostStillMatching =
        Boolean(hostPresence) &&
        hostPresence!.status === 'MATCHING' &&
        nowTick - hostPresence!.updatedAtMs <= WAITING_ROOM_PRESENCE_STALE_MS;
      if (!hostStillMatching) return false;
    }
    return true;
  });

  useEffect(() => {
    if (!presenceLoaded || waitingRooms.length === 0) return;
    for (const room of waitingRooms) {
      const createdAtMs = room.createdAtMs ?? nowTick;
      const ageMs = Math.max(0, nowTick - createdAtMs);
      const isExpired = ageMs > WAITING_ROOM_MAX_AGE_MS;
      let isHostGone = false;
      if (ageMs >= WAITING_ROOM_PRESENCE_GRACE_MS) {
        const hostPresence = onlinePlayers.find((p) => p.uid === room.hostUid);
        const hostStillMatching =
          Boolean(hostPresence) &&
          hostPresence!.status === 'MATCHING' &&
          nowTick - hostPresence!.updatedAtMs <= WAITING_ROOM_PRESENCE_STALE_MS;
        isHostGone = !hostStillMatching;
      }
      const isMyActiveWaiting =
        activeWaitingRoom?.phase === 'WAITING' && activeWaitingRoom.code === room.code;
      if ((isExpired || isHostGone) && !isMyActiveWaiting) {
        void deleteStaleWaitingRoom(room.code);
      }
    }
  }, [presenceLoaded, waitingRooms, onlinePlayers, nowTick, activeWaitingRoom]);

  const handleQuickMatch = async () => {
    setErrorMsg(null);
    setBusyAction('QUICK');
    try {
      const { room } = await quickMatchOrCreateRoom({
        uid: sessionUid,
        accountKey,
        displayName: playerName,
        socialHandle: playerSocialHandle,
        protagonistId: selectedProtagonistId,
        preset: selectedPreset,
      });
      onRoomJoined(room);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '快速配對失敗，請稍後再試');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateRoom = async () => {
    setErrorMsg(null);
    setBusyAction('CREATE');
    try {
      const room = await createMatchRoom({
        hostUid: sessionUid,
        hostAccountKey: accountKey,
        hostName: playerName,
        hostSocialHandle: playerSocialHandle,
        hostProtagonistId: selectedProtagonistId,
        isPublic: isPublicRoom,
        preset: selectedPreset,
      });
      onRoomJoined(room);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '建立對戰房失敗，請稍後再試');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinCode = async (targetCode?: string) => {
    const code = (targetCode ?? joinCode).trim().toUpperCase();
    if (code.length < 4) {
      setErrorMsg('請輸入完整的房間代碼。');
      return;
    }
    setErrorMsg(null);
    setBusyAction(`JOIN_${code}`);
    try {
      const room = await joinMatchRoom({
        roomCode: code,
        guestUid: sessionUid,
        guestAccountKey: accountKey,
        guestName: playerName,
        guestSocialHandle: playerSocialHandle,
        guestProtagonistId: selectedProtagonistId,
      });
      onRoomJoined(room);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '加入房間失敗，請確認房號');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelWaitingRoom = async () => {
    if (!activeWaitingRoom) return;
    setBusyAction('CANCEL');
    try {
      await leaveWaitingRoom(activeWaitingRoom.code, sessionUid);
    } finally {
      setBusyAction(null);
      onRoomCancelled();
    }
  };

  const handleCloseListedRoom = async (roomCode: string) => {
    setBusyAction(`CLOSE_${roomCode}`);
    try {
      await leaveWaitingRoom(roomCode, sessionUid);
      if (activeWaitingRoom?.code === roomCode) {
        onRoomCancelled();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyRoomCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const selectedAbility = getProtagonistAbility(selectedProtagonistId);
  const selectedStatus: ProtagonistPunishStatus =
    protagonistPunishMap[selectedProtagonistId] ?? 'NORMAL';
  const isSelectedDefeated = selectedStatus !== 'NORMAL';
  const selectedBaseRole =
    PROTAGONIST_ROLES.find((r) => r.id === selectedProtagonistId) ?? PROTAGONIST_ROLES[0];
  const cannotPlayMatch = allProtagonistsDefeated || isSelectedDefeated;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pt-6">
      {/* Header Banner */}
      <section className="rounded-2xl border border-slate-700/80 bg-[#162038] p-6 shadow-xl">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded bg-sky-500/15 px-2.5 py-0.5 font-bold text-sky-300 border border-sky-400/30">
                <Swords className="h-3.5 w-3.5" />
                <span>1v1 真人即時連線對戰</span>
              </span>
              <span className="text-slate-400">
                固定 {GAME_CONFIG.QUESTIONS_PER_MATCH} 題 · 每人 {GAME_CONFIG.INITIAL_HEARTS} 顆愛心
              </span>
            </div>
            <h2 className="text-2xl font-black text-white">雙人國小數學即時對決大廳</h2>
            <p className="mt-1 text-sm text-slate-300">
              愛心先用完的一方落敗並依規則進入打屁股／終極打屁股懲罰；若 10 題作答完雙方答對題數相同（如十題全對）則判定平手免罰！
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToSolo}
            className="self-start rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-bold text-slate-200 transition-colors hover:bg-slate-700 md:self-auto"
          >
            返回單人關卡大廳
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800 pt-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] px-3.5 py-2.5">
            <div className="text-xs font-bold text-amber-300">獨立倒數與技能連動</div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              「疾風裕度 +2 秒」與「冷靜凍結 +3 秒」皆只增加發動者本人的作答時間（最多 +3 秒），不影響對手倒數節奏。
            </p>
          </div>
          <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] px-3.5 py-2.5">
            <div className="text-xs font-bold text-rose-300">愛心先歸零進入懲罰</div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              第 6 題前（含第 6 題）或誤觸紅框警示題敗北進入終極打屁股；第 7 題後敗北進入打屁股並檢視錯題詳解。
            </p>
          </div>
          <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] px-3.5 py-2.5">
            <div className="text-xs font-bold text-emerald-300">十題全對雙方平手</div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              若 10 題結束雙方皆保住愛心且答對題數相同（如雙雙十題全對），立刻判定平手且無人受罰！
            </p>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/60 bg-rose-950/60 px-4 py-3 text-sm font-bold text-rose-200">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="rounded-lg border border-rose-400/50 bg-rose-900/60 px-2.5 py-1 text-xs text-rose-100 hover:bg-rose-800"
          >
            關閉
          </button>
        </div>
      )}

      {activeWaitingRoom && activeWaitingRoom.phase === 'WAITING' ? (
        <section className="rounded-2xl border-2 border-amber-400/70 bg-[#162038] p-6 shadow-2xl">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-amber-300">
                {activeWaitingRoom.isPublic ? (
                  <>
                    <Globe className="h-4 w-4" />
                    <span>公開房間已就緒，正在等待挑戰者加入⋯⋯</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    <span>私人房間已建立，請將房間代碼分享給對手</span>
                  </>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span className="rounded-xl border border-amber-400/50 bg-[#0B1221] px-4 py-1.5 font-mono-num text-3xl font-black tracking-widest text-amber-300">
                  {activeWaitingRoom.code}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyRoomCode(activeWaitingRoom.code)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:border-amber-400"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>已複製房號</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>複製代碼</span>
                    </>
                  )}
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-300">
                {Math.round(activeWaitingRoom.baseQuestionTimeMs / 1000)} 秒一題 · 房主{' '}
                {activeWaitingRoom.host.name}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancelWaitingRoom}
              disabled={busyAction === 'CANCEL'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/60 bg-rose-950/60 px-4 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-900/70 disabled:opacity-50"
            >
              <X className="h-4 w-4" />
              <span>取消並解散房間</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Defeat Lock Banners synced with Home */}
          {allProtagonistsDefeated ? (
            <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border-2 border-rose-500 bg-rose-950/55 px-5 py-4 shadow-xl sm:flex-row">
              <div className="text-xs leading-relaxed text-rose-100">
                <span className="block text-sm font-black text-white">
                  全 {PROTAGONIST_ROLES.length} 位主角皆已落敗受罰！
                </span>
                所有主角都被打屁股了，目前無法進行連線對戰。請先進入遊戲結束畫面重新開始新輪次。
              </div>
              <button
                type="button"
                onClick={onGoToAllDefeated}
                className="shrink-0 rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-black text-white hover:bg-rose-400"
              >
                前往結算並重新開始
              </button>
            </div>
          ) : isSelectedDefeated ? (
            <div className="rounded-2xl border border-rose-500/70 bg-rose-950/45 px-5 py-3.5 text-xs font-bold text-rose-100">
              「{selectedBaseRole.name}」已在對戰或關卡中落敗被打屁股，無法再選擇出戰！請點選下方其他尚未受罰的主角。
            </div>
          ) : null}

          {/* Step 1: Protagonist Selection */}
          <section className="rounded-2xl border border-slate-700/80 bg-[#162038] p-5 shadow-xl">
            <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="flex items-center gap-1.5 text-base font-black text-white">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  <span>1. 選擇連線出戰主角（已與首頁受罰狀態同步）</span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  目前技能：<span className="font-bold text-sky-300">{selectedAbility.name}</span>（
                  {selectedAbility.shortLabel}）
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-400">出戰暱稱：{playerName}</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {PROTAGONIST_ROLES.map((baseRole) => {
                const role = resolveProtagonistWithOverrides(baseRole, assetOverrides);
                const ability = getProtagonistAbility(role.id);
                const isSelected = role.id === selectedProtagonistId;
                const roleStatus: ProtagonistPunishStatus =
                  protagonistPunishMap[role.id] ?? 'NORMAL';
                const isRoleDefeated = roleStatus !== 'NORMAL';
                const portraitSrc =
                  roleStatus === 'ULTIMATE_PUNISHED'
                    ? role.specialPunish.image
                    : roleStatus === 'PUNISHED'
                      ? role.rearPunish.image
                      : role.avatar;
                const portraitClass =
                  roleStatus === 'ULTIMATE_PUNISHED'
                    ? role.specialPunishClass
                    : roleStatus === 'PUNISHED'
                      ? role.punishClass
                      : role.avatarClass;
                return (
                  <button
                    key={role.id}
                    type="button"
                    disabled={isRoleDefeated}
                    onClick={() => onSelectProtagonist(role.id)}
                    className={`flex flex-col gap-1.5 rounded-xl border p-2 text-left transition-all ${
                      isRoleDefeated
                        ? 'cursor-not-allowed border-rose-500/60 bg-rose-950/30 opacity-75'
                        : isSelected
                          ? 'border-amber-400 bg-amber-400/15 ring-2 ring-amber-400/30'
                          : 'border-slate-700/80 bg-[#0E1629] hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="relative h-12 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-700">
                        <img
                          src={portraitSrc}
                          alt={role.name}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-cover ${portraitClass} ${
                            isRoleDefeated ? 'brightness-75' : ''
                          }`}
                        />
                        {isRoleDefeated && (
                          <span className="absolute inset-x-0 bottom-0 bg-rose-950/90 text-center text-[8px] font-black text-rose-200">
                            {roleStatus === 'ULTIMATE_PUNISHED' ? '終極受罰' : '被打屁股'}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black text-white">{role.name}</div>
                        <div
                          className={`truncate text-[10px] font-bold ${
                            isRoleDefeated ? 'text-rose-300' : 'text-sky-300'
                          }`}
                        >
                          {isRoleDefeated ? '已敗北不可選' : ability.name}
                        </div>
                      </div>
                    </div>
                    <div className="line-clamp-2 text-[10px] leading-tight text-slate-300">
                      {ability.shortLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 2: Preset & Actions */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="space-y-4 rounded-2xl border border-slate-700/80 bg-[#162038] p-5 shadow-xl lg:col-span-7">
              <h3 className="flex items-center gap-1.5 text-base font-black text-white">
                <Timer className="h-4 w-4 text-emerald-400" />
                <span>2. 選擇幾秒一題並開房／快速配對</span>
              </h3>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {MULTIPLAYER_PRESETS.map((preset) => {
                  const isActive = preset.id === selectedPreset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedPreset(preset)}
                      className={`rounded-xl border px-3 py-3 text-center transition-all ${
                        isActive
                          ? 'border-emerald-400 bg-emerald-500/15 ring-2 ring-emerald-400/25'
                          : 'border-slate-700/80 bg-[#0E1629] hover:border-slate-500'
                      }`}
                    >
                      <div className="text-sm font-black text-white">{preset.label}</div>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-slate-800 pt-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-200">
                  <input
                    type="checkbox"
                    checked={isPublicRoom}
                    onChange={(e) => setIsPublicRoom(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-amber-400 focus:ring-amber-400"
                  />
                  <span>公開房間（顯示在大廳公開待戰列表供其他人接受挑戰）</span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleQuickMatch}
                  disabled={busyAction !== null || cannotPlayMatch}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Play className="h-4 w-4" />
                  <span>{busyAction === 'QUICK' ? '正在配對中⋯⋯' : '一鍵快速配對'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCreateRoom}
                  disabled={busyAction !== null || cannotPlayMatch}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {busyAction === 'CREATE'
                      ? '建立房間中⋯⋯'
                      : isPublicRoom
                        ? '建立公開對戰房'
                        : '建立私人房（取得房號）'}
                  </span>
                </button>
              </div>
            </section>

            {/* Join by Code */}
            <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-700/80 bg-[#162038] p-5 shadow-xl lg:col-span-5">
              <div>
                <h3 className="text-base font-black text-white">輸入房號加入好友對戰</h3>
                <p className="mt-1 text-xs text-slate-300">
                  向朋友索取 6 碼房間代碼（不分大小寫），輸入後立即展開 10 題限時對決。
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 8))}
                    placeholder="輸入 6 碼房號"
                    className="flex-1 rounded-xl border border-slate-700 bg-[#0B1221] px-3.5 py-2.5 font-mono text-sm font-bold tracking-widest text-white uppercase placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleJoinCode()}
                    disabled={busyAction !== null || joinCode.trim().length < 4 || cannotPlayMatch}
                    className="rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-black text-slate-950 transition-colors hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    加入房間
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-700/70 bg-[#0E1629] px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <Users className="h-4 w-4 text-emerald-400" />
                  <span>目前大廳活躍挑戰者</span>
                </div>
                <span className="font-mono-num text-sm font-black text-emerald-300 tabular-nums">
                  {onlinePlayers.length} 人
                </span>
              </div>
            </section>
          </div>

          {/* Open Waiting Rooms & Online Players */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-700/80 bg-[#162038] p-5 shadow-xl lg:col-span-8">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-black text-white">公開待戰房間列表</h3>
                <span className="font-mono-num text-xs text-slate-400 tabular-nums">
                  共 {visibleWaitingRooms.length} 間等待中
                </span>
              </div>

              {visibleWaitingRooms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700 bg-[#0E1629] p-6 text-center text-xs text-slate-400">
                  目前沒有公開等待中的房間，點擊上方「建立公開對戰房」或「一鍵快速配對」搶先開局！
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {visibleWaitingRooms.map((room) => {
                    const hostRole = resolveProtagonistWithOverrides(
                      PROTAGONIST_ROLES.find((r) => r.id === room.host.protagonistId) ??
                        PROTAGONIST_ROLES[0],
                      assetOverrides,
                    );
                    const isSelfHost = room.hostUid === sessionUid;
                    return (
                      <div
                        key={room.code}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-700/70 bg-[#0E1629] p-3.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <img
                            src={hostRole.avatar}
                            alt={room.host.name}
                            referrerPolicy="no-referrer"
                            className={`h-12 w-11 shrink-0 rounded-lg border border-slate-700 object-cover ${hostRole.avatarClass}`}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-black text-amber-300">
                                #{room.code}
                              </span>
                              <span className="truncate text-xs font-bold text-white">
                                {room.host.name}
                              </span>
                            </div>
                            <div className="mt-0.5 font-mono-num text-[11px] text-slate-400 tabular-nums">
                              {Math.round(room.baseQuestionTimeMs / 1000)} 秒一題
                            </div>
                          </div>
                        </div>

                        {isSelfHost ? (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleCloseListedRoom(room.code)}
                            title="關閉並移除此待戰房間"
                            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-rose-500/60 bg-rose-950/70 px-3 py-2 text-xs font-black text-rose-200 transition-colors hover:bg-rose-800/80 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>{busyAction === `CLOSE_${room.code}` ? '關閉中' : '關閉'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyAction !== null || cannotPlayMatch}
                            onClick={() => handleJoinCode(room.code)}
                            className="shrink-0 rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            接受挑戰
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-700/80 bg-[#162038] p-5 shadow-xl lg:col-span-4">
              <h3 className="mb-3 text-sm font-black text-white">近期在線挑戰者</h3>
              {onlinePlayers.length === 0 ? (
                <p className="text-xs text-slate-400">暫無其他在線玩家。</p>
              ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {onlinePlayers.map((p) => {
                    const role = PROTAGONIST_ROLES.find((r) => r.id === p.protagonistId);
                    const statusLabel =
                      p.status === 'IN_MATCH'
                        ? '遊玩中'
                        : p.status === 'MATCHING'
                          ? '配對中'
                          : '大廳中';
                    const isSelf =
                      p.uid === sessionUid ||
                      (Boolean(accountKey) && Boolean(p.accountKey) && p.accountKey === accountKey);
                    const onCooldown = (pokedCooldownMap[p.uid] ?? 0) > (pokeNowMs ?? nowTick);
                    return (
                      <div
                        key={p.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-[#0E1629] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="block truncate font-bold text-white">
                            {p.displayName}
                            {isSelf ? '（你）' : ''}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {role?.name ?? '主角'} · {statusLabel}
                          </span>
                        </div>
                        {!isSelf && (onPokePlayer || onMessagePlayer) ? (
                          <div className="flex shrink-0 items-center gap-1">
                            {onMessagePlayer && (
                              <button
                                type="button"
                                onClick={() => onMessagePlayer(p)}
                                aria-label={`私訊「${p.displayName}」`}
                                title={`私訊「${p.displayName}」（對話保留 3 小時）`}
                                className="inline-flex items-center justify-center rounded-lg border border-sky-400/50 bg-sky-500/15 p-1 text-sky-300 transition-colors hover:bg-sky-500/25"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {onPokePlayer && (
                              <button
                                type="button"
                                disabled={onCooldown}
                                onClick={() => onPokePlayer(p)}
                                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
                              >
                                <Hand className="h-3 w-3" />
                                <span>{onCooldown ? '已戳' : '戳一下'}</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="shrink-0 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                            {statusLabel}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
};
