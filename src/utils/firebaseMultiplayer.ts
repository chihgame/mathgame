import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  buildTriviaQuestionFromSync,
  createShuffledQuestionDeck,
  GAME_CONFIG,
  getProtagonistAbility,
  getProtagonistQuestionDurationMs,
  pickFairMatchQuestions,
  type TriviaQuestion,
} from '../shared/gameData';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: getMultiplayerSessionUid(),
      email: null,
      emailVerified: null,
      isAnonymous: true,
      tenantId: null,
      providerInfo: [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

let connectionChecked = false;
export async function testFirestoreConnection(): Promise<boolean> {
  if (connectionChecked) return true;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
    }
    return false;
  }
}

// Run startup connectivity check
void testFirestoreConnection();

const SESSION_UID_STORAGE_KEY = 'math_quiz_mp_session_uid';
const WAITING_ROOM_STORAGE_KEY = 'math_quiz_mp_waiting_room_code';
export const WAITING_ROOM_MAX_AGE_MS = 5 * 60 * 1000;
export const WAITING_ROOM_PRESENCE_GRACE_MS = 20_000;
export const WAITING_ROOM_PRESENCE_STALE_MS = 65_000;

export function getSavedWaitingRoomCode(): string | null {
  if (typeof window === 'undefined') return null;
  const code = window.sessionStorage.getItem(WAITING_ROOM_STORAGE_KEY);
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? code : null;
}

export function saveWaitingRoomCode(roomCode: string | null): void {
  if (typeof window === 'undefined') return;
  if (!roomCode) {
    window.sessionStorage.removeItem(WAITING_ROOM_STORAGE_KEY);
  } else {
    window.sessionStorage.setItem(WAITING_ROOM_STORAGE_KEY, roomCode.trim().toUpperCase());
  }
}

export function getMultiplayerSessionUid(): string {
  if (typeof window === 'undefined') return 'mp_server_fallback_001';
  const existing = window.sessionStorage.getItem(SESSION_UID_STORAGE_KEY);
  if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
    return existing;
  }
  const randomPart =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 20)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  const generated = `mp_${randomPart}`.slice(0, 48);
  window.sessionStorage.setItem(SESSION_UID_STORAGE_KEY, generated);
  return generated;
}

export function normalizeAccountKey(rawAccountName: string): string {
  const clean = rawAccountName.trim().toLowerCase();
  if (!clean) return '';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < clean.length; i++) {
    const c = clean.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `acct_${part1}${part2}`;
}

export type PresenceStatus = 'LOBBY' | 'MATCHING' | 'IN_MATCH';

export interface MultiplayerPresence {
  uid: string;
  accountKey?: string;
  displayName: string;
  protagonistId: string;
  status: PresenceStatus;
  updatedAtMs: number;
}

export type RoomPhase =
  | 'WAITING'
  | 'COUNTDOWN'
  | 'QUESTION'
  | 'REVEAL'
  | 'PUNISHMENT'
  | 'LINEUP_PUNISH'
  | 'SUMMARY';

export type MatchEndReason =
  | ''
  | 'HEARTS_DEPLETED'
  | 'COMPLETED_TIE'
  | 'COMPLETED_SCORE'
  | 'FORFEIT';

export type UltimateDefeatReason =
  | ''
  | 'EARLY_DEFEAT'
  | 'TRAP_DEFEAT'
  | 'BOTH_CLEAR_TIE'
  | 'SCORE_TIEBREAK';

export interface MultiplayerPlayerSlot {
  name: string;
  socialHandle: string;
  protagonistId: string;
  hearts: number;
  score: number;
  correctCount: number;
  streak: number;
  maxStreak: number;
  answeredIndex: number; // -1: pending, -2: timed out, 0..3: chosen option
  answeredAtMs: number; // remainingMs saved upon answering (>= 0)
  questionDurationMs: number; // per-player timer duration on current question
  activeSkillUsed: boolean;
  shieldUsed: boolean;
  healUsed: boolean;
  scoreMultiplier: number; // 1 or 2
  lastScoreDelta: number;
  lastOutcomeTag: string;
}

export interface MultiplayerSettlement {
  targetPunishHits: number;
  loserHeartsRemaining: number;
  winnerHeartsRemaining: number;
  loserCorrectCount: number;
  winnerCorrectCount: number;
  failedQuestionIndex: number;
  isTrapFailure: boolean;
  isEarlyFailure: boolean;
  isUltimateDefeat: boolean;
  ultimateReason: UltimateDefeatReason;
}

export interface MultiplayerRoom {
  code: string;
  isPublic: boolean;
  baseQuestionTimeMs: 8000 | 10000 | 12000;
  difficultyStage: number;
  phase: RoomPhase;
  roundNumber: number;
  hostUid: string;
  guestUid: string;
  hostAccountKey: string;
  guestAccountKey: string;
  host: MultiplayerPlayerSlot;
  guest: MultiplayerPlayerSlot;
  questionIds: string[];
  questionOrders: string[];
  questionIndex: number;
  questionStartedAtMs: number;
  revealCorrectIndex: number;
  winnerUid: string;
  loserUid: string;
  endReason: MatchEndReason;
  settlement: MultiplayerSettlement;
  punishHits: number;
  punishLog: string[];
  loserAllDefeated: boolean;
  lineupHits: number;
  lineupMessage: string;
  rematchRoomCode: string;
  createdAtMs?: number;
}

export interface MultiplayerPreset {
  id: 'BASIC_12S' | 'FAST_10S' | 'EXTREME_8S';
  label: string;
  baseQuestionTimeMs: 8000 | 10000 | 12000;
  difficultyStage: number;
}

export const MULTIPLAYER_PRESETS: MultiplayerPreset[] = [
  {
    id: 'BASIC_12S',
    label: '12 秒一題',
    baseQuestionTimeMs: 12000,
    difficultyStage: 4,
  },
  {
    id: 'FAST_10S',
    label: '10 秒一題',
    baseQuestionTimeMs: 10000,
    difficultyStage: 6,
  },
  {
    id: 'EXTREME_8S',
    label: '8 秒一題',
    baseQuestionTimeMs: 8000,
    difficultyStage: 10,
  },
];

function createActiveSlot(
  name: string,
  protagonistId: string,
  baseQuestionTimeMs: number,
  socialHandle?: string,
): MultiplayerPlayerSlot {
  return {
    name: name.trim().slice(0, 32) || '挑戰玩家',
    socialHandle: (socialHandle ?? '').trim().slice(0, 30),
    protagonistId: protagonistId || 'protag_1',
    hearts: GAME_CONFIG.INITIAL_HEARTS,
    score: 0,
    correctCount: 0,
    streak: 0,
    maxStreak: 0,
    answeredIndex: -1,
    answeredAtMs: 0,
    questionDurationMs: getProtagonistQuestionDurationMs(baseQuestionTimeMs, protagonistId),
    activeSkillUsed: false,
    shieldUsed: false,
    healUsed: false,
    scoreMultiplier: 1,
    lastScoreDelta: 0,
    lastOutcomeTag: '',
  };
}

function createEmptySlot(): MultiplayerPlayerSlot {
  return {
    name: '',
    socialHandle: '',
    protagonistId: '',
    hearts: GAME_CONFIG.INITIAL_HEARTS,
    score: 0,
    correctCount: 0,
    streak: 0,
    maxStreak: 0,
    answeredIndex: -1,
    answeredAtMs: 0,
    questionDurationMs: 0,
    activeSkillUsed: false,
    shieldUsed: false,
    healUsed: false,
    scoreMultiplier: 1,
    lastScoreDelta: 0,
    lastOutcomeTag: '',
  };
}

