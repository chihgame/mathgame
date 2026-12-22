import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  GraduationCap,
  Heart,
  History,
  Lock,
  LogOut,
  RotateCcw,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BOSS_PROFILES,
  GALLERY_BOSS_PROFILES,
  GAME_CONFIG,
  buildTriviaQuestionFromSync,
  createShuffledQuestionDeck,
  createTimeSeededRng,
  formatQuestionExplanation,
  getBossLobbyTaunt,
  getProtagonistAbility,
  getProtagonistLobbyMonologue,
  getProtagonistQuestionDurationMs,
  getRolePunishPresets,
  getShortBossBattleComment,
  pickFairMatchQuestions,
  resolveMirrorBossForMatch,
  type BossProfile,
  type BossRecordStats,
  type ProtagonistPunishStatus,
  type SettlementDetail,
  type TriviaQuestion,
} from './shared/gameData';
import {
  DEFAULT_PROTAGONIST,
  PROTAGONIST_ROLES,
  STAGE_BG_IMAGE,
  getProtagonistById,
} from './clientAssets';
import {
  getCustomCharacterTextsOnly,
  loadAllAssetOverrides,
  persistAllAssetOverrides,
  resolveBossAssetsWithOverrides,
  resolveCharacterTexts,
  resolveProtagonistWithOverrides,
  type AllAssetOverrides,
  type CharacterTextConfig,
  type GallerySlotKind,
  type SlotOverride,
} from './utils/customAssets';
import {
  QuizBattleArena,
  type ArenaOpponent,
  type ArenaProtagonist,
  type ArenaTeacher,
} from './components/QuizBattleArena';
import { PunishmentStage, type MissedQuestionReview } from './components/PunishmentStage';
import { MatchSummaryView } from './components/MatchSummaryView';
import { AllStagesClearedCelebration } from './components/AllStagesClearedCelebration';
import {
  AllDefeatedGameOverView,
  type DefeatingTeacherOption,
} from './components/AllDefeatedGameOverView';
import { RulesAndHostingGuide } from './components/RulesAndHostingGuide';
import { PunishmentGallery } from './components/PunishmentGallery';
import { PunishmentSummaryTable } from './components/PunishmentSummaryTable';
import { MultiplayerLobbyView } from './components/MultiplayerLobbyView';
import {
  LINEUP_PRESET_MESSAGES,
  MultiplayerLineupPunishView,
} from './components/MultiplayerLineupPunishView';
import { PokeDockAndToast, type DmPartnerTarget } from './components/PokeDockAndToast';
import { StartAuthScreen } from './components/StartAuthScreen';
import { AdminPortalModal } from './components/AdminPortalModal';
import { SheetConfirmModal, type SheetConfirmRequest } from './components/SheetConfirmModal';
import {
  advanceNextOrFinalizeMatch,
  cleanupDuplicateAccountPresence,
  completeLineupPunishment,
  completeMultiplayerPunishment,
  createMatchRoom,
  deliverLineupPunishStrike,
  deliverMultiplayerPunishStrike,
  fastCompleteMultiplayerPunishment,
  fetchHeadToHeadSummary,
  ensureAccountUsernameClaimed,
  getMultiplayerSessionUid,
  getSavedWaitingRoomCode,
  joinMatchRoom,
  leaveWaitingRoom,
  markDirectMessagesRead,
  markRoomLoserAllDefeated,
  normalizeAccountKey,
  recordHeadToHeadResult,
  recordLineupWallEntry,
  removePresence,
  resolveRoundIfDeadlinePassed,
  respondToPokeInvite,
  saveWaitingRoomCode,
  sendDirectMessage,
  sendPokeInvite,
  setRematchRoomCode,
  startFirstQuestion,
  submitMatchAnswer,
  subscribeDirectMessages,
  subscribeIncomingPokes,
  subscribeLineupWall,
  subscribeSentLineupWall,
  subscribeOnlinePresence,
  subscribeRoom,
  triggerPlayerActiveAbility,
  upsertPresence,
  type DirectMessage,
  type HeadToHeadSummary,
  type LineupWallEntry,
  type MultiplayerPoke,
  type MultiplayerPresence,
  type MultiplayerRoom,
} from './utils/firebaseMultiplayer';
import {
  type AggregateStatsTotals,
  type PlayerAccountRecord,
  type SheetConnectionInfo,
  type SheetLineupLogEntry,
  type SheetMatchLogEntry,
  type SheetMatchRecord,
  ACTIVE_ACCOUNT_STORAGE_KEY,
  LAST_USED_USERNAME_KEY,
  computeAggregateStats,
  computeHighestUnlockedStage,
  computeStatsBaselineOffset,
  emptyAggregateStatsTotals,
  fetchRemoteSheetPlayers,
  loadLastSheetLink,
  loadLocalAccounts,
  mergePlayerLists,
  normalizeSeparatedBossStats,
  saveLocalAccounts,
  subscribeGoogleAuth,
  syncLineupLogToRemoteSheet,
  syncMatchLogToRemoteSheet,
  syncPlayerToRemoteSheet,
} from './utils/googleSheetsSync';
import { soundFX } from './utils/sound';

type NavTab = 'BOSS' | 'MULTIPLAYER' | 'GALLERY' | 'RULES' | 'HISTORY';

type MatchRecord = SheetMatchRecord;

interface MathMatchState {
  boss: BossProfile;
  playerProtagonistId: string;
  phase: 'COUNTDOWN' | 'QUESTION' | 'REVEAL' | 'PUNISHMENT' | 'SUMMARY';
  questions: TriviaQuestion[];
  questionIndex: number;
  questionStartedAt: number;
  questionDurationMs: number;
  hearts: number;
  maxHearts: number;
  correctCount: number;
  streak: number;
  maxStreak: number;
  answeredIndex: number | null;
  activeSkillUsed: boolean;
  shieldUsed: boolean;
  healUsed: boolean;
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
  missedReview: MissedQuestionReview | null;
  wrongReviews: MissedQuestionReview[];
  settlementDetail: SettlementDetail | null;
  punishHits: number;
  punishLog: string[];
  generatedTaunt: string;
  newlyUnlockedNextStage: boolean;
  firstTimeAllCleared?: boolean;
}

const STORAGE_KEY = 'math_quiz_profile_v1';
const QUESTION_DECK_STORAGE_KEY = 'math_quiz_question_deck_v2';
const ALL_CLEARED_CELEBRATED_KEY = 'math_quiz_all_cleared_celebrated_v1';

function getCelebratedAccountKey(username?: string | null): string {
  const clean = username?.trim().toLowerCase();
  return clean && clean.length > 0 ? clean : '__guest__';
}

