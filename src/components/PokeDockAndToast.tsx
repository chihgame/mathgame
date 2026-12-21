import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  Hand,
  MessageCircle,
  Send,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { PROTAGONIST_ROLES } from '../clientAssets';
import { resolveProtagonistWithOverrides, type AllAssetOverrides } from '../utils/customAssets';
import {
  DM_MAX_TEXT_LEN,
  DM_RETENTION_MS,
  type DirectMessage,
  type MultiplayerPoke,
  type MultiplayerPresence,
} from '../utils/firebaseMultiplayer';

export interface DmPartnerTarget {
  uid: string;
  accountKey?: string;
  displayName: string;
  protagonistId: string;
}

interface PokeDockAndToastProps {
  sessionUid: string;
  myAccountKey?: string;
  onlinePlayers: MultiplayerPresence[];
  incomingPokes: MultiplayerPoke[];
  directMessages: DirectMessage[];
  dmLoadError?: string | null;
  pokedCooldownMap: Record<string, number>;
  nowMs: number;
  isActivelyPlaying: boolean;
  assetOverrides: AllAssetOverrides;
  openDmRequest: { partner: DmPartnerTarget; nonce: number } | null;
  onPokePlayer: (target: MultiplayerPresence) => void;
  onAcceptPoke: (poke: MultiplayerPoke) => void;
  onDismissPoke: (poke: MultiplayerPoke) => void;
  onSendDm: (target: DmPartnerTarget, text: string) => Promise<void>;
  onMarkDmRead: (msgIds: string[]) => void;
}

const PEEK_DURATION_MS = 3200;

type DrawerTab = 'ONLINE' | 'DM';

interface ThreadSummary {
  partnerKey: string;
  partnerUid: string;
  partnerAccountKey?: string;
  partnerName: string;
  partnerProtagonistId: string;
  lastMessage: DirectMessage;
  unreadCount: number;
}