function createEmptySettlement(): MultiplayerSettlement {
  return {
    targetPunishHits: 0,
    loserHeartsRemaining: GAME_CONFIG.INITIAL_HEARTS,
    winnerHeartsRemaining: GAME_CONFIG.INITIAL_HEARTS,
    loserCorrectCount: 0,
    winnerCorrectCount: 0,
    failedQuestionIndex: -1,
    isTrapFailure: false,
    isEarlyFailure: false,
    isUltimateDefeat: false,
    ultimateReason: '',
  };
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function cleanupDuplicateAccountPresence(
  currentUid: string,
  accountKey: string,
): Promise<void> {
  if (!accountKey) return;
  try {
    const q = query(
      collection(db, 'mp_presence'),
      where('status', 'in', ['LOBBY', 'MATCHING', 'IN_MATCH']),
      where('accountKey', '==', accountKey),
      limit(10),
    );
    const snap = await getDocs(q);
    for (const docSnap of snap.docs) {
      if (docSnap.id !== currentUid) {
        await deleteDoc(docSnap.ref).catch(() => {});
      }
    }
  } catch {
    // Ignore stale duplicate cleanup failures
  }
}

export async function upsertPresence(
  uid: string,
  displayName: string,
  protagonistId: string,
  status: PresenceStatus,
  accountKey?: string,
): Promise<void> {
  const path = `mp_presence/${uid}`;
  const ref = doc(db, 'mp_presence', uid);
  const safeName = displayName.trim().slice(0, 32) || '數學挑戰者';
  const safeAccountKey = (accountKey ?? '').trim().slice(0, 48);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        accountKey: safeAccountKey,
        displayName: safeName,
        protagonistId,
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        accountKey: safeAccountKey,
        displayName: safeName,
        protagonistId,
        status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removePresence(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'mp_presence', uid));
  } catch {
    // Ignore cleanup errors on unload
  }
}

export function subscribeOnlinePresence(
  onUpdate: (players: MultiplayerPresence[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'mp_presence'),
    where('status', 'in', ['LOBBY', 'MATCHING', 'IN_MATCH']),
    orderBy('updatedAt', 'desc'),
    limit(40),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const rawRows: MultiplayerPresence[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const updatedMs =
          typeof d.updatedAt?.toMillis === 'function' ? d.updatedAt.toMillis() : now;
        if (now - updatedMs <= 120_000) {
          rawRows.push({
            uid: String(d.uid ?? docSnap.id),
            accountKey: typeof d.accountKey === 'string' ? d.accountKey : '',
            displayName: String(d.displayName ?? '玩家'),
            protagonistId: String(d.protagonistId ?? 'protag_1'),
            status: (d.status as PresenceStatus) ?? 'LOBBY',
            updatedAtMs: updatedMs,
          });
        }
      });
      // Keep only the newest session per account (or normalized displayName fallback)
      rawRows.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      const seenKeys = new Set<string>();
      const deduped: MultiplayerPresence[] = [];
      for (const row of rawRows) {
        const dedupKey = row.accountKey ? `k:${row.accountKey}` : `u:${row.uid}`;
        if (seenKeys.has(dedupKey)) {
          continue;
        }
        seenKeys.add(dedupKey);
        deduped.push(row);
      }
      onUpdate(deduped);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'mp_presence');
    },
  );
}

async function isHostActivelyWaitingInRoom(
  hostUid: string,
  roomCreatedAtMs: number,
  nowMs: number,
): Promise<boolean> {
  const ageMs = roomCreatedAtMs > 0 ? Math.max(0, nowMs - roomCreatedAtMs) : 0;
  if (ageMs > WAITING_ROOM_MAX_AGE_MS) return false;
  if (ageMs < WAITING_ROOM_PRESENCE_GRACE_MS) return true;
  try {
    const snap = await getDoc(doc(db, 'mp_presence', hostUid));
    if (!snap.exists()) return false;
    const d = snap.data();
    if (d.status !== 'MATCHING') return false;
    const updatedMs =
      typeof d.updatedAt?.toMillis === 'function' ? d.updatedAt.toMillis() : 0;
    if (updatedMs > 0 && nowMs - updatedMs > WAITING_ROOM_PRESENCE_STALE_MS) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export async function deleteStaleWaitingRoom(roomCode: string): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const room = snap.data() as MultiplayerRoom;
    if (room.phase === 'WAITING' && room.guestUid === '') {
      await deleteDoc(ref);
    }
  } catch {
    // Ignore errors if already started or deleted
  }
}

export async function cleanUpAllTestRooms(): Promise<void> {
  try {
    const q = query(
      collection(db, 'mp_rooms'),
      where('isPublic', '==', true),
      where('phase', '==', 'WAITING'),
      limit(50),
    );
    const snap = await getDocs(q);
    const now = Date.now();
    for (const docSnap of snap.docs) {
      const d = docSnap.data() as MultiplayerRoom;
      if (d.guestUid !== '') continue;
      const name = String(d.host?.name ?? '').toLowerCase();
      const createdAtMs =
        typeof (d as any).createdAt?.toMillis === 'function'
          ? (d as any).createdAt.toMillis()
          : 0;
      const isTestName =
        name.includes('hostplayer') ||
        name.includes('testhost') ||
        name.includes('test') ||
        name === 'host' ||
        name === 'player';
      if (isTestName) {
        await deleteDoc(docSnap.ref).catch(() => {});
        continue;
      }
      const hostStillWaiting = await isHostActivelyWaitingInRoom(
        d.hostUid,
        createdAtMs,
        now,
      );
      if (!hostStillWaiting) {
        await deleteDoc(docSnap.ref).catch(() => {});
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}

export function subscribeWaitingRooms(
  onUpdate: (rooms: MultiplayerRoom[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'mp_rooms'),
    where('isPublic', '==', true),
    where('phase', '==', 'WAITING'),
    limit(30),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const list: MultiplayerRoom[] = [];
      snapshot.forEach((docSnap) => {
        const raw = docSnap.data() as MultiplayerRoom & {
          createdAt?: { toMillis?: () => number };
        };
        const createdAtMs =
          typeof raw.createdAt?.toMillis === 'function' ? raw.createdAt.toMillis() : now;
        const name = String(raw.host?.name ?? '').toLowerCase();
        const isTestName =
          name.includes('hostplayer') ||
          name.includes('testhost') ||
          name.includes('test') ||
          name === 'host' ||
          name === 'player';
        const isExpired = createdAtMs > 0 && now - createdAtMs > WAITING_ROOM_MAX_AGE_MS;
        if (isTestName || isExpired) {
          void deleteDoc(docSnap.ref).catch(() => {});
          return;
        }
        list.push({
          ...raw,
          createdAtMs,
        });
      });
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'mp_rooms');
    },
  );
}

export function subscribeRoom(
  roomCode: string,
  onUpdate: (room: MultiplayerRoom | null) => void,
): Unsubscribe {
  const code = roomCode.trim().toUpperCase();
  return onSnapshot(
    doc(db, 'mp_rooms', code),
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snapshot.data() as MultiplayerRoom);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `mp_rooms/${code}`);
    },
  );
}