function hasAccountCelebratedAllClear(username?: string | null): boolean {
  try {
    const raw = localStorage.getItem(ALL_CLEARED_CELEBRATED_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return false;
    return parsed.includes(getCelebratedAccountKey(username));
  } catch {
    return false;
  }
}

function markAccountCelebratedAllClear(username?: string | null): void {
  try {
    const raw = localStorage.getItem(ALL_CLEARED_CELEBRATED_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const existing = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
    const key = getCelebratedAccountKey(username);
    if (!existing.includes(key)) {
      localStorage.setItem(ALL_CLEARED_CELEBRATED_KEY, JSON.stringify([...existing, key]));
    }
  } catch {
    // Ignore storage write errors
  }
}

function clearGuestCelebratedAllClear(): void {
  try {
    const raw = localStorage.getItem(ALL_CLEARED_CELEBRATED_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    const next = parsed.filter((item) => item !== '__guest__');
    localStorage.setItem(ALL_CLEARED_CELEBRATED_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
}

interface SavedQuestionDeckState {
  deck: string[];
  recentIds: string[];
}

function formatFailedQuestionsSummary(wrongReviews: MissedQuestionReview[]): string {
  if (!wrongReviews || wrongReviews.length === 0) return '全部答對（無錯題）';
  return wrongReviews
    .map((item) => {
      const qPrompt = item.question.question.replace(/\s+/g, ' ').trim();
      const correctAns = item.question.options[item.question.correctIndex] ?? '';
      const playerAns =
        item.selectedOptionIndex !== null && item.selectedOptionIndex >= 0
          ? item.question.options[item.selectedOptionIndex] ?? '未作答'
          : '超時未答';
      const trapTag = item.question.isTrapWarning ? '[一錯即敗]' : '';
      return `第${item.questionNumber}題${trapTag}「${qPrompt}」(選:${playerAns}／正解:${correctAns})`;
    })
    .join('；');
}

function hashStringSeed(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function loadSavedQuestionDeckState(): SavedQuestionDeckState {
  try {
    const raw = localStorage.getItem(QUESTION_DECK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Partial<SavedQuestionDeckState>;
        const deck = Array.isArray(obj.deck)
          ? obj.deck.filter((id): id is string => typeof id === 'string' && id.length > 0)
          : [];
        const recentIds = Array.isArray(obj.recentIds)
          ? obj.recentIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
          : [];
        if (deck.length > 0) return { deck, recentIds };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  const initial: SavedQuestionDeckState = {
    deck: createShuffledQuestionDeck({ seedHint: Date.now() }),
    recentIds: [],
  };
  try {
    localStorage.setItem(QUESTION_DECK_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // Ignore storage write errors
  }
  return initial;
}

function deriveInitialClearedStageIds(account: PlayerAccountRecord | null): string[] {
  if (!account) return [];
  const merged = new Set<string>(
    Array.isArray(account.clearedStageIds) ? account.clearedStageIds : [],
  );
  for (const boss of BOSS_PROFILES) {
    if ((account.bossStats?.[boss.id]?.wins ?? 0) > 0) {
      merged.add(boss.id);
    }
  }
  const highestStage = Math.max(1, Number(account.highestUnlockedStage ?? 1) || 1);
  if (highestStage > 1) {
    for (const boss of BOSS_PROFILES) {
      if (boss.stageNumber < highestStage) {
        merged.add(boss.id);
      }
    }
  }
  return Array.from(merged);
}

function deriveLastDefeatingBossId(
  historyList: MatchRecord[],
  storedBossId?: string | null,
): string {
  const validBossIds = new Set(GALLERY_BOSS_PROFILES.map((b) => b.id));
  const latestLoss = historyList.find(
    (h) => h.result === 'LOSS' && (!h.mode || h.mode === '國小數學關卡'),
  );
  if (latestLoss?.opponentName) {
    const matchedByName = GALLERY_BOSS_PROFILES.find((b) =>
      latestLoss.opponentName.endsWith(b.name),
    );
    if (matchedByName) return matchedByName.id;
    const stageMatch = latestLoss.opponentName.match(/第\s*(\d+)\s*關/);
    if (stageMatch) {
      const stageNum = Number(stageMatch[1]);
      const matchedByStage = GALLERY_BOSS_PROFILES.find((b) => b.stageNumber === stageNum);
      if (matchedByStage) return matchedByStage.id;
    }
  }
  if (storedBossId && validBossIds.has(storedBossId)) {
    return storedBossId;
  }
  return GALLERY_BOSS_PROFILES[0]?.id ?? 'boss_mai';
}

const DEFAULT_SOLO_HAND_LINES = [
  '「啪～」掌心輕輕落在小屁股上，害羞得下次計算千萬別再大意！',
  '老師慢悠悠地確認了一下手感，提醒你步驟一定要寫仔細！',
  '又是一記「啪～」地羞恥輕拍，把算錯出糗的地方牢牢記進腦海裡！',
  '隔著內褲輕拍已經羞紅的小屁股，粗心漏掉小數點或單位真的好丟臉！',
  '最後一掌「啪～」地輕輕落定，快點開下方的錯題詳解好好複習吧！',
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('BOSS');
  const [localAccounts, setLocalAccounts] = useState<PlayerAccountRecord[]>(() =>
    loadLocalAccounts(),
  );

  const [activeAccount, setActiveAccount] = useState<PlayerAccountRecord | null>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (!savedUser) return null;
      const accounts = loadLocalAccounts();
      return accounts.find((a) => a.username.toLowerCase() === savedUser) ?? null;
    } catch {
      return null;
    }
  });

  const [selectedProtagonistId, setSelectedProtagonistId] = useState<string>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.selectedProtagonistId) {
          return getProtagonistById(found.selectedProtagonistId).id;
        }
      }
    } catch {}
    return DEFAULT_PROTAGONIST.id;
  });

  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.nickname?.trim()) return found.nickname.trim();
        if (found?.username) return found.username;
      }
    } catch {}
    return DEFAULT_PROTAGONIST.name;
  });

  const [bossStats, setBossStats] = useState<Record<string, BossRecordStats>>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.bossStats) {
          return normalizeSeparatedBossStats(found.bossStats, found.statsSeparatedV2);
        }
      }
    } catch {}
    return {};
  });

  const [statsBaselineOffset, setStatsBaselineOffset] = useState<AggregateStatsTotals>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser) ?? null;
        const normalizedStats = found?.bossStats
          ? normalizeSeparatedBossStats(found.bossStats, found.statsSeparatedV2)
          : {};
        return computeStatsBaselineOffset(found, normalizedStats);
      }
    } catch {}
    return emptyAggregateStatsTotals();
  });

  const [clearedStageIds, setClearedStageIds] = useState<string[]>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser) ?? null;
        return deriveInitialClearedStageIds(found);
      }
    } catch {}
    return [];
  });

  const [protagonistPunishMap, setProtagonistPunishMap] = useState<
    Record<string, ProtagonistPunishStatus>
  >(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.protagonistPunishMap) return found.protagonistPunishMap;
      }
    } catch {}
    return {};
  });

  const [allDefeatedCount, setAllDefeatedCount] = useState<number>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (typeof found?.allDefeatedCount === 'number' && Number.isFinite(found.allDefeatedCount)) {
          return Math.max(0, Math.round(found.allDefeatedCount));
        }
      }
    } catch {}
    return 0;
  });

  const [history, setHistory] = useState<MatchRecord[]>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.history) return found.history;
      }
    } catch {}
    return [];
  });

  const [showAllDefeatedScreen, setShowAllDefeatedScreen] = useState<boolean>(false);
  const [showAllClearCelebration, setShowAllClearCelebration] = useState<boolean>(false);
  const lastCelebratedMatchRef = useRef<string | null>(null);
  const lastRecordedVictoryRef = useRef<{
    newlyUnlockedNext: boolean;
    firstTimeAllCleared: boolean;
  } | null>(null);
  const [lastDefeatingBossId, setLastDefeatingBossId] = useState<string>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.history) {
          return deriveLastDefeatingBossId(found.history);
        }
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          lastDefeatingBossId?: string;
          history?: MatchRecord[];
        };
        return deriveLastDefeatingBossId(parsed.history ?? [], parsed.lastDefeatingBossId);
      }
    } catch {}
    return GALLERY_BOSS_PROFILES[0]?.id ?? 'boss_mai';
  });
  const [galleryUnlocked, setGalleryUnlocked] = useState<boolean>(false);
  const [assetOverrides, setAssetOverrides] = useState<AllAssetOverrides>({});
  const [muted, setMuted] = useState<boolean>(false);

  // Admin portal & Google Sheet states
  const [adminPortalOpen, setAdminPortalOpen] = useState<boolean>(false);
  const [autoOpenInspector, setAutoOpenInspector] = useState<boolean>(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(false);
  const [sheetInfo, setSheetInfo] = useState<SheetConnectionInfo | null>(() => loadLastSheetLink());
  const [sheetPlayers, setSheetPlayers] = useState<PlayerAccountRecord[]>([]);
  const [sheetMatchLogs, setSheetMatchLogs] = useState<SheetMatchLogEntry[]>([]);
  const [sheetLineupLogs, setSheetLineupLogs] = useState<SheetLineupLogEntry[]>([]);
  const [pendingSheetConfirm, setPendingSheetConfirm] = useState<SheetConfirmRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState<boolean>(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const skipNextSaveRef = useRef<boolean>(false);
  const lastSyncedMatchSigRef = useRef<string>('');

  const resolvedProtagonists = useMemo(
    () => PROTAGONIST_ROLES.map((role) => resolveProtagonistWithOverrides(role, assetOverrides)),
    [assetOverrides],
  );
  const resolvedDefaultProtagonist =
    resolvedProtagonists.find((r) => r.id === DEFAULT_PROTAGONIST.id) ?? resolvedProtagonists[0];
  const selectedProtagonist =
    resolvedProtagonists.find((r) => r.id === selectedProtagonistId) ?? resolvedDefaultProtagonist;

  const allProtagonistsDefeated = useMemo(
    () =>
      PROTAGONIST_ROLES.every((role) => {
        const status = protagonistPunishMap[role.id];
        return status === 'PUNISHED' || status === 'ULTIMATE_PUNISHED';
      }),
    [protagonistPunishMap],
  );

  const highestUnlockedStage = useMemo(
    () => computeHighestUnlockedStage(bossStats, clearedStageIds),
    [bossStats, clearedStageIds],
  );

  const liveActiveAccount = useMemo<PlayerAccountRecord | null>(() => {
    if (!activeAccount) return null;
    const agg = computeAggregateStats(bossStats);
    return {
      ...activeAccount,
      nickname: playerName.trim() || activeAccount.nickname,
      selectedProtagonistId,
      cash: 0,
      allDefeatedCount,
      clearedStageIds,
      bossCashMap: {},
      bossStats,
      statsBaselineOffset,
      protagonistPunishMap,
      history: history.slice(0, 40),
      totalWins: statsBaselineOffset.totalWins + agg.totalWins,
      totalLosses: statsBaselineOffset.totalLosses + agg.totalLosses,
      totalSpankedBoss: statsBaselineOffset.totalSpankedBoss + agg.totalSpankedBoss,
      totalSpankedByBoss: statsBaselineOffset.totalSpankedByBoss + agg.totalSpankedByBoss,
      totalUltimateSpankedBoss:
        statsBaselineOffset.totalUltimateSpankedBoss + agg.totalUltimateSpankedBoss,
      totalUltimateSpankedByBoss:
        statsBaselineOffset.totalUltimateSpankedByBoss + agg.totalUltimateSpankedByBoss,
      statsSeparatedV2: true,
      highestUnlockedStage: Math.max(
        highestUnlockedStage,
        activeAccount.highestUnlockedStage || 1,
      ),
    };
  }, [
    activeAccount,
    playerName,
    selectedProtagonistId,
    allDefeatedCount,
    clearedStageIds,
    bossStats,
    statsBaselineOffset,
    protagonistPunishMap,
    history,
    highestUnlockedStage,
  ]);

  useEffect(() => {
    const unsubscribe = subscribeGoogleAuth((user, tokenOk) => {
      setGoogleUser(user);
      setHasGoogleToken(tokenOk);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    loadAllAssetOverrides().then((loaded) => {
      if (active) setAssetOverrides(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    fetchRemoteSheetPlayers()
      .then((remotePlayers) => {
        if (remotePlayers.length > 0) {
          setLocalAccounts((prev) => {
            const merged = mergePlayerLists(remotePlayers, prev);
            saveLocalAccounts(merged);
            return merged;
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeAccount) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          selectedProtagonistId?: string;
          playerName?: string;
          clearedStageIds?: string[];
          allDefeatedCount?: number;
          bossStats?: Record<string, BossRecordStats>;
          statsSeparatedV2?: boolean;
          protagonistPunishMap?: Record<string, ProtagonistPunishStatus>;
          lastDefeatingBossId?: string;
          history?: MatchRecord[];
        };
        if (parsed.selectedProtagonistId) {
          setSelectedProtagonistId(getProtagonistById(parsed.selectedProtagonistId).id);
        }
        if (parsed.playerName) {
          setPlayerName(parsed.playerName);
        }
        if (Array.isArray(parsed.clearedStageIds) || (parsed.bossStats && typeof parsed.bossStats === 'object')) {
          const restoredSet = new Set<string>(
            Array.isArray(parsed.clearedStageIds) ? parsed.clearedStageIds : [],
          );
          if (parsed.bossStats && typeof parsed.bossStats === 'object') {
            for (const b of BOSS_PROFILES) {
              if ((parsed.bossStats[b.id]?.wins ?? 0) > 0) {
                restoredSet.add(b.id);
              }
            }
          }
          setClearedStageIds((prev) => Array.from(new Set([...prev, ...restoredSet])));
        }
        if (typeof parsed.allDefeatedCount === 'number' && Number.isFinite(parsed.allDefeatedCount)) {
          setAllDefeatedCount(Math.max(0, Math.round(parsed.allDefeatedCount)));
        }
        if (parsed.bossStats && typeof parsed.bossStats === 'object') {
          setBossStats(normalizeSeparatedBossStats(parsed.bossStats, parsed.statsSeparatedV2));
        }
        if (parsed.protagonistPunishMap && typeof parsed.protagonistPunishMap === 'object') {
          setProtagonistPunishMap(parsed.protagonistPunishMap);
        }
        const parsedHistory = Array.isArray(parsed.history) ? parsed.history.slice(0, 40) : [];
        if (Array.isArray(parsed.history)) setHistory(parsedHistory);
        setLastDefeatingBossId(
          deriveLastDefeatingBossId(parsedHistory, parsed.lastDefeatingBossId),
        );
      }
    } catch {
      // Ignore corrupt storage
    }
  }, [activeAccount]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          selectedProtagonistId,
          playerName,
          clearedStageIds,
          allDefeatedCount,
          bossStats,
          statsSeparatedV2: true,
          protagonistPunishMap,
          lastDefeatingBossId,
          history: history.slice(0, 40),
        }),
      );
    } catch {
      // Ignore quota issues
    }
  }, [
    selectedProtagonistId,
    playerName,
    clearedStageIds,
    allDefeatedCount,
    bossStats,
    protagonistPunishMap,
    lastDefeatingBossId,
    history,
  ]);

  useEffect(() => {
    if (!liveActiveAccount) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    const updatedRecord: PlayerAccountRecord = {
      ...liveActiveAccount,
      updatedAt: new Date().toISOString(),
    };
    setLocalAccounts((prev) => {
      const next = prev.map((acc) =>
        acc.username.toLowerCase() === updatedRecord.username.toLowerCase() ? updatedRecord : acc,
      );
      saveLocalAccounts(next);
      return next;
    });
    const immediate = forceImmediateSyncRef.current;
    forceImmediateSyncRef.current = false;

    let matchTimer: ReturnType<typeof setTimeout> | undefined;
    const runRemoteSync = () => {
      void syncPlayerToRemoteSheet(updatedRecord);
      const latestMatch = updatedRecord.history[0];
      if (latestMatch) {
        const sig = `${latestMatch.id}::${latestMatch.tauntComment}`;
        if (sig !== lastSyncedMatchSigRef.current) {
          lastSyncedMatchSigRef.current = sig;
          if (immediate) {
            void syncMatchLogToRemoteSheet(updatedRecord, latestMatch);
          } else {
            matchTimer = setTimeout(() => {
              void syncMatchLogToRemoteSheet(updatedRecord, latestMatch);
            }, 250);
          }
        }
      }
    };

    if (immediate) {
      runRemoteSync();
      return;
    }

    const timer = setTimeout(runRemoteSync, 500);
    return () => {
      clearTimeout(timer);
      if (matchTimer) clearTimeout(matchTimer);
    };
  }, [liveActiveAccount]);

  const [mathMatch, setMathMatch] = useState<MathMatchState | null>(null);
  const matchTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const matchRecordedRef = useRef<string | null>(null);
  const questionDeckStateRef = useRef<SavedQuestionDeckState>(loadSavedQuestionDeckState());
  const assetOverridesRef = useRef<AllAssetOverrides>({});
  assetOverridesRef.current = assetOverrides;

  // Multiplayer room & session state
  const mpSessionUid = useMemo(() => getMultiplayerSessionUid(), []);
  const myAccountKey = useMemo(
    () => normalizeAccountKey(activeAccount?.username ?? ''),
    [activeAccount?.username],
  );
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [mpRoom, setMpRoom] = useState<MultiplayerRoom | null>(null);
  const [mpEliminatedIndices, setMpEliminatedIndices] = useState<number[]>([]);
  const [mpWrongReviews, setMpWrongReviews] = useState<MissedQuestionReview[]>([]);
  const [mpPendingAnswer, setMpPendingAnswer] = useState<{
    sig: string;
    index: number;
  } | null>(null);
  const [mpActionError, setMpActionError] = useState<string | null>(null);
  const [mpHeadToHead, setMpHeadToHead] = useState<HeadToHeadSummary | null>(null);
  const [mpRematchBusy, setMpRematchBusy] = useState<boolean>(false);
  const [lineupWallEntries, setLineupWallEntries] = useState<LineupWallEntry[]>([]);
  const [sentLineupWallEntries, setSentLineupWallEntries] = useState<LineupWallEntry[]>([]);
  const localLineupLogs = useMemo<SheetLineupLogEntry[]>(() => {
    const map = new Map<string, LineupWallEntry>();
    for (const entry of [...sentLineupWallEntries, ...lineupWallEntries]) {
      const prev = map.get(entry.id);
      if (!prev || entry.createdAtMs >= prev.createdAtMs) {
        map.set(entry.id, entry);
      }
    }
    return [...map.values()]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((entry) => ({
        id: entry.id,
        recordedAt: new Date(entry.createdAtMs).toLocaleString('zh-TW', { hour12: false }),
        roomCode: entry.roomCode,
        fromAccountKey: entry.fromAccountKey,
        fromName: entry.fromName,
        fromProtagonistId: entry.fromProtagonistId,
        targetAccountKey: entry.targetAccountKey,
        targetName: entry.targetName ?? '',
        targetProtagonistId: entry.targetProtagonistId ?? '',
        message: entry.message,
        createdAtMs: entry.createdAtMs,
      }));
  }, [lineupWallEntries, sentLineupWallEntries]);
  const mpWrongReviewsRef = useRef<MissedQuestionReview[]>([]);
  const mpRecordedWrongKeysRef = useRef<Set<string>>(new Set());
  const mpRecordedRoomRef = useRef<string | null>(null);
  const mpRecordedLossRoomRef = useRef<string | null>(null);
  const mpRecordedWinStatRoomRef = useRef<string | null>(null);
  const mpRecordedLossStatRoomRef = useRef<string | null>(null);
  const mpRecordedH2hRoomRef = useRef<string | null>(null);
  const mpRecordedPunishSyncRef = useRef<string | null>(null);
  const mpSyncedLineupSheetRoomRef = useRef<string | null>(null);
  const mpQuestionAnchorRef = useRef<{ sig: string; startedAtMs: number } | null>(null);
  const mpPunishAnchorRef = useRef<{
    roomCode: string;
    lastHits: number;
    activityAtMs: number;
    autoTakeover: boolean;
  } | null>(null);
  const mpLineupAnchorRef = useRef<{
    roomCode: string;
    lastHits: number;
    activityAtMs: number;
    autoTakeover: boolean;
  } | null>(null);
  const mpLastTimeoutAttemptRef = useRef<number>(0);
  const mpLastResolveAttemptRef = useRef<number>(0);
  const mpPrevPhaseRef = useRef<string | null>(null);
  const liveActiveAccountRef = useRef<PlayerAccountRecord | null>(null);
  liveActiveAccountRef.current = liveActiveAccount;
  const forceImmediateSyncRef = useRef<boolean>(false);

  // Global online presence, poke invitations & 3-hour direct messages
  const [globalOnlinePlayers, setGlobalOnlinePlayers] = useState<MultiplayerPresence[]>([]);
  const [globalPresenceLoaded, setGlobalPresenceLoaded] = useState<boolean>(false);
  const [incomingPokes, setIncomingPokes] = useState<MultiplayerPoke[]>([]);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [dmLoadError, setDmLoadError] = useState<string | null>(null);
  const [openDmRequest, setOpenDmRequest] = useState<{
    partner: DmPartnerTarget;
    nonce: number;
  } | null>(null);
  const [pokedCooldownMap, setPokedCooldownMap] = useState<Record<string, number>>({});
  const [pokeNowMs, setPokeNowMs] = useState<number>(() => Date.now());
  const seenPokeSigRef = useRef<Set<string>>(new Set());
  const seenDmIdsRef = useRef<Set<string>>(new Set());
  const dmInitialLoadRef = useRef<boolean>(true);

  const mpQuestionAnchorSig =
    mpRoom && mpRoom.phase === 'QUESTION'
      ? `${mpRoom.code}_Q${mpRoom.questionIndex}_${mpRoom.questionStartedAtMs}`
      : null;
  if (!mpQuestionAnchorSig) {
    mpQuestionAnchorRef.current = null;
  } else if (mpQuestionAnchorRef.current?.sig !== mpQuestionAnchorSig) {
    const now = Date.now();
    const serverStart = mpRoom?.questionStartedAtMs ?? 0;
    const useLocalNow = !serverStart || Math.abs(now - serverStart) > 2500;
    mpQuestionAnchorRef.current = {
      sig: mpQuestionAnchorSig,
      startedAtMs: useLocalNow ? now : serverStart,
    };
  }
  const mpLocalQuestionStartMs = mpQuestionAnchorRef.current?.startedAtMs ?? Date.now();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const isArenaQuestionActive =
    mathMatch?.phase === 'QUESTION' ||
    mpRoom?.phase === 'QUESTION' ||
    mpRoom?.phase === 'PUNISHMENT' ||
    mpRoom?.phase === 'LINEUP_PUNISH';
  useEffect(() => {
    if (!isArenaQuestionActive) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 60);
    return () => clearInterval(id);
  }, [isArenaQuestionActive]);

  const MP_NORMAL_PUNISH_IDLE_TIMEOUT_MS = 20_000;
  const MP_ULTIMATE_PUNISH_IDLE_TIMEOUT_MS = 60_000;
  const MP_PUNISH_IDLE_TIMEOUT_MS = mpRoom?.settlement?.isUltimateDefeat
    ? MP_ULTIMATE_PUNISH_IDLE_TIMEOUT_MS
    : MP_NORMAL_PUNISH_IDLE_TIMEOUT_MS;
  if (!mpRoom || mpRoom.phase !== 'PUNISHMENT') {
    mpPunishAnchorRef.current = null;
  } else {
    const curPunishTarget = mpRoom.settlement.targetPunishHits || GAME_CONFIG.MAX_PUNISH_HITS;
    const isPunishWinner = mpRoom.winnerUid === mpSessionUid;
    const punishTakeoverThresholdMs = isPunishWinner
      ? MP_PUNISH_IDLE_TIMEOUT_MS
      : MP_PUNISH_IDLE_TIMEOUT_MS + 1500;
    if (!mpPunishAnchorRef.current || mpPunishAnchorRef.current.roomCode !== mpRoom.code) {
      mpPunishAnchorRef.current = {
        roomCode: mpRoom.code,
        lastHits: mpRoom.punishHits,
        activityAtMs: Date.now(),
        autoTakeover: false,
      };
    } else if (mpPunishAnchorRef.current.lastHits !== mpRoom.punishHits) {
      mpPunishAnchorRef.current.lastHits = mpRoom.punishHits;
      if (!mpPunishAnchorRef.current.autoTakeover) {
        mpPunishAnchorRef.current.activityAtMs = Date.now();
      }
    }
    if (
      !mpPunishAnchorRef.current.autoTakeover &&
      mpRoom.punishHits < curPunishTarget &&
      nowMs - mpPunishAnchorRef.current.activityAtMs >= punishTakeoverThresholdMs
    ) {
      mpPunishAnchorRef.current.autoTakeover = true;
    }
  }
  const mpPunishAutoTakeover = Boolean(
    mpRoom?.phase === 'PUNISHMENT' && mpPunishAnchorRef.current?.autoTakeover,
  );

  const MP_LINEUP_IDLE_TIMEOUT_MS = 60_000;
  if (!mpRoom || mpRoom.phase !== 'LINEUP_PUNISH') {
    mpLineupAnchorRef.current = null;
  } else {
    const isLineupWinner = mpRoom.winnerUid === mpSessionUid;
    const lineupTakeoverThresholdMs = isLineupWinner
      ? MP_LINEUP_IDLE_TIMEOUT_MS
      : MP_LINEUP_IDLE_TIMEOUT_MS + 1500;
    if (!mpLineupAnchorRef.current || mpLineupAnchorRef.current.roomCode !== mpRoom.code) {
      mpLineupAnchorRef.current = {
        roomCode: mpRoom.code,
        lastHits: mpRoom.lineupHits,
        activityAtMs: Date.now(),
        autoTakeover: false,
      };
    } else if (mpLineupAnchorRef.current.lastHits !== mpRoom.lineupHits) {
      mpLineupAnchorRef.current.lastHits = mpRoom.lineupHits;
      if (!mpLineupAnchorRef.current.autoTakeover) {
        mpLineupAnchorRef.current.activityAtMs = Date.now();
      }
    }
    if (
      !mpLineupAnchorRef.current.autoTakeover &&
      nowMs - mpLineupAnchorRef.current.activityAtMs >= lineupTakeoverThresholdMs
    ) {
      mpLineupAnchorRef.current.autoTakeover = true;
    }
  }

  useEffect(() => {
    if (!activeRoomCode) {
      setMpRoom(null);
      return;
    }
    const unsub = subscribeRoom(activeRoomCode, (room) => {
      setMpRoom(room);
    });
    return () => unsub();
  }, [activeRoomCode]);

  const mpRoomRef = useRef<MultiplayerRoom | null>(null);
  mpRoomRef.current = mpRoom;

  useEffect(() => {
    const staleCode = getSavedWaitingRoomCode();
    if (staleCode) {
      saveWaitingRoomCode(null);
      void leaveWaitingRoom(staleCode, mpSessionUid);
    }
  }, [mpSessionUid]);

  useEffect(() => {
    const isMyWaiting =
      Boolean(mpRoom) &&
      mpRoom!.phase === 'WAITING' &&
      mpRoom!.hostUid === mpSessionUid &&
      mpRoom!.guestUid === '';
    saveWaitingRoomCode(isMyWaiting ? mpRoom!.code : null);
  }, [mpRoom, mpSessionUid]);

  useEffect(() => {
    if (
      activeTab !== 'MULTIPLAYER' &&
      mpRoom &&
      mpRoom.phase === 'WAITING' &&
      mpRoom.hostUid === mpSessionUid &&
      mpRoom.guestUid === ''
    ) {
      const codeToClose = mpRoom.code;
      saveWaitingRoomCode(null);
      setActiveRoomCode(null);
      setMpRoom(null);
      void leaveWaitingRoom(codeToClose, mpSessionUid);
    }
  }, [activeTab, mpRoom, mpSessionUid]);

  useEffect(() => {
    const onUnload = () => {
      const curRoom = mpRoomRef.current;
      if (
        curRoom &&
        curRoom.phase === 'WAITING' &&
        curRoom.hostUid === mpSessionUid &&
        curRoom.guestUid === ''
      ) {
        void leaveWaitingRoom(curRoom.code, mpSessionUid);
      }
      void removePresence(mpSessionUid);
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
    };
  }, [mpSessionUid]);

  const isActivelyPlaying =
    Boolean(mathMatch && mathMatch.phase !== 'SUMMARY') ||
    (Boolean(mpRoom) && mpRoom!.phase !== 'WAITING' && mpRoom!.phase !== 'SUMMARY');

  const isActivelyPlayingRef = useRef<boolean>(false);
  isActivelyPlayingRef.current = isActivelyPlaying;

  const isLoggedIn = Boolean(activeAccount);
  const globalPresenceStatus =
    mpRoom && mpRoom.phase === 'WAITING'
      ? 'MATCHING'
      : isActivelyPlaying
        ? 'IN_MATCH'
        : 'LOBBY';

  // Clean up any stale presence doc created by the same account in a closed previous tab
  useEffect(() => {
    if (!isLoggedIn || !myAccountKey) return;
    void cleanupDuplicateAccountPresence(mpSessionUid, myAccountKey);
  }, [isLoggedIn, mpSessionUid, myAccountKey]);

  // Global presence heartbeat & online player list subscription (available across home & multiplayer lobbies)
  useEffect(() => {
    if (!isLoggedIn) {
      setGlobalOnlinePlayers([]);
      setGlobalPresenceLoaded(false);
      return;
    }
    void upsertPresence(
      mpSessionUid,
      playerName,
      selectedProtagonistId,
      globalPresenceStatus,
      myAccountKey,
    ).catch(() => {});
    const heartbeat = window.setInterval(() => {
      void upsertPresence(
        mpSessionUid,
        playerName,
        selectedProtagonistId,
        globalPresenceStatus,
        myAccountKey,
      ).catch(() => {});
    }, 20_000);
    return () => window.clearInterval(heartbeat);
  }, [
    isLoggedIn,
    mpSessionUid,
    myAccountKey,
    playerName,
    selectedProtagonistId,
    globalPresenceStatus,
  ]);

  useEffect(() => {
    if (!isLoggedIn) {
      setIncomingPokes([]);
      setDirectMessages([]);
      setDmLoadError(null);
      setLineupWallEntries([]);
      setSentLineupWallEntries([]);
      setOpenDmRequest(null);
      seenDmIdsRef.current.clear();
      dmInitialLoadRef.current = true;
      return;
    }
    if (activeAccount?.username) {
      void ensureAccountUsernameClaimed(activeAccount.username);
    }
    const unsubWall = myAccountKey
      ? subscribeLineupWall(myAccountKey, (entries) => {
          setLineupWallEntries(entries);
        })
      : () => {};
    const unsubSentWall = myAccountKey
      ? subscribeSentLineupWall(myAccountKey, (entries) => {
          setSentLineupWallEntries(entries);
        })
      : () => {};
    const unsubPresence = subscribeOnlinePresence((players) => {
      setGlobalOnlinePlayers(players);
      setGlobalPresenceLoaded(true);
    });
    const unsubPokes = subscribeIncomingPokes(mpSessionUid, (pokes) => {
      setIncomingPokes(pokes);
      for (const p of pokes) {
        const sig = `${p.id}_${p.updatedAtMs}`;
        if (!seenPokeSigRef.current.has(sig)) {
          seenPokeSigRef.current.add(sig);
          if (!isActivelyPlayingRef.current) {
            soundFX.playLockIn();
          }
        }
      }
    });
    const unsubDms = subscribeDirectMessages(
      mpSessionUid,
      (messages) => {
        setDmLoadError(null);
        setDirectMessages(messages);
        if (dmInitialLoadRef.current) {
          for (const m of messages) {
            seenDmIdsRef.current.add(m.id);
          }
          dmInitialLoadRef.current = false;
          return;
        }
        let hasNewIncoming = false;
        for (const m of messages) {
          if (!seenDmIdsRef.current.has(m.id)) {
            seenDmIdsRef.current.add(m.id);
            const isToMe =
              myAccountKey && m.toAccountKey
                ? m.toAccountKey === myAccountKey
                : m.toUid === mpSessionUid;
            if (isToMe && !m.isRead) {
              hasNewIncoming = true;
            }
          }
        }
        if (hasNewIncoming && !isActivelyPlayingRef.current) {
          soundFX.playLockIn();
        }
      },
      {
        myAccountKey,
        onError: (friendlyMsg) => {
          setDmLoadError(friendlyMsg || null);
        },
      },
    );
    const tickId = window.setInterval(() => {
      setPokeNowMs(Date.now());
    }, 1000);
    return () => {
      unsubWall();
      unsubSentWall();
      unsubPresence();
      unsubPokes();
      unsubDms();
      window.clearInterval(tickId);
    };
  }, [isLoggedIn, mpSessionUid, myAccountKey]);

  useEffect(() => {
    setMpEliminatedIndices([]);
    setMpPendingAnswer(null);
    setMpActionError(null);
    mpLastTimeoutAttemptRef.current = 0;
    mpLastResolveAttemptRef.current = 0;
  }, [mpRoom?.code, mpRoom?.phase, mpRoom?.questionIndex]);

  useEffect(() => {
    if (!mpRoom || mpRoom.phase === 'WAITING') {
      mpRecordedWrongKeysRef.current.clear();
      mpWrongReviewsRef.current = [];
      setMpWrongReviews([]);
      mpRecordedPunishSyncRef.current = null;
    }
  }, [mpRoom?.code, mpRoom?.phase]);

  const clearMatchTimers = useCallback(() => {
    for (const t of matchTimersRef.current) clearTimeout(t);
    matchTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearMatchTimers();
  }, [clearMatchTimers]);

  const appendHistoryRecord = useCallback((record: MatchRecord) => {
    setHistory((prev) => [record, ...prev].slice(0, 40));
  }, []);

  const recordOutcomeStats = useCallback(
    (
      bossId: string,
      outcome: 'WIN' | 'LOSS',
      isUltimatePunishment = false,
      applySpankCount = true,
    ) => {
      setBossStats((prev) => {
        const cur = prev[bossId] ?? {
          wins: 0,
          losses: 0,
          spankedBoss: 0,
          spankedByBoss: 0,
          ultimateSpankedBoss: 0,
          ultimateSpankedByBoss: 0,
        };
        const canSpankOpponent = bossId === 'mp_pvp' && applySpankCount;
        const incSpankBoss = outcome === 'WIN' && canSpankOpponent && !isUltimatePunishment ? 1 : 0;
        const incUltSpankBoss =
          outcome === 'WIN' && canSpankOpponent && isUltimatePunishment ? 1 : 0;
        const incSpankByBoss =
          outcome === 'LOSS' && applySpankCount && !isUltimatePunishment ? 1 : 0;
        const incUltSpankByBoss =
          outcome === 'LOSS' && applySpankCount && isUltimatePunishment ? 1 : 0;
        return {
          ...prev,
          [bossId]: {
            wins: cur.wins + (outcome === 'WIN' ? 1 : 0),
            losses: cur.losses + (outcome === 'LOSS' ? 1 : 0),
            spankedBoss: (cur.spankedBoss ?? 0) + incSpankBoss,
            spankedByBoss: (cur.spankedByBoss ?? 0) + incSpankByBoss,
            ultimateSpankedBoss: (cur.ultimateSpankedBoss ?? 0) + incUltSpankBoss,
            ultimateSpankedByBoss: (cur.ultimateSpankedByBoss ?? 0) + incUltSpankByBoss,
          },
        };
      });
    },
    [],
  );

  const finalizeMatchFailure = useCallback(
    (
      snapshot: MathMatchState,
      detail: SettlementDetail,
      missedReview: MissedQuestionReview,
      tauntLine: string,
      wrongReviews: MissedQuestionReview[],
    ) => {
      if (matchRecordedRef.current) return;
      const recId = `m_${Date.now()}`;
      matchRecordedRef.current = recId;

      recordOutcomeStats(snapshot.boss.id, 'LOSS', detail.isUltimateDefeat);
      setLastDefeatingBossId(snapshot.boss.appearanceBossId ?? snapshot.boss.id);

      const nextStatus: ProtagonistPunishStatus = detail.isUltimateDefeat
        ? 'ULTIMATE_PUNISHED'
        : 'PUNISHED';

      setProtagonistPunishMap((prevMap) => {
        const wasAllDefeated = PROTAGONIST_ROLES.every((r) => {
          const st = prevMap[r.id];
          return st === 'PUNISHED' || st === 'ULTIMATE_PUNISHED';
        });
        const nextMap: Record<string, ProtagonistPunishStatus> = {
          ...prevMap,
          [snapshot.playerProtagonistId]: nextStatus,
        };
        const isNowAllDefeated = PROTAGONIST_ROLES.every((r) => {
          const st = nextMap[r.id];
          return st === 'PUNISHED' || st === 'ULTIMATE_PUNISHED';
        });
        if (!wasAllDefeated && isNowAllDefeated) {
          setAllDefeatedCount((c) => c + 1);
        }
        return nextMap;
      });

      const failedReviews = wrongReviews.length > 0 ? wrongReviews : [missedReview];
      forceImmediateSyncRef.current = true;
      appendHistoryRecord({
        id: recId,
        timestamp: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
        recordedAt: new Date().toLocaleString('zh-TW', { hour12: false }),
        mode: '國小數學關卡',
        opponentName: `第 ${snapshot.boss.stageNumber} 關 · ${snapshot.boss.name}`,
        result: 'LOSS',
        bankruptPunished: true,
        isUltimatePunishment: detail.isUltimateDefeat,
        heartsRemaining: 0,
        correctCount: snapshot.correctCount,
        cashAfter: 0,
        tauntComment: `${tauntLine}（第 ${missedReview.questionNumber} 題失誤）`,
        failedQuestions: formatFailedQuestionsSummary(failedReviews),
      });
    },
    [appendHistoryRecord, recordOutcomeStats],
  );

  const finalizeMatchVictory = useCallback(
    (
      snapshot: MathMatchState,
      finalHearts: number,
      finalCorrectCount: number,
    ): { newlyUnlockedNext: boolean; firstTimeAllCleared: boolean } => {
      if (matchRecordedRef.current) {
        return (
          lastRecordedVictoryRef.current ?? {
            newlyUnlockedNext: false,
            firstTimeAllCleared: false,
          }
        );
      }
      const recId = `m_${Date.now()}`;
      matchRecordedRef.current = recId;

      const wasAlreadyCleared = clearedStageIds.includes(snapshot.boss.id);
      const newlyUnlockedNext = !wasAlreadyCleared && snapshot.boss.stageNumber < GAME_CONFIG.STAGE_COUNT;

      const wasAllCleared = BOSS_PROFILES.every(
        (b) => clearedStageIds.includes(b.id) || (bossStats[b.id]?.wins ?? 0) > 0,
      );
      const isNowAllCleared = BOSS_PROFILES.every(
        (b) =>
          b.id === snapshot.boss.id ||
          clearedStageIds.includes(b.id) ||
          (bossStats[b.id]?.wins ?? 0) > 0,
      );
      const firstTimeAllCleared =
        !wasAllCleared &&
        isNowAllCleared &&
        !hasAccountCelebratedAllClear(activeAccount?.username);

      setClearedStageIds((prev) =>
        prev.includes(snapshot.boss.id) ? prev : [...prev, snapshot.boss.id],
      );

      forceImmediateSyncRef.current = true;
      recordOutcomeStats(snapshot.boss.id, 'WIN', false, false);

      appendHistoryRecord({
        id: recId,
        timestamp: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
        recordedAt: new Date().toLocaleString('zh-TW', { hour12: false }),
        mode: '國小數學關卡',
        opponentName: `第 ${snapshot.boss.stageNumber} 關 · ${snapshot.boss.name}`,
        result: 'WIN',
        bankruptPunished: false,
        isUltimatePunishment: false,
        heartsRemaining: finalHearts,
        correctCount: finalCorrectCount,
        cashAfter: finalHearts,
        tauntComment: snapshot.boss.clearLine,
        failedQuestions: formatFailedQuestionsSummary(snapshot.wrongReviews),
      });

      const outcome = { newlyUnlockedNext, firstTimeAllCleared };
      lastRecordedVictoryRef.current = outcome;
      return outcome;
    },
    [activeAccount?.username, appendHistoryRecord, bossStats, clearedStageIds, recordOutcomeStats],
  );

  const advanceAfterReveal = useCallback(() => {
    clearMatchTimers();
    setMathMatch((prev) => {
      if (!prev || prev.phase !== 'REVEAL') return prev;

      if (prev.hearts <= 0 && prev.settlementDetail && prev.missedReview) {
        soundFX.playBankruptAlarm();
        return {
          ...prev,
          phase: 'PUNISHMENT',
          punishHits: 0,
          punishLog: [],
        };
      }

      if (prev.questionIndex + 1 < prev.questions.length) {
        const baseDuration = getProtagonistQuestionDurationMs(
          prev.boss.questionTimeMs,
          prev.playerProtagonistId,
        );
        return {
          ...prev,
          phase: 'QUESTION',
          questionIndex: prev.questionIndex + 1,
          questionStartedAt: Date.now(),
          questionDurationMs: baseDuration,
          answeredIndex: null,
          eliminatedIndices: [],
          revealData: null,
        };
      }

      const victoryOutcome = finalizeMatchVictory(prev, prev.hearts, prev.correctCount);
      return {
        ...prev,
        phase: 'SUMMARY',
        newlyUnlockedNextStage: victoryOutcome.newlyUnlockedNext,
        firstTimeAllCleared: victoryOutcome.firstTimeAllCleared,
      };
    });
  }, [clearMatchTimers, finalizeMatchVictory]);

  useEffect(() => {
    if (!mathMatch || mathMatch.phase !== 'SUMMARY' || !mathMatch.firstTimeAllCleared) return;
    const sig = `${mathMatch.boss.id}_${mathMatch.questionStartedAt}`;
    if (lastCelebratedMatchRef.current === sig) return;
    lastCelebratedMatchRef.current = sig;
    markAccountCelebratedAllClear(activeAccount?.username);
    soundFX.playGrandFinale();
    setShowAllClearCelebration(true);
  }, [
    mathMatch?.phase,
    mathMatch?.firstTimeAllCleared,
    mathMatch?.boss.id,
    mathMatch?.questionStartedAt,
    activeAccount?.username,
  ]);

  const evaluateCurrentQuestion = useCallback(
    (selectedIndex: number | null) => {
      clearMatchTimers();

      setMathMatch((prev) => {
        if (!prev || prev.phase !== 'QUESTION' || prev.answeredIndex !== null) return prev;
        const q = prev.questions[prev.questionIndex];
        if (!q) return prev;

        const wasTimeout = selectedIndex === null;
        const isCorrect = !wasTimeout && selectedIndex === q.correctIndex;

        const ability = getProtagonistAbility(prev.playerProtagonistId);
        let nextCorrectCount = prev.correctCount;
        let nextStreak = prev.streak;
        let nextMaxStreak = prev.maxStreak;
        let nextHearts = prev.hearts;
        let nextShieldUsed = prev.shieldUsed;
        let nextHealUsed = prev.healUsed;
        let shieldBlocked = false;
        let healedHeart = false;
        let triggeredImmediateFail = false;

        if (isCorrect) {
          soundFX.playCorrect();
          nextCorrectCount += 1;
          nextStreak += 1;
          nextMaxStreak = Math.max(nextMaxStreak, nextStreak);

          if (
            ability.kind === 'STREAK_HEAL' &&
            !nextHealUsed &&
            nextStreak >= 4 &&
            nextHearts < prev.maxHearts
          ) {
            nextHearts = Math.min(prev.maxHearts, nextHearts + 1);
            nextHealUsed = true;
            healedHeart = true;
          }
        } else {
          soundFX.playWrong();
          nextStreak = 0;
          if (q.isTrapWarning) {
            nextHearts = 0;
            triggeredImmediateFail = true;
          } else if (ability.kind === 'HEART_SHIELD' && !nextShieldUsed) {
            nextShieldUsed = true;
            shieldBlocked = true;
          } else {
            nextHearts = Math.max(0, nextHearts - 1);
          }
        }

        const explanation = formatQuestionExplanation(q, !isCorrect, prev.boss);
        const wrongEntry: MissedQuestionReview | null = !isCorrect
          ? {
              question: q,
              questionNumber: prev.questionIndex + 1,
              selectedOptionIndex: wasTimeout ? null : selectedIndex,
              formattedExplanation: explanation,
            }
          : null;
        const nextWrongReviews = wrongEntry
          ? [...prev.wrongReviews, wrongEntry]
          : prev.wrongReviews;

        let settlementDetail: SettlementDetail | null = prev.settlementDetail;
        let missedReview: MissedQuestionReview | null = prev.missedReview;
        let generatedTaunt = prev.generatedTaunt;

        if (nextHearts === 0) {
          const isTrapFailure = Boolean(q.isTrapWarning);
          const isEarlyFailure =
            !isTrapFailure && prev.questionIndex <= GAME_CONFIG.EARLY_DEFEAT_LAST_QUESTION_INDEX;
          const isUltimateDefeat = isTrapFailure || isEarlyFailure;

          settlementDetail = {
            heartsRemaining: 0,
            correctCount: nextCorrectCount,
            totalQuestions: prev.questions.length,
            failedQuestionIndex: prev.questionIndex,
            isTrapFailure,
            isEarlyFailure,
            isUltimateDefeat,
            ultimateReason: isTrapFailure
              ? 'TRAP_QUESTION'
              : isEarlyFailure
                ? 'EARLY_DEFEAT'
                : undefined,
          };

          missedReview = wrongEntry ?? {
            question: q,
            questionNumber: prev.questionIndex + 1,
            selectedOptionIndex: wasTimeout ? null : selectedIndex,
            formattedExplanation: explanation,
          };

          generatedTaunt = prev.boss.punishLine;

          const snapshotForRecord: MathMatchState = {
            ...prev,
            correctCount: nextCorrectCount,
            hearts: 0,
            wrongReviews: nextWrongReviews,
          };
          finalizeMatchFailure(
            snapshotForRecord,
            settlementDetail,
            missedReview,
            generatedTaunt,
            nextWrongReviews,
          );
        }

        return {
          ...prev,
          phase: 'REVEAL',
          hearts: nextHearts,
          correctCount: nextCorrectCount,
          streak: nextStreak,
          maxStreak: nextMaxStreak,
          answeredIndex: wasTimeout ? -1 : selectedIndex,
          shieldUsed: nextShieldUsed,
          healUsed: nextHealUsed,
          revealData: {
            correctIndex: q.correctIndex,
            explanation,
            isCorrect,
            wasTimeout,
            shieldBlocked,
            healedHeart,
            triggeredImmediateFail,
          },
          missedReview,
          wrongReviews: nextWrongReviews,
          settlementDetail,
          generatedTaunt,
        };
      });

      const autoAdvanceDelay = 2400;
      const t = setTimeout(() => {
        advanceAfterReveal();
      }, autoAdvanceDelay);
      matchTimersRef.current.push(t);
    },
    [advanceAfterReveal, clearMatchTimers, finalizeMatchFailure],
  );

  // Detect question timeout
  useEffect(() => {
    if (!mathMatch || mathMatch.phase !== 'QUESTION') return;
    const elapsed = nowMs - mathMatch.questionStartedAt;
    if (elapsed >= mathMatch.questionDurationMs) {
      evaluateCurrentQuestion(null);
    }
  }, [mathMatch, nowMs, evaluateCurrentQuestion]);

  // Last 3 seconds urgent tick SFX
  const lastBeepSecRef = useRef<number>(-1);
  useEffect(() => {
    if (!mathMatch || mathMatch.phase !== 'QUESTION') {
      lastBeepSecRef.current = -1;
      return;
    }
    const rem = Math.max(
      0,
      mathMatch.questionDurationMs - (nowMs - mathMatch.questionStartedAt),
    );
    const sec = Math.ceil(rem / 1000);
    if (sec >= 1 && sec <= 3 && sec !== lastBeepSecRef.current) {
      lastBeepSecRef.current = sec;
      soundFX.playTick(sec <= 2);
    }
  }, [nowMs, mathMatch]);

  // Multiplayer room SFX, wrong-review logging, defeat-lock sync & match history recording
  useEffect(() => {
    if (!mpRoom) {
      mpPrevPhaseRef.current = null;
      return;
    }

    const isHost = mpRoom.hostUid === mpSessionUid;
    const isParticipant = isHost || mpRoom.guestUid === mpSessionUid;
    const mySlot = isHost ? mpRoom.host : mpRoom.guest;
    const oppSlot = isHost ? mpRoom.guest : mpRoom.host;

    if (mpPrevPhaseRef.current !== mpRoom.phase) {
      if (mpRoom.phase === 'COUNTDOWN') {
        soundFX.playBattleStart();
      } else if (mpRoom.phase === 'QUESTION' && mpRoom.questionIndex === 0) {
        if (mpPrevPhaseRef.current === 'COUNTDOWN') {
          soundFX.playRoundGo();
        } else {
          soundFX.playBattleStart();
        }
      } else if (mpRoom.phase === 'PUNISHMENT') {
        soundFX.playBankruptAlarm();
      } else if (mpRoom.phase === 'REVEAL') {
        const myRight = mySlot.answeredIndex === mpRoom.revealCorrectIndex;
        if (myRight) {
          soundFX.playCorrect();
        } else {
          soundFX.playWrong();
          const sig = `${mpRoom.code}_Q${mpRoom.questionIndex}`;
          if (isParticipant && !mpRecordedWrongKeysRef.current.has(sig)) {
            mpRecordedWrongKeysRef.current.add(sig);
            const revealedQ = buildTriviaQuestionFromSync(
              mpRoom.questionIds[mpRoom.questionIndex] ?? '',
              mpRoom.questionOrders[mpRoom.questionIndex] ?? '0,1,2,3',
            );
            if (revealedQ) {
              const entry: MissedQuestionReview = {
                question: revealedQ,
                questionNumber: mpRoom.questionIndex + 1,
                selectedOptionIndex: mySlot.answeredIndex >= 0 ? mySlot.answeredIndex : null,
                formattedExplanation: formatQuestionExplanation(revealedQ, true, null),
              };
              mpWrongReviewsRef.current = [...mpWrongReviewsRef.current, entry];
              setMpWrongReviews(mpWrongReviewsRef.current);
            }
          }
        }
      }
      mpPrevPhaseRef.current = mpRoom.phase;
    }

    // Fetch head-to-head account history when entering COUNTDOWN
    if (mpRoom.phase === 'COUNTDOWN' && isParticipant && myAccountKey) {
      const oppKey = isHost ? mpRoom.guestAccountKey : mpRoom.hostAccountKey;
      if (oppKey && oppKey !== myAccountKey) {
        void fetchHeadToHeadSummary(myAccountKey, oppKey).then((summary) => {
          setMpHeadToHead(summary);
        });
      } else {
        setMpHeadToHead(null);
      }
    }

    // Synchronize protagonist defeat status AND immediately write loss record + flush Google Sheet when entering PUNISHMENT
    if (
      (mpRoom.phase === 'PUNISHMENT' ||
        mpRoom.phase === 'LINEUP_PUNISH' ||
        mpRoom.phase === 'SUMMARY') &&
      isParticipant &&
      mpRoom.loserUid === mpSessionUid &&
      mpRoom.endReason === 'HEARTS_DEPLETED' &&
      mpRoom.settlement.targetPunishHits > 0
    ) {
      const punishSig = `${mpRoom.code}_PUNISH_SYNC_${mySlot.protagonistId}`;
      if (mpRecordedPunishSyncRef.current !== punishSig) {
        mpRecordedPunishSyncRef.current = punishSig;
        const nextStatus: ProtagonistPunishStatus = mpRoom.settlement.isUltimateDefeat
          ? 'ULTIMATE_PUNISHED'
          : 'PUNISHED';
        setProtagonistPunishMap((prevMap) => {
          const wasAllDefeated = PROTAGONIST_ROLES.every((r) => {
            const st = prevMap[r.id];
            return st === 'PUNISHED' || st === 'ULTIMATE_PUNISHED';
          });
          const nextMap: Record<string, ProtagonistPunishStatus> = {
            ...prevMap,
            [mySlot.protagonistId]: nextStatus,
          };
          const isNowAllDefeated = PROTAGONIST_ROLES.every((r) => {
            const st = nextMap[r.id];
            return st === 'PUNISHED' || st === 'ULTIMATE_PUNISHED';
          });
          if (!wasAllDefeated && isNowAllDefeated) {
            setAllDefeatedCount((c) => c + 1);
            if (mpRoom.phase === 'PUNISHMENT') {
              void markRoomLoserAllDefeated(mpRoom.code);
            }
          }
          return nextMap;
        });
      }

      // Immediately log & sync the loss to Google Sheets BEFORE punishment ends so exiting early still updates Sheets
      if (
        (mpRoom.phase === 'PUNISHMENT' || mpRoom.phase === 'LINEUP_PUNISH') &&
        mpRecordedLossRoomRef.current !== mpRoom.code
      ) {
        mpRecordedLossRoomRef.current = mpRoom.code;
        if (mpRecordedLossStatRoomRef.current !== mpRoom.code) {
          mpRecordedLossStatRoomRef.current = mpRoom.code;
          recordOutcomeStats(
            'mp_pvp',
            'LOSS',
            Boolean(mpRoom.settlement.isUltimateDefeat),
            true,
          );
        }
        const recId = `mp_${mpRoom.code}`;
        mpRecordedRoomRef.current = `${mpRoom.code}_LOSS_LOGGED`;
        forceImmediateSyncRef.current = true;
        appendHistoryRecord({
          id: recId,
          timestamp: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
          recordedAt: new Date().toLocaleString('zh-TW', { hour12: false }),
          mode: '真人連線',
          opponentName: `${oppSlot.name}（連線對手）`,
          result: 'LOSS',
          bankruptPunished: true,
          isUltimatePunishment: Boolean(mpRoom.settlement.isUltimateDefeat),
          heartsRemaining: mySlot.hearts,
          correctCount: mySlot.correctCount,
          cashAfter: mySlot.hearts,
          tauntComment: `不敵對手 ${oppSlot.name}（答對 ${mySlot.correctCount} vs ${oppSlot.correctCount} 題），已進入打屁股懲罰！`,
          failedQuestions: formatFailedQuestionsSummary(mpWrongReviewsRef.current),
        });
      }
    }

    // Immediately log & sync the WINNER's victory + spank/ultimate-spank count when entering PUNISHMENT/LINEUP_PUNISH
    if (
      (mpRoom.phase === 'PUNISHMENT' || mpRoom.phase === 'LINEUP_PUNISH') &&
      isParticipant &&
      mpRoom.winnerUid === mpSessionUid &&
      mpRoom.endReason === 'HEARTS_DEPLETED' &&
      mpRoom.settlement.targetPunishHits > 0 &&
      mpRecordedWinStatRoomRef.current !== mpRoom.code
    ) {
      mpRecordedWinStatRoomRef.current = mpRoom.code;
      const isUltWin = Boolean(mpRoom.settlement.isUltimateDefeat);
      recordOutcomeStats('mp_pvp', 'WIN', isUltWin, true);
      const recId = `mp_${mpRoom.code}`;
      mpRecordedRoomRef.current = `${mpRoom.code}_WIN_LOGGED`;
      forceImmediateSyncRef.current = true;
      appendHistoryRecord({
        id: recId,
        timestamp: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
        recordedAt: new Date().toLocaleString('zh-TW', { hour12: false }),
        mode: '真人連線',
        opponentName: `${oppSlot.name}（連線對手）`,
        result: 'WIN',
        bankruptPunished: true,
        isUltimatePunishment: isUltWin,
        heartsRemaining: mySlot.hearts,
        correctCount: mySlot.correctCount,
        cashAfter: mySlot.hearts,
        tauntComment: `擊敗對手 ${oppSlot.name}（答對 ${mySlot.correctCount} vs ${oppSlot.correctCount} 題），正在執行${isUltWin ? '終極打屁股' : '打屁股'}懲罰！`,
        failedQuestions: formatFailedQuestionsSummary(mpWrongReviewsRef.current),
      });
    }

    if (mpRoom.phase === 'SUMMARY' && isParticipant) {
      // Save head-to-head account record once (host writes base doc; lineup completion writes _L doc)
      if (
        mpRecordedH2hRoomRef.current !== mpRoom.code &&
        mpRoom.hostAccountKey &&
        mpRoom.guestAccountKey &&
        mpRoom.hostAccountKey !== mpRoom.guestAccountKey
      ) {
        mpRecordedH2hRoomRef.current = mpRoom.code;
        const isTie = mpRoom.endReason === 'COMPLETED_TIE';
        const winnerKey = isTie
          ? ''
          : mpRoom.winnerUid === mpRoom.hostUid
            ? mpRoom.hostAccountKey
            : mpRoom.guestAccountKey;
        const loserKey = isTie
          ? ''
          : mpRoom.loserUid === mpRoom.hostUid
            ? mpRoom.hostAccountKey
            : mpRoom.guestAccountKey;
        if (isHost || mpRoom.loserAllDefeated) {
          void recordHeadToHeadResult({
            roomCode: mpRoom.code,
            accountA: mpRoom.hostAccountKey,
            accountB: mpRoom.guestAccountKey,
            winnerAccount: winnerKey,
            loserAccount: loserKey,
            isTie,
            isLineupPunish: Boolean(mpRoom.loserAllDefeated),
          });
        }
      }

      const sig = `${mpRoom.code}_SUM`;
      if (mpRecordedRoomRef.current !== sig) {
        const alreadyLoggedOnPunish = mpRecordedRoomRef.current === `${mpRoom.code}_LOSS_LOGGED`;
        const alreadyLoggedWinOnPunish = mpRecordedRoomRef.current === `${mpRoom.code}_WIN_LOGGED`;
        mpRecordedRoomRef.current = sig;
        const isTie = mpRoom.endReason === 'COMPLETED_TIE';
        const isWin = !isTie && mpRoom.winnerUid === mpSessionUid;
        const outcome: 'WIN' | 'LOSS' | 'TIE' = isTie ? 'TIE' : isWin ? 'WIN' : 'LOSS';
        const punished =
          (outcome === 'LOSS' || outcome === 'WIN') &&
          mpRoom.endReason === 'HEARTS_DEPLETED' &&
          mpRoom.settlement.targetPunishHits > 0;
        const isUlt = punished && Boolean(mpRoom.settlement.isUltimateDefeat);
        if (outcome === 'WIN' && mpRecordedWinStatRoomRef.current !== mpRoom.code) {
          mpRecordedWinStatRoomRef.current = mpRoom.code;
          forceImmediateSyncRef.current = true;
          recordOutcomeStats('mp_pvp', 'WIN', isUlt, punished);
        } else if (outcome === 'LOSS' && mpRecordedLossStatRoomRef.current !== mpRoom.code) {
          mpRecordedLossStatRoomRef.current = mpRoom.code;
          forceImmediateSyncRef.current = true;
          recordOutcomeStats('mp_pvp', 'LOSS', isUlt, punished);
        }
        const lastTaunt = mpRoom.punishLog[mpRoom.punishLog.length - 1];
        const lineupSuffix = mpRoom.loserAllDefeated
          ? `｜排隊打屁股留言：${mpRoom.lineupMessage || '已完成排隊打屁股'}`
          : '';
        const comment =
          outcome === 'TIE'
            ? `10 題作答完畢，雙方同答對 ${mySlot.correctCount} 題平手！`
            : outcome === 'WIN'
              ? `擊敗對手 ${oppSlot.name}（答對 ${mySlot.correctCount} vs ${oppSlot.correctCount} 題）${lineupSuffix}`
              : `不敵對手 ${oppSlot.name}（答對 ${mySlot.correctCount} vs ${oppSlot.correctCount} 題）${
                  lastTaunt ? `｜對手嘲諷：${lastTaunt}` : ''
                }${lineupSuffix}`;

        if (
          (alreadyLoggedOnPunish && outcome === 'LOSS') ||
          (alreadyLoggedWinOnPunish && outcome === 'WIN')
        ) {
          const recId = `mp_${mpRoom.code}`;
          forceImmediateSyncRef.current = true;
          setHistory((prev) =>
            prev.map((item) =>
              item.id === recId
                ? {
                    ...item,
                    tauntComment: comment,
                    failedQuestions: formatFailedQuestionsSummary(mpWrongReviewsRef.current),
                  }
                : item,
            ),
          );
        } else {
          if (outcome === 'WIN' || outcome === 'LOSS') forceImmediateSyncRef.current = true;
          appendHistoryRecord({
            id: `mp_${mpRoom.code}`,
            timestamp: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
            recordedAt: new Date().toLocaleString('zh-TW', { hour12: false }),
            mode: '真人連線',
            opponentName: `${oppSlot.name}（連線對手）`,
            result: outcome,
            bankruptPunished: punished,
            isUltimatePunishment: isUlt,
            heartsRemaining: mySlot.hearts,
            correctCount: mySlot.correctCount,
            cashAfter: mySlot.hearts,
            tauntComment: comment,
            failedQuestions: formatFailedQuestionsSummary(mpWrongReviewsRef.current),
          });
        }
      }
    }
  }, [mpRoom, mpSessionUid, myAccountKey, appendHistoryRecord, recordOutcomeStats]);

  // Dedicated COUNTDOWN -> QUESTION transition (extended ~4.8s so players can view H2H record & previous result)
  useEffect(() => {
    if (!mpRoom || mpRoom.phase !== 'COUNTDOWN') return;
    const isParticipant = mpRoom.hostUid === mpSessionUid || mpRoom.guestUid === mpSessionUid;
    if (!isParticipant || mpRoom.guestUid === '') return;

    const code = mpRoom.code;
    const timer = window.setTimeout(() => {
      void startFirstQuestion(code).catch((err) => {
        console.error('startFirstQuestion failed:', err);
      });
    }, 4800);
    const retryId = window.setInterval(() => {
      void startFirstQuestion(code).catch(() => {});
    }, 2500);

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(retryId);
    };
  }, [mpRoom?.code, mpRoom?.phase, mpRoom?.hostUid, mpRoom?.guestUid, mpSessionUid]);

  // Dedicated REVEAL -> NEXT QUESTION / PUNISHMENT / SUMMARY transition
  useEffect(() => {
    if (!mpRoom || mpRoom.phase !== 'REVEAL') return;
    const isParticipant = mpRoom.hostUid === mpSessionUid || mpRoom.guestUid === mpSessionUid;
    if (!isParticipant) return;

    const code = mpRoom.code;
    const timer = window.setTimeout(() => {
      void advanceNextOrFinalizeMatch(code).catch((err) => {
        console.error('advanceNextOrFinalizeMatch failed:', err);
      });
    }, 3000);
    const retryId = window.setInterval(() => {
      void advanceNextOrFinalizeMatch(code).catch(() => {});
    }, 2400);

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(retryId);
    };
  }, [
    mpRoom?.code,
    mpRoom?.phase,
    mpRoom?.questionIndex,
    mpRoom?.hostUid,
    mpRoom?.guestUid,
    mpSessionUid,
  ]);

  // Dedicated PUNISHMENT idle-timeout fast-completion + auto-advance so punishment never stalls
  useEffect(() => {
    if (!mpRoom || mpRoom.phase !== 'PUNISHMENT' || !mpPunishAutoTakeover) return;
    const isParticipant = mpRoom.hostUid === mpSessionUid || mpRoom.guestUid === mpSessionUid;
    if (!isParticipant) return;

    const code = mpRoom.code;
    const targetHits = mpRoom.settlement.targetPunishHits || GAME_CONFIG.MAX_PUNISH_HITS;
    const isWinner = mpRoom.winnerUid === mpSessionUid;
    const winnerName =
      (mpRoom.winnerUid === mpRoom.hostUid ? mpRoom.host.name : mpRoom.guest.name) || '勝方';

    if (mpRoom.punishHits < targetHits) {
      const presets = [
        `「啪～」${winnerName}親手落下一記羞恥輕拍，這下得記住教訓囉！`,
        `「啪～」隔著內褲拍得紅撲撲的，下次對決可別再失誤啦♪`,
        `「這題算錯實在太可惜了呢～再補上這掌讓你徹底長記性！」`,
        `「操作逾時，系統已快速完成剩餘打屁股懲罰！」`,
      ];
      const runFastComplete = () => {
        void fastCompleteMultiplayerPunishment(code, presets).catch(() => {});
      };
      const delay = isWinner ? 0 : 1200;
      const t = window.setTimeout(runFastComplete, delay);
      const retryId = window.setInterval(runFastComplete, 1800);
      return () => {
        window.clearTimeout(t);
        window.clearInterval(retryId);
      };
    }

    const shouldLineup = Boolean(mpRoom.loserAllDefeated || (!isWinner && allProtagonistsDefeated));
    const advanceOut = () => {
      void completeMultiplayerPunishment(code, shouldLineup).catch(() => {});
    };
    const finishDelay = isWinner ? 1100 : 2100;
    const t = window.setTimeout(advanceOut, finishDelay);
    const retryId = window.setInterval(advanceOut, 2200);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(retryId);
    };
  }, [
    mpRoom?.code,
    mpRoom?.phase,
    mpRoom?.punishHits,
    mpRoom?.loserAllDefeated,
    mpRoom?.winnerUid,
    mpRoom?.hostUid,
    mpRoom?.guestUid,
    mpRoom?.host.name,
    mpRoom?.guest.name,
    mpRoom?.settlement.targetPunishHits,
    mpPunishAutoTakeover,
    mpSessionUid,
    allProtagonistsDefeated,
  ]);

  // Multiplayer own timer expiration & fallback round resolution (clock-skew safe + retryable)
  useEffect(() => {
    if (!mpRoom || mpRoom.phase !== 'QUESTION') return;
    const isHost = mpRoom.hostUid === mpSessionUid;
    const isGuest = mpRoom.guestUid === mpSessionUid;
    if (!isHost && !isGuest) return;
    const mySlot = isHost ? mpRoom.host : mpRoom.guest;

    const elapsed = nowMs - mpLocalQuestionStartMs;
    if (mySlot.answeredIndex === -1 && elapsed >= mySlot.questionDurationMs) {
      if (nowMs - mpLastTimeoutAttemptRef.current >= 1000) {
        mpLastTimeoutAttemptRef.current = nowMs;
        void submitMatchAnswer(mpRoom.code, mpSessionUid, -2, 0).catch((err) => {
          console.error('submitMatchAnswer timeout failed:', err);
        });
      }
    }

    const bothAnswered =
      mpRoom.host.answeredIndex !== -1 && mpRoom.guest.answeredIndex !== -1;
    const maxDuration = Math.max(
      mpRoom.host.questionDurationMs,
      mpRoom.guest.questionDurationMs,
    );
    if (bothAnswered || elapsed >= maxDuration + 1200) {
      if (nowMs - mpLastResolveAttemptRef.current >= 1000) {
        mpLastResolveAttemptRef.current = nowMs;
        void resolveRoundIfDeadlinePassed(mpRoom.code, elapsed >= maxDuration + 1200).catch(
          (err) => {
            console.error('resolveRoundIfDeadlinePassed failed:', err);
          },
        );
      }
    }
  }, [mpRoom, mpSessionUid, nowMs, mpLocalQuestionStartMs]);

  const mpBeepSecRef = useRef<number>(-1);
  useEffect(() => {
    if (!mpRoom || mpRoom.phase !== 'QUESTION') {
      mpBeepSecRef.current = -1;
      return;
    }
    const isHost = mpRoom.hostUid === mpSessionUid;
    const mySlot = isHost ? mpRoom.host : mpRoom.guest;
    if (mySlot.answeredIndex !== -1) return;
    const rem = Math.max(0, mySlot.questionDurationMs - (nowMs - mpLocalQuestionStartMs));
    const sec = Math.ceil(rem / 1000);
    if (sec >= 1 && sec <= 3 && sec !== mpBeepSecRef.current) {
      mpBeepSecRef.current = sec;
      soundFX.playTick(sec <= 2);
    }
  }, [mpRoom, mpSessionUid, nowMs, mpLocalQuestionStartMs]);

  const startBossMatch = useCallback(
    (boss: BossProfile) => {
      const reqBossId = boss.unlockRequirementBossId;
      const unlocked =
        !reqBossId ||
        clearedStageIds.includes(reqBossId) ||
        (bossStats[reqBossId]?.wins ?? 0) > 0 ||
        boss.stageNumber <= highestUnlockedStage;
      const currentProtagStatus = protagonistPunishMap[selectedProtagonistId] ?? 'NORMAL';
      if (!unlocked || currentProtagStatus !== 'NORMAL' || allProtagonistsDefeated) return;

      clearMatchTimers();
      matchRecordedRef.current = null;
      lastRecordedVictoryRef.current = null;
      setShowAllDefeatedScreen(false);
      setShowAllClearCelebration(false);

      const mirrorResolved = resolveMirrorBossForMatch(
        boss,
        createTimeSeededRng({
          stageNumber: boss.stageNumber,
          bossId: boss.id,
          protagonistId: selectedProtagonistId,
          seedHint: Date.now(),
        }),
      );
      const assetBossId = mirrorResolved.appearanceBossId ?? mirrorResolved.id;
      const resolvedTexts = resolveCharacterTexts(assetBossId, assetOverrides);
      const effectiveBoss: BossProfile = {
        ...mirrorResolved,
        catchphrase: mirrorResolved.isRandomMirrorStage
          ? mirrorResolved.catchphrase
          : resolvedTexts.catchphrase,
        punishLine: resolvedTexts.winTaunt,
        clearLine: mirrorResolved.isRandomMirrorStage
          ? mirrorResolved.clearLine
          : resolvedTexts.lossTaunt,
      };

      const { questions, nextDeck, nextRecentIds } = pickFairMatchQuestions(
        questionDeckStateRef.current.deck,
        GAME_CONFIG.QUESTIONS_PER_MATCH,
        {
          stageNumber: effectiveBoss.stageNumber,
          bossId: assetBossId,
          protagonistId: selectedProtagonistId,
          cooldownCount: questionDeckStateRef.current.recentIds.length,
          seedHint:
            Date.now() ^
            hashStringSeed(`${activeAccount?.username ?? playerName}_${effectiveBoss.id}_${selectedProtagonistId}`),
        },
        questionDeckStateRef.current.recentIds,
      );

      const updatedDeckState: SavedQuestionDeckState = {
        deck: nextDeck,
        recentIds: nextRecentIds,
      };
      questionDeckStateRef.current = updatedDeckState;
      try {
        localStorage.setItem(QUESTION_DECK_STORAGE_KEY, JSON.stringify(updatedDeckState));
      } catch {
        // Ignore storage errors
      }

      const initialDurationMs = getProtagonistQuestionDurationMs(
        effectiveBoss.questionTimeMs,
        selectedProtagonistId,
      );

      const initialState: MathMatchState = {
        boss: effectiveBoss,
        playerProtagonistId: selectedProtagonistId,
        phase: 'COUNTDOWN',
        questions,
        questionIndex: 0,
        questionStartedAt: Date.now(),
        questionDurationMs: initialDurationMs,
        hearts: GAME_CONFIG.INITIAL_HEARTS,
        maxHearts: GAME_CONFIG.INITIAL_HEARTS,
        correctCount: 0,
        streak: 0,
        maxStreak: 0,
        answeredIndex: null,
        activeSkillUsed: false,
        shieldUsed: false,
        healUsed: false,
        eliminatedIndices: [],
        revealData: null,
        missedReview: null,
        wrongReviews: [],
        settlementDetail: null,
        punishHits: 0,
        punishLog: [],
        generatedTaunt: effectiveBoss.punishLine,
        newlyUnlockedNextStage: false,
        firstTimeAllCleared: false,
      };
      setMathMatch(initialState);
      soundFX.playBattleStart();

      const startTimer = setTimeout(() => {
        soundFX.playRoundGo();
        setMathMatch((prev) =>
          prev
            ? {
                ...prev,
                phase: 'QUESTION',
                questionStartedAt: Date.now(),
              }
            : null,
        );
      }, 1600);
      matchTimersRef.current.push(startTimer);
    },
    [
      clearedStageIds,
      bossStats,
      highestUnlockedStage,
      protagonistPunishMap,
      selectedProtagonistId,
      allProtagonistsDefeated,
      assetOverrides,
      activeAccount?.username,
      playerName,
      clearMatchTimers,
    ],
  );

  const handleTriggerActiveAbility = useCallback(() => {
    setMathMatch((prev) => {
      if (!prev || prev.phase !== 'QUESTION' || prev.answeredIndex !== null || prev.activeSkillUsed) {
        return prev;
      }
      const q = prev.questions[prev.questionIndex];
      if (!q) return prev;
      const ability = getProtagonistAbility(prev.playerProtagonistId);
      if (!ability.isActiveSkill) return prev;

      if (ability.kind === 'ELIMINATE_TWO') {
        const wrongIndices = [0, 1, 2, 3].filter((idx) => idx !== q.correctIndex);
        const rng = createTimeSeededRng({
          stageNumber: prev.boss.stageNumber,
          bossId: prev.boss.id,
          protagonistId: prev.playerProtagonistId,
          seedHint: Date.now(),
        });
        const shuffledWrong = [...wrongIndices].sort(() => rng() - 0.5);
        soundFX.playLockIn();
        return {
          ...prev,
          activeSkillUsed: true,
          eliminatedIndices: shuffledWrong.slice(0, 2),
        };
      }

      if (ability.kind === 'TIME_BOOST') {
        const cappedBoost = Math.min(
          GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS,
          ability.activeTimeBoostMs ?? GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS,
        );
        soundFX.playLockIn();
        return {
          ...prev,
          activeSkillUsed: true,
          questionDurationMs: prev.questionDurationMs + cappedBoost,
        };
      }

      if (ability.kind === 'ELIMINATE_AND_TIME') {
        const wrongIndices = [0, 1, 2, 3].filter((idx) => idx !== q.correctIndex);
        const rng = createTimeSeededRng({
          stageNumber: prev.boss.stageNumber,
          bossId: prev.boss.id,
          protagonistId: prev.playerProtagonistId,
          seedHint: Date.now(),
        });
        const shuffledWrong = [...wrongIndices].sort(() => rng() - 0.5);
        const boost = Math.min(
          GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS,
          ability.activeTimeBoostMs ?? 2000,
        );
        soundFX.playLockIn();
        return {
          ...prev,
          activeSkillUsed: true,
          eliminatedIndices: shuffledWrong.slice(0, 1),
          questionDurationMs: Math.min(
            prev.boss.questionTimeMs + GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS,
            prev.questionDurationMs + boost,
          ),
        };
      }

      return prev;
    });
  }, []);

  const handlePunishStrike = useCallback((description?: string) => {
    const cleanDesc = description?.trim();
    setMathMatch((prev) => {
      if (!prev) return null;
      const nextHits = prev.punishHits + 1;
      const fallback =
        DEFAULT_SOLO_HAND_LINES[
          Math.min(nextHits - 1, DEFAULT_SOLO_HAND_LINES.length - 1)
        ] ?? DEFAULT_SOLO_HAND_LINES[0];
      const entry = `第 ${nextHits} 掌：${cleanDesc || fallback}`;
      return {
        ...prev,
        punishHits: nextHits,
        punishLog: [...prev.punishLog, entry],
      };
    });
  }, []);

  const handleToggleMute = () => {
    const nextMuted = !muted;
    soundFX.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted) {
      soundFX.prime();
    }
  };

  const handleSelectProtagonist = (roleId: string) => {
    const nextRole = getProtagonistById(roleId);
    setSelectedProtagonistId(nextRole.id);
  };

  const handleRestartAll = useCallback(() => {
    clearMatchTimers();
    setMathMatch(null);
    setProtagonistPunishMap({});
    setSelectedProtagonistId(DEFAULT_PROTAGONIST.id);
    setShowAllDefeatedScreen(false);
    setShowAllClearCelebration(false);
    setActiveTab('BOSS');
  }, [clearMatchTimers]);

  const handleUpdateAssetSlot = useCallback(
    (characterId: string, slot: GallerySlotKind, override: SlotOverride) => {
      setAssetOverrides((prev) => {
        const next: AllAssetOverrides = {
          ...prev,
          [characterId]: {
            ...(prev[characterId] ?? {}),
            [slot]: override,
          },
        };
        void persistAllAssetOverrides(next);
        return next;
      });
    },
    [],
  );

  const handleResetAssetSlot = useCallback((characterId: string, slot: GallerySlotKind) => {
    setAssetOverrides((prev) => {
      const charOv = { ...(prev[characterId] ?? {}) };
      delete charOv[slot];
      const next = { ...prev };
      if (Object.keys(charOv).length === 0) {
        delete next[characterId];
      } else {
        next[characterId] = charOv;
      }
      void persistAllAssetOverrides(next);
      return next;
    });
  }, []);

  const handleResetCharacterAssets = useCallback((characterId: string) => {
    setAssetOverrides((prev) => {
      const next = { ...prev };
      delete next[characterId];
      void persistAllAssetOverrides(next);
      return next;
    });
  }, []);

  const handleUpdateCharacterTexts = useCallback(
    (characterId: string, texts: CharacterTextConfig) => {
      setAssetOverrides((prev) => {
        const next: AllAssetOverrides = {
          ...prev,
          [characterId]: {
            ...(prev[characterId] ?? {}),
            texts,
          },
        };
        void persistAllAssetOverrides(next);
        return next;
      });
    },
    [],
  );

  const handleResetAllAssetOverrides = useCallback(() => {
    setAssetOverrides({});
    void persistAllAssetOverrides({});
  }, []);

  const handleResetAllState = useCallback(() => {
    clearMatchTimers();
    setMathMatch(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    matchRecordedRef.current = null;
    lastRecordedVictoryRef.current = null;
    clearGuestCelebratedAllClear();
    const freshState: SavedQuestionDeckState = {
      deck: createShuffledQuestionDeck({ seedHint: Date.now() }),
      recentIds: [],
    };
    questionDeckStateRef.current = freshState;
    try {
      localStorage.setItem(QUESTION_DECK_STORAGE_KEY, JSON.stringify(freshState));
    } catch {
      // Ignore
    }
    setSelectedProtagonistId(DEFAULT_PROTAGONIST.id);
    setClearedStageIds([]);
    setBossStats({});
    setStatsBaselineOffset(emptyAggregateStatsTotals());
    setProtagonistPunishMap({});
    setAllDefeatedCount(0);
    setHistory([]);
    setLastDefeatingBossId(GALLERY_BOSS_PROFILES[0]?.id ?? 'boss_mai');
    setShowAllDefeatedScreen(false);
    setShowAllClearCelebration(false);
    setGalleryUnlocked(false);
  }, [clearMatchTimers]);

  const handleLocalAccountsChange = useCallback((accounts: PlayerAccountRecord[]) => {
    setLocalAccounts(accounts);
    saveLocalAccounts(accounts);
  }, []);

  const handleDeleteAccount = useCallback(
    (username: string) => {
      const cleanTarget = username.trim().toLowerCase();
      if (activeAccount && activeAccount.username.toLowerCase() === cleanTarget) {
        try {
          localStorage.removeItem(ACTIVE_ACCOUNT_STORAGE_KEY);
        } catch {}
        setActiveAccount(null);
      }
      setLocalAccounts((prev) => {
        const next = prev.filter((a) => a.username.toLowerCase() !== cleanTarget);
        saveLocalAccounts(next);
        return next;
      });
    },
    [activeAccount],
  );

  const handleAccountLoginSuccess = useCallback((account: PlayerAccountRecord) => {
    skipNextSaveRef.current = true;
    const firstMatch = account.history?.[0];
    lastSyncedMatchSigRef.current = firstMatch
      ? `${firstMatch.id}::${firstMatch.tauntComment}`
      : '';
    try {
      localStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, account.username);
      localStorage.setItem(LAST_USED_USERNAME_KEY, account.username);
    } catch {}
    const normalizedAccountBossStats = normalizeSeparatedBossStats(
      account.bossStats ?? {},
      account.statsSeparatedV2,
    );
    setActiveAccount(account);
    setSelectedProtagonistId(getProtagonistById(account.selectedProtagonistId).id);
    setPlayerName(account.nickname || account.username);
    setBossStats(normalizedAccountBossStats);
    setStatsBaselineOffset(computeStatsBaselineOffset(account, normalizedAccountBossStats));
    setClearedStageIds(deriveInitialClearedStageIds(account));
    setProtagonistPunishMap(account.protagonistPunishMap ?? {});
    setAllDefeatedCount(Math.max(0, Math.round(account.allDefeatedCount ?? 0)));
    const accountHistory = account.history ?? [];
    setHistory(accountHistory);
    setLastDefeatingBossId(deriveLastDefeatingBossId(accountHistory));
    setShowAllDefeatedScreen(false);
    setShowAllClearCelebration(false);
    setActiveTab('BOSS');
  }, []);

  const handleLogoutAccount = useCallback(() => {
    try {
      localStorage.removeItem(ACTIVE_ACCOUNT_STORAGE_KEY);
    } catch {}
    if (liveActiveAccount) {
      const flushRecord: PlayerAccountRecord = {
        ...liveActiveAccount,
        updatedAt: new Date().toISOString(),
      };
      setLocalAccounts((prev) => {
        const next = prev.map((acc) =>
          acc.username.toLowerCase() === flushRecord.username.toLowerCase() ? flushRecord : acc,
        );
        saveLocalAccounts(next);
        return next;
      });
      void syncPlayerToRemoteSheet(flushRecord);
      const latestMatch = flushRecord.history[0];
      if (latestMatch) {
        const sig = `${latestMatch.id}::${latestMatch.tauntComment}`;
        if (sig !== lastSyncedMatchSigRef.current) {
          lastSyncedMatchSigRef.current = sig;
          void syncMatchLogToRemoteSheet(flushRecord, latestMatch);
        }
      }
    }
    const curRoom = mpRoomRef.current;
    if (
      curRoom &&
      curRoom.phase === 'WAITING' &&
      curRoom.hostUid === mpSessionUid &&
      curRoom.guestUid === ''
    ) {
      saveWaitingRoomCode(null);
      void leaveWaitingRoom(curRoom.code, mpSessionUid);
    }
    setActiveRoomCode(null);
    setMpRoom(null);
    clearMatchTimers();
    setMathMatch(null);
    setShowAllDefeatedScreen(false);
    setShowAllClearCelebration(false);
    setDirectMessages([]);
    setDmLoadError(null);
    setLineupWallEntries([]);
    setSentLineupWallEntries([]);
    setOpenDmRequest(null);
    void removePresence(mpSessionUid);
    setActiveAccount(null);
  }, [liveActiveAccount, clearMatchTimers, mpSessionUid]);

  const requestSheetConfirm = useCallback((req: SheetConfirmRequest) => {
    setConfirmError(null);
    setPendingSheetConfirm(req);
  }, []);

  const handleConfirmSheetAction = useCallback(async () => {
    if (!pendingSheetConfirm) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      await pendingSheetConfirm.onConfirm();
      setPendingSheetConfirm(null);
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : '執行試算表寫入時發生錯誤。');
    } finally {
      setConfirmBusy(false);
    }
  }, [pendingSheetConfirm]);

  if (!activeAccount) {
    return (
      <StartAuthScreen
        localAccounts={localAccounts}
        onLocalAccountsChange={handleLocalAccountsChange}
        onLoginSuccess={handleAccountLoginSuccess}
      />
    );
  }

  const handlePokeOnlinePlayer = (target: MultiplayerPresence) => {
    if (!target.uid || target.uid === mpSessionUid) return;
    const now = Date.now();
    setPokeNowMs(now);
    setPokedCooldownMap((prev) => ({
      ...prev,
      [target.uid]: now + 8000,
    }));
    const waitingCode = mpRoom && mpRoom.phase === 'WAITING' ? mpRoom.code : '';
    void sendPokeInvite({
      fromUid: mpSessionUid,
      fromName: playerName,
      fromProtagonistId: selectedProtagonistId,
      toUid: target.uid,
      toName: target.displayName,
      roomCode: waitingCode,
    }).catch(() => {});
  };

  const handleAcceptPokeInvite = (poke: MultiplayerPoke) => {
    setIncomingPokes((prev) => prev.filter((item) => item.id !== poke.id));
    void respondToPokeInvite(poke.id, 'ACCEPTED').catch(() => {});

    const curProtagDefeated =
      allProtagonistsDefeated || (protagonistPunishMap[selectedProtagonistId] ?? 'NORMAL') !== 'NORMAL';

    if (poke.roomCode && !curProtagDefeated) {
      void joinMatchRoom({
        roomCode: poke.roomCode,
        guestUid: mpSessionUid,
        guestAccountKey: myAccountKey,
        guestName: playerName,
        guestSocialHandle: liveActiveAccount?.instagram ?? '',
        guestProtagonistId: selectedProtagonistId,
      })
        .then((joinedRoom) => {
          soundFX.prime();
          mpRecordedRoomRef.current = null;
          mpRecordedLossRoomRef.current = null;
          mpRecordedWinStatRoomRef.current = null;
          mpRecordedLossStatRoomRef.current = null;
          mpRecordedH2hRoomRef.current = null;
          mpRecordedPunishSyncRef.current = null;
          mpSyncedLineupSheetRoomRef.current = null;
          mpQuestionAnchorRef.current = null;
          mpWrongReviewsRef.current = [];
          setMpWrongReviews([]);
          setMpPendingAnswer(null);
          setMpActionError(null);
          setMpHeadToHead(null);
          mpRecordedWrongKeysRef.current.clear();
          setMpRoom(joinedRoom);
          setActiveRoomCode(joinedRoom.code);
          setActiveTab('MULTIPLAYER');
        })
        .catch(() => {
          setActiveTab('MULTIPLAYER');
        });
      return;
    }

    setActiveTab('MULTIPLAYER');
  };

  const handleDismissPokeInvite = (poke: MultiplayerPoke) => {
    setIncomingPokes((prev) => prev.filter((item) => item.id !== poke.id));
    void respondToPokeInvite(poke.id, 'DISMISSED').catch(() => {});
  };

  const handleSendDirectMessage = async (target: DmPartnerTarget, text: string) => {
    const sent = await sendDirectMessage({
      fromUid: mpSessionUid,
      fromAccountKey: myAccountKey,
      fromName: playerName,
      fromProtagonistId: selectedProtagonistId,
      toUid: target.uid,
      toAccountKey: target.accountKey,
      toName: target.displayName,
      text,
    });
    seenDmIdsRef.current.add(sent.id);
    setDmLoadError(null);
    setDirectMessages((prev) => {
      if (prev.some((m) => m.id === sent.id)) return prev;
      return [...prev, sent];
    });
  };

  const handleMarkDirectMessagesRead = (msgIds: string[]) => {
    if (msgIds.length === 0) return;
    const idSet = new Set(msgIds);
    setDirectMessages((prev) =>
      prev.map((m) => (idSet.has(m.id) ? { ...m, isRead: true } : m)),
    );
    void markDirectMessagesRead(msgIds);
  };

  const handleOpenDmWithPlayer = (target: MultiplayerPresence) => {
    if (
      !target.uid ||
      target.uid === mpSessionUid ||
      (myAccountKey && target.accountKey && target.accountKey === myAccountKey)
    ) {
      return;
    }
    setOpenDmRequest({
      partner: {
        uid: target.uid,
        accountKey: target.accountKey,
        displayName: target.displayName,
        protagonistId: target.protagonistId,
      },
      nonce: Date.now() + Math.floor(Math.random() * 1000),
    });
  };

  const pokeOverlayNode = (
    <PokeDockAndToast
      sessionUid={mpSessionUid}
      myAccountKey={myAccountKey}
      onlinePlayers={globalOnlinePlayers}
      incomingPokes={incomingPokes}
      directMessages={directMessages}
      dmLoadError={dmLoadError}
      pokedCooldownMap={pokedCooldownMap}
      nowMs={pokeNowMs}
      isActivelyPlaying={isActivelyPlaying}
      assetOverrides={assetOverrides}
      openDmRequest={openDmRequest}
      onPokePlayer={handlePokeOnlinePlayer}
      onAcceptPoke={handleAcceptPokeInvite}
      onDismissPoke={handleDismissPokeInvite}
      onSendDm={handleSendDirectMessage}
      onMarkDmRead={handleMarkDirectMessagesRead}
    />
  );

  // =========================================================
  // ACTIVE MULTIPLAYER MATCH VIEWS
  // =========================================================
  if (mpRoom && mpRoom.phase !== 'WAITING' && mpRoom.guestUid !== '') {
    const isHost = mpRoom.hostUid === mpSessionUid;
    const mySlot = isHost ? mpRoom.host : mpRoom.guest;
    const oppSlot = isHost ? mpRoom.guest : mpRoom.host;
    const myRole =
      resolvedProtagonists.find((r) => r.id === mySlot.protagonistId) ?? selectedProtagonist;
    const oppRole =
      resolvedProtagonists.find((r) => r.id === oppSlot.protagonistId) ?? resolvedDefaultProtagonist;
    const myAbility = getProtagonistAbility(myRole.id);
    const oppAbility = getProtagonistAbility(oppRole.id);
    const myTexts = resolveCharacterTexts(myRole.id, assetOverrides);

    if (mpRoom.phase === 'PUNISHMENT') {
      const isWinner = mpRoom.winnerUid === mpSessionUid;
      const winnerRole =
        mpRoom.winnerUid === mpRoom.hostUid
          ? resolvedProtagonists.find((r) => r.id === mpRoom.host.protagonistId) ??
            resolvedDefaultProtagonist
          : resolvedProtagonists.find((r) => r.id === mpRoom.guest.protagonistId) ??
            resolvedDefaultProtagonist;
      const loserRole =
        mpRoom.loserUid === mpRoom.hostUid
          ? resolvedProtagonists.find((r) => r.id === mpRoom.host.protagonistId) ??
            resolvedDefaultProtagonist
          : resolvedProtagonists.find((r) => r.id === mpRoom.guest.protagonistId) ??
            resolvedDefaultProtagonist;
      const winnerSlot = mpRoom.winnerUid === mpRoom.hostUid ? mpRoom.host : mpRoom.guest;
      const loserSlot = mpRoom.loserUid === mpRoom.hostUid ? mpRoom.host : mpRoom.guest;
      const loserTexts = resolveCharacterTexts(loserRole.id, assetOverrides);
      const isUltimate = mpRoom.settlement.isUltimateDefeat;
      const rearAsset = isUltimate ? loserRole.specialPunish : loserRole.rearPunish;
      const rearClass = isUltimate ? loserRole.specialPunishClass : loserRole.punishClass;

      const failedIdx = Math.max(0, mpRoom.settlement.failedQuestionIndex);
      const failedQ = buildTriviaQuestionFromSync(
        mpRoom.questionIds[failedIdx] ?? '',
        mpRoom.questionOrders[failedIdx] ?? '0,1,2,3',
      );
      const missedReview: MissedQuestionReview | null =
        !isWinner && failedQ
          ? {
              question: failedQ,
              questionNumber: failedIdx + 1,
              selectedOptionIndex: loserSlot.answeredIndex >= 0 ? loserSlot.answeredIndex : null,
              formattedExplanation: formatQuestionExplanation(failedQ, true, null),
            }
          : null;

      const punishAnchor = mpPunishAnchorRef.current;
      const punishAutoTakeover = mpPunishAutoTakeover;
      const punishRemainSec = punishAnchor
        ? Math.max(
            0,
            Math.ceil(
              (MP_PUNISH_IDLE_TIMEOUT_MS - Math.max(0, nowMs - punishAnchor.activityAtMs)) / 1000,
            ),
          )
        : Math.round(MP_PUNISH_IDLE_TIMEOUT_MS / 1000);
      const mpPunishPresets = [
        `「啪～」${winnerSlot.name}親手落下一記羞恥輕拍，這下得記住教訓囉！`,
        `「啪～」隔著內褲拍得紅撲撲的，下次對決可別再失誤啦♪`,
        `「這題算錯實在太可惜了呢～再補上這掌讓你徹底長記性！」`,
        `「最後一掌啪地落定！快去複習剛才讓你出糗的錯題詳解吧♪」`,
      ];

      return (
        <div className="min-h-screen bg-[#0B1221]">
          <PunishmentStage
            punisherName={winnerSlot.name}
            victimName={loserSlot.name}
            victimAvatar={loserRole.awkwardAvatar}
            teacherTauntImage={winnerRole.avatar}
            victimAvatarClass={loserRole.awkwardClass}
            teacherTauntClass={winnerRole.avatarClass}
            rearSceneImage={rearAsset.image}
            rearSceneClass={rearClass}
            buttockTarget={{ cx: rearAsset.cx, cy: rearAsset.cy }}
            hits={mpRoom.punishHits}
            maxHits={mpRoom.settlement.targetPunishHits || GAME_CONFIG.MAX_PUNISH_HITS}
            punishLog={mpRoom.punishLog}
            settlementDetail={{
              heartsRemaining: 0,
              correctCount: loserSlot.correctCount,
              totalQuestions: GAME_CONFIG.QUESTIONS_PER_MATCH,
              failedQuestionIndex: failedIdx,
              isTrapFailure: mpRoom.settlement.isTrapFailure,
              isEarlyFailure: mpRoom.settlement.isEarlyFailure,
              isUltimateDefeat: isUltimate,
              ultimateReason: mpRoom.settlement.isTrapFailure
                ? 'TRAP_QUESTION'
                : mpRoom.settlement.isEarlyFailure
                  ? 'EARLY_DEFEAT'
                  : undefined,
            }}
            bossPunishLine="「在 1v1 對決中落敗了呢！乖乖接好這頓打屁股懲罰吧！」"
            victimSpeechLine={loserTexts.lossTaunt || myTexts.lossTaunt}
            presetDescriptions={mpPunishPresets}
            missedReview={missedReview}
            wrongReviews={!isWinner ? mpWrongReviews : []}
            allProtagonistsDefeated={!isWinner && allProtagonistsDefeated}
            autoStrikeEnabled={false}
            canManualStrike={isWinner && !punishAutoTakeover}
            isMultiplayerMode={true}
            isMultiplayerWinnerView={isWinner}
            multiplayerRemainSec={punishRemainSec}
            isAutoTakeoverActive={punishAutoTakeover}
            backButtonLabel="檢視對戰結算"
            onStrike={(desc) => {
              if (isWinner || punishAutoTakeover) {
                void deliverMultiplayerPunishStrike(
                  mpRoom.code,
                  desc || `「啪～」第 ${mpRoom.punishHits + 1} 掌落定！`,
                );
              }
            }}
            onBackToLobby={() => {
              const shouldLineup = Boolean(mpRoom.loserAllDefeated || (!isWinner && allProtagonistsDefeated));
              void completeMultiplayerPunishment(mpRoom.code, shouldLineup);
            }}
          />
          {pokeOverlayNode}
        </div>
      );
    }

    if (mpRoom.phase === 'LINEUP_PUNISH') {
      const isWinner = mpRoom.winnerUid === mpSessionUid;
      const winnerRole =
        mpRoom.winnerUid === mpRoom.hostUid
          ? resolvedProtagonists.find((r) => r.id === mpRoom.host.protagonistId) ??
            resolvedDefaultProtagonist
          : resolvedProtagonists.find((r) => r.id === mpRoom.guest.protagonistId) ??
            resolvedDefaultProtagonist;
      const winnerSlot = mpRoom.winnerUid === mpRoom.hostUid ? mpRoom.host : mpRoom.guest;
      const loserSlot = mpRoom.loserUid === mpRoom.hostUid ? mpRoom.host : mpRoom.guest;
      const loserRole =
        mpRoom.loserUid === mpRoom.hostUid
          ? resolvedProtagonists.find((r) => r.id === mpRoom.host.protagonistId) ??
            resolvedDefaultProtagonist
          : resolvedProtagonists.find((r) => r.id === mpRoom.guest.protagonistId) ??
            resolvedDefaultProtagonist;
      const winnerKey =
        mpRoom.winnerUid === mpRoom.hostUid ? mpRoom.hostAccountKey : mpRoom.guestAccountKey;
      const loserKey =
        mpRoom.loserUid === mpRoom.hostUid ? mpRoom.hostAccountKey : mpRoom.guestAccountKey;
      const lineupAnchor = mpLineupAnchorRef.current;
      const isAutoTakeover = Boolean(lineupAnchor?.autoTakeover);
      const remainSec = lineupAnchor
        ? Math.max(
            0,
            Math.ceil(
              (MP_LINEUP_IDLE_TIMEOUT_MS - Math.max(0, nowMs - lineupAnchor.activityAtMs)) / 1000,
            ),
          )
        : 60;

      return (
        <div className="min-h-screen bg-[#0B1221]">
          <MultiplayerLineupPunishView
            isWinner={isWinner}
            winnerName={winnerSlot.name}
            winnerAvatar={winnerRole.avatar}
            winnerAvatarClass={winnerRole.avatarClass}
            loserName={loserSlot.name}
            protagonists={resolvedProtagonists}
            punishMap={!isWinner ? protagonistPunishMap : undefined}
            syncedHits={mpRoom.lineupHits}
            syncedMessage={mpRoom.lineupMessage}
            remainSec={remainSec}
            isAutoTakeover={isAutoTakeover}
            onDeliverStrike={(message) => {
              if (isWinner || isAutoTakeover) {
                void deliverLineupPunishStrike(mpRoom.code, message);
              }
            }}
            onComplete={(finalMessage) => {
              const safeMsg =
                finalMessage.trim() || mpRoom.lineupMessage || LINEUP_PRESET_MESSAGES[0];
              if (winnerKey && loserKey) {
                const entryId = `${mpRoom.code}_${loserKey}`;
                const nowTime = Date.now();
                const wallPayload: LineupWallEntry = {
                  id: entryId,
                  roomCode: mpRoom.code,
                  targetAccountKey: loserKey,
                  targetName: loserSlot.name,
                  targetProtagonistId: loserRole.id,
                  fromAccountKey: winnerKey,
                  fromName: winnerSlot.name,
                  fromProtagonistId: winnerRole.id,
                  message: safeMsg,
                  createdAtMs: nowTime,
                };
                if (isWinner) {
                  setSentLineupWallEntries((prev) =>
                    prev.some((e) => e.id === entryId) ? prev : [wallPayload, ...prev],
                  );
                } else {
                  setLineupWallEntries((prev) =>
                    prev.some((e) => e.id === entryId) ? prev : [wallPayload, ...prev],
                  );
                }
                void recordLineupWallEntry({
                  roomCode: mpRoom.code,
                  targetAccountKey: loserKey,
                  targetName: loserSlot.name,
                  targetProtagonistId: loserRole.id,
                  fromAccountKey: winnerKey,
                  fromName: winnerSlot.name,
                  fromProtagonistId: winnerRole.id,
                  message: safeMsg,
                });
                if (
                  (isWinner || isAutoTakeover) &&
                  mpSyncedLineupSheetRoomRef.current !== mpRoom.code
                ) {
                  mpSyncedLineupSheetRoomRef.current = mpRoom.code;
                  const sheetEntry: SheetLineupLogEntry = {
                    id: entryId,
                    recordedAt: new Date(nowTime).toLocaleString('zh-TW', { hour12: false }),
                    roomCode: mpRoom.code,
                    fromAccountKey: winnerKey,
                    fromName: winnerSlot.name,
                    fromProtagonistId: winnerRole.id,
                    targetAccountKey: loserKey,
                    targetName: loserSlot.name,
                    targetProtagonistId: loserRole.id,
                    message: safeMsg,
                    createdAtMs: nowTime,
                  };
                  void syncLineupLogToRemoteSheet(sheetEntry);
                }
                void recordHeadToHeadResult({
                  roomCode: mpRoom.code,
                  accountA: mpRoom.hostAccountKey,
                  accountB: mpRoom.guestAccountKey,
                  winnerAccount: winnerKey,
                  loserAccount: loserKey,
                  isTie: false,
                  isLineupPunish: true,
                });
              }
              void completeLineupPunishment(mpRoom.code, safeMsg);
            }}
          />
          {pokeOverlayNode}
        </div>
      );
    }

    if (mpRoom.phase === 'SUMMARY') {
      const outcome: 'WIN' | 'LOSS' | 'TIE' =
        mpRoom.endReason === 'COMPLETED_TIE'
          ? 'TIE'
          : mpRoom.winnerUid === mpSessionUid
            ? 'WIN'
            : 'LOSS';

      const resetRoomClientState = () => {
        mpRecordedRoomRef.current = null;
        mpRecordedLossRoomRef.current = null;
        mpRecordedWinStatRoomRef.current = null;
        mpRecordedLossStatRoomRef.current = null;
        mpRecordedH2hRoomRef.current = null;
        mpRecordedPunishSyncRef.current = null;
        mpSyncedLineupSheetRoomRef.current = null;
        mpQuestionAnchorRef.current = null;
        mpWrongReviewsRef.current = [];
        setMpWrongReviews([]);
        setMpPendingAnswer(null);
        setMpActionError(null);
        setMpHeadToHead(null);
        mpRecordedWrongKeysRef.current.clear();
      };

      const canUseRematchProtagonist = (protagId: string) => {
        if (!protagId) return false;
        if ((protagonistPunishMap[protagId] ?? 'NORMAL') !== 'NORMAL') return false;
        if (outcome === 'LOSS' && protagId === mySlot.protagonistId) {
          const hasOtherAvailable = PROTAGONIST_ROLES.some(
            (r) =>
              r.id !== mySlot.protagonistId &&
              (protagonistPunishMap[r.id] ?? 'NORMAL') === 'NORMAL',
          );
          if (hasOtherAvailable) return false;
        }
        return true;
      };

      const handleRequestRematch = async (protagId: string) => {
        if (mpRematchBusy || allProtagonistsDefeated || !canUseRematchProtagonist(protagId)) return;
        setMpRematchBusy(true);
        try {
          const oldCode = mpRoom.code;
          const newRoom = await createMatchRoom({
            hostUid: mpSessionUid,
            hostAccountKey: myAccountKey,
            hostName: playerName,
            hostSocialHandle: liveActiveAccount?.instagram ?? '',
            hostProtagonistId: protagId,
            isPublic: false,
            preset: {
              id:
                mpRoom.baseQuestionTimeMs === 8000
                  ? 'EXTREME_8S'
                  : mpRoom.baseQuestionTimeMs === 10000
                    ? 'FAST_10S'
                    : 'BASIC_12S',
              label: `${Math.round(mpRoom.baseQuestionTimeMs / 1000)} 秒一題`,
              baseQuestionTimeMs: mpRoom.baseQuestionTimeMs,
              difficultyStage: mpRoom.difficultyStage,
            },
            roundNumber: Math.min(999, (mpRoom.roundNumber || 1) + 1),
          });
          await setRematchRoomCode(oldCode, newRoom.code);
          soundFX.prime();
          resetRoomClientState();
          setMpRoom(newRoom);
          setActiveRoomCode(newRoom.code);
          setActiveTab('MULTIPLAYER');
        } catch (err) {
          setMpActionError(err instanceof Error ? err.message : '建立再戰房間失敗');
        } finally {
          setMpRematchBusy(false);
        }
      };

      const handleJoinRematch = async (targetRoomCode: string, protagId: string) => {
        if (mpRematchBusy || allProtagonistsDefeated || !canUseRematchProtagonist(protagId)) return;
        setMpRematchBusy(true);
        try {
          const joined = await joinMatchRoom({
            roomCode: targetRoomCode,
            guestUid: mpSessionUid,
            guestAccountKey: myAccountKey,
            guestName: playerName,
            guestSocialHandle: liveActiveAccount?.instagram ?? '',
            guestProtagonistId: protagId,
          });
          soundFX.prime();
          resetRoomClientState();
          setMpRoom(joined);
          setActiveRoomCode(joined.code);
          setActiveTab('MULTIPLAYER');
        } catch (err) {
          setMpActionError(err instanceof Error ? err.message : '加入再戰房間失敗');
        } finally {
          setMpRematchBusy(false);
        }
      };

      return (
        <div className="min-h-screen bg-[#0B1221]">
          <MatchSummaryView
            multiplayerSummary={{
              roomCode: mpRoom.code,
              outcome,
              endReason: mpRoom.endReason,
              totalQuestions: GAME_CONFIG.QUESTIONS_PER_MATCH,
              myName: mySlot.name,
              myAvatar: myRole.avatar,
              myAvatarClass: myRole.avatarClass,
              myProtagonistId: mySlot.protagonistId,
              myHearts: mySlot.hearts,
              myCorrect: mySlot.correctCount,
              oppName: oppSlot.name,
              oppAvatar: oppRole.avatar,
              oppAvatarClass: oppRole.avatarClass,
              oppHearts: oppSlot.hearts,
              oppCorrect: oppSlot.correctCount,
              lineupMessage: mpRoom.loserAllDefeated ? mpRoom.lineupMessage : undefined,
              wrongReviews: mpWrongReviews,
              rematchRoomCode: mpRoom.rematchRoomCode || undefined,
              rematchBusy: mpRematchBusy,
              protagonistOptions: resolvedProtagonists.map((r) => ({
                id: r.id,
                name: r.name,
                avatar: r.avatar,
                avatarClass: r.avatarClass,
              })),
              selectedProtagonistId,
              protagonistPunishMap,
              allProtagonistsDefeated,
              onSelectProtagonist: (id) => handleSelectProtagonist(id),
              onRequestRematch: (protagId) => {
                void handleRequestRematch(protagId);
              },
              onJoinRematch: (code, protagId) => {
                void handleJoinRematch(code, protagId);
              },
              onGoToAllDefeated: () => {
                setActiveRoomCode(null);
                setMpRoom(null);
                resetRoomClientState();
                setShowAllDefeatedScreen(true);
                setActiveTab('BOSS');
              },
              onBackToMultiplayerLobby: () => {
                setActiveRoomCode(null);
                setMpRoom(null);
                resetRoomClientState();
                setActiveTab('MULTIPLAYER');
              },
            }}
          />
          {pokeOverlayNode}
        </div>
      );
    }

    const currentQ = buildTriviaQuestionFromSync(
      mpRoom.questionIds[mpRoom.questionIndex] ?? '',
      mpRoom.questionOrders[mpRoom.questionIndex] ?? '0,1,2,3',
    );
    const mpElapsedMs = Math.max(0, nowMs - mpLocalQuestionStartMs);
    const myRemainingMs =
      mpRoom.phase === 'QUESTION'
        ? Math.max(
            0,
            Math.min(mySlot.questionDurationMs, mySlot.questionDurationMs - mpElapsedMs),
          )
        : mySlot.questionDurationMs;
    const oppRemainingMs =
      mpRoom.phase === 'QUESTION'
        ? Math.max(
            0,
            Math.min(oppSlot.questionDurationMs, oppSlot.questionDurationMs - mpElapsedMs),
          )
        : oppSlot.questionDurationMs;

    const mpRevealData =
      mpRoom.phase === 'REVEAL' && currentQ
        ? {
            correctIndex: mpRoom.revealCorrectIndex,
            explanation: formatQuestionExplanation(
              currentQ,
              mySlot.answeredIndex !== mpRoom.revealCorrectIndex,
              null,
            ),
            isCorrect: mySlot.answeredIndex === mpRoom.revealCorrectIndex,
            wasTimeout: mySlot.answeredIndex === -2,
            shieldBlocked: mySlot.lastOutcomeTag === 'SHIELD_BLOCK',
            healedHeart: mySlot.lastOutcomeTag === 'STREAK_HEAL',
            triggeredImmediateFail: mySlot.lastOutcomeTag === 'TRAP_FAIL',
          }
        : null;

    const mpQuestionKey = `${mpRoom.code}_Q${mpRoom.questionIndex}`;
    const pendingOptForThisQ =
      mpRoom.phase === 'QUESTION' &&
      mySlot.answeredIndex === -1 &&
      mpPendingAnswer?.sig === mpQuestionKey
        ? mpPendingAnswer.index
        : null;

    const myFighter: ArenaProtagonist = {
      name: mySlot.name,
      tagline: myRole.tagline,
      socialHandle: mySlot.socialHandle || undefined,
      avatar: myRole.avatar,
      avatarClass: myRole.avatarClass,
      hearts: mySlot.hearts,
      maxHearts: GAME_CONFIG.INITIAL_HEARTS,
      correctCount: mySlot.correctCount,
      streak: mySlot.streak,
      maxStreak: mySlot.maxStreak,
      answeredIndex:
        mySlot.answeredIndex >= 0 ? mySlot.answeredIndex : pendingOptForThisQ,
      ability: myAbility,
      activeSkillUsed: mySlot.activeSkillUsed,
      shieldUsed: mySlot.shieldUsed,
      healUsed: mySlot.healUsed,
    };

    const arenaOpponent: ArenaOpponent = {
      name: oppSlot.name,
      tagline: oppRole.tagline,
      socialHandle: oppSlot.socialHandle || undefined,
      avatar: oppRole.avatar,
      avatarClass: oppRole.avatarClass,
      hearts: oppSlot.hearts,
      maxHearts: GAME_CONFIG.INITIAL_HEARTS,
      correctCount: oppSlot.correctCount,
      streak: oppSlot.streak,
      remainingMs: oppRemainingMs,
      questionDurationMs: oppSlot.questionDurationMs,
      answered: oppSlot.answeredIndex !== -1,
      timedOut: oppSlot.answeredIndex === -2,
      answeredIndex:
        mpRoom.phase === 'REVEAL' && oppSlot.answeredIndex >= 0
          ? oppSlot.answeredIndex
          : null,
      lastOutcomeTag: mpRoom.phase === 'REVEAL' ? oppSlot.lastOutcomeTag : '',
      abilityName: oppAbility.name,
      activeSkillUsed: oppSlot.activeSkillUsed,
    };

    const placeholderTeacher: ArenaTeacher = {
      name: oppSlot.name,
      title: '1v1 連線對決',
      city: `房號 #${mpRoom.code}`,
      stageNumber: mpRoom.difficultyStage,
      avatar: oppRole.avatar,
      avatarClass: oppRole.avatarClass,
      comment: '',
    };

    return (
      <div className="min-h-screen bg-[#0B1221]">
        {mpActionError && (
          <div className="mx-auto max-w-4xl px-4 pt-4">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/60 bg-rose-950/70 px-4 py-2.5 text-xs font-bold text-rose-100">
              <span>{mpActionError}</span>
              <button
                type="button"
                onClick={() => setMpActionError(null)}
                className="rounded border border-rose-400/40 bg-rose-900/60 px-2 py-0.5 text-[11px] text-rose-100 hover:bg-rose-800"
              >
                關閉
              </button>
            </div>
          </div>
        )}
        <QuizBattleArena
          phase={mpRoom.phase}
          questionIndex={mpRoom.questionIndex}
          totalQuestions={GAME_CONFIG.QUESTIONS_PER_MATCH}
          remainingMs={myRemainingMs}
          questionDurationMs={mySlot.questionDurationMs}
          question={currentQ}
          eliminatedIndices={mpEliminatedIndices}
          revealData={mpRevealData}
          protagonist={myFighter}
          teacher={placeholderTeacher}
          opponent={arenaOpponent}
          roomCode={mpRoom.code}
          headToHead={mpHeadToHead}
          onSelectAnswer={(idx) => {
            if (
              mpRoom.phase !== 'QUESTION' ||
              mySlot.answeredIndex !== -1 ||
              pendingOptForThisQ !== null
            ) {
              return;
            }
            soundFX.playLockIn();
            setMpActionError(null);
            setMpPendingAnswer({ sig: mpQuestionKey, index: idx });
            const elapsed = Math.max(0, Date.now() - mpLocalQuestionStartMs);
            const rem = Math.max(0, mySlot.questionDurationMs - elapsed);
            void submitMatchAnswer(mpRoom.code, mpSessionUid, idx, rem).catch((err) => {
              setMpPendingAnswer((prev) => (prev?.sig === mpQuestionKey ? null : prev));
              setMpActionError(
                err instanceof Error
                  ? `送出答案失敗，請重新點選（${err.message.slice(0, 80)}）`
                  : '送出答案失敗，請重新點選',
              );
            });
          }}
          onTriggerActiveAbility={() => {
            if (!currentQ || mySlot.activeSkillUsed || mySlot.answeredIndex !== -1) return;
            soundFX.playLockIn();
            setMpActionError(null);
            if (myAbility.kind === 'ELIMINATE_TWO' || myAbility.kind === 'ELIMINATE_AND_TIME') {
              const wrongIndices = [0, 1, 2, 3].filter((idx) => idx !== currentQ.correctIndex);
              const rng = createTimeSeededRng({ seedHint: Date.now() });
              const picked = [...wrongIndices]
                .sort(() => rng() - 0.5)
                .slice(0, myAbility.kind === 'ELIMINATE_TWO' ? 2 : 1);
              setMpEliminatedIndices(picked);
            }
            void triggerPlayerActiveAbility(mpRoom.code, mpSessionUid).catch((err) => {
              setMpActionError(
                err instanceof Error
                  ? `發動技能失敗（${err.message.slice(0, 80)}）`
                  : '發動技能失敗',
              );
            });
          }}
          onAdvanceReveal={() =>
            void advanceNextOrFinalizeMatch(mpRoom.code).catch((err) => {
              setMpActionError(
                err instanceof Error
                  ? `推進下一題失敗（${err.message.slice(0, 80)}）`
                  : '推進下一題失敗',
              );
            })
          }
        />
        {pokeOverlayNode}
      </div>
    );
  }

  // =========================================================
  // ACTIVE SOLO MATCH VIEWS
  // =========================================================
  if (mathMatch) {
    const assetBossId = mathMatch.boss.appearanceBossId ?? mathMatch.boss.id;
    const bossAssets = resolveBossAssetsWithOverrides(assetBossId, assetOverrides);
    const matchProtag =
      resolvedProtagonists.find((r) => r.id === mathMatch.playerProtagonistId) ??
      selectedProtagonist;
    const playerTexts = resolveCharacterTexts(matchProtag.id, assetOverrides);
    const ability = getProtagonistAbility(matchProtag.id);

    if (mathMatch.phase === 'PUNISHMENT') {
      const isUltimate = Boolean(mathMatch.settlementDetail?.isUltimateDefeat);
      const rearAsset = isUltimate ? matchProtag.specialPunish : matchProtag.rearPunish;
      const rearClass = isUltimate
        ? matchProtag.specialPunishClass
        : matchProtag.punishClass;

      return (
        <div className="min-h-screen bg-[#0B1221]">
          <PunishmentStage
            punisherName={mathMatch.boss.name}
            victimName={playerName}
            victimAvatar={matchProtag.awkwardAvatar}
            teacherTauntImage={bossAssets.tauntImage}
            victimAvatarClass={matchProtag.awkwardClass}
            teacherTauntClass={bossAssets.tauntClass}
            rearSceneImage={rearAsset.image}
            rearSceneClass={rearClass}
            buttockTarget={{ cx: rearAsset.cx, cy: rearAsset.cy }}
            hits={mathMatch.punishHits}
            maxHits={
              isUltimate ? GAME_CONFIG.ULTIMATE_PUNISH_HITS : GAME_CONFIG.MAX_PUNISH_HITS
            }
            punishLog={mathMatch.punishLog}
            settlementDetail={mathMatch.settlementDetail}
            bossPunishLine={mathMatch.generatedTaunt}
            victimSpeechLine={playerTexts.lossTaunt}
            presetDescriptions={getRolePunishPresets(
              mathMatch.boss.appearanceBossId ?? mathMatch.boss.id,
              true,
            )}
            missedReview={mathMatch.missedReview}
            wrongReviews={mathMatch.wrongReviews}
            allProtagonistsDefeated={allProtagonistsDefeated}
            onStrike={handlePunishStrike}
            onBackToLobby={() => {
              clearMatchTimers();
              setMathMatch(null);
            }}
          />
          {pokeOverlayNode}
        </div>
      );
    }

    if (mathMatch.phase === 'SUMMARY') {
      const nextBoss =
        BOSS_PROFILES.find((b) => b.stageNumber === mathMatch.boss.stageNumber + 1) ?? null;
      return (
        <div className="min-h-screen bg-[#0B1221]">
          <MatchSummaryView
            boss={mathMatch.boss}
            nextBoss={nextBoss}
            protagonistName={playerName}
            protagonistAvatar={matchProtag.avatar}
            protagonistAvatarClass={matchProtag.avatarClass}
            teacherAvatar={bossAssets.awkwardAvatar}
            teacherAvatarClass={bossAssets.awkwardClass}
            teacherClearLine={mathMatch.boss.clearLine}
            correctCount={mathMatch.correctCount}
            totalQuestions={mathMatch.questions.length}
            maxStreak={mathMatch.maxStreak}
            heartsRemaining={mathMatch.hearts}
            maxHearts={mathMatch.maxHearts}
            newlyUnlockedNextStage={mathMatch.newlyUnlockedNextStage}
            wrongReviews={mathMatch.wrongReviews}
            onChallengeNextStage={
              nextBoss
                ? () => {
                    startBossMatch(nextBoss);
                  }
                : undefined
            }
            onRematch={() =>
              startBossMatch(
                BOSS_PROFILES.find((b) => b.id === mathMatch.boss.id) ?? mathMatch.boss,
              )
            }
            onBackToLobby={() => {
              clearMatchTimers();
              setShowAllClearCelebration(false);
              setMathMatch(null);
            }}
          />
          {showAllClearCelebration && (
            <AllStagesClearedCelebration
              playerName={playerName}
              championRole={matchProtag}
              protagonists={resolvedProtagonists}
              totalStages={BOSS_PROFILES.length}
              finalStageCorrectCount={mathMatch.correctCount}
              finalStageTotalQuestions={mathMatch.questions.length}
              finalStageHearts={mathMatch.hearts}
              finalStageMaxHearts={mathMatch.maxHearts}
              onContinueToSummary={() => setShowAllClearCelebration(false)}
            />
          )}
          {pokeOverlayNode}
        </div>
      );
    }

    const q = mathMatch.questions[mathMatch.questionIndex];
    const remainingMs =
      mathMatch.phase === 'QUESTION'
        ? Math.max(
            0,
            Math.min(
              mathMatch.questionDurationMs,
              mathMatch.questionDurationMs - (nowMs - mathMatch.questionStartedAt),
            ),
          )
        : mathMatch.questionDurationMs;

    const protagonistFighter: ArenaProtagonist = {
      name: playerName,
      tagline: matchProtag.tagline,
      socialHandle: liveActiveAccount?.instagram?.trim() || undefined,
      avatar: matchProtag.avatar,
      avatarClass: matchProtag.avatarClass,
      hearts: mathMatch.hearts,
      maxHearts: mathMatch.maxHearts,
      correctCount: mathMatch.correctCount,
      streak: mathMatch.streak,
      maxStreak: mathMatch.maxStreak,
      answeredIndex: mathMatch.answeredIndex,
      ability,
      activeSkillUsed: mathMatch.activeSkillUsed,
      shieldUsed: mathMatch.shieldUsed,
      healUsed: mathMatch.healUsed,
    };

    const teacherFighter: ArenaTeacher = {
      name: mathMatch.boss.name,
      title: mathMatch.boss.title,
      city: mathMatch.boss.city,
      stageNumber: mathMatch.boss.stageNumber,
      avatar: bossAssets.avatar,
      avatarClass: bossAssets.avatarClass,
      comment: getShortBossBattleComment(assetBossId, mathMatch.phase, q?.isTrapWarning),
    };

    return (
      <div className="min-h-screen bg-[#0B1221]">
        <QuizBattleArena
          phase={mathMatch.phase}
          questionIndex={mathMatch.questionIndex}
          totalQuestions={mathMatch.questions.length}
          remainingMs={remainingMs}
          questionDurationMs={mathMatch.questionDurationMs}
          question={q ?? null}
          eliminatedIndices={mathMatch.eliminatedIndices}
          revealData={mathMatch.revealData}
          protagonist={protagonistFighter}
          teacher={teacherFighter}
          onSelectAnswer={(idx) => {
            evaluateCurrentQuestion(idx);
          }}
          onTriggerActiveAbility={handleTriggerActiveAbility}
          onAdvanceReveal={advanceAfterReveal}
        />
        {pokeOverlayNode}
      </div>
    );
  }

  // =========================================================
  // LOBBY & SUPPORTING VIEWS
  // =========================================================
  const getHomePortrait = (
    role: (typeof resolvedProtagonists)[number],
    status: ProtagonistPunishStatus = 'NORMAL',
  ) => {
    if (status === 'ULTIMATE_PUNISHED') {
      return {
        image: role.specialPunish.image,
        imgClass: role.specialPunishClass,
      };
    }
    if (status === 'PUNISHED') {
      return {
        image: role.rearPunish.image,
        imgClass: role.punishClass,
      };
    }
    return {
      image: role.avatar,
      imgClass: role.avatarClass,
    };
  };

  const selectedPunishStatus: ProtagonistPunishStatus =
    protagonistPunishMap[selectedProtagonist.id] ?? 'NORMAL';
  const isSelectedDefeated = selectedPunishStatus !== 'NORMAL';
  const selectedHomePortrait = getHomePortrait(selectedProtagonist, selectedPunishStatus);
  const selectedAbility = getProtagonistAbility(selectedProtagonist.id);
  const selectedCustomCatchphrase = getCustomCharacterTextsOnly(
    selectedProtagonist.id,
    assetOverrides,
  )?.catchphrase;
  const selectedLobbyMonologue = getProtagonistLobbyMonologue(
    selectedProtagonist.id,
    selectedPunishStatus,
    selectedCustomCatchphrase,
  );
  const defeatedCount = PROTAGONIST_ROLES.filter((r) => {
    const st = protagonistPunishMap[r.id];
    return st === 'PUNISHED' || st === 'ULTIMATE_PUNISHED';
  }).length;

  return (
    <div className="min-h-screen bg-[#0B1221] text-slate-100">
      <header className="border-b border-slate-800 bg-[#0E1629]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3.5 md:flex-nowrap md:gap-6 md:py-4">
          <button
            type="button"
            onClick={() => {
              setShowAllDefeatedScreen(false);
              setActiveTab('BOSS');
            }}
            className="order-1 shrink-0 whitespace-nowrap text-xl font-black tracking-tight text-white"
          >
            數學挑戰王
          </button>

          <nav className="order-3 grid w-full grid-cols-5 gap-1 border-t border-slate-800/80 pt-2.5 text-center text-xs font-semibold sm:flex sm:items-center sm:justify-center sm:gap-6 sm:text-sm md:order-2 md:w-auto md:border-t-0 md:pt-0">
            {(
              [
                { id: 'BOSS', label: '關卡挑戰' },
                { id: 'MULTIPLAYER', label: '連線對戰' },
                { id: 'GALLERY', label: '角色藝廊' },
                { id: 'RULES', label: '規則說明' },
                { id: 'HISTORY', label: '戰績紀錄' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setShowAllDefeatedScreen(false);
                  setActiveTab(tab.id);
                }}
                className={`shrink-0 whitespace-nowrap py-1 transition-colors ${
                  activeTab === tab.id
                    ? 'text-amber-400 underline decoration-2 underline-offset-8'
                    : tab.id === 'MULTIPLAYER'
                      ? 'text-sky-300 hover:text-sky-200'
                      : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="order-2 flex shrink-0 items-center gap-2 md:order-3">
            <button
              type="button"
              onClick={handleToggleMute}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{muted ? '靜音中' : '音效開啟'}</span>
            </button>
            <button
              type="button"
              onClick={handleLogoutAccount}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-amber-400/60 hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5 text-amber-400" />
              <span>登出帳號</span>
            </button>
          </div>
        </div>
      </header>

      <div className="border-b border-slate-800/80 bg-[#121C33]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`h-14 w-[42px] overflow-hidden rounded-lg ring-2 ${
                isSelectedDefeated ? 'ring-rose-400' : 'ring-amber-400/70'
              }`}
            >
              <img
                src={selectedHomePortrait.image}
                alt={playerName}
                referrerPolicy="no-referrer"
                className={`h-full w-full object-cover ${selectedHomePortrait.imgClass}`}
              />
            </div>
            <div>
              <label className="sr-only" htmlFor="player-name-input">
                挑戰者暱稱
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={14}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-36 rounded-lg border border-slate-700 bg-[#0B1221] px-2.5 py-1 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
              />
              {liveActiveAccount && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-semibold text-slate-400">@{liveActiveAccount.username}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-bold text-slate-200">
                    {liveActiveAccount.educationLevel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-black ${
                      liveActiveAccount.studyStatus === '正在就讀'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    <GraduationCap className="h-3 w-3" />
                    {liveActiveAccount.studyStatus}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                    {liveActiveAccount.gender}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs">
            <div className="flex items-center gap-2">
              <Heart className="h-4 w-4 fill-rose-500 text-rose-400" />
              <span className="text-slate-400">可用主角</span>
              <span className="font-mono-num text-sm font-black text-white tabular-nums">
                {PROTAGONIST_ROLES.length - defeatedCount} / {PROTAGONIST_ROLES.length} 位
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-amber-400" />
              <span className="text-slate-400">已解鎖進度</span>
              <span className="font-mono-num text-sm font-black text-amber-400 tabular-nums">
                第 {highestUnlockedStage} / {GAME_CONFIG.STAGE_COUNT} 關
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-base leading-none" role="img" aria-label="全員失敗水蜜桃">
                🍑
              </span>
              <span className="text-slate-400">全員失敗累計</span>
              <span className="font-mono-num text-sm font-black text-rose-300 tabular-nums">
                {allDefeatedCount} 次
              </span>
            </div>
          </div>
        </div>
      </div>

      <main className="pb-12">
        {activeTab === 'BOSS' && showAllDefeatedScreen && allProtagonistsDefeated ? (
          <AllDefeatedGameOverView
            playerName={playerName}
            protagonists={resolvedProtagonists}
            punishMap={protagonistPunishMap}
            teachers={GALLERY_BOSS_PROFILES.map((b): DefeatingTeacherOption => {
              const bAssets = resolveBossAssetsWithOverrides(b.id, assetOverrides);
              const bTexts = resolveCharacterTexts(b.id, assetOverrides);
              return {
                id: b.id,
                name: b.name,
                title: b.title,
                tauntImage: bAssets.tauntImage,
                tauntClass: bAssets.tauntClass,
                punishLine: bTexts.winTaunt,
              };
            })}
            initialTeacherId={lastDefeatingBossId}
            allDefeatedCount={allDefeatedCount}
            highestUnlockedStage={highestUnlockedStage}
            onRestartAll={handleRestartAll}
            onBackToLobby={() => setShowAllDefeatedScreen(false)}
          />
        ) : null}

        {activeTab === 'BOSS' && (!showAllDefeatedScreen || !allProtagonistsDefeated) && (
          <div className="mx-auto max-w-6xl px-4 pt-6">
            {/* All-Defeated Lobby Banner */}
            {allProtagonistsDefeated && (
              <div className="mb-6 flex flex-col items-center justify-between gap-4 rounded-2xl border-2 border-rose-500 bg-rose-950/55 px-6 py-5 shadow-xl sm:flex-row">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-2xl">
                    <span role="img" aria-label="水蜜桃">
                      🍑
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-white">
                      {PROTAGONIST_ROLES.length} 位主角已全數挑戰失敗！
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-rose-100/90">
                      全部主角都已經被打屁股了。點擊右側按鈕觀看老師嘲笑與排隊打屁股實況後，就能讓全體主角重新上場！
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllDefeatedScreen(true)}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-rose-500 px-5 py-3 text-sm font-black text-white shadow-lg transition-colors hover:bg-rose-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>點選進入遊戲結束畫面</span>
                </button>
              </div>
            )}

            <div className="relative overflow-hidden rounded-2xl border border-slate-700/70 bg-[#162038]">
              <img
                src={STAGE_BG_IMAGE}
                alt="國小數學挑戰舞台"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover opacity-35"
              />
              <div className="relative flex flex-col items-center justify-between gap-6 bg-gradient-to-r from-[#0B1221]/95 via-[#0B1221]/85 to-[#0B1221]/60 p-6 sm:flex-row sm:p-8">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-amber-300">
                    國小數學綜合題庫 · {BOSS_PROFILES.length} 關 × {GAME_CONFIG.QUESTIONS_PER_MATCH} 題 · 限時最低減至 8 秒
                  </p>
                  <h1
                    className="mt-2 text-3xl font-black text-white sm:text-4xl"
                    style={{ textWrap: 'balance' }}
                  >
                    數學闖關挑戰，迎戰 {BOSS_PROFILES.length} 大關卡！
                  </h1>
                  <p className="mt-2 max-w-xl text-sm text-slate-300">
                    從 {PROTAGONIST_ROLES.length} 位具備專屬技能的挑戰主角中挑選戰友，帶著 {GAME_CONFIG.INITIAL_HEARTS} 顆愛心迎戰五大數學主題與每關至少 3 題的紅框考驗，第 8～11 關維持 8 秒極限並加入更高挑戰強度與隨機鏡像考官！
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAllDefeatedScreen(false);
                        setActiveTab('MULTIPLAYER');
                      }}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/60 bg-sky-500/20 px-4 py-2.5 text-sm font-black text-sky-200 shadow-lg transition-colors hover:bg-sky-500/30 hover:text-white sm:w-auto"
                    >
                      <Swords className="h-4 w-4 text-sky-300" />
                      <span>進入 1v1 連線對戰</span>
                    </button>
                  </div>

                  {/* 6 Protagonist Selector */}
                  <div className="mt-5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-300">
                        選擇出戰主角（{PROTAGONIST_ROLES.length} 位角色切換）
                      </span>
                      <span className="font-semibold text-amber-300">
                        {selectedProtagonist.name} · {selectedProtagonist.tagline}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 sm:max-w-4xl">
                      {resolvedProtagonists.map((role) => {
                        const isSelected = role.id === selectedProtagonist.id;
                        const rolePunishStatus: ProtagonistPunishStatus =
                          protagonistPunishMap[role.id] ?? 'NORMAL';
                        const isRoleDefeated = rolePunishStatus !== 'NORMAL';
                        const rolePortrait = getHomePortrait(role, rolePunishStatus);
                        const roleAbility = getProtagonistAbility(role.id);
                        return (
                          <button
                            key={role.id}
                            type="button"
                            onClick={() => handleSelectProtagonist(role.id)}
                            className={`group flex flex-col items-center overflow-hidden rounded-xl border-2 p-1.5 text-center transition-all ${
                              rolePunishStatus === 'ULTIMATE_PUNISHED'
                                ? isSelected
                                  ? 'border-fuchsia-400 bg-fuchsia-950/40 shadow-lg shadow-fuchsia-500/25'
                                  : 'border-fuchsia-500/70 bg-fuchsia-950/25 hover:border-fuchsia-400'
                                : isRoleDefeated
                                  ? isSelected
                                    ? 'border-rose-400 bg-rose-950/35 shadow-lg shadow-rose-500/20'
                                    : 'border-rose-500/60 bg-rose-950/20 hover:border-rose-400'
                                  : isSelected
                                    ? 'border-amber-400 bg-amber-400/15 shadow-lg shadow-amber-500/15'
                                    : 'border-slate-700/80 bg-[#0E1629]/90 hover:border-slate-500'
                            }`}
                          >
                            <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg">
                              <img
                                src={rolePortrait.image}
                                alt={role.name}
                                referrerPolicy="no-referrer"
                                className={`h-full w-full object-cover ${rolePortrait.imgClass} ${
                                  isRoleDefeated ? 'brightness-90' : ''
                                }`}
                              />
                              {isRoleDefeated && (
                                <div
                                  className={`absolute inset-x-0 bottom-0 py-0.5 text-[10px] font-black ${
                                    rolePunishStatus === 'ULTIMATE_PUNISHED'
                                      ? 'bg-fuchsia-950/95 text-fuchsia-200 border-t border-fuchsia-500/50'
                                      : 'bg-rose-950/90 text-rose-200'
                                  }`}
                                >
                                  {rolePunishStatus === 'ULTIMATE_PUNISHED'
                                    ? '終極打屁股'
                                    : '被打屁股了'}
                                </div>
                              )}
                            </div>
                            <span
                              className={`mt-1.5 w-full truncate text-[11px] font-black ${
                                isSelected
                                  ? isRoleDefeated
                                    ? 'text-rose-300'
                                    : 'text-amber-300'
                                  : 'text-slate-200 group-hover:text-white'
                              }`}
                            >
                              {role.name}
                            </span>
                            <span className="mt-0.5 w-full truncate text-[10px] font-bold leading-tight text-sky-300">
                              {roleAbility.name}
                            </span>
                            <span className="w-full truncate text-[9px] leading-tight text-slate-400">
                              {roleAbility.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected Character Ability & Self-Dialogue */}
                    {(() => {
                      const selectedStatus: ProtagonistPunishStatus =
                        protagonistPunishMap[selectedProtagonistId] ?? 'NORMAL';
                      const isSelectedDefeated = selectedStatus !== 'NORMAL';
                      return (
                        <div
                          className={`mt-3 sm:max-w-3xl rounded-xl border px-4 py-2.5 text-xs ${
                            selectedStatus === 'ULTIMATE_PUNISHED'
                              ? 'border-fuchsia-500/70 bg-fuchsia-950/30'
                              : isSelectedDefeated
                                ? 'border-rose-500/70 bg-rose-950/30'
                                : 'border-slate-700/80 bg-[#0E1629]/90'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] leading-relaxed">
                            <div>
                              <span className="font-bold text-sky-300">{selectedAbility.name}：</span>
                              <span className="text-slate-300">{selectedAbility.summary}</span>
                            </div>
                            <span
                              className={`text-[10px] font-black ${
                                selectedStatus === 'ULTIMATE_PUNISHED'
                                  ? 'text-fuchsia-300'
                                  : isSelectedDefeated
                                    ? 'text-rose-300'
                                    : 'text-emerald-300'
                              }`}
                            >
                              {selectedLobbyMonologue.moodLabel}
                            </span>
                          </div>
                          <p className="mt-1.5 border-t border-slate-800/80 pt-1.5 text-xs font-medium leading-relaxed text-slate-100">
                            <span
                              className={`font-bold ${
                                selectedStatus === 'ULTIMATE_PUNISHED'
                                  ? 'text-fuchsia-300'
                                  : isSelectedDefeated
                                    ? 'text-rose-300'
                                    : 'text-amber-300'
                              }`}
                            >
                              {selectedProtagonist.name}：
                            </span>
                            {selectedLobbyMonologue.monologue}
                          </p>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                <div
                  className={`shrink-0 overflow-hidden rounded-2xl border-2 bg-[#0E1629] shadow-2xl ${
                    isSelectedDefeated ? 'border-rose-500' : 'border-amber-400/70'
                  }`}
                >
                  <div className="h-64 w-[192px] overflow-hidden">
                    <img
                      src={selectedHomePortrait.image}
                      alt={playerName}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full object-cover ${selectedHomePortrait.imgClass}`}
                    />
                  </div>
                  <div className="border-t border-slate-800 bg-[#0E1629]/95 px-3 py-2 text-center">
                    <div className="text-xs font-black text-white">{playerName}</div>
                    <div className="text-[11px] text-amber-300">
                      {selectedProtagonist.name} · {selectedAbility.name}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-black text-white">
                數學老師關卡挑戰（共 {BOSS_PROFILES.length} 關）
              </h2>
              <span className="text-xs text-slate-400">
                每關 {GAME_CONFIG.QUESTIONS_PER_MATCH} 題 · {GAME_CONFIG.INITIAL_HEARTS} 顆愛心 · 通關即解鎖下一關
              </span>
            </div>

            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
                  clearedStageIds.includes(reqBoss.id) ||
                  (bossStats[reqBoss.id]?.wins ?? 0) > 0 ||
                  boss.stageNumber <= highestUnlockedStage;
                const isClearedInCurrentRun =
                  clearedStageIds.includes(boss.id) ||
                  stats.wins > 0 ||
                  boss.stageNumber < highestUnlockedStage;
                const stageSec = Math.round(boss.questionTimeMs / 1000);
                const canStartStage =
                  isUnlocked && !isSelectedDefeated && !allProtagonistsDefeated;

                const ultimateCount = stats.ultimateSpankedByBoss ?? 0;
                const normalSpankCount = stats.spankedByBoss;
                const hasAnyRecord =
                  stats.wins > 0 || normalSpankCount > 0 || ultimateCount > 0;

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
                } else if (stats.spankedByBoss === 0 && ultimateCount === 0) {
                  statusBadge = {
                    label: '尚未挑戰',
                    style: 'bg-slate-900/85 text-slate-300 border border-slate-700/80',
                  };
                }

                return (
                  <div
                    key={boss.id}
                    className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-[#162038] transition-transform ${
                      isUnlocked
                        ? 'border-slate-700/80 hover:-translate-y-0.5'
                        : 'border-slate-800/90 opacity-90'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900">
                        <img
                          src={resolvedAssets.avatar}
                          alt={boss.name}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-cover transition-all ${resolvedAssets.avatarClass} ${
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
                                <span>通過第 {reqBoss.stageNumber} 關「{reqBoss.name}」後開放</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="p-4">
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
                        <h3 className="mt-1 text-lg font-black text-white">
                          {boss.name} · {boss.title}
                        </h3>
                        {boss.stageMechanicLabel && (
                          <div className="mt-1.5 inline-block rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-300">
                            {boss.stageMechanicLabel}
                          </div>
                        )}
                        {(() => {
                          const lobbyTaunt = getBossLobbyTaunt(
                            boss,
                            stats,
                            resolvedTexts.catchphrase,
                          );
                          return (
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
                          );
                        })()}
                      </div>
                    </div>

                    <div className="border-t border-slate-800 p-4">
                      {isUnlocked && isSelectedDefeated && !allProtagonistsDefeated && (
                        <div className="mb-2.5 rounded-lg border border-rose-500/40 bg-rose-950/35 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200">
                          「{selectedProtagonist.name}」剛剛被打屁股了，請於上方改選其他主角應戰。
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={!canStartStage}
                        onClick={() => startBossMatch(boss)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                      >
                        {!isUnlocked && reqBoss ? (
                          <>
                            <Lock className="h-4 w-4" />
                            <span>需先通過第 {reqBoss.stageNumber} 關解鎖</span>
                          </>
                        ) : allProtagonistsDefeated ? (
                          <>
                            <span role="img" aria-label="水蜜桃">
                              🍑
                            </span>
                            <span>全體主角失敗，請進入結算</span>
                          </>
                        ) : isSelectedDefeated ? (
                          <>
                            <Sparkles className="h-4 w-4" />
                            <span>請先選擇其他主角上場</span>
                          </>
                        ) : (
                          <>
                            <Swords className="h-4 w-4" />
                            <span>開始第 {boss.stageNumber} 關測驗（{stageSec} 秒）</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'MULTIPLAYER' && (
          <MultiplayerLobbyView
            sessionUid={mpSessionUid}
            accountKey={myAccountKey}
            playerName={playerName}
            playerSocialHandle={liveActiveAccount?.instagram ?? ''}
            selectedProtagonistId={selectedProtagonistId}
            onSelectProtagonist={(id) => handleSelectProtagonist(id)}
            protagonistPunishMap={protagonistPunishMap}
            allProtagonistsDefeated={allProtagonistsDefeated}
            onGoToAllDefeated={() => {
              setShowAllDefeatedScreen(true);
              setActiveTab('BOSS');
            }}
            assetOverrides={assetOverrides}
            activeWaitingRoom={mpRoom && mpRoom.phase === 'WAITING' ? mpRoom : null}
            sharedOnlinePlayers={globalOnlinePlayers}
            sharedPresenceLoaded={globalPresenceLoaded}
            pokedCooldownMap={pokedCooldownMap}
            pokeNowMs={pokeNowMs}
            onPokePlayer={handlePokeOnlinePlayer}
            onMessagePlayer={handleOpenDmWithPlayer}
            onRoomJoined={(room) => {
              soundFX.prime();
              mpRecordedRoomRef.current = null;
              mpRecordedLossRoomRef.current = null;
              mpRecordedWinStatRoomRef.current = null;
              mpRecordedLossStatRoomRef.current = null;
              mpRecordedH2hRoomRef.current = null;
              mpRecordedPunishSyncRef.current = null;
              mpQuestionAnchorRef.current = null;
              mpWrongReviewsRef.current = [];
              setMpHeadToHead(null);
              setMpWrongReviews([]);
              setMpPendingAnswer(null);
              setMpActionError(null);
              mpRecordedWrongKeysRef.current.clear();
              setMpRoom(room);
              setActiveRoomCode(room.code);
            }}
            onRoomCancelled={() => {
              setActiveRoomCode(null);
              setMpRoom(null);
              setMpPendingAnswer(null);
              setMpActionError(null);
              mpQuestionAnchorRef.current = null;
              mpRecordedPunishSyncRef.current = null;
              mpWrongReviewsRef.current = [];
              setMpWrongReviews([]);
              mpRecordedWrongKeysRef.current.clear();
            }}
            onBackToSolo={() => setActiveTab('BOSS')}
          />
        )}

        {activeTab === 'GALLERY' && (
          <PunishmentGallery
            unlocked={galleryUnlocked}
            onUnlock={() => setGalleryUnlocked(true)}
            onLock={() => setGalleryUnlocked(false)}
            bossStats={bossStats}
            assetOverrides={assetOverrides}
            onUpdateSlot={handleUpdateAssetSlot}
            onUpdateTexts={handleUpdateCharacterTexts}
            onResetSlot={handleResetAssetSlot}
            onResetCharacter={handleResetCharacterAssets}
            onResetAllOverrides={handleResetAllAssetOverrides}
            onResetAllState={handleResetAllState}
            onOpenAdminPortal={() => {
              setAutoOpenInspector(false);
              setAdminPortalOpen(true);
            }}
            onOpenPlayerInspector={() => {
              setAutoOpenInspector(true);
              setAdminPortalOpen(true);
            }}
          />
        )}

        {activeTab === 'RULES' && <RulesAndHostingGuide />}

        {activeTab === 'HISTORY' && (
          <div className="mx-auto max-w-6xl px-4 pt-6">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
              {/* Left Column: Match History & Summary Table */}
              <div className="space-y-6 lg:col-span-8">
                <div className="rounded-2xl border border-slate-700/80 bg-[#162038] p-6">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                    <div className="flex items-center gap-2">
                      <History className="h-5 w-5 text-amber-400" />
                      <h2 className="text-xl font-black text-white">數學闖關與懲罰戰績簿</h2>
                    </div>
                    <span className="text-xs text-slate-400 tabular-nums">
                      共 {history.length} 筆紀錄 · 全員失敗 {allDefeatedCount} 次
                    </span>
                  </div>

                  {history.length === 0 ? (
                    <div className="space-y-1.5 py-12 text-center text-sm text-slate-400">
                      <p>目前還沒有對戰紀錄，快去挑戰關卡或連線對戰吧！</p>
                    </div>
                  ) : (
                    <div className="mt-4 divide-y divide-slate-800">
                      {history.map((item) => (
                        <div key={item.id} className="space-y-1.5 py-3.5 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="font-mono-num text-xs text-slate-400">
                                {item.timestamp}
                              </span>
                              <span className="text-xs text-slate-400">{item.mode}</span>
                              <span className="font-bold text-white">{item.opponentName}</span>
                              {item.bankruptPunished && (
                                <span
                                  className={`text-xs font-black ${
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
                            <div className="flex items-center gap-4">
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
                              <span className="font-mono-num text-xs text-rose-300 tabular-nums">
                                {typeof item.correctCount === 'number'
                                  ? `答對 ${item.correctCount} 題 · `
                                  : ''}
                                剩餘 {item.heartsRemaining ?? item.cashAfter ?? 0} 心
                              </span>
                            </div>
                          </div>
                          <p className="text-xs text-slate-300">戰況／評語：{item.tauntComment}</p>
                          {item.failedQuestions && item.failedQuestions !== '全部答對（無錯題）' && (
                            <p className="text-xs text-rose-300/90">失敗題目：{item.failedQuestions}</p>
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
                    totalWins: liveActiveAccount?.totalWins ?? activeAccount.totalWins ?? 0,
                    totalLosses: liveActiveAccount?.totalLosses ?? activeAccount.totalLosses ?? 0,
                    totalSpankedBoss:
                      liveActiveAccount?.totalSpankedBoss ?? activeAccount.totalSpankedBoss ?? 0,
                    totalUltimateSpankedBoss:
                      liveActiveAccount?.totalUltimateSpankedBoss ??
                      activeAccount.totalUltimateSpankedBoss ??
                      0,
                    totalSpankedByBoss:
                      liveActiveAccount?.totalSpankedByBoss ?? activeAccount.totalSpankedByBoss ?? 0,
                    totalUltimateSpankedByBoss:
                      liveActiveAccount?.totalUltimateSpankedByBoss ??
                      activeAccount.totalUltimateSpankedByBoss ??
                      0,
                  }}
                />
              </div>

              {/* Right Column: Dual Record Walls (Sent Opponents & Received) */}
              <aside className="space-y-5 lg:col-span-4">
                {/* Wall 1: Successfully Sent Opponents to Lineup Punishment */}
                <section className="rounded-2xl border-2 border-emerald-400/45 bg-[#162038] p-5 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div>
                      <h3 className="text-base font-black text-emerald-200">
                        排隊打屁股點名簿
                      </h3>
                      <p className="mt-0.5 text-[11px] font-bold text-emerald-300/90">
                        {sentLineupWallEntries.length === 0
                          ? '目前還沒把對手送進排隊打屁股過喔，快去贏一場吧！'
                          : `哈哈～已經成功送對手進排隊打屁股 ${sentLineupWallEntries.length} 次啦！`}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-emerald-500/20 px-2 py-0.5 font-mono-num text-[11px] font-black text-emerald-200">
                      {sentLineupWallEntries.length} 則
                    </span>
                  </div>

                  {sentLineupWallEntries.length === 0 ? (
                    <div className="py-8 text-center text-xs leading-relaxed text-slate-400">
                      尚未在真人連線中把對手全部角色打完送進排隊打屁股，快去挑戰贏家紀錄吧！
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {sentLineupWallEntries.map((entry) => {
                        const targetProtag =
                          resolvedProtagonists.find((r) => r.id === entry.targetProtagonistId) ??
                          resolvedDefaultProtagonist;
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
                            <div className="flex items-center gap-2.5">
                              <img
                                src={targetProtag.avatar}
                                alt={entry.targetName || '對手'}
                                referrerPolicy="no-referrer"
                                className={`h-10 w-8 shrink-0 rounded-md object-cover ring-1 ring-emerald-400/60 ${targetProtag.avatarClass}`}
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
                            <p className="mt-2 rounded-lg border border-emerald-500/25 bg-emerald-950/30 px-2.5 py-2 text-xs font-bold leading-relaxed text-emerald-100">
                              留言：「{entry.message}」
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Wall 2: Received Lineup Punishment Entries */}
                <section className="rounded-2xl border-2 border-fuchsia-400/45 bg-[#162038] p-5 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div>
                      <h3 className="text-base font-black text-fuchsia-200">
                        排隊打屁股羞恥蓋章本
                      </h3>
                      <p className="mt-0.5 text-[11px] font-bold text-fuchsia-300/95">
                        {lineupWallEntries.length === 0
                          ? '目前還沒有被對手送進排隊打屁股過，小屁股安全守住中～'
                          : `哈哈～已經被對手羞羞送進排隊打屁股 ${lineupWallEntries.length} 次啦！`}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-fuchsia-500/20 px-2 py-0.5 font-mono-num text-[11px] font-black text-fuchsia-200">
                      {lineupWallEntries.length} 則
                    </span>
                  </div>

                  {lineupWallEntries.length === 0 ? (
                    <div className="py-8 text-center text-xs leading-relaxed text-slate-400">
                      這本羞恥蓋章本目前乾乾淨淨的！還沒被對手蓋過排隊打屁股小章，繼續保持喔～
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {lineupWallEntries.map((entry) => {
                        const fromProtag =
                          resolvedProtagonists.find((r) => r.id === entry.fromProtagonistId) ??
                          resolvedDefaultProtagonist;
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
                            <div className="flex items-center gap-2.5">
                              <img
                                src={fromProtag.avatar}
                                alt={entry.fromName}
                                referrerPolicy="no-referrer"
                                className={`h-10 w-8 shrink-0 rounded-md object-cover ring-1 ring-fuchsia-400/60 ${fromProtag.avatarClass}`}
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
                            <p className="mt-2 rounded-lg border border-fuchsia-500/25 bg-fuchsia-950/30 px-2.5 py-2 text-xs font-bold leading-relaxed text-fuchsia-100">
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
          </div>
        )}
      </main>

      <AdminPortalModal
        open={adminPortalOpen}
        googleUser={googleUser}
        hasGoogleToken={hasGoogleToken}
        sheetInfo={sheetInfo}
        sheetPlayers={sheetPlayers}
        sheetMatchLogs={sheetMatchLogs}
        sheetLineupLogs={sheetLineupLogs}
        localLineupLogs={localLineupLogs}
        localAccounts={localAccounts}
        assetOverrides={assetOverrides}
        autoOpenInspector={autoOpenInspector}
        onAutoOpenInspectorHandled={() => setAutoOpenInspector(false)}
        onClose={() => {
          setAutoOpenInspector(false);
          setAdminPortalOpen(false);
        }}
        onSheetInfoChange={setSheetInfo}
        onSheetPlayersLoaded={setSheetPlayers}
        onSheetMatchLogsLoaded={setSheetMatchLogs}
        onSheetLineupLogsLoaded={setSheetLineupLogs}
        onLocalAccountsChange={handleLocalAccountsChange}
        onDeleteAccount={handleDeleteAccount}
        requestSheetConfirm={requestSheetConfirm}
      />

      <SheetConfirmModal
        request={pendingSheetConfirm}
        busy={confirmBusy}
        error={confirmError}
        onCancel={() => {
          setConfirmError(null);
          setPendingSheetConfirm(null);
        }}
        onConfirm={handleConfirmSheetAction}
      />

      {pokeOverlayNode}
    </div>
  );
}