function formatMessageTime(tsMs: number): string {
  try {
    return new Date(tsMs).toLocaleTimeString('zh-TW', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}

export const PokeDockAndToast: React.FC<PokeDockAndToastProps> = ({
  sessionUid,
  myAccountKey = '',
  onlinePlayers,
  incomingPokes,
  directMessages,
  dmLoadError = null,
  pokedCooldownMap,
  nowMs,
  isActivelyPlaying,
  assetOverrides,
  openDmRequest,
  onPokePlayer,
  onAcceptPoke,
  onDismissPoke,
  onSendDm,
  onMarkDmRead,
}) => {
  // Collapsed by default so mobile viewports are never blocked
  const [dockExpanded, setDockExpanded] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('ONLINE');
  const [activePartner, setActivePartner] = useState<DmPartnerTarget | null>(null);
  const [draftText, setDraftText] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [playingNoticeOpen, setPlayingNoticeOpen] = useState<boolean>(false);
  const [activePeek, setActivePeek] = useState<{
    key: string;
    kind: 'POKE' | 'DM';
    poke?: MultiplayerPoke;
    dm?: DirectMessage;
  } | null>(null);
  const seenPeekKeysRef = useRef<Set<string>>(new Set());
  const lastHandledDmNonceRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const otherPlayers = onlinePlayers.filter(
    (p) =>
      p.uid !== sessionUid &&
      !(myAccountKey && p.accountKey && p.accountKey === myAccountKey),
  );
  const selfPresence = onlinePlayers.find(
    (p) =>
      p.uid === sessionUid ||
      (Boolean(myAccountKey) && Boolean(p.accountKey) && p.accountKey === myAccountKey),
  );

  const isIncomingMessage = (m: DirectMessage): boolean => {
    if (myAccountKey && m.toAccountKey) {
      return m.toAccountKey === myAccountKey;
    }
    return m.toUid === sessionUid;
  };

  const isMyMessage = (m: DirectMessage): boolean => {
    if (myAccountKey && m.fromAccountKey) {
      return m.fromAccountKey === myAccountKey;
    }
    return m.fromUid === sessionUid;
  };

  const matchesPartner = (m: DirectMessage, partner: DmPartnerTarget): boolean => {
    const incoming = isIncomingMessage(m);
    const otherAcct = incoming ? m.fromAccountKey : m.toAccountKey;
    const otherUid = incoming ? m.fromUid : m.toUid;
    if (partner.accountKey && otherAcct) {
      return otherAcct === partner.accountKey;
    }
    return otherUid === partner.uid;
  };

  // Strictly enforce 3-hour display window based on current ticking time
  const activeMessages = useMemo(
    () => directMessages.filter((m) => nowMs - m.createdAtMs <= DM_RETENTION_MS),
    [directMessages, nowMs],
  );

  const unreadDmMessages = useMemo(
    () =>
      activeMessages.filter(
        (m) =>
          (myAccountKey && m.toAccountKey
            ? m.toAccountKey === myAccountKey
            : m.toUid === sessionUid) && !m.isRead,
      ),
    [activeMessages, myAccountKey, sessionUid],
  );

  const threadSummaries = useMemo<ThreadSummary[]>(() => {
    const map = new Map<string, ThreadSummary>();
    for (const msg of activeMessages) {
      const isIncoming =
        myAccountKey && msg.toAccountKey
          ? msg.toAccountKey === myAccountKey
          : msg.toUid === sessionUid;
      const partnerAccountKey = isIncoming ? msg.fromAccountKey : msg.toAccountKey;
      const rawPartnerUid = isIncoming ? msg.fromUid : msg.toUid;
      const partnerKey = partnerAccountKey || rawPartnerUid;
      if (
        !partnerKey ||
        (partnerAccountKey && myAccountKey && partnerAccountKey === myAccountKey) ||
        (!partnerAccountKey && rawPartnerUid === sessionUid)
      ) {
        continue;
      }
      const liveOnline = onlinePlayers.find((p) =>
        partnerAccountKey && p.accountKey
          ? p.accountKey === partnerAccountKey
          : p.uid === rawPartnerUid,
      );
      const partnerUid = liveOnline?.uid || rawPartnerUid;
      const partnerName =
        liveOnline?.displayName || (isIncoming ? msg.fromName : msg.toName) || '玩家';
      const partnerProtagonistId =
        liveOnline?.protagonistId ||
        (isIncoming ? msg.fromProtagonistId : 'protag_1');
      const existing = map.get(partnerKey);
      const addUnread = isIncoming && !msg.isRead ? 1 : 0;
      if (!existing) {
        map.set(partnerKey, {
          partnerKey,
          partnerUid,
          partnerAccountKey: partnerAccountKey || liveOnline?.accountKey || undefined,
          partnerName,
          partnerProtagonistId,
          lastMessage: msg,
          unreadCount: addUnread,
        });
      } else {
        existing.unreadCount += addUnread;
        if (msg.createdAtMs >= existing.lastMessage.createdAtMs) {
          existing.lastMessage = msg;
          existing.partnerUid = partnerUid;
          existing.partnerAccountKey =
            partnerAccountKey || liveOnline?.accountKey || existing.partnerAccountKey;
          existing.partnerName = partnerName;
          existing.partnerProtagonistId = partnerProtagonistId;
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.lastMessage.createdAtMs - a.lastMessage.createdAtMs,
    );
  }, [activeMessages, onlinePlayers, myAccountKey, sessionUid]);

  const activeThreadMessages = useMemo(() => {
    if (!activePartner) return [];
    return activeMessages.filter((m) => {
      const isIncoming =
        myAccountKey && m.toAccountKey
          ? m.toAccountKey === myAccountKey
          : m.toUid === sessionUid;
      const isOutgoing =
        myAccountKey && m.fromAccountKey
          ? m.fromAccountKey === myAccountKey
          : m.fromUid === sessionUid;
      if (!isIncoming && !isOutgoing) return false;
      const otherAcct = isIncoming ? m.fromAccountKey : m.toAccountKey;
      const otherUid = isIncoming ? m.fromUid : m.toUid;
      if (activePartner.accountKey && otherAcct) {
        return otherAcct === activePartner.accountKey;
      }
      return otherUid === activePartner.uid;
    });
  }, [activeMessages, activePartner, myAccountKey, sessionUid]);

  const pokeUnreadCount = incomingPokes.length;
  const dmUnreadCount = unreadDmMessages.length;
  const totalUnreadCount = pokeUnreadCount + dmUnreadCount;

  const latestPoke = incomingPokes[0] ?? null;
  const latestPokeKey = latestPoke ? `POKE:${latestPoke.id}:${latestPoke.updatedAtMs}` : null;
  const latestUnreadDm =
    unreadDmMessages.length > 0 ? unreadDmMessages[unreadDmMessages.length - 1] : null;
  const latestDmKey = latestUnreadDm ? `DM:${latestUnreadDm.id}` : null;

  // Handle external request to open a DM thread (e.g. from MultiplayerLobbyView)
  useEffect(() => {
    if (!openDmRequest || openDmRequest.nonce === lastHandledDmNonceRef.current) return;
    lastHandledDmNonceRef.current = openDmRequest.nonce;
    if (isActivelyPlaying) return;
    setActivePeek(null);
    setActivePartner(openDmRequest.partner);
    setDrawerTab('DM');
    setDockExpanded(true);
    setSendError(null);
  }, [openDmRequest, isActivelyPlaying]);

  // Mark incoming messages in the currently open thread as read
  useEffect(() => {
    if (!dockExpanded || drawerTab !== 'DM' || !activePartner || isActivelyPlaying) return;
    const toMark = activeThreadMessages
      .filter(
        (m) =>
          (myAccountKey && m.toAccountKey
            ? m.toAccountKey === myAccountKey
            : m.toUid === sessionUid) && !m.isRead,
      )
      .map((m) => m.id);
    if (toMark.length > 0) {
      onMarkDmRead(toMark);
    }
  }, [
    dockExpanded,
    drawerTab,
    activePartner,
    isActivelyPlaying,
    activeThreadMessages,
    myAccountKey,
    sessionUid,
    onMarkDmRead,
  ]);

  // Scroll to bottom when active chat updates
  useEffect(() => {
    if (!dockExpanded || drawerTab !== 'DM' || !activePartner) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [dockExpanded, drawerTab, activePartner, activeThreadMessages.length]);

  // Briefly display incoming poke or DM (~3.2s), then collapse into the corner red badge
  useEffect(() => {
    const candidatePoke =
      latestPoke && latestPokeKey && !seenPeekKeysRef.current.has(latestPokeKey)
        ? { key: latestPokeKey, kind: 'POKE' as const, poke: latestPoke, ts: latestPoke.updatedAtMs }
        : null;
    const candidateDm =
      latestUnreadDm && latestDmKey && !seenPeekKeysRef.current.has(latestDmKey)
        ? { key: latestDmKey, kind: 'DM' as const, dm: latestUnreadDm, ts: latestUnreadDm.createdAtMs }
        : null;

    if (!candidatePoke && !candidateDm) {
      return;
    }

    const chosen =
      candidatePoke && candidateDm
        ? candidateDm.ts >= candidatePoke.ts
          ? candidateDm
          : candidatePoke
        : (candidateDm ?? candidatePoke)!;

    seenPeekKeysRef.current.add(chosen.key);

    // If user is already reading this exact DM thread, don't flash a toast
    if (
      chosen.kind === 'DM' &&
      dockExpanded &&
      drawerTab === 'DM' &&
      activePartner &&
      chosen.dm &&
      matchesPartner(chosen.dm, activePartner)
    ) {
      return;
    }
    if (dockExpanded || playingNoticeOpen) {
      return;
    }

    setActivePeek(
      chosen.kind === 'DM'
        ? { key: chosen.key, kind: 'DM', dm: chosen.dm }
        : { key: chosen.key, kind: 'POKE', poke: chosen.poke },
    );
    const timer = window.setTimeout(() => {
      setActivePeek((current) => (current?.key === chosen.key ? null : current));
    }, PEEK_DURATION_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    latestPoke,
    latestPokeKey,
    latestUnreadDm,
    latestDmKey,
    dockExpanded,
    drawerTab,
    activePartner,
    playingNoticeOpen,
  ]);

  // Reset playing popover when leaving active gameplay
  useEffect(() => {
    if (!isActivelyPlaying) {
      setPlayingNoticeOpen(false);
    } else {
      setDockExpanded(false);
    }
  }, [isActivelyPlaying]);

  const openChatWith = (partner: DmPartnerTarget) => {
    setActivePeek(null);
    setActivePartner(partner);
    setDrawerTab('DM');
    setDockExpanded(true);
    setSendError(null);
  };

  const handleSubmitDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePartner || sending) return;
    const trimmed = draftText.trim().slice(0, DM_MAX_TEXT_LEN);
    if (!trimmed) return;

    setSending(true);
    setSendError(null);
    try {
      await onSendDm(activePartner, trimmed);
      setDraftText('');
    } catch (err) {
      setSendError(
        err instanceof Error && err.message
          ? err.message
          : '傳送失敗，請稍後再試。',
      );
    } finally {
      setSending(false);
    }
  };

  const showQuickPeek = Boolean(activePeek);

  // =========================================================
  // ACTIVE GAMEPLAY MODE: Low-profile brief whisper -> tiny badge
  // =========================================================
  if (isActivelyPlaying) {
    if (totalUnreadCount === 0 && !showQuickPeek) return null;

    return (
      <div className="pointer-events-none fixed bottom-3 right-3 z-30 flex flex-col items-end gap-1.5">
        {playingNoticeOpen ? (
          <div
            role="dialog"
            aria-label="收到的對戰邀請與私訊"
            className="pointer-events-auto w-[min(16.5rem,calc(100vw-1.5rem))] rounded-xl border border-slate-700/60 bg-slate-950/90 p-2.5 text-xs text-slate-200 shadow-lg backdrop-blur-md"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-300">
                通知 ({totalUnreadCount})
              </span>
              <button
                type="button"
                onClick={() => setPlayingNoticeOpen(false)}
                aria-label="收起提示"
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="max-h-40 space-y-1.5 overflow-y-auto">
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
              {unreadDmMessages.slice(-4).map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-lg bg-slate-900/90 px-2 py-1.5 text-[11px]"
                >
                  <div className="truncate font-semibold text-sky-300">
                    {msg.fromName} 私訊
                  </div>
                  <div className="truncate text-slate-300">{msg.text}</div>
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[10px] text-slate-500">
              對戰結束後回到大廳即可回覆私訊（保留 3 小時）。
            </p>
          </div>
        ) : (
          showQuickPeek &&
          activePeek && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-auto flex max-w-[240px] items-center gap-2 rounded-lg border border-slate-700/40 bg-slate-950/60 px-2.5 py-1 text-[11px] text-slate-300/90 opacity-75 backdrop-blur-sm"
            >
              <span className="truncate">
                {activePeek.kind === 'DM' && activePeek.dm
                  ? `${activePeek.dm.fromName}：${activePeek.dm.text}`
                  : `${activePeek.poke?.fromName ?? '玩家'} 邀請連線對戰`}
              </span>
              <button
                type="button"
                onClick={() => setActivePeek(null)}
                aria-label="收起提示"
                className="shrink-0 rounded p-0.5 text-slate-400 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )
        )}

        {totalUnreadCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setActivePeek(null);
              setPlayingNoticeOpen((v) => !v);
            }}
            aria-label={`有 ${totalUnreadCount} 則新通知`}
            className="pointer-events-auto relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/50 bg-slate-950/60 text-slate-300 opacity-65 backdrop-blur-sm transition-opacity hover:opacity-100"
          >
            <Bell className="h-4 w-4" />
            <span className="font-mono-num absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600/95 px-1 text-[10px] font-black leading-none text-white tabular-nums shadow">
              {totalUnreadCount}
            </span>
          </button>
        )}
      </div>
    );
  }

  // =========================================================
  // LOBBY / POST-MATCH MODE: Compact corner button + quick peek
  // =========================================================
  return (
    <div className="pointer-events-none fixed bottom-3 right-3 z-40 flex flex-col items-end gap-2">
      {/* Compact Quick-Peek Notification (~3.2s, auto-collapses into red badge) */}
      {!dockExpanded && showQuickPeek && activePeek && (
        <div
          role="alert"
          className={`pointer-events-auto flex w-[min(17.5rem,calc(100vw-1.5rem))] items-center justify-between gap-2 rounded-xl border bg-[#162038]/95 px-3 py-2 shadow-xl backdrop-blur-md ${
            activePeek.kind === 'DM'
              ? 'border-sky-400/75'
              : 'border-amber-400/75'
          }`}
        >
          {activePeek.kind === 'DM' && activePeek.dm ? (
            <>
              <button
                type="button"
                onClick={() =>
                  openChatWith({
                    uid: activePeek.dm!.fromUid,
                    accountKey: activePeek.dm!.fromAccountKey,
                    displayName: activePeek.dm!.fromName,
                    protagonistId: activePeek.dm!.fromProtagonistId,
                  })
                }
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate text-xs font-black text-sky-300">
                  {activePeek.dm.fromName} 私訊你
                </div>
                <div className="truncate text-[11px] text-slate-200">
                  {activePeek.dm.text}
                </div>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    openChatWith({
                      uid: activePeek.dm!.fromUid,
                      accountKey: activePeek.dm!.fromAccountKey,
                      displayName: activePeek.dm!.fromName,
                      protagonistId: activePeek.dm!.fromProtagonistId,
                    })
                  }
                  className="whitespace-nowrap rounded-lg bg-sky-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 transition-colors hover:bg-sky-300"
                >
                  回覆
                </button>
                <button
                  type="button"
                  onClick={() => setActivePeek(null)}
                  aria-label="收起提示"
                  className="rounded p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          ) : activePeek.poke ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setActivePeek(null);
                  setDrawerTab('ONLINE');
                  setDockExpanded(true);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate text-xs font-black text-amber-300">
                  「{activePeek.poke.fromName}」戳了你一下！
                </div>
                <div className="truncate text-[11px] text-slate-300">
                  {activePeek.poke.roomCode
                    ? `邀請加入 #${activePeek.poke.roomCode}`
                    : '邀請連線對戰'}
                </div>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActivePeek(null);
                    setDockExpanded(false);
                    onAcceptPoke(activePeek.poke!);
                  }}
                  className="whitespace-nowrap rounded-lg bg-emerald-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 transition-colors hover:bg-emerald-300"
                >
                  加入
                </button>
                <button
                  type="button"
                  onClick={() => setActivePeek(null)}
                  aria-label="收起提示"
                  className="rounded p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Expanded Compact Drawer (Opened manually by tapping the corner button) */}
      {dockExpanded ? (
        <div className="pointer-events-auto flex max-h-[68vh] w-[min(20.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-700/85 bg-[#162038]/98 shadow-2xl backdrop-blur-md">
          {/* Header with Collapse Toggle */}
          <div className="flex shrink-0 items-center justify-between gap-2 bg-[#0E1629]/95 px-3 py-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setDrawerTab('ONLINE');
                  setActivePartner(null);
                }}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  drawerTab === 'ONLINE'
                    ? 'bg-[#1D2B4A] text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Users className="h-3.5 w-3.5 text-sky-400" />
                <span>在線 ({onlinePlayers.length})</span>
                {pokeUnreadCount > 0 && (
                  <span className="font-mono-num inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white tabular-nums">
                    {pokeUnreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('DM')}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  drawerTab === 'DM'
                    ? 'bg-[#1D2B4A] text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                <span>私訊</span>
                {dmUnreadCount > 0 && (
                  <span className="font-mono-num inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white tabular-nums">
                    {dmUnreadCount}
                  </span>
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDockExpanded(false)}
              aria-label="收合在線與私訊面板"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          {/* Drawer Body */}
          {drawerTab === 'ONLINE' ? (
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto border-t border-slate-800 p-2.5">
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
              {otherPlayers.length === 0 && (
                <p className="py-2 text-center text-[11px] text-slate-400">
                  {selfPresence
                    ? '目前只有你在線，可邀請朋友一同上線對戰或私訊。'
                    : '目前暫無其他在線玩家，可邀請朋友一同上線對戰或私訊。'}
                </p>
              )}
              {(otherPlayers.length > 0 || selfPresence) && (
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

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              openChatWith({
                                uid: player.uid,
                                accountKey: player.accountKey,
                                displayName: player.displayName,
                                protagonistId: player.protagonistId,
                              })
                            }
                            aria-label={`私訊「${player.displayName}」`}
                            title={`私訊「${player.displayName}」（對話保留 3 小時）`}
                            className="inline-flex items-center justify-center rounded-lg border border-sky-400/50 bg-sky-500/15 p-1.5 text-sky-300 transition-colors hover:bg-sky-500/25"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={onCooldown}
                            onClick={() => onPokePlayer(player)}
                            title={
                              player.status === 'IN_MATCH'
                                ? '對方正在遊玩中，將以不打擾的小提示通知對方'
                                : `戳一下「${player.displayName}」邀請連線對戰`
                            }
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-amber-400 px-2 py-1.5 text-[11px] font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
                          >
                            <Hand className="h-3 w-3" />
                            <span>{onCooldown ? '已戳' : '戳一下'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {selfPresence && (() => {
                    const baseRole =
                      PROTAGONIST_ROLES.find((r) => r.id === selfPresence.protagonistId) ??
                      PROTAGONIST_ROLES[0];
                    const role = resolveProtagonistWithOverrides(baseRole, assetOverrides);
                    const statusText =
                      selfPresence.status === 'IN_MATCH'
                        ? '遊玩中'
                        : selfPresence.status === 'MATCHING'
                          ? '等待對手'
                          : '大廳中';
                    return (
                      <div
                        key={`self_${selfPresence.uid}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E1629]/70 px-2.5 py-2 opacity-90"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <img
                            src={role.avatar}
                            alt={selfPresence.displayName}
                            referrerPolicy="no-referrer"
                            className={`h-8 w-6 shrink-0 rounded border border-slate-700 object-cover ${role.avatarClass}`}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-200">
                              {selfPresence.displayName}（你）
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-slate-400">
                              <span className="truncate">{role.name}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-300/80">{statusText}</span>
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                          自己
                        </span>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          ) : activePartner ? (
            /* Active 1-on-1 Chat Thread */
            <div className="flex max-h-[54vh] min-h-0 flex-1 flex-col border-t border-slate-800">
              <div className="flex shrink-0 items-center justify-between gap-2 bg-[#0E1629]/80 px-2.5 py-2 border-b border-slate-800">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePartner(null);
                      setSendError(null);
                    }}
                    aria-label="返回對話列表"
                    className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <img
                    src={
                      resolveProtagonistWithOverrides(
                        PROTAGONIST_ROLES.find((r) => r.id === activePartner.protagonistId) ??
                          PROTAGONIST_ROLES[0],
                        assetOverrides,
                      ).avatar
                    }
                    alt={activePartner.displayName}
                    referrerPolicy="no-referrer"
                    className="h-7 w-6 shrink-0 rounded border border-slate-700 object-cover"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-black text-white">
                      {activePartner.displayName}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      對話僅保留 3 小時
                    </div>
                  </div>
                </div>
                {(() => {
                  const onlineMatch = otherPlayers.find((p) =>
                    activePartner.accountKey && p.accountKey
                      ? p.accountKey === activePartner.accountKey
                      : p.uid === activePartner.uid,
                  );
                  if (!onlineMatch) return null;
                  const onCooldown = (pokedCooldownMap[onlineMatch.uid] ?? 0) > nowMs;
                  return (
                    <button
                      type="button"
                      disabled={onCooldown}
                      onClick={() => onPokePlayer(onlineMatch)}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-amber-400 px-2 py-1 text-[10px] font-black text-slate-950 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-300"
                    >
                      <Hand className="h-3 w-3" />
                      <span>{onCooldown ? '已戳' : '戳一下'}</span>
                    </button>
                  );
                })()}
              </div>

              {/* Message History */}
              <div className="flex-1 space-y-2 overflow-y-auto px-2.5 py-2.5">
                {dmLoadError && (
                  <div className="rounded-lg border border-rose-500/50 bg-rose-950/70 px-2.5 py-1.5 text-[11px] font-bold text-rose-200">
                    {dmLoadError}
                  </div>
                )}
                {activeThreadMessages.length === 0 ? (
                  <p className="py-8 text-center text-[11px] text-slate-400">
                    還沒有對話紀錄，打個招呼吧！
                    <br />
                    訊息將於 3 小時後自動清除。
                  </p>
                ) : (
                  activeThreadMessages.map((msg) => {
                    const isMine = isMyMessage(msg);
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] break-words rounded-2xl px-3 py-1.5 text-xs leading-relaxed ${
                            isMine
                              ? 'rounded-br-sm bg-sky-500 font-medium text-slate-950'
                              : 'rounded-bl-sm bg-[#0E1629] text-slate-100 border border-slate-700/80'
                          } ${msg.pending ? 'opacity-80' : ''}`}
                        >
                          {msg.text}
                        </div>
                        <span className="mt-0.5 px-1 font-mono-num text-[9px] text-slate-500 tabular-nums">
                          {msg.pending
                            ? '傳送中⋯⋯'
                            : formatMessageTime(msg.createdAtMs)}
                          {isMine && !msg.pending && msg.isRead ? ' · 已讀' : ''}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Send Error */}
              {sendError && (
                <div className="px-2.5 pb-1 text-[10px] font-bold text-rose-300">
                  {sendError}
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={handleSubmitDm}
                className="flex shrink-0 items-center gap-1.5 border-t border-slate-800 bg-[#0E1629]/90 p-2"
              >
                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value.slice(0, DM_MAX_TEXT_LEN))}
                  maxLength={DM_MAX_TEXT_LEN}
                  placeholder="輸入私訊（最多 200 字）"
                  className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#0B1221] px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draftText.trim()}
                  aria-label="傳送私訊"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-400 text-slate-950 transition-colors hover:bg-sky-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          ) : (
            /* DM Thread List */
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto border-t border-slate-800 p-2.5">
              <div className="px-0.5 text-[10px] text-slate-400">
                對話紀錄僅保留 3 小時，逾期自動清除。
              </div>

              {dmLoadError && (
                <div className="rounded-lg border border-rose-500/50 bg-rose-950/70 px-2.5 py-1.5 text-[11px] font-bold text-rose-200">
                  {dmLoadError}
                </div>
              )}

              {threadSummaries.length === 0 ? (
                <div className="space-y-2 py-4 text-center">
                  <p className="text-[11px] text-slate-400">
                    近 3 小時內沒有私訊對話。
                  </p>
                  {otherPlayers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDrawerTab('ONLINE')}
                      className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-sky-500/25"
                    >
                      前往在線玩家列表發起私訊
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {threadSummaries.map((thread) => {
                    const baseRole =
                      PROTAGONIST_ROLES.find((r) => r.id === thread.partnerProtagonistId) ??
                      PROTAGONIST_ROLES[0];
                    const role = resolveProtagonistWithOverrides(baseRole, assetOverrides);
                    const isMine = isMyMessage(thread.lastMessage);

                    return (
                      <button
                        key={thread.partnerKey}
                        type="button"
                        onClick={() =>
                          openChatWith({
                            uid: thread.partnerUid,
                            accountKey: thread.partnerAccountKey,
                            displayName: thread.partnerName,
                            protagonistId: thread.partnerProtagonistId,
                          })
                        }
                        className="flex w-full items-center gap-2.5 rounded-xl border border-slate-700/70 bg-[#0E1629] px-2.5 py-2 text-left transition-colors hover:border-sky-400/60"
                      >
                        <img
                          src={role.avatar}
                          alt={thread.partnerName}
                          referrerPolicy="no-referrer"
                          className={`h-9 w-7 shrink-0 rounded border border-slate-700 object-cover ${role.avatarClass}`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-bold text-white">
                              {thread.partnerName}
                            </span>
                            <span className="shrink-0 font-mono-num text-[10px] text-slate-500 tabular-nums">
                              {formatMessageTime(thread.lastMessage.createdAtMs)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <span className="truncate text-[11px] text-slate-400">
                              {isMine ? '你：' : ''}
                              {thread.lastMessage.text}
                            </span>
                            {thread.unreadCount > 0 && (
                              <span className="font-mono-num inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white tabular-nums">
                                {thread.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Collapsed Compact Corner Launcher Button (44px+ touch target, tiny footprint) */
        <button
          type="button"
          onClick={() => {
            setActivePeek(null);
            if (dmUnreadCount > 0 && pokeUnreadCount === 0) {
              setDrawerTab('DM');
            }
            setDockExpanded(true);
          }}
          aria-label={
            totalUnreadCount > 0
              ? `展開在線玩家與私訊（有 ${totalUnreadCount} 則未讀通知）`
              : `展開在線玩家與私訊（目前 ${onlinePlayers.length} 人在線）`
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
          {totalUnreadCount > 0 && (
            <span className="font-mono-num absolute -top-2 -right-2 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-black leading-none text-white tabular-nums shadow-md ring-2 ring-[#0E1629]">
              {totalUnreadCount}
            </span>
          )}
        </button>
      )}
    </div>
  );
};