export async function createMatchRoom(params: {
  hostUid: string;
  hostAccountKey?: string;
  hostName: string;
  hostSocialHandle?: string;
  hostProtagonistId: string;
  isPublic: boolean;
  preset: MultiplayerPreset;
  roundNumber?: number;
}): Promise<MultiplayerRoom> {
  const deck = createShuffledQuestionDeck({
    stageNumber: params.preset.difficultyStage,
    protagonistId: params.hostProtagonistId,
  });
  const drawn = pickFairMatchQuestions(deck, GAME_CONFIG.QUESTIONS_PER_MATCH, {
    stageNumber: params.preset.difficultyStage,
    protagonistId: params.hostProtagonistId,
  });

  const code = generateRoomCode();
  const roomData: MultiplayerRoom = {
    code,
    isPublic: params.isPublic,
    baseQuestionTimeMs: params.preset.baseQuestionTimeMs,
    difficultyStage: params.preset.difficultyStage,
    phase: 'WAITING',
    roundNumber: params.roundNumber ?? 1,
    hostUid: params.hostUid,
    guestUid: '',
    hostAccountKey: (params.hostAccountKey ?? '').trim().slice(0, 48),
    guestAccountKey: '',
    host: createActiveSlot(
      params.hostName,
      params.hostProtagonistId,
      params.preset.baseQuestionTimeMs,
      params.hostSocialHandle,
    ),
    guest: createEmptySlot(),
    questionIds: drawn.questions.map((q) => q.id),
    questionOrders: drawn.questionOrders,
    questionIndex: 0,
    questionStartedAtMs: 0,
    revealCorrectIndex: -1,
    winnerUid: '',
    loserUid: '',
    endReason: '',
    settlement: createEmptySettlement(),
    punishHits: 0,
    punishLog: [],
    loserAllDefeated: false,
    lineupHits: 0,
    lineupMessage: '',
    rematchRoomCode: '',
  };

  try {
    await setDoc(doc(db, 'mp_rooms', code), {
      ...roomData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return roomData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `mp_rooms/${code}`);
  }
}

export async function joinMatchRoom(params: {
  roomCode: string;
  guestUid: string;
  guestAccountKey?: string;
  guestName: string;
  guestSocialHandle?: string;
  guestProtagonistId: string;
}): Promise<MultiplayerRoom> {
  const code = params.roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('找不到該對戰房間代碼，請確認房號是否正確。');
      }
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'WAITING' || room.guestUid !== '') {
        throw new Error('此對戰房間已滿員或已開始測驗。');
      }
      if (room.hostUid === params.guestUid) {
        throw new Error('無法加入自己建立的房間，請開啟新分頁或用其他裝置測試。');
      }
      const guestSlot = createActiveSlot(
        params.guestName,
        params.guestProtagonistId,
        room.baseQuestionTimeMs,
        params.guestSocialHandle,
      );
      const safeGuestKey = (params.guestAccountKey ?? '').trim().slice(0, 48);
      tx.update(ref, {
        guestUid: params.guestUid,
        guestAccountKey: safeGuestKey,
        guest: guestSlot,
        phase: 'COUNTDOWN',
        updatedAt: serverTimestamp(),
      });
      return {
        ...room,
        guestUid: params.guestUid,
        guestAccountKey: safeGuestKey,
        guest: guestSlot,
        phase: 'COUNTDOWN',
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('找不到') || (error instanceof Error && error.message.startsWith('此對戰')) || (error instanceof Error && error.message.startsWith('無法加入'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function quickMatchOrCreateRoom(params: {
  uid: string;
  accountKey?: string;
  displayName: string;
  socialHandle?: string;
  protagonistId: string;
  preset: MultiplayerPreset;
}): Promise<{ room: MultiplayerRoom; role: 'HOST' | 'GUEST' }> {
  try {
    const q = query(
      collection(db, 'mp_rooms'),
      where('isPublic', '==', true),
      where('phase', '==', 'WAITING'),
      limit(15),
    );
    const snap = await getDocs(q);
    const now = Date.now();
    for (const docSnap of snap.docs) {
      const candidate = docSnap.data() as MultiplayerRoom & {
        createdAt?: { toMillis?: () => number };
      };
      const createdAtMs =
        typeof candidate.createdAt?.toMillis === 'function'
          ? candidate.createdAt.toMillis()
          : 0;
      const hostActive = await isHostActivelyWaitingInRoom(
        candidate.hostUid,
        createdAtMs,
        now,
      );
      if (!hostActive && candidate.guestUid === '') {
        await deleteDoc(docSnap.ref).catch(() => {});
        continue;
      }
      if (candidate.hostUid !== params.uid && candidate.guestUid === '') {
        try {
          const joined = await joinMatchRoom({
            roomCode: candidate.code,
            guestUid: params.uid,
            guestAccountKey: params.accountKey,
            guestName: params.displayName,
            guestSocialHandle: params.socialHandle,
            guestProtagonistId: params.protagonistId,
          });
          return { room: joined, role: 'GUEST' };
        } catch {
          // Someone else grabbed the room simultaneously, continue trying next room
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'mp_rooms');
  }

  const created = await createMatchRoom({
    hostUid: params.uid,
    hostAccountKey: params.accountKey,
    hostName: params.displayName,
    hostSocialHandle: params.socialHandle,
    hostProtagonistId: params.protagonistId,
    isPublic: true,
    preset: params.preset,
  });
  return { room: created, role: 'HOST' };
}

export async function leaveWaitingRoom(roomCode: string, uid: string): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const room = snap.data() as MultiplayerRoom;
    if (room.hostUid === uid && room.phase === 'WAITING' && room.guestUid === '') {
      await deleteDoc(ref);
    }
  } catch {
    // Ignore leave errors if already started or deleted
  }
}

export async function startFirstQuestion(roomCode: string): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'COUNTDOWN' || room.guestUid === '') return;
      tx.update(ref, {
        phase: 'QUESTION',
        questionStartedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function triggerPlayerActiveAbility(
  roomCode: string,
  uid: string,
): Promise<boolean> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return false;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'QUESTION') return false;

      const isHost = room.hostUid === uid;
      const isGuest = room.guestUid === uid;
      if (!isHost && !isGuest) return false;

      const slotKey = isHost ? 'host' : 'guest';
      const slot = isHost ? room.host : room.guest;
      if (slot.activeSkillUsed || slot.answeredIndex !== -1) return false;

      const ability = getProtagonistAbility(slot.protagonistId);
      if (!ability.isActiveSkill) return false;

      const nextSlot: MultiplayerPlayerSlot = {
        ...slot,
        activeSkillUsed: true,
      };

      if (ability.kind === 'TIME_BOOST' || ability.kind === 'ELIMINATE_AND_TIME') {
        const boost = Math.min(
          GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS,
          ability.activeTimeBoostMs ?? GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS,
        );
        nextSlot.questionDurationMs = Math.min(
          room.baseQuestionTimeMs + GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS,
          slot.questionDurationMs + boost,
        );
      }

      tx.update(ref, {
        [slotKey]: nextSlot,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

function resolveSingleSlotRound(
  slot: MultiplayerPlayerSlot,
  question: TriviaQuestion,
): MultiplayerPlayerSlot {
  const isCorrect = slot.answeredIndex === question.correctIndex;
  const ability = getProtagonistAbility(slot.protagonistId);

  if (isCorrect) {
    const newStreak = slot.streak + 1;
    const newMaxStreak = Math.max(slot.maxStreak, newStreak);

    let nextHearts = slot.hearts;
    let nextHealUsed = slot.healUsed;
    let tag = 'CORRECT';

    if (
      ability.kind === 'STREAK_HEAL' &&
      !slot.healUsed &&
      newStreak >= 4 &&
      nextHearts < GAME_CONFIG.INITIAL_HEARTS
    ) {
      nextHearts = Math.min(GAME_CONFIG.INITIAL_HEARTS, nextHearts + 1);
      nextHealUsed = true;
      tag = 'STREAK_HEAL';
    }

    return {
      ...slot,
      hearts: nextHearts,
      score: 0,
      correctCount: slot.correctCount + 1,
      streak: newStreak,
      maxStreak: newMaxStreak,
      healUsed: nextHealUsed,
      lastScoreDelta: 0,
      lastOutcomeTag: tag,
    };
  }

  // Wrong or timeout
  let nextHearts = slot.hearts;
  let nextShieldUsed = slot.shieldUsed;
  let tag = slot.answeredIndex === -2 ? 'TIMEOUT' : 'WRONG';

  if (question.isTrapWarning) {
    nextHearts = 0;
    tag = 'TRAP_FAIL';
  } else if (ability.kind === 'HEART_SHIELD' && !slot.shieldUsed) {
    nextShieldUsed = true;
    tag = 'SHIELD_BLOCK';
  } else {
    nextHearts = Math.max(0, slot.hearts - 1);
  }

  return {
    ...slot,
    hearts: nextHearts,
    streak: 0,
    shieldUsed: nextShieldUsed,
    lastScoreDelta: 0,
    lastOutcomeTag: tag,
  };
}

export async function submitMatchAnswer(
  roomCode: string,
  uid: string,
  chosenIndex: number, // 0..3 or -2 for timeout
  remainingMs: number,
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'QUESTION') return;

      const isHost = room.hostUid === uid;
      const isGuest = room.guestUid === uid;
      if (!isHost && !isGuest) return;

      const slotKey = isHost ? 'host' : 'guest';
      const mySlot = isHost ? room.host : room.guest;
      const otherSlot = isHost ? room.guest : room.host;

      if (mySlot.answeredIndex !== -1) return;

      const safeChosen = chosenIndex >= 0 && chosenIndex <= 3 ? chosenIndex : -2;
      const safeRemaining =
        safeChosen >= 0
          ? Math.max(0, Math.min(mySlot.questionDurationMs, Math.round(remainingMs)))
          : 0;

      const updatedMySlot: MultiplayerPlayerSlot = {
        ...mySlot,
        answeredIndex: safeChosen,
        answeredAtMs: safeRemaining,
      };

      const finalOtherSlot: MultiplayerPlayerSlot = otherSlot;

      const bothResolved = finalOtherSlot.answeredIndex !== -1;

      if (!bothResolved) {
        tx.update(ref, {
          [slotKey]: updatedMySlot,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const qId = room.questionIds[room.questionIndex];
      const qOrder = room.questionOrders[room.questionIndex];
      const question = buildTriviaQuestionFromSync(qId, qOrder);
      if (!question) return;

      const nextHost = isHost ? updatedMySlot : finalOtherSlot;
      const nextGuest = isHost ? finalOtherSlot : updatedMySlot;

      const resolvedHost = resolveSingleSlotRound(nextHost, question);
      const resolvedGuest = resolveSingleSlotRound(nextGuest, question);

      tx.update(ref, {
        phase: 'REVEAL',
        host: resolvedHost,
        guest: resolvedGuest,
        revealCorrectIndex: question.correctIndex,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function resolveRoundIfDeadlinePassed(
  roomCode: string,
  forceAfterLocalTimeout = false,
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'QUESTION') return;

      const bothAlreadyResolved =
        room.host.answeredIndex !== -1 && room.guest.answeredIndex !== -1;
      const maxDuration = Math.max(room.host.questionDurationMs, room.guest.questionDurationMs);
      if (
        !bothAlreadyResolved &&
        !forceAfterLocalTimeout &&
        Date.now() < room.questionStartedAtMs + maxDuration + 1000
      ) {
        return;
      }

      const qId = room.questionIds[room.questionIndex];
      const qOrder = room.questionOrders[room.questionIndex];
      const question = buildTriviaQuestionFromSync(qId, qOrder);
      if (!question) return;

      const nextHost: MultiplayerPlayerSlot =
        room.host.answeredIndex === -1
          ? { ...room.host, answeredIndex: -2, answeredAtMs: 0 }
          : room.host;
      const nextGuest: MultiplayerPlayerSlot =
        room.guest.answeredIndex === -1
          ? { ...room.guest, answeredIndex: -2, answeredAtMs: 0 }
          : room.guest;

      const resolvedHost = resolveSingleSlotRound(nextHost, question);
      const resolvedGuest = resolveSingleSlotRound(nextGuest, question);

      tx.update(ref, {
        phase: 'REVEAL',
        host: resolvedHost,
        guest: resolvedGuest,
        revealCorrectIndex: question.correctIndex,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function advanceNextOrFinalizeMatch(roomCode: string): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'REVEAL') return;

      const qId = room.questionIds[room.questionIndex];
      const qOrder = room.questionOrders[room.questionIndex];
      const currentQuestion = buildTriviaQuestionFromSync(qId, qOrder);
      const isTrapFailure = Boolean(currentQuestion?.isTrapWarning);
      const isEarlyFailure = room.questionIndex <= GAME_CONFIG.EARLY_DEFEAT_LAST_QUESTION_INDEX;

      const hostZero = room.host.hearts <= 0;
      const guestZero = room.guest.hearts <= 0;

      // Case 1: One or both players hit 0 hearts -> resolve loser & PUNISHMENT (unless completely tied at 0 hearts)
      if (hostZero || guestZero) {
        let winnerUid = '';
        let loserUid = '';

        if (hostZero && !guestZero) {
          winnerUid = room.guestUid;
          loserUid = room.hostUid;
        } else if (guestZero && !hostZero) {
          winnerUid = room.hostUid;
          loserUid = room.guestUid;
        } else {
          // Both ran out on the same question: higher correctCount or higher score wins; if dead equal -> tie
          if (room.host.correctCount !== room.guest.correctCount) {
            const hostWins = room.host.correctCount > room.guest.correctCount;
            winnerUid = hostWins ? room.hostUid : room.guestUid;
            loserUid = hostWins ? room.guestUid : room.hostUid;
          } else if (room.host.score !== room.guest.score) {
            const hostWins = room.host.score > room.guest.score;
            winnerUid = hostWins ? room.hostUid : room.guestUid;
            loserUid = hostWins ? room.guestUid : room.hostUid;
          } else {
            tx.update(ref, {
              phase: 'SUMMARY',
              host: room.host,
              guest: room.guest,
              winnerUid: '',
              loserUid: '',
              endReason: 'COMPLETED_TIE',
              settlement: {
                targetPunishHits: 0,
                loserHeartsRemaining: 0,
                winnerHeartsRemaining: 0,
                loserCorrectCount: room.guest.correctCount,
                winnerCorrectCount: room.host.correctCount,
                failedQuestionIndex: room.questionIndex,
                isTrapFailure,
                isEarlyFailure,
                isUltimateDefeat: false,
                ultimateReason: 'BOTH_CLEAR_TIE',
              },
              punishHits: 0,
              punishLog: [],
              updatedAt: serverTimestamp(),
            });
            return;
          }
        }

        const isUltimate = isTrapFailure || isEarlyFailure;
        const targetHits = isUltimate
          ? GAME_CONFIG.ULTIMATE_PUNISH_HITS
          : GAME_CONFIG.MAX_PUNISH_HITS;
        const winnerSlot = winnerUid === room.hostUid ? room.host : room.guest;
        const loserSlot = loserUid === room.hostUid ? room.host : room.guest;

        tx.update(ref, {
          phase: 'PUNISHMENT',
          host: room.host,
          guest: room.guest,
          winnerUid,
          loserUid,
          endReason: 'HEARTS_DEPLETED',
          settlement: {
            targetPunishHits: targetHits,
            loserHeartsRemaining: loserSlot.hearts,
            winnerHeartsRemaining: winnerSlot.hearts,
            loserCorrectCount: loserSlot.correctCount,
            winnerCorrectCount: winnerSlot.correctCount,
            failedQuestionIndex: room.questionIndex,
            isTrapFailure,
            isEarlyFailure,
            isUltimateDefeat: isUltimate,
            ultimateReason: isTrapFailure ? 'TRAP_DEFEAT' : isEarlyFailure ? 'EARLY_DEFEAT' : '',
          },
          punishHits: 0,
          punishLog: [],
          updatedAt: serverTimestamp(),
        });
        return;
      }

      // Case 2: Both have hearts remaining and there are more questions left
      if (room.questionIndex < GAME_CONFIG.QUESTIONS_PER_MATCH - 1) {
        const nextHost: MultiplayerPlayerSlot = {
          ...room.host,
          answeredIndex: -1,
          answeredAtMs: 0,
          questionDurationMs: getProtagonistQuestionDurationMs(
            room.baseQuestionTimeMs,
            room.host.protagonistId,
          ),
          scoreMultiplier: 1,
          lastScoreDelta: 0,
          lastOutcomeTag: '',
        };
        const nextGuest: MultiplayerPlayerSlot = {
          ...room.guest,
          answeredIndex: -1,
          answeredAtMs: 0,
          questionDurationMs: getProtagonistQuestionDurationMs(
            room.baseQuestionTimeMs,
            room.guest.protagonistId,
          ),
          scoreMultiplier: 1,
          lastScoreDelta: 0,
          lastOutcomeTag: '',
        };

        tx.update(ref, {
          phase: 'QUESTION',
          questionIndex: room.questionIndex + 1,
          questionStartedAtMs: Date.now(),
          host: nextHost,
          guest: nextGuest,
          revealCorrectIndex: -1,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      // Case 3: All 10 questions completed without anyone running out of hearts
      // Both got same correctCount (including both getting 10/10) -> TIE!
      if (room.host.correctCount === room.guest.correctCount) {
        tx.update(ref, {
          phase: 'SUMMARY',
          host: room.host,
          guest: room.guest,
          winnerUid: '',
          loserUid: '',
          endReason: 'COMPLETED_TIE',
          settlement: {
            targetPunishHits: 0,
            loserHeartsRemaining: room.guest.hearts,
            winnerHeartsRemaining: room.host.hearts,
            loserCorrectCount: room.guest.correctCount,
            winnerCorrectCount: room.host.correctCount,
            failedQuestionIndex: -1,
            isTrapFailure: false,
            isEarlyFailure: false,
            isUltimateDefeat: false,
            ultimateReason: 'BOTH_CLEAR_TIE',
          },
          punishHits: 0,
          punishLog: [],
          updatedAt: serverTimestamp(),
        });
        return;
      }

      // Neither ran out of hearts, but one answered more questions correctly -> winner by accuracy (no spank punishment)
      const hostWins = room.host.correctCount > room.guest.correctCount;
      const winnerUid = hostWins ? room.hostUid : room.guestUid;
      const loserUid = hostWins ? room.guestUid : room.hostUid;
      const winnerSlot = hostWins ? room.host : room.guest;
      const loserSlot = hostWins ? room.guest : room.host;

      tx.update(ref, {
        phase: 'SUMMARY',
        host: room.host,
        guest: room.guest,
        winnerUid,
        loserUid,
        endReason: 'COMPLETED_SCORE',
        settlement: {
          targetPunishHits: 0,
          loserHeartsRemaining: loserSlot.hearts,
          winnerHeartsRemaining: winnerSlot.hearts,
          loserCorrectCount: loserSlot.correctCount,
          winnerCorrectCount: winnerSlot.correctCount,
          failedQuestionIndex: -1,
          isTrapFailure: false,
          isEarlyFailure: false,
          isUltimateDefeat: false,
          ultimateReason: 'SCORE_TIEBREAK',
        },
        punishHits: 0,
        punishLog: [],
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function deliverMultiplayerPunishStrike(
  roomCode: string,
  line: string,
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'PUNISHMENT') return;
      if (room.punishHits >= room.settlement.targetPunishHits) return;

      const nextHits = room.punishHits + 1;
      const safeLine = line.trim().slice(0, 120) || '「啪～」手掌羞恥地落在小屁股上！';
      const nextLog = [...room.punishLog, safeLine].slice(0, 20);

      tx.update(ref, {
        punishHits: nextHits,
        punishLog: nextLog,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function fastCompleteMultiplayerPunishment(
  roomCode: string,
  presetLines: string[] = [],
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'PUNISHMENT') return;
      const targetHits = Math.max(
        1,
        Math.min(GAME_CONFIG.ULTIMATE_PUNISH_HITS, room.settlement.targetPunishHits || GAME_CONFIG.MAX_PUNISH_HITS),
      );
      if (room.punishHits >= targetHits) return;

      const addedLogs: string[] = [];
      for (let h = room.punishHits; h < targetHits - 1; h++) {
        const line = presetLines[h % Math.max(1, presetLines.length)]?.trim();
        if (line) {
          addedLogs.push(line.slice(0, 120));
        }
      }
      addedLogs.push('「操作逾時，系統已快速完成剩餘打屁股懲罰！」');
      const nextLog = [...room.punishLog, ...addedLogs].slice(-20);

      tx.update(ref, {
        punishHits: targetHits,
        punishLog: nextLog,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function markRoomLoserAllDefeated(roomCode: string): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'PUNISHMENT' || room.loserAllDefeated) return;
      tx.update(ref, {
        loserAllDefeated: true,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-fatal if already transitioned
  }
}

export async function completeMultiplayerPunishment(
  roomCode: string,
  forceLineupPunish = false,
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'PUNISHMENT') return;
      if (room.punishHits < room.settlement.targetPunishHits) return;

      const shouldEnterLineup = Boolean(room.loserAllDefeated || forceLineupPunish);
      if (shouldEnterLineup) {
        tx.update(ref, {
          phase: 'LINEUP_PUNISH',
          loserAllDefeated: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(ref, {
          phase: 'SUMMARY',
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function deliverLineupPunishStrike(
  roomCode: string,
  message: string,
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);
  const safeMsg = message.trim().slice(0, 120);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'LINEUP_PUNISH') return;
      if (room.lineupHits >= 6) return;

      tx.update(ref, {
        lineupHits: room.lineupHits + 1,
        lineupMessage: safeMsg || room.lineupMessage || '',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function completeLineupPunishment(
  roomCode: string,
  finalMessage: string,
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);
  const safeMsg = finalMessage.trim().slice(0, 120);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'LINEUP_PUNISH') return;

      tx.update(ref, {
        phase: 'SUMMARY',
        lineupHits: Math.max(room.lineupHits, 6),
        lineupMessage: safeMsg || room.lineupMessage || '全部主角排隊打屁股完畢囉！',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export async function setRematchRoomCode(
  oldRoomCode: string,
  newRoomCode: string,
): Promise<void> {
  const oldCode = oldRoomCode.trim().toUpperCase();
  const newCode = newRoomCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(newCode)) return;
  const ref = doc(db, 'mp_rooms', oldCode);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (room.phase !== 'SUMMARY' || room.rematchRoomCode) return;
      tx.update(ref, {
        rematchRoomCode: newCode,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-fatal if opponent already linked a rematch room
  }
}

export async function forfeitMultiplayerMatch(roomCode: string, uid: string): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const ref = doc(db, 'mp_rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as MultiplayerRoom;
      if (!['COUNTDOWN', 'QUESTION', 'REVEAL'].includes(room.phase)) return;

      const isHost = room.hostUid === uid;
      const winnerUid = isHost ? room.guestUid : room.hostUid;
      const loserUid = isHost ? room.hostUid : room.guestUid;
      const winnerSlot = isHost ? room.guest : room.host;
      const loserSlot = isHost ? room.host : room.guest;

      tx.update(ref, {
        phase: 'SUMMARY',
        host: room.host,
        guest: room.guest,
        winnerUid,
        loserUid,
        endReason: 'FORFEIT',
        settlement: {
          targetPunishHits: 0,
          loserHeartsRemaining: loserSlot.hearts,
          winnerHeartsRemaining: winnerSlot.hearts,
          loserCorrectCount: loserSlot.correctCount,
          winnerCorrectCount: winnerSlot.correctCount,
          failedQuestionIndex: room.questionIndex,
          isTrapFailure: false,
          isEarlyFailure: false,
          isUltimateDefeat: false,
          ultimateReason: '',
        },
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_rooms/${code}`);
  }
}

export type PokeStatus = 'PENDING' | 'ACCEPTED' | 'DISMISSED';

export interface MultiplayerPoke {
  id: string;
  fromUid: string;
  fromName: string;
  fromProtagonistId: string;
  toUid: string;
  toName: string;
  roomCode: string;
  status: PokeStatus;
  updatedAtMs: number;
}

export const POKE_EXPIRE_MS = 90_000;

export function buildPokeDocId(fromUid: string, toUid: string): string {
  const safeFrom = fromUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56);
  const safeTo = toUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56);
  return `${safeFrom}__${safeTo}`.slice(0, 128);
}

export async function sendPokeInvite(params: {
  fromUid: string;
  fromName: string;
  fromProtagonistId: string;
  toUid: string;
  toName: string;
  roomCode?: string;
}): Promise<void> {
  if (!params.fromUid || !params.toUid || params.fromUid === params.toUid) {
    return;
  }
  const pokeId = buildPokeDocId(params.fromUid, params.toUid);
  const ref = doc(db, 'mp_pokes', pokeId);
  const safeFromName = params.fromName.trim().slice(0, 32) || '挑戰玩家';
  const safeToName = params.toName.trim().slice(0, 32) || '在線玩家';
  const safeProtagId = params.fromProtagonistId.trim().slice(0, 32) || 'protag_1';
  const cleanCode = (params.roomCode ?? '').trim().toUpperCase();
  const safeRoomCode = /^[A-Z0-9]{4,8}$/.test(cleanCode) ? cleanCode : '';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          id: pokeId,
          fromUid: params.fromUid,
          fromName: safeFromName,
          fromProtagonistId: safeProtagId,
          toUid: params.toUid,
          toName: safeToName,
          roomCode: safeRoomCode,
          status: 'PENDING',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(ref, {
          fromName: safeFromName,
          fromProtagonistId: safeProtagId,
          toName: safeToName,
          roomCode: safeRoomCode,
          status: 'PENDING',
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `mp_pokes/${pokeId}`);
  }
}

export function subscribeIncomingPokes(
  toUid: string,
  onUpdate: (pokes: MultiplayerPoke[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'mp_pokes'),
    where('toUid', '==', toUid),
    where('status', '==', 'PENDING'),
    limit(15),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const rows: MultiplayerPoke[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const updatedMs =
          typeof d.updatedAt?.toMillis === 'function' ? d.updatedAt.toMillis() : now;
        if (now - updatedMs <= POKE_EXPIRE_MS) {
          rows.push({
            id: String(d.id ?? docSnap.id),
            fromUid: String(d.fromUid ?? ''),
            fromName: String(d.fromName ?? '玩家'),
            fromProtagonistId: String(d.fromProtagonistId ?? 'protag_1'),
            toUid: String(d.toUid ?? toUid),
            toName: String(d.toName ?? '你'),
            roomCode: String(d.roomCode ?? ''),
            status: (d.status as PokeStatus) ?? 'PENDING',
            updatedAtMs: updatedMs,
          });
        }
      });
      rows.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'mp_pokes');
    },
  );
}

export async function respondToPokeInvite(
  pokeId: string,
  nextStatus: 'ACCEPTED' | 'DISMISSED',
): Promise<void> {
  if (!pokeId) return;
  const ref = doc(db, 'mp_pokes', pokeId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const cur = snap.data();
      if (cur.status !== 'PENDING') return;
      tx.update(ref, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mp_pokes/${pokeId}`);
  }
}

export const DM_RETENTION_MS = 3 * 60 * 60 * 1000;
const DM_CLEANUP_BUFFER_MS = 30_000;
export const DM_MAX_TEXT_LEN = 200;

export interface DirectMessage {
  id: string;
  threadId: string;
  fromUid: string;
  fromAccountKey?: string;
  fromName: string;
  fromProtagonistId: string;
  toUid: string;
  toAccountKey?: string;
  toName: string;
  text: string;
  isRead: boolean;
  createdAtMs: number;
  pending?: boolean;
}

function sanitizeAccountKey(raw?: string): string {
  const clean = (raw ?? '').trim().toLowerCase();
  return /^[a-z0-9_-]{4,48}$/.test(clean) ? clean : '';
}

export function formatFriendlyDmError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    return '私訊權限遭拒，請重新整理頁面後再試。';
  }
  if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('network')) {
    return '網路連線異常，目前無法同步私訊。';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return '目前私訊流量已達上限，請稍後再試。';
  }
  if (lower.includes('failed-precondition')) {
    return '私訊資料索引尚未就緒，請稍後再試。';
  }
  if (raw && /[\u4e00-\u9fff]/.test(raw) && !raw.startsWith('{')) {
    return raw;
  }
  return '私訊傳送或同步失敗，請稍後再試。';
}

export function buildDmThreadId(keyA: string, keyB: string): string {
  const safeA = keyA.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56);
  const safeB = keyB.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56);
  const pair = safeA <= safeB ? [safeA, safeB] : [safeB, safeA];
  return `${pair[0]}__${pair[1]}`.slice(0, 128);
}

function buildDmDocId(): string {
  const ts = Date.now().toString(36);
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 8)}`;
  return `dm_${ts}_${rand}`.slice(0, 128);
}

export async function sendDirectMessage(params: {
  fromUid: string;
  fromAccountKey?: string;
  fromName: string;
  fromProtagonistId: string;
  toUid: string;
  toAccountKey?: string;
  toName: string;
  text: string;
}): Promise<DirectMessage> {
  const cleanText = params.text.trim().slice(0, DM_MAX_TEXT_LEN);
  if (!cleanText) {
    throw new Error('請先輸入私訊內容。');
  }
  if (!params.fromUid || !params.toUid) {
    throw new Error('找不到收件玩家資料，請重新整理後再試。');
  }
  const safeFromAcct = sanitizeAccountKey(params.fromAccountKey);
  const safeToAcct = sanitizeAccountKey(params.toAccountKey);
  if (params.fromUid === params.toUid || (safeFromAcct && safeToAcct && safeFromAcct === safeToAcct)) {
    throw new Error('無法傳送私訊給自己。');
  }

  const msgId = buildDmDocId();
  const threadId =
    safeFromAcct && safeToAcct
      ? buildDmThreadId(safeFromAcct, safeToAcct)
      : buildDmThreadId(params.fromUid, params.toUid);
  const safeFromName = params.fromName.trim().slice(0, 32) || '挑戰玩家';
  const safeToName = params.toName.trim().slice(0, 32) || '在線玩家';
  const safeProtagId =
    params.fromProtagonistId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'protag_1';

  const payload: Record<string, unknown> = {
    id: msgId,
    threadId,
    fromUid: params.fromUid,
    fromName: safeFromName,
    fromProtagonistId: safeProtagId,
    toUid: params.toUid,
    toName: safeToName,
    text: cleanText,
    isRead: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (safeFromAcct) {
    payload.fromAccountKey = safeFromAcct;
  }
  if (safeToAcct) {
    payload.toAccountKey = safeToAcct;
  }

  try {
    await setDoc(doc(db, 'mp_direct_messages', msgId), payload);
  } catch (error) {
    console.error('sendDirectMessage failed:', error);
    try {
      handleFirestoreError(error, OperationType.CREATE, `mp_direct_messages/${msgId}`);
    } catch {
      // Throw a clear user-facing error instead of raw serialized JSON
    }
    throw new Error(formatFriendlyDmError(error));
  }

  return {
    id: msgId,
    threadId,
    fromUid: params.fromUid,
    fromAccountKey: safeFromAcct || undefined,
    fromName: safeFromName,
    fromProtagonistId: safeProtagId,
    toUid: params.toUid,
    toAccountKey: safeToAcct || undefined,
    toName: safeToName,
    text: cleanText,
    isRead: false,
    createdAtMs: Date.now(),
    pending: true,
  };
}

export function subscribeDirectMessages(
  myUid: string,
  onUpdate: (messages: DirectMessage[]) => void,
  options?: {
    myAccountKey?: string;
    onError?: (friendlyError: string) => void;
  },
): Unsubscribe {
  const safeAccountKey = sanitizeAccountKey(options?.myAccountKey);
  const bucketMaps = new Map<string, Map<string, DirectMessage>>();
  const cleanedExpiredIds = new Set<string>();
  let reportedError = false;

  const emitMerged = () => {
    const now = Date.now();
    const merged = new Map<string, DirectMessage>();
    for (const bucket of bucketMaps.values()) {
      for (const msg of bucket.values()) {
        if (now - msg.createdAtMs <= DM_RETENTION_MS) {
          merged.set(msg.id, msg);
        }
      }
    }
    const list = Array.from(merged.values()).sort(
      (a, b) => a.createdAtMs - b.createdAtMs || a.id.localeCompare(b.id),
    );
    if (reportedError) {
      reportedError = false;
      options?.onError?.('');
    }
    onUpdate(list);
  };

  const processSnapshot = (
    bucketKey: string,
    snapshot: QuerySnapshot<DocumentData, DocumentData>,
  ) => {
    const now = Date.now();
    let targetMap = bucketMaps.get(bucketKey);
    if (!targetMap) {
      targetMap = new Map<string, DirectMessage>();
      bucketMaps.set(bucketKey, targetMap);
    }
    targetMap.clear();
    snapshot.forEach((docSnap) => {
      const d = docSnap.data();
      const createdAtMs =
        typeof d.createdAt?.toMillis === 'function' ? d.createdAt.toMillis() : now;
      const ageMs = now - createdAtMs;
      if (ageMs > DM_RETENTION_MS) {
        if (ageMs > DM_RETENTION_MS + DM_CLEANUP_BUFFER_MS && !cleanedExpiredIds.has(docSnap.id)) {
          cleanedExpiredIds.add(docSnap.id);
          void deleteDoc(docSnap.ref).catch(() => {});
        }
        return;
      }
      const msg: DirectMessage = {
        id: String(d.id ?? docSnap.id),
        threadId: String(d.threadId ?? ''),
        fromUid: String(d.fromUid ?? ''),
        fromAccountKey: typeof d.fromAccountKey === 'string' && d.fromAccountKey ? d.fromAccountKey : undefined,
        fromName: String(d.fromName ?? '玩家'),
        fromProtagonistId: String(d.fromProtagonistId ?? 'protag_1'),
        toUid: String(d.toUid ?? ''),
        toAccountKey: typeof d.toAccountKey === 'string' && d.toAccountKey ? d.toAccountKey : undefined,
        toName: String(d.toName ?? '玩家'),
        text: String(d.text ?? ''),
        isRead: Boolean(d.isRead),
        createdAtMs,
        pending: Boolean(docSnap.metadata?.hasPendingWrites),
      };
      targetMap!.set(msg.id, msg);
    });
    emitMerged();
  };

  const handleListenerError = (bucketKey: string, error: unknown) => {
    reportedError = true;
    options?.onError?.(formatFriendlyDmError(error));
    try {
      handleFirestoreError(error, OperationType.LIST, `mp_direct_messages:${bucketKey}`);
    } catch {
      // Logged via handleFirestoreError; avoid crashing snapshot teardown
    }
  };

  const unsubs: Unsubscribe[] = [];
  const addSub = (bucketKey: string, field: string, value: string) => {
    const q = query(
      collection(db, 'mp_direct_messages'),
      where(field, '==', value),
      limit(60),
    );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => processSnapshot(bucketKey, snap),
        (error) => handleListenerError(bucketKey, error),
      ),
    );
  };

  if (myUid) {
    addSub('inUid', 'toUid', myUid);
    addSub('outUid', 'fromUid', myUid);
  }
  if (safeAccountKey) {
    addSub('inAcct', 'toAccountKey', safeAccountKey);
    addSub('outAcct', 'fromAccountKey', safeAccountKey);
  }

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

export async function markDirectMessagesRead(msgIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(msgIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  await Promise.all(
    uniqueIds.map(async (msgId) => {
      try {
        await updateDoc(doc(db, 'mp_direct_messages', msgId), {
          isRead: true,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if message was already marked read or expired/removed
      }
    }),
  );
}

// =========================================================
// HEAD-TO-HEAD HISTORY & LINEUP PUNISHMENT RECORD WALL
// =========================================================

export interface HeadToHeadRecord {
  id: string;
  pairKey: string;
  accountA: string;
  accountB: string;
  winnerAccount: string;
  loserAccount: string;
  isTie: boolean;
  isLineupPunish: boolean;
  roomCode: string;
  createdAtMs: number;
}

export type HeadToHeadLastOutcome =
  | 'NONE'
  | 'WIN'
  | 'LOSS'
  | 'TIE'
  | 'SENT_TO_LINEUP'
  | 'PUT_IN_LINEUP';

export interface HeadToHeadSummary {
  totalMatches: number;
  wins: number;
  losses: number;
  ties: number;
  lastOutcome: HeadToHeadLastOutcome;
  lastPlayedAtMs: number;
}

export function buildPairKey(accountKeyA: string, accountKeyB: string): string {
  const sorted = [accountKeyA, accountKeyB].sort();
  return `${sorted[0]}__${sorted[1]}`.slice(0, 100);
}

export async function recordHeadToHeadResult(params: {
  roomCode: string;
  accountA: string;
  accountB: string;
  winnerAccount: string;
  loserAccount: string;
  isTie: boolean;
  isLineupPunish: boolean;
}): Promise<void> {
  if (!params.accountA || !params.accountB || params.accountA === params.accountB) {
    return;
  }
  const code = params.roomCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(code)) return;
  const docId = params.isLineupPunish ? `${code}_L` : code;
  const ref = doc(db, 'mp_h2h', docId);
  const [sortedA, sortedB] = [params.accountA, params.accountB].sort();
  const pairKey = `${sortedA}__${sortedB}`.slice(0, 100);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) return;
      tx.set(ref, {
        id: docId,
        pairKey,
        accountA: sortedA,
        accountB: sortedB,
        winnerAccount: params.isTie ? '' : params.winnerAccount,
        loserAccount: params.isTie ? '' : params.loserAccount,
        isTie: Boolean(params.isTie),
        isLineupPunish: Boolean(params.isLineupPunish),
        roomCode: code,
        createdAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-fatal if duplicate or network issue
  }
}

export async function fetchHeadToHeadSummary(
  myAccountKey: string,
  oppAccountKey: string,
): Promise<HeadToHeadSummary> {
  const empty: HeadToHeadSummary = {
    totalMatches: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    lastOutcome: 'NONE',
    lastPlayedAtMs: 0,
  };
  if (!myAccountKey || !oppAccountKey || myAccountKey === oppAccountKey) {
    return empty;
  }
  const pairKey = buildPairKey(myAccountKey, oppAccountKey);
  try {
    const q = query(
      collection(db, 'mp_h2h'),
      where('pairKey', '==', pairKey),
      limit(60),
    );
    const snap = await getDocs(q);
    if (snap.empty) return empty;

    // Deduplicate rooms where both base and _L docs may exist, preferring the _L (lineup) doc
    const byRoom = new Map<string, HeadToHeadRecord>();
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const rec: HeadToHeadRecord = {
        id: String(d.id ?? docSnap.id),
        pairKey: String(d.pairKey ?? ''),
        accountA: String(d.accountA ?? ''),
        accountB: String(d.accountB ?? ''),
        winnerAccount: String(d.winnerAccount ?? ''),
        loserAccount: String(d.loserAccount ?? ''),
        isTie: Boolean(d.isTie),
        isLineupPunish: Boolean(d.isLineupPunish),
        roomCode: String(d.roomCode ?? ''),
        createdAtMs: typeof d.createdAt?.toMillis === 'function' ? d.createdAt.toMillis() : 0,
      };
      const prev = byRoom.get(rec.roomCode);
      if (!prev || (rec.isLineupPunish && !prev.isLineupPunish)) {
        byRoom.set(rec.roomCode, rec);
      }
    });

    const records = Array.from(byRoom.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    let wins = 0;
    let losses = 0;
    let ties = 0;
    for (const r of records) {
      if (r.isTie) ties += 1;
      else if (r.winnerAccount === myAccountKey) wins += 1;
      else if (r.loserAccount === myAccountKey) losses += 1;
    }

    const latest = records[0];
    let lastOutcome: HeadToHeadLastOutcome = 'NONE';
    if (latest) {
      if (latest.isTie) {
        lastOutcome = 'TIE';
      } else if (latest.winnerAccount === myAccountKey) {
        lastOutcome = latest.isLineupPunish ? 'SENT_TO_LINEUP' : 'WIN';
      } else {
        lastOutcome = latest.isLineupPunish ? 'PUT_IN_LINEUP' : 'LOSS';
      }
    }

    return {
      totalMatches: records.length,
      wins,
      losses,
      ties,
      lastOutcome,
      lastPlayedAtMs: latest?.createdAtMs ?? 0,
    };
  } catch {
    return empty;
  }
}

export interface LineupWallEntry {
  id: string;
  targetAccountKey: string;
  targetName?: string;
  targetProtagonistId?: string;
  fromAccountKey: string;
  fromName: string;
  fromProtagonistId: string;
  message: string;
  roomCode: string;
  createdAtMs: number;
}

export async function recordLineupWallEntry(params: {
  roomCode: string;
  targetAccountKey: string;
  targetName?: string;
  targetProtagonistId?: string;
  fromAccountKey: string;
  fromName: string;
  fromProtagonistId: string;
  message: string;
}): Promise<LineupWallEntry | null> {
  if (!params.targetAccountKey || !params.fromAccountKey) return null;
  const code = params.roomCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(code)) return null;
  const entryId = `wall_${code}`;
  const ref = doc(db, 'mp_wall', entryId);
  const safeName = params.fromName.trim().slice(0, 32) || '對手玩家';
  const safeProtagId = params.fromProtagonistId.trim().slice(0, 32) || 'protag_1';
  const safeTargetName = (params.targetName ?? '').trim().slice(0, 32) || '對手玩家';
  const safeTargetProtagId =
    (params.targetProtagonistId ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'protag_1';
  const safeMsg = params.message.trim().slice(0, 120) || '全部排隊打屁股完畢，下次再來挑戰吧！';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) return;
      tx.set(ref, {
        id: entryId,
        targetAccountKey: params.targetAccountKey,
        targetName: safeTargetName,
        targetProtagonistId: safeTargetProtagId,
        fromAccountKey: params.fromAccountKey,
        fromName: safeName,
        fromProtagonistId: safeProtagId,
        message: safeMsg,
        roomCode: code,
        createdAt: serverTimestamp(),
      });
    });
    return {
      id: entryId,
      targetAccountKey: params.targetAccountKey,
      targetName: safeTargetName,
      targetProtagonistId: safeTargetProtagId,
      fromAccountKey: params.fromAccountKey,
      fromName: safeName,
      fromProtagonistId: safeProtagId,
      message: safeMsg,
      roomCode: code,
      createdAtMs: Date.now(),
    };
  } catch {
    return null;
  }
}

function mapWallDoc(docSnap: { id: string; data: () => DocumentData }): LineupWallEntry {
  const d = docSnap.data();
  return {
    id: String(d.id ?? docSnap.id),
    targetAccountKey: String(d.targetAccountKey ?? ''),
    targetName: typeof d.targetName === 'string' && d.targetName ? d.targetName : undefined,
    targetProtagonistId:
      typeof d.targetProtagonistId === 'string' && d.targetProtagonistId
        ? d.targetProtagonistId
        : undefined,
    fromAccountKey: String(d.fromAccountKey ?? ''),
    fromName: String(d.fromName ?? '對手玩家'),
    fromProtagonistId: String(d.fromProtagonistId ?? 'protag_1'),
    message: String(d.message ?? ''),
    roomCode: String(d.roomCode ?? ''),
    createdAtMs:
      typeof d.createdAt?.toMillis === 'function' ? d.createdAt.toMillis() : Date.now(),
  };
}

export function subscribeLineupWall(
  targetAccountKey: string,
  onUpdate: (entries: LineupWallEntry[]) => void,
): Unsubscribe {
  if (!targetAccountKey) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'mp_wall'),
    where('targetAccountKey', '==', targetAccountKey),
    limit(40),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: LineupWallEntry[] = [];
      snapshot.forEach((docSnap) => {
        rows.push(mapWallDoc(docSnap));
      });
      rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'mp_wall');
    },
  );
}

export function subscribeSentLineupWall(
  fromAccountKey: string,
  onUpdate: (entries: LineupWallEntry[]) => void,
): Unsubscribe {
  if (!fromAccountKey) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'mp_wall'),
    where('fromAccountKey', '==', fromAccountKey),
    limit(40),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: LineupWallEntry[] = [];
      snapshot.forEach((docSnap) => {
        rows.push(mapWallDoc(docSnap));
      });
      rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'mp_wall');
    },
  );
}

export async function fetchPlayerLineupWalls(accountKey: string): Promise<{
  sent: LineupWallEntry[];
  received: LineupWallEntry[];
}> {
  if (!accountKey) {
    return { sent: [], received: [] };
  }
  try {
    const sentQ = query(
      collection(db, 'mp_wall'),
      where('fromAccountKey', '==', accountKey),
      limit(40),
    );
    const receivedQ = query(
      collection(db, 'mp_wall'),
      where('targetAccountKey', '==', accountKey),
      limit(40),
    );
    const [sentSnap, receivedSnap] = await Promise.all([
      getDocs(sentQ),
      getDocs(receivedQ),
    ]);
    const sent: LineupWallEntry[] = [];
    sentSnap.forEach((docSnap) => sent.push(mapWallDoc(docSnap)));
    sent.sort((a, b) => b.createdAtMs - a.createdAtMs);

    const received: LineupWallEntry[] = [];
    receivedSnap.forEach((docSnap) => received.push(mapWallDoc(docSnap)));
    received.sort((a, b) => b.createdAtMs - a.createdAtMs);

    return { sent, received };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'mp_wall');
    return { sent: [], received: [] };
  }
}

export type UsernameClaimResult =
  | { ok: true; accountKey: string }
  | { ok: false; reason: 'TAKEN' | 'INVALID' | 'ERROR'; message?: string };

/**
 * Atomically reserves a normalized account hash in `/mp_usernames/{accountKey}`
 * so duplicate account names cannot be registered across devices or browsers.
 */
export async function claimAccountUsername(rawUsername: string): Promise<UsernameClaimResult> {
  const accountKey = normalizeAccountKey(rawUsername);
  if (!accountKey || accountKey.length < 4 || accountKey.length > 48) {
    return { ok: false, reason: 'INVALID' };
  }
  const ref = doc(db, 'mp_usernames', accountKey);
  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) {
        return 'TAKEN' as const;
      }
      tx.set(ref, {
        accountKey,
        createdAt: serverTimestamp(),
      });
      return 'CLAIMED' as const;
    });
    if (result === 'TAKEN') {
      return { ok: false, reason: 'TAKEN' };
    }
    return { ok: true, accountKey };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    // If another device won the race right before commit, Firestore denies overwrite (update forbidden)
    if (msg.toLowerCase().includes('already exists') || msg.toLowerCase().includes('permission')) {
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          return { ok: false, reason: 'TAKEN' };
        }
      } catch {
        // Fall through
      }
    }
    handleFirestoreError(error, OperationType.CREATE, `mp_usernames/${accountKey}`);
    return { ok: false, reason: 'ERROR', message: msg };
  }
}

/**
 * Best-effort idempotent reservation for pre-existing accounts when logging in
 * or restoring a session. Only writes when the claim document does not exist.
 */
export async function ensureAccountUsernameClaimed(rawUsername: string): Promise<void> {
  const accountKey = normalizeAccountKey(rawUsername);
  if (!accountKey || accountKey.length < 4 || accountKey.length > 48) return;
  const ref = doc(db, 'mp_usernames', accountKey);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      accountKey,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal: race condition or offline
  }
}

/**
 * Owner-only helper to release a deleted test account's username reservation.
 */
export async function releaseAccountUsernameClaim(rawUsername: string): Promise<void> {
  const accountKey = normalizeAccountKey(rawUsername);
  if (!accountKey || accountKey.length < 4 || accountKey.length > 48) return;
  const ref = doc(db, 'mp_usernames', accountKey);
  try {
    await deleteDoc(ref);
  } catch (error) {
    console.warn('Failed to release username claim:', error);
  }
}
