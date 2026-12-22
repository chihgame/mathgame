import {
  MATH_QUESTIONS_PART_A,
  type MathCategory,
  type MathQuestionSeed,
  type QuestionDifficulty,
} from './mathQuestionsA.ts';
import { MATH_QUESTIONS_PART_B } from './mathQuestionsB.ts';
import { MATH_QUESTIONS_PART_C } from './mathQuestionsC.ts';

export type TriviaCategory = MathCategory;
export type { MathCategory, QuestionDifficulty };

export interface TriviaQuestion extends MathQuestionSeed {
  isTrapWarning?: boolean;
  isGiveaway?: boolean;
}

export interface BossProfile {
  id: string;
  stageNumber: number;
  unlockRequirementBossId: string | null;
  name: string;
  title: string;
  city: string;
  questionTimeMs: number;
  catchphrase: string;
  spankedTaunt?: string;
  ultimateSpankedTaunt?: string;
  punishLine: string;
  trapMockLine: string;
  clearLine: string;
  stageMechanicLabel?: string;
  isRandomMirrorStage?: boolean;
  appearanceBossId?: string;
}

export interface BossRecordStats {
  wins: number;
  losses: number;
  spankedBoss: number;
  spankedByBoss: number;
  ultimateSpankedBoss?: number;
  ultimateSpankedByBoss?: number;
}

export interface SettlementDetail {
  heartsRemaining: number;
  correctCount: number;
  totalQuestions: number;
  failedQuestionIndex?: number;
  isTrapFailure?: boolean;
  isEarlyFailure?: boolean;
  isUltimateDefeat: boolean;
  ultimateReason?: 'TRAP_QUESTION' | 'EARLY_DEFEAT';
}

export const GAME_CONFIG = {
  STAGE_COUNT: 11,
  QUESTIONS_PER_MATCH: 10,
  INITIAL_HEARTS: 2,
  BASE_STAGE_TIME_MS: 15000,
  MIN_STAGE_TIME_MS: 8000,
  MAX_EXTRA_TIME_SKILL_MS: 3000,
  QUESTION_TIME_MS: 15000,
  MULTIPLAYER_DEFAULT_TIME_MS: 12000,
  EARLY_DEFEAT_LAST_QUESTION_INDEX: 5, // Q1..Q6 (0-indexed 0..5) => 終極打屁股 8下; Q7..Q10 => 5下
  MAX_PUNISH_HITS: 5,
  ULTIMATE_PUNISH_HITS: 8,
};

export function getStageQuestionTimeMs(stageNumber: number): number {
  const clamped = Math.max(1, Math.min(GAME_CONFIG.STAGE_COUNT, Math.round(stageNumber)));
  return Math.max(GAME_CONFIG.MIN_STAGE_TIME_MS, (16 - clamped) * 1000);
}

export type ProtagonistPunishStatus = 'NORMAL' | 'PUNISHED' | 'ULTIMATE_PUNISHED';

export type ProtagonistAbilityKind =
  | 'ELIMINATE_TWO'
  | 'HEART_SHIELD'
  | 'TIME_BOOST'
  | 'STREAK_HEAL'
  | 'EXTRA_TIME_ALL'
  | 'ELIMINATE_AND_TIME';

export interface ProtagonistAbility {
  protagonistId: string;
  kind: ProtagonistAbilityKind;
  name: string;
  shortLabel: string;
  summary: string;
  isActiveSkill: boolean;
  passiveExtraTimeMs?: number;
  activeTimeBoostMs?: number;
}

export const PROTAGONIST_ABILITIES: Record<string, ProtagonistAbility> = {
  protag_1: {
    protagonistId: 'protag_1',
    kind: 'ELIMINATE_TWO',
    name: '精密驗算',
    shortLabel: '主動 · 刪去兩錯項（限1次）',
    summary: '每場測驗可發動 1 次「精密驗算」，自動排除 2 個錯誤選項，大幅提高作答準確率。',
    isActiveSkill: true,
  },
  protag_2: {
    protagonistId: 'protag_2',
    kind: 'HEART_SHIELD',
    name: '心靈守護',
    shortLabel: '被動 · 抵銷1次扣心',
    summary: '每場測驗擁有 1 次「心靈守護」護盾，在一般題答錯或超時時自動抵銷扣愛心（紅框警示題除外）。',
    isActiveSkill: false,
  },
  protag_3: {
    protagonistId: 'protag_3',
    kind: 'TIME_BOOST',
    name: '冷靜凍結',
    shortLabel: '主動 · 當題 +3 秒（限1次）',
    summary: '每場測驗可發動 1 次「冷靜凍結」，立即為目前題目延長 +3 秒思考時間（上限 3 秒）。',
    isActiveSkill: true,
    activeTimeBoostMs: Math.min(GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS, 3000),
  },
  protag_4: {
    protagonistId: 'protag_4',
    kind: 'STREAK_HEAL',
    name: '暖陽補心',
    shortLabel: '被動 · 4連對回 1 心（限1次）',
    summary: '每場累積連續答對達 4 題時，若目前愛心少於 2 顆，自動回復 1 顆愛心（每場最多 1 次）。',
    isActiveSkill: false,
  },
  protag_5: {
    protagonistId: 'protag_5',
    kind: 'EXTRA_TIME_ALL',
    name: '疾風裕度',
    shortLabel: '被動 · 每題固定 +2 秒',
    summary: '在極限倒數中保持超前步調，全場每道數學題的作答時限固定額外增加 +2 秒。',
    isActiveSkill: false,
    passiveExtraTimeMs: Math.min(GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS, 2000),
  },
  protag_6: {
    protagonistId: 'protag_6',
    kind: 'ELIMINATE_AND_TIME',
    name: '靈感瞬察',
    shortLabel: '主動 · 排1錯項 +2 秒（限1次）',
    summary: '每場測驗可發動 1 次「靈感瞬察」，立即排除 1 個錯誤選項並替當題延長 +2 秒思考時間（上限 3 秒）。',
    isActiveSkill: true,
    activeTimeBoostMs: Math.min(GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS, 2000),
  },
};

export function getProtagonistAbility(protagonistId?: string | null): ProtagonistAbility {
  if (protagonistId && PROTAGONIST_ABILITIES[protagonistId]) {
    return PROTAGONIST_ABILITIES[protagonistId];
  }
  return PROTAGONIST_ABILITIES.protag_1;
}

export function getProtagonistQuestionDurationMs(
  baseDurationMs: number,
  protagonistId?: string | null,
): number {
  const ability = getProtagonistAbility(protagonistId);
  const passiveBonus = Math.min(
    GAME_CONFIG.MAX_EXTRA_TIME_SKILL_MS,
    Math.max(0, ability.passiveExtraTimeMs ?? 0),
  );
  return Math.max(GAME_CONFIG.MIN_STAGE_TIME_MS, baseDurationMs + passiveBonus);
}

export interface CharacterDefaultTexts {
  catchphrase: string;
  winTaunt: string;
  lossTaunt: string;
}

export const DEFAULT_PROTAGONIST_TEXTS: Record<string, CharacterDefaultTexts> = {
  protag_1: {
    catchphrase: '解題步驟已經全部就緒！今天的 10 道數學題我一定會穩穩過關！',
    winTaunt: '「太好了！每題都算得清清楚楚，成功過關啦！」',
    lossTaunt: '「嗚⋯⋯剛剛被打屁股了，我的小屁股還紅通通的，先請其他主角幫我接力吧⋯⋯」',
  },
  protag_2: {
    catchphrase: '深呼吸放輕鬆，即使偶爾算錯一次，心靈守護也會撐住我的！',
    winTaunt: '「耶！順利通過這關老師的數學考驗囉！」',
    lossTaunt: '「嗚哇⋯⋯挑戰失敗被打屁股了！小屁股當眾紅撲撲的好丟臉，快點選其他主角替我繼續挑戰吧⋯⋯」',
  },
  protag_3: {
    catchphrase: '面對倒數計時保持冷靜，關鍵時刻就用冷靜凍結爭取 +3 秒思考空間。',
    winTaunt: '「計算毫無誤差，這關的測驗順利完成了。」',
    lossTaunt: '「剛剛被老師打屁股了⋯⋯我的小屁股還留著羞人的溫度，請換其他主角幫我接手關卡吧。」',
  },
  protag_4: {
    catchphrase: '只要保持穩定的連對節奏，就能把愛心能量補回來，一起加油吧！',
    winTaunt: '「大成功！開心通過老師的數學關卡囉！」',
    lossTaunt: '「哎呀～被打屁股好害羞喔！我的小屁股現在紅通通的，先讓其他主角幫忙過關吧！」',
  },
  protag_5: {
    catchphrase: '多出兩秒的充裕時間，不管是四則運算還是應用題都能穩穩拿下！',
    winTaunt: '「節奏完全掌握在手裡，這關輕鬆通關！」',
    lossTaunt: '「失手被打屁股了⋯⋯當眾這樣好丟臉，請改選其他主角繼續把關卡破下去吧。」',
  },
  protag_6: {
    catchphrase: '看穿選項破綻再爭取額外兩秒！這場數學對決的節奏就由我來主導！',
    winTaunt: '「漂亮！靈感瞬察發揮得恰到好處，完美過關！」',
    lossTaunt: '「哎呀呀⋯⋯剛剛被打屁股了，我的小屁股還感覺得到手掌的溫度好害羞，先交給其他主角繼續闖關吧！」',
  },
};

export interface ProtagonistLobbyMonologue {
  moodLabel: string;
  monologue: string;
}

const PROTAGONIST_DEFEATED_MONOLOGUES: Record<
  string,
  { punished: string; ultimatePunished: string }
> = {
  protag_1: {
    punished:
      '「嗚⋯⋯剛剛數學測驗失手被打屁股了！我的小屁股現在紅通通又好害羞，拜託請先選其他主角幫我繼續闖關吧！」',
    ultimatePunished:
      '「嗚嗚⋯⋯被施以終極打屁股，我的小屁股連隔著內褲都覺得好燙好害羞⋯⋯先讓其他主角代替我挑戰吧！」',
  },
  protag_2: {
    punished:
      '「嗚哇⋯⋯剛才大意算錯被打屁股了，小屁股紅撲撲的讓我遮都遮不住⋯⋯快選其他主角幫我挑戰接下來的關卡喔！」',
    ultimatePunished:
      '「終極打屁股太羞人了啦⋯⋯小屁股發燙連內褲磨到都好難為情，請快選其他主角去贏回來吧！」',
  },
  protag_3: {
    punished:
      '「這次計算失準被打屁股了⋯⋯我的小屁股還留著令人害羞的掌印，請先挑選其他主角繼續推進關卡。」',
    ultimatePunished:
      '「承受完終極打屁股後，我的小屁股隔著內褲都覺得好羞恥⋯⋯實在太丟臉了，請更換其他主角接力應戰。」',
  },
  protag_4: {
    punished:
      '「哎呀～剛剛被打屁股了啦！我的小屁股紅撲撲的好丟臉⋯⋯請你先選擇其他主角替我繼續加油喔！」',
    ultimatePunished:
      '「嗚嗚⋯⋯終極打屁股真的好丟臉喔！我的小屁股跟內褲之間貼得好熱，臉都紅到耳根了，快選其他主角去挑戰老師吧！」',
  },
  protag_5: {
    punished:
      '「配速出錯被打屁股了⋯⋯在大家面前被拍小屁股好丟人，請先選擇其他主角繼續完成這場數學挑戰！」',
    ultimatePunished:
      '「好不容易撐完終極打屁股了⋯⋯隔著內褲都能感覺到小屁股紅通通的樣子好羞恥，先交給其他主角繼續推進關卡吧！」',
  },
  protag_6: {
    punished:
      '「哎呀～難得算錯被打屁股了⋯⋯我的小屁股隔著內褲都還覺得好燙好害羞，請點選其他主角幫我繼續闖關喔！」',
    ultimatePunished:
      '「終極打屁股實在太讓人害羞了⋯⋯我的小屁股連隔著內褲都一陣發燙，現在只想把臉藏起來，先讓其他主角接手吧！」',
  },
};

export function getProtagonistLobbyMonologue(
  protagonistId: string,
  punishStatus: ProtagonistPunishStatus,
  customCatchphrase?: string,
): ProtagonistLobbyMonologue {
  if (punishStatus === 'ULTIMATE_PUNISHED') {
    const line =
      PROTAGONIST_DEFEATED_MONOLOGUES[protagonistId]?.ultimatePunished ??
      PROTAGONIST_DEFEATED_MONOLOGUES.protag_1.ultimatePunished;
    return {
      moodLabel: '挑戰失敗 · 羞紅小屁股',
      monologue: line,
    };
  }
  if (punishStatus === 'PUNISHED') {
    const line =
      PROTAGONIST_DEFEATED_MONOLOGUES[protagonistId]?.punished ??
      PROTAGONIST_DEFEATED_MONOLOGUES.protag_1.punished;
    return {
      moodLabel: '挑戰失敗 · 被打屁股了',
      monologue: line,
    };
  }
  const baseLine =
    customCatchphrase?.trim() ||
    DEFAULT_PROTAGONIST_TEXTS[protagonistId]?.catchphrase ||
    '準備好接受國小數學闖關考驗了嗎？';
  const formatted = baseLine.startsWith('「') ? baseLine : `「${baseLine}」`;
  return {
    moodLabel: '準備就緒 · 角色自述',
    monologue: formatted,
  };
}

export const BOSS_PROFILES: BossProfile[] = [
  {
    id: 'boss_mai',
    stageNumber: 1,
    unlockRequirementBossId: null,
    name: '葉月舞',
    title: '基礎算術指導老師',
    city: '第一考場 · 操場教室',
    questionTimeMs: getStageQuestionTimeMs(1),
    stageMechanicLabel: '15 秒充裕計時 · 基礎混合計算',
    catchphrase: '第 1 關每題有整整 15 秒喔！加減乘除都要算仔細，失敗會有小小懲罰喔～♪',
    spankedTaunt: '哎呀～上次小屁股才被老師拍紅過，現在又敢走回操場教室啦？這次可別再害羞得求饒喔♪',
    ultimateSpankedTaunt: '哇～你可是被老師執行過終極打屁股的人呢！上次紅撲撲的樣子老師還記得清清楚楚喔，再來一次嗎？♪',
    punishLine: '「嘿嘿～連基礎算術都算錯喔？乖乖把小屁股翹高，啪～讓老師好好感受一下你羞紅的樣子吧♪」',
    trapMockLine: '老師插腰笑著調侃：「這題明明這麼簡單，我都特意畫紅框提醒你了還算錯！看清楚怎麼算吧：」',
    clearLine: '「不錯嘛！基本功很紮實，下一關的限時可會少 1 秒喔！」',
  },
  {
    id: 'boss_student',
    stageNumber: 2,
    unlockRequirementBossId: 'boss_mai',
    name: '蘇晴嵐',
    title: '資優數學助教',
    city: '第二考場 · 校園圖書館',
    questionTimeMs: getStageQuestionTimeMs(2),
    stageMechanicLabel: '14 秒計時 · 小數與單位試煉',
    catchphrase: '歡迎來到第 2 關，每題限時 14 秒。小數與單位概念都出在考卷裡了，要是失敗會有小小懲罰喔！',
    spankedTaunt: '哼哼，還記得上次在圖書館被翹起小屁股受罰的畫面嗎？才剛消紅又來挑戰，勇氣很可愛呢～',
    ultimateSpankedTaunt: '天哪，你就是那位在圖書館被終極打屁股 8 下的挑戰者吧？隔著內褲害羞發抖的模樣，助教記在筆記本裡了喔！',
    punishLine: '「這麼基礎的步驟也算錯啦？兩顆愛心用完，小屁股就得在圖書館翹起來接受羞羞的小懲罰囉！」',
    trapMockLine: '助教推了推筆記本調侃道：「這題難度明明超親民，紅框警告都亮起來了你還是粗心！來對照正解吧：」',
    clearLine: '「滿分精神可嘉！接下來就交給下一位老師出題考驗你了。」',
  },
  {
    id: 'boss_saori',
    stageNumber: 3,
    unlockRequirementBossId: 'boss_student',
    name: '橘紗織',
    title: '溫柔數學導師',
    city: '第三考場 · 教職員辦公室',
    questionTimeMs: getStageQuestionTimeMs(3),
    stageMechanicLabel: '13 秒計時 · 分數與單位換算',
    catchphrase: '第 3 關每題 13 秒，考題包含分數與單位換算，萬一答錯失敗會有小小懲罰喔，記得看仔細♪',
    spankedTaunt: '哎呀～小屁股上次才被老師隔著內褲輕拍過呢，臉紅的樣子真令人難忘，今天還要再來重溫嗎♪',
    ultimateSpankedTaunt: '呵呵，在教職員辦公室領過終極打屁股的你，一走進門是不是還覺得小屁股隱隱發燙呀？老師隨時準備好了喔♪',
    punishLine: '「哎呀，怎麼算到一半就失誤了呢？啪～老師會慢悠悠地隔著內褲輕拍你的小屁股，讓你害羞到記進心裡喔。」',
    trapMockLine: '橘老師掩嘴輕笑調侃：「這道題其實只是小小陷阱呢，老師都特別畫紅框提醒了怎麼還答錯呀？來看看吧：」',
    clearLine: '「細心度提升很多呢！老師很期待你在後面關卡的表現喔。」',
  },
  {
    id: 'boss_teacher',
    stageNumber: 4,
    unlockRequirementBossId: 'boss_saori',
    name: '顧若琳',
    title: '幾何與度量老師',
    city: '第四考場 · 數理實驗教室',
    questionTimeMs: getStageQuestionTimeMs(4),
    stageMechanicLabel: '12 秒計時 · 幾何與度量實戰',
    catchphrase: '來到第 4 關，每題限時縮短至 12 秒，幾何與單位計算混合登場，粗心失敗可是會有小小懲罰的喔！',
    spankedTaunt: '上次站在講台上被大家看著打屁股，應該很丟臉吧？既然還敢走回來，就別讓老師失望囉！',
    ultimateSpankedTaunt: '哦？連講台終極打屁股都親身體驗過了還敢再來？小屁股的手感紀錄還留在老師點名簿上呢！',
    punishLine: '「上課講過的觀念全忘了嗎？不用找藉口，直接上講台對著大家翹好小屁股，讓老師確認手感吧！」',
    trapMockLine: '顧老師敲了敲黑板冷笑：「這麼直覺的題目，紅框提示都亮起來了還算錯？看清楚步驟：」',
    clearLine: '「幾何與邏輯觀念非常清晰！不過後面的時間會越來越緊迫喔。」',
  },
  {
    id: 'boss_mio',
    stageNumber: 5,
    unlockRequirementBossId: 'boss_teacher',
    name: '神崎澪',
    title: '速算電競講師',
    city: '第五考場 · 數理實況攝影棚',
    questionTimeMs: getStageQuestionTimeMs(5),
    stageMechanicLabel: '11 秒快問快答 · 實況演算',
    catchphrase: '第 5 關每題只有 11 秒！實況鏡頭已經對準你囉，小心紅框陷阱題，失敗會有小小懲罰喔～',
    spankedTaunt: '直播間觀眾都記得你上次被打屁股臉紅的剪輯呢！今天還要再貢獻一段新精華給大家看嗎～',
    ultimateSpankedTaunt: '各位觀眾快看～上次在實況裡慘吃終極打屁股 8 下的挑戰者又回來送鏡頭啦！小屁股準備好上鏡了嗎？',
    punishLine: '「哈哈哈～時間到又算錯了對吧！啪～當著實況觀眾隔著內褲拍打小屁股的手感真讚，臉紅的樣子全拍進去囉！」',
    trapMockLine: '神崎澪對著麥克風大笑調侃：「明明是考驗細心度的小陷阱題，加了紅框反而被嚇到算錯啦！先看看正確算式吧：」',
    clearLine: '「哇這波心算手速太強了吧！不愧能撐過 11 秒快問快答！」',
  },
  {
    id: 'boss_anchor',
    stageNumber: 6,
    unlockRequirementBossId: 'boss_mio',
    name: '溫雪菲',
    title: '奧數競賽主考官',
    city: '第六考場 · 競賽演播廳',
    questionTimeMs: getStageQuestionTimeMs(6),
    stageMechanicLabel: '10 秒實況考驗 · 臨場心算',
    catchphrase: '進入第 6 關，每題只剩黃金 10 秒！全國轉播正在進行，一旦失誤失敗會有小小懲罰喔！',
    spankedTaunt: '先前您在演播廳公開被打屁股的畫面，收視率可是相當亮眼喔。這次想好要怎麼保護小屁股了嗎？',
    ultimateSpankedTaunt: '插播快報！曾在本台公開領受終極打屁股懲罰的選手再次登場囉～這次可別讓全國觀眾再笑一次呢！',
    punishLine: '「即時快報！挑戰者在直播中失手落敗，現場立刻公開執行小屁股特別懲罰，連內褲都藏不住囉！」',
    trapMockLine: '主播對著鏡頭微笑調侃：「這題明明只是常見的小陷阱，畫了紅框提醒竟然還是失守了呢，讓大家看看怎麼算：」',
    clearLine: '「臨場心算比我的提詞機還要穩定！準備迎接更緊湊的考驗吧！」',
  },
  {
    id: 'boss_kotone',
    stageNumber: 7,
    unlockRequirementBossId: 'boss_anchor',
    name: '白鳥琴音',
    title: '資優班首席教師',
    city: '第七考場 · 頂樓資優講堂',
    questionTimeMs: getStageQuestionTimeMs(7),
    stageMechanicLabel: '9 秒高壓考堂 · 邏輯應用',
    catchphrase: '第 7 關每題僅剩 9 秒，節奏更加緊湊。要是猶豫太久或誤踩紅框題導致失敗會有小小懲罰喔♪',
    spankedTaunt: '呵呵，小屁股上次才剛在頂樓講堂被打過呢，看你紅著臉站在門口的模樣，真是惹人憐愛又好笑♪',
    ultimateSpankedTaunt: '唉呀～被本小姐終極打屁股 8 下還不夠羞恥，居然又自己送上門來了嗎？今天的手掌可不會比較輕喔♪',
    punishLine: '「在 9 秒高壓下還是露出破綻了呢？乖乖站好，啪～讓本小姐細細確認一下你小屁股的手感吧♪」',
    trapMockLine: '白鳥老師搖著扇子輕笑：「這道題其實藏著很單純的小技巧，加上紅色警示也能看漏眼，真是令人失望呢。聽好正解：」',
    clearLine: '「你的實力確實配得上頂樓講堂，下一個 8 秒極限關卡就在前方。」',
  },
  {
    id: 'boss_queen',
    stageNumber: 8,
    unlockRequirementBossId: 'boss_kotone',
    name: '伊莉絲',
    title: '數學殿堂女皇主考官',
    city: '第八考場 · 數學榮耀殿堂',
    questionTimeMs: getStageQuestionTimeMs(8),
    stageMechanicLabel: '8 秒極限啟動 · 榮耀殿堂試煉',
    catchphrase: '第 8 關起進入每題極限 8 秒！只有保持冷靜才能過關，失敗會有小小懲罰喔！',
    spankedTaunt: '曾在本宮面前趴下被打屁股的挑戰者呀，竟然還敢抬頭再戰？希望這次小屁股能爭氣點囉！',
    ultimateSpankedTaunt: '哼哼，那場令全殿堂難忘的終極打屁股懲罰，你還記著嗎？再次踏入此地，可是要冒著重演羞辱的風險呢！',
    punishLine: '「在 8 秒數學殿堂倒下了嗎？在眾人面前乖乖趴好，連同內褲與小屁股一起接受這份羞恥的懲罰吧！」',
    trapMockLine: '女王在王座上俯視並嘲弄道：「這道小陷阱或基礎觀念題都畫上紅框警訊了，你竟然還答錯？這點考驗都看不破嗎：」',
    clearLine: '「真是出色⋯⋯竟能通過 8 秒極限考驗，但真正的星象與實驗室試煉才剛開始！」',
  },
  {
    id: 'boss_luna',
    stageNumber: 9,
    unlockRequirementBossId: 'boss_queen',
    name: '月見露娜',
    title: '星象數理天文講師',
    city: '第九考場 · 星空觀測天文台',
    questionTimeMs: getStageQuestionTimeMs(9),
    stageMechanicLabel: '維持 8 秒極限 · 星象深度算術',
    catchphrase: '第 9 關維持 8 秒極限時限，可別輕敵被簡單題騙到囉，如果失敗會有小小懲罰喔～♪',
    spankedTaunt: '星星跟我說，你上次在觀測台被打紅的小屁股才剛消下去呢～今天要不要再來占卜一次會不會臉紅呀？♪',
    ultimateSpankedTaunt: '哇喔，星圖裡特別標記著你被終極打屁股 8 下的紀錄喔！露娜老師都忍不住期待這次你會不會又害羞到求饒呢♪',
    punishLine: '「星象早就算出你這題會算錯了♪ 乖乖趴在觀測台上，啪～讓露娜老師輕輕拍紅你的小屁股吧！」',
    trapMockLine: '露娜指著星盤咯咯笑著調侃：「明明是考驗反應的小小陷阱題，配個紅框警告就讓你慌成這樣呀？看清楚算式吧：」',
    clearLine: '「在繁星般的試煉題海中依然游刃有餘⋯⋯接下來去實驗室見麗奈老師吧！」',
  },
  {
    id: 'boss_reina',
    stageNumber: 10,
    unlockRequirementBossId: 'boss_luna',
    name: '藤堂麗奈',
    title: '數理實驗室首席研究員',
    city: '第十考場 · 頂尖數理實驗室',
    questionTimeMs: getStageQuestionTimeMs(10),
    stageMechanicLabel: '維持 8 秒極限 · 精密極限測試',
    catchphrase: '歡迎來到第 10 關！計時維持 8 秒，全力測試你的極限穩定度，失敗會有小小懲罰喔！',
    spankedTaunt: '報告顯示你上次在實驗室被打屁股的羞紅反應相當明顯喔。今天再回來接受複檢，沒問題吧？',
    ultimateSpankedTaunt: '珍貴的終極打屁股實驗數據就記錄在這裡呢！你可是 8 掌全收的受試者，還敢再挑戰一次嗎？',
    punishLine: '「實驗數據證實抗壓度不足喔！啪～就在實驗室記錄一下你隔著內褲臉紅發燙的小屁股手感吧！」',
    trapMockLine: '麗奈推了推護目鏡調侃：「對照組測試結果出爐：這道紅框提示的小陷阱題竟然真的踩雷了呢！來確認一下算式：」',
    clearLine: '「驚人的演算精準度⋯⋯你有資格挑戰最後的「隨機鏡像終極試煉」！」',
  },
  {
    id: 'boss_mirror',
    stageNumber: 11,
    unlockRequirementBossId: 'boss_reina',
    name: '鏡像隨機考官',
    title: '未知幻影終極主考官',
    city: '最終考場 · 鏡像數理秘境',
    questionTimeMs: getStageQuestionTimeMs(11),
    stageMechanicLabel: '維持 8 秒極限 · 隨機老師監考',
    isRandomMirrorStage: true,
    catchphrase: '踏入第 11 關鏡像考場，每場將隨機召喚前十位老師之一親自出題！失敗同樣會有小小懲罰喔！',
    spankedTaunt: '鏡像記錄著你曾在這裡被打過屁股的窘樣呢～今天會由哪位老師再次拍響你的小屁股呢？',
    ultimateSpankedTaunt: '鏡面裡至今還映照著你在終極秘境連吃 8 掌終極打屁股的模樣呢！還敢再推開這扇門嗎？',
    punishLine: '「鏡像考官的突襲測驗宣告失敗！無論面對哪位老師，算錯題目都要害羞地把小屁股交出來受罰囉！」',
    trapMockLine: '鏡像老師笑著調侃：「在終極秘境裡連這道紅框提醒的考題也失手啦？趕緊看清楚正確解法吧：」',
    clearLine: '「不可思議的數學王者！你已經制霸全 11 關與隨機鏡像終極考場！」',
  },
];

export function getBossLobbyTaunt(
  boss: BossProfile,
  stats?: BossRecordStats,
  defaultCatchphrase?: string,
): { text: string; variant: 'DEFAULT' | 'SPANKED' | 'ULTIMATE'; badgeLabel: string | null } {
  const spankedCount = Math.max(0, stats?.spankedByBoss ?? 0);
  const ultimateCount = Math.max(0, stats?.ultimateSpankedByBoss ?? 0);
  if (ultimateCount > 0 && boss.ultimateSpankedTaunt) {
    return {
      text: boss.ultimateSpankedTaunt,
      variant: 'ULTIMATE',
      badgeLabel: `曾被終極打屁股 ${ultimateCount} 次`,
    };
  }
  if (spankedCount > 0 && boss.spankedTaunt) {
    return {
      text: boss.spankedTaunt,
      variant: 'SPANKED',
      badgeLabel: `曾被打屁股 ${spankedCount} 次`,
    };
  }
  return {
    text: defaultCatchphrase || boss.catchphrase,
    variant: 'DEFAULT',
    badgeLabel: null,
  };
}

export const GALLERY_BOSS_PROFILES: BossProfile[] = BOSS_PROFILES.filter(
  (b) => !b.isRandomMirrorStage,
);

export function resolveMirrorBossForMatch(
  stageBoss: BossProfile,
  rng: () => number = createTimeSeededRng({ stageNumber: stageBoss.stageNumber, bossId: stageBoss.id }),
): BossProfile {
  if (!stageBoss.isRandomMirrorStage || GALLERY_BOSS_PROFILES.length === 0) {
    return stageBoss;
  }
  const picked =
    GALLERY_BOSS_PROFILES[Math.floor(rng() * GALLERY_BOSS_PROFILES.length)] ??
    GALLERY_BOSS_PROFILES[0];
  return {
    ...stageBoss,
    appearanceBossId: picked.id,
    name: `鏡像 · ${picked.name}`,
    title: `隨機鏡像監考（${picked.title}）`,
    catchphrase: `【隨機鏡像召喚】我是「${picked.name}」！第 11 關維持 8 秒極限挑戰，接招吧！`,
    punishLine: picked.punishLine,
    trapMockLine: picked.trapMockLine,
    clearLine: `「連隨機鏡像考官「${picked.name}」的終極試煉都完美突破，真正制霸全關卡了！」`,
  };
}

export function getDefaultCharacterTexts(characterId: string): CharacterDefaultTexts {
  const boss = BOSS_PROFILES.find((b) => b.id === characterId);
  if (boss) {
    return {
      catchphrase: boss.catchphrase,
      winTaunt: boss.punishLine,
      lossTaunt: boss.clearLine,
    };
  }
  return (
    DEFAULT_PROTAGONIST_TEXTS[characterId] ?? {
      catchphrase: '準備好迎戰國小數學全關卡挑戰了嗎？',
      winTaunt: '「順利通過這一關啦！」',
      lossTaunt: '「被打屁股了⋯⋯先換其他主角繼續闖關吧！」',
    }
  );
}

const SHORT_BOSS_BATTLE_LINES: Record<string, string> = {
  boss_mai: '「失敗會有小小懲罰喔♪」',
  boss_student: '「答錯要罰小屁股喔！」',
  boss_saori: '「別看錯，會有小懲罰喔。」',
  boss_teacher: '「失誤就上台領罰囉！」',
  boss_mio: '「失敗的話就拍小屁股囉♪」',
  boss_anchor: '「失敗會有小小懲罰喔！」',
  boss_kotone: '「答錯就拍拍小屁股吧♪」',
  boss_queen: '「8 秒極限，失誤受罰喔！」',
  boss_luna: '「失敗有小小懲罰喔♪」',
  boss_reina: '「算錯要測小屁股手感囉。」',
  boss_mirror: '「失敗會有小小懲罰喔！」',
};

export function getShortBossBattleComment(
  bossId: string,
  phase: 'COUNTDOWN' | 'QUESTION' | 'REVEAL',
  isTrapWarning?: boolean,
): string {
  if (phase === 'COUNTDOWN') return '「測驗準備開始！」';
  if (phase === 'REVEAL') return '「看看這題解法吧。」';
  if (isTrapWarning) return '「紅框題，別按錯囉！」';
  return SHORT_BOSS_BATTLE_LINES[bossId] ?? '「專心算好這題吧！」';
}

/**
 * Explanation tone formatter:
 * - Normal questions: purely objective, clear arithmetic explanation.
 * - Trap warning questions on wrong/timeout ONLY: prepend teacher mocking/teasing intro.
 */
export function formatQuestionExplanation(
  question: Pick<TriviaQuestion, 'explanation' | 'isTrapWarning'>,
  isWrongOrTimeout: boolean,
  boss?: Pick<BossProfile, 'trapMockLine'> | null,
): string {
  if (!isWrongOrTimeout || !question.isTrapWarning) {
    return question.explanation;
  }
  const opener =
    boss?.trapMockLine?.trim() ||
    '老師笑著調侃：「我都特別畫紅框提醒要小心了，怎麼還是不小心踩中了呢？來看看正確算法吧：」';
  return `${opener}\n${question.explanation}`;
}

export function getRolePunishPresets(
  opponentId?: string,
  _isOpponentPunisher: boolean = true,
): string[] {
  switch (opponentId) {
    case 'boss_mai':
      return [
        '「啪～基礎計算還敢粗心大意，把小屁股拍得紅撲撲的看你有多害羞！」',
        '「加減乘除順序又算錯了吧？乖乖翹高，讓老師再細細感受一下小屁股的手感！」',
        '「啪～大家可都在看著喔，這記拍打小屁股是不是讓你丟臉到抬不起頭了呢？」',
        '「最後一掌輕輕揉開～隔著內褲都感覺到你害羞得發燙了吧♪」',
      ];
    case 'boss_student':
      return [
        '「啪～在安靜的圖書館被罰拍小屁股，是不是羞得恨不得鑽進書堆裡呀？」',
        '「在圖書館答輸助教，就得乖乖露出一點內褲邊緣領受錯題訂正的小懲罰！」',
        '「自習時間還沒結束呢，啪～這記手掌慢悠悠落下，確認你記住算式與這份羞恥感了嗎？」',
        '「最後一掌輕撫收尾，小屁股熱熱的提醒你下次計算紙要寫整齊喔！」',
      ];
    case 'boss_saori':
      return [
        '「啪～老師會用溫柔的節奏，一下一下隔著內褲把你的小屁股拍得羞紅喔。」',
        '「看題目要一字一句讀清楚呢，啪～像這樣被老師當成小孩般輕拍是不是很丟臉？」',
        '「愛心歸零太可惜了，站好繼續承受老師慢悠悠確認小屁股手感的羞羞懲罰吧。」',
        '「最後這掌隔著內褲輕輕貼住小屁股收尾，臉紅透的樣子真是可愛呢♪」',
      ];
    case 'boss_teacher':
      return [
        '「三角形面積忘記除以 2 可是大失誤，啪～上講台當著全班把小屁股翹好！」',
        '「周長和面積又搞混了對吧？再啪～一下，讓大家的視線都盯著你紅通通的小屁股！」',
        '「隨堂測驗不及格真丟臉，老師親自隔著內褲輕拍你的小屁股執行特別懲罰！」',
        '「最後一記掌心貼著小屁股確認手感，下次幾何題記得多畫圖喔！」',
      ];
    case 'boss_mio':
      return [
        '「啪～實況主親手送上公開羞恥的小屁股懲罰！彈幕全在笑你囉♪」',
        '「心算手速跟不上對吧？啪～這記貼著內褲拍打的手感真讓人停不下來！」',
        '「鏡頭剛好特寫到你羞紅的小屁股和內褲邊緣，下次計算可別再卡頓囉！」',
        '「GG 收工！啪～這最後一掌把你害羞到耳根通紅的表情全錄進實況精華啦！」',
      ];
    case 'boss_anchor':
      return [
        '「啪～全國觀眾正在見證這記頭條等級的公開小屁股懲罰！」',
        '「10 秒倒數好緊張對吧？主播親手輕拍小屁股，把你丟臉的模樣播送出去囉♪」',
        '「啪～提詞機也寫著答錯要公開處罰，隔著內褲被拍打的手感怎麼樣呀？」',
        '「新聞播報最後再輕輕拍一下收尾，小屁股害羞發燙的模樣就交給下位隊友接棒吧！」',
      ];
    case 'boss_kotone':
      return [
        '「啪～9 秒都撐不住嗎？在頂樓講堂這樣翹起小屁股受罰可真難為情呢♪」',
        '「在資優講堂出錯實在太丟臉了，啪～這掌讓你好好記住這份羞恥感。」',
        '「手掌貼在小屁股上的手感剛剛好，連內褲的輪廓都被本小姐看得一清二楚了呢。」',
        '「最後這記輕撫落款收尾，隔著內褲也能感受到你羞得發顫吧？」',
      ];
    case 'boss_queen':
      return [
        '「啪～在數學殿堂落敗，就乖乖當眾翹起小屁股領受這份羞辱吧！」',
        '「連這題都算錯真是丟臉，啪～這記慢悠悠的拍打就是殿堂的特別羞恥紀錄！」',
        '「數學女王面前無人能掩飾失誤，連同小屁股與內褲被看光的羞恥感一起收下吧！」',
        '「最後一掌貼著紅撲撲的小屁股收尾，調整好害羞的心情再帶著夥伴回來吧！」',
      ];
    case 'boss_luna':
      return [
        '「啪～星象早已揭示你的失誤！趴在觀測台上露出的小屁股好害羞喔♪」',
        '「題目還沒難倒你卻先慌了手腳，啪～隔著內褲確認小屁股的手感囉♪」',
        '「觀測儀可沒辦法遮住你發紅的臉喔，乖乖再承受這一掌羞羞的輕拍！」',
        '「最後一掌順應星軌輕輕落下，去看看剛剛讓你出糗的算術詳解吧♪」',
      ];
    case 'boss_reina':
      return [
        '「啪～實驗紀錄寫入：受試者計算失誤，開始觀察小屁股受罰時的害羞反應！」',
        '「這記貼在小屁股上的手感與臉紅升溫數據，就是最誠實的羞恥樣本喔♪」',
        '「精確算式可容不下一點誤差，啪～再補上一記隔著內褲的近距離手感紀錄！」',
        '「實驗階段結束！先擦擦害羞的眼淚，再看詳解換下一位受試者吧！」',
      ];
    default:
      return [
        '「啪～」手掌落下輕拍在小屁股上，整個人瞬間害羞到臉紅！',
        '確認了一下手感後又「啪～」地拍了一下，真夠丟臉的！',
        '掌心隔著內褲輕輕落下，小屁股紅撲撲的樣子好害羞！',
        '最後一掌「啪～」地落定，快去看看剛剛讓自己出糗的錯題詳解吧！',
      ];
  }
}

const CSPRNG_BUFFER_SIZE = 256;
const csprngBuffer = new Uint32Array(CSPRNG_BUFFER_SIZE);
let csprngCursor = CSPRNG_BUFFER_SIZE;
let fallbackEntropyState = 0x9e3779b9;

function nextTrueRandomUint32(): number {
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    if (csprngCursor >= CSPRNG_BUFFER_SIZE) {
      cryptoObj.getRandomValues(csprngBuffer);
      csprngCursor = 0;
    }
    return csprngBuffer[csprngCursor++] >>> 0;
  }

  // Fallback only if Web Crypto is unavailable
  const now = Date.now() >>> 0;
  const perf =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? Math.floor(performance.now() * 1000) >>> 0
      : 0;
  const mathPart = Math.floor(Math.random() * 0x100000000) >>> 0;
  fallbackEntropyState = (Math.imul(fallbackEntropyState ^ now ^ perf, 0x85ebca6b) + 0x6d2b79f5) >>> 0;
  return (fallbackEntropyState ^ mathPart) >>> 0;
}

/**
 * True uniform 53-bit floating point random number in [0, 1) backed by crypto.getRandomValues.
 */
function trueRandomFloat(): number {
  const hi = nextTrueRandomUint32() >>> 5; // 27 bits
  const lo = nextTrueRandomUint32() >>> 6; // 26 bits
  return (hi * 67108864 + lo) / 9007199254740992;
}

/**
 * Unbiased uniform integer in [0, maxExclusive - 1] using rejection sampling (eliminates modulo bias).
 */
function randomInt(maxExclusive: number, rng?: () => number): number {
  if (!Number.isFinite(maxExclusive) || maxExclusive <= 1) return 0;
  const bound = Math.floor(maxExclusive);
  const useDefaultCsprng = !rng || rng === trueRandomFloat;

  if (bound <= 0x100000000) {
    const limit = Math.floor(0x100000000 / bound) * bound;
    while (true) {
      const candidate = useDefaultCsprng
        ? nextTrueRandomUint32()
        : Math.floor(rng!() * 0x100000000) >>> 0;
      if (candidate < limit) {
        return candidate % bound;
      }
    }
  }

  return Math.min(bound - 1, Math.floor((useDefaultCsprng ? trueRandomFloat() : rng!()) * bound));
}

export interface MultiParamSeedContext {
  stageNumber?: number;
  bossId?: string;
  protagonistId?: string;
  cooldownCount?: number;
  seedHint?: number;
}

/**
 * Returns a true-random generator backed by Web Crypto CSPRNG (every call reads fresh entropy).
 * Parameter kept optional for backward compatibility with callers.
 */
export function createTimeSeededRng(_seedHintOrContext?: number | MultiParamSeedContext): () => number {
  return trueRandomFloat;
}

export function shuffleArray<T>(
  items: readonly T[],
  rng: () => number = createTimeSeededRng(),
): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, rng);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const COMBINED_RAW_BANK: MathQuestionSeed[] = [
  ...MATH_QUESTIONS_PART_A,
  ...MATH_QUESTIONS_PART_B,
  ...MATH_QUESTIONS_PART_C,
];

export const TRIVIA_BANK: TriviaQuestion[] = COMBINED_RAW_BANK.map((q, idx) => {
  const targetIndex = idx % 4;
  if (q.correctIndex === targetIndex) return q;
  const rotated: [string, string, string, string] = [...q.options] as [
    string,
    string,
    string,
    string,
  ];
  const prevAtTarget = rotated[targetIndex];
  rotated[targetIndex] = rotated[q.correctIndex];
  rotated[q.correctIndex] = prevAtTarget;
  return {
    ...q,
    options: rotated,
    correctIndex: targetIndex,
  };
});

export const TRIVIA_BY_ID = new Map<string, TriviaQuestion>(TRIVIA_BANK.map((q) => [q.id, q]));

function shuffleQuestionOptionsWithMeta(
  q: TriviaQuestion,
  rng: () => number = createTimeSeededRng(),
): { question: TriviaQuestion; orderIndices: [number, number, number, number] } {
  const indices = shuffleArray([0, 1, 2, 3], rng) as [number, number, number, number];
  const nextOptions: [string, string, string, string] = [
    q.options[indices[0]],
    q.options[indices[1]],
    q.options[indices[2]],
    q.options[indices[3]],
  ];
  const nextCorrectIndex = indices.indexOf(q.correctIndex);
  return {
    question: {
      ...q,
      options: nextOptions,
      correctIndex: nextCorrectIndex,
    },
    orderIndices: indices,
  };
}

/**
 * Reconstructs a TriviaQuestion deterministically from synced room data
 * (`questionIds[i]` + `questionOrders[i]`, e.g. `"2,0,3,1|T"` / `"2,0,3,1|G"` / `"2,0,3,1"`).
 */
export function buildTriviaQuestionFromSync(
  questionId: string,
  orderSpec: string,
): TriviaQuestion | null {
  const base = TRIVIA_BY_ID.get(questionId);
  if (!base) return null;
  const [permPart, tagPart] = orderSpec.split('|');
  const rawIdx = permPart.split(',').map((s) => Number(s));
  const validPerm =
    rawIdx.length === 4 &&
    [0, 1, 2, 3].every((n) => rawIdx.includes(n))
      ? (rawIdx as [number, number, number, number])
      : ([0, 1, 2, 3] as [number, number, number, number]);

  const nextOptions: [string, string, string, string] = [
    base.options[validPerm[0]],
    base.options[validPerm[1]],
    base.options[validPerm[2]],
    base.options[validPerm[3]],
  ];
  const nextCorrectIndex = validPerm.indexOf(base.correctIndex);
  return {
    ...base,
    options: nextOptions,
    correctIndex: nextCorrectIndex,
    isTrapWarning: tagPart === 'T',
    isGiveaway: tagPart === 'G',
  };
}

export function encodeQuestionOrderSpec(
  orderIndices: [number, number, number, number],
  isTrapWarning?: boolean,
  isGiveaway?: boolean,
): string {
  const perm = orderIndices.join(',');
  if (isTrapWarning) return `${perm}|T`;
  if (isGiveaway) return `${perm}|G`;
  return perm;
}

export function createShuffledQuestionDeck(
  seedOrContext?: number | MultiParamSeedContext,
): string[] {
  const rng = createTimeSeededRng(seedOrContext);
  return shuffleArray(
    TRIVIA_BANK.map((q) => q.id),
    rng,
  );
}

const RECENT_QUESTION_COOLDOWN = 60;

/**
 * Stage-based difficulty probability weights for standard (non-trap, non-giveaway) questions.
 * Higher stages skew progressively toward Grade 5-6 (HARD) questions.
 */
export function getStageDifficultyWeights(stageNumber: number): Record<QuestionDifficulty, number> {
  if (stageNumber <= 2) return { EASY: 0.65, MEDIUM: 0.25, HARD: 0.1 };
  if (stageNumber <= 4) return { EASY: 0.35, MEDIUM: 0.45, HARD: 0.2 };
  if (stageNumber <= 6) return { EASY: 0.2, MEDIUM: 0.45, HARD: 0.35 };
  if (stageNumber <= 8) return { EASY: 0.1, MEDIUM: 0.35, HARD: 0.55 };
  return { EASY: 0.05, MEDIUM: 0.2, HARD: 0.75 };
}

export function getStageTrapAndGiveawayQuota(_stageNumber: number): {
  minTrapQuota: number;
} {
  // Every stage guarantees at least 3 red-border trap warning questions; remaining slots are decided probabilistically.
  return { minTrapQuota: 3 };
}

function sampleTargetDifficulty(
  weights: Record<QuestionDifficulty, number>,
  rng: () => number,
): QuestionDifficulty {
  const r = rng();
  if (r < weights.EASY) return 'EASY';
  if (r < weights.EASY + weights.MEDIUM) return 'MEDIUM';
  return 'HARD';
}

/**
 * True-Random Unbiased + Silent Stage-Weighted Question Selection:
 * 1. Every stage guarantees at least 3 trap warning questions (`isTrapWarning`) drawn uniformly
 *    at random from `isTrapCandidate` across ALL grades (1-6).
 * 2. All remaining slots (7 of 10) are decided probabilistically with CSPRNG sampling:
 *    - Probabilistic chance to roll extra red-border trap questions,
 *    - Probabilistic chance to roll giveaway / easy questions (`isGiveawayCandidate`),
 *    - Otherwise draw standard questions silently weighted by `getStageDifficultyWeights(stageNumber)`
 *      and uniformly sampled among all eligible candidates in the deck.
 */
export function pickFairMatchQuestions(
  deckIds: readonly string[],
  count: number = GAME_CONFIG.QUESTIONS_PER_MATCH,
  seedHintOrContext?: number | MultiParamSeedContext,
  recentIds: readonly string[] = [],
): {
  questions: TriviaQuestion[];
  questionOrders: string[];
  nextDeck: string[];
  nextRecentIds: string[];
} {
  const contextObj: MultiParamSeedContext =
    typeof seedHintOrContext === 'object' && seedHintOrContext !== null
      ? { ...seedHintOrContext, cooldownCount: recentIds.length }
      : { seedHint: seedHintOrContext, cooldownCount: recentIds.length };

  const rng = createTimeSeededRng(contextObj);
  const stageNum = Math.max(1, contextObj.stageNumber ?? 1);
  const validRecent = recentIds
    .filter((id) => TRIVIA_BY_ID.has(id))
    .slice(-RECENT_QUESTION_COOLDOWN);
  const cooldownSet = new Set<string>(validRecent);

  const seenInDeck = new Set<string>();
  const validDeck: string[] = [];
  for (const id of deckIds) {
    if (TRIVIA_BY_ID.has(id) && !seenInDeck.has(id)) {
      seenInDeck.add(id);
      validDeck.push(id);
    }
  }

  let workingDeck =
    validDeck.length > 0
      ? shuffleArray(validDeck, rng)
      : createShuffledQuestionDeck(contextObj);

  const chosenIds = new Set<string>();
  const categoryCountInMatch = new Map<TriviaCategory, number>();

  const pullOneFromPool = (
    predicate: (q: TriviaQuestion) => boolean,
    preferNoCooldown: boolean,
    maxPerCat: number,
  ): TriviaQuestion | null => {
    const pickRandomInDeck = (deck: string[], honorCd: boolean, capCat: number): TriviaQuestion | null => {
      const candidates: TriviaQuestion[] = [];
      for (let i = 0; i < deck.length; i++) {
        const id = deck[i];
        if (chosenIds.has(id)) continue;
        if (honorCd && cooldownSet.has(id)) continue;
        const q = TRIVIA_BY_ID.get(id);
        if (!q || !predicate(q)) continue;
        if ((categoryCountInMatch.get(q.category) ?? 0) >= capCat) continue;
        candidates.push(q);
      }
      if (candidates.length === 0) return null;
      return candidates[randomInt(candidates.length, rng)];
    };

    let found = pickRandomInDeck(workingDeck, preferNoCooldown, maxPerCat);
    if (!found && preferNoCooldown) {
      found = pickRandomInDeck(workingDeck, false, maxPerCat);
    }
    if (!found) {
      found = pickRandomInDeck(workingDeck, false, count);
    }
    if (!found) {
      // Refill from full bank shuffled uniformly so trap/giveaway or weighted items never starve
      const backupDeck = createShuffledQuestionDeck(contextObj);
      found =
        pickRandomInDeck(backupDeck, true, maxPerCat) ??
        pickRandomInDeck(backupDeck, false, count);
      if (workingDeck.length === 0) {
        workingDeck = backupDeck;
      }
    }

    if (found) {
      chosenIds.add(found.id);
      categoryCountInMatch.set(found.category, (categoryCountInMatch.get(found.category) ?? 0) + 1);
      workingDeck = workingDeck.filter((id) => id !== found!.id);
    }
    return found;
  };

  const { minTrapQuota } = getStageTrapAndGiveawayQuota(stageNum);
  const safeMinTraps = Math.min(minTrapQuota, Math.max(0, count));
  const remainingSlots = Math.max(0, count - safeMinTraps);

  // 1. Guaranteed minimum of 3 Trap Questions per stage (cross-grade overly-simple & little traps)
  const trapItems: TriviaQuestion[] = [];
  for (let i = 0; i < safeMinTraps; i++) {
    const picked =
      pullOneFromPool((q) => Boolean(q.isTrapCandidate), true, 3) ??
      pullOneFromPool((q) => q.difficulty === 'EASY', true, 4);
    if (picked) {
      trapItems.push({ ...picked, isTrapWarning: true, isGiveaway: false });
    }
  }

  // 2. Remaining slots decided probabilistically: extra traps, giveaways, or stage-weighted questions
  const weights = getStageDifficultyWeights(stageNum);
  const nonTrapItems: TriviaQuestion[] = [];

  for (let i = 0; i < remainingSlots; i++) {
    const roll = rng();
    if (roll < 0.24) {
      // Probabilistic additional red-border trap question
      const picked =
        pullOneFromPool((q) => Boolean(q.isTrapCandidate), true, 4) ??
        pullOneFromPool((q) => q.difficulty === 'EASY', true, 4);
      if (picked) {
        trapItems.push({ ...picked, isTrapWarning: true, isGiveaway: false });
        continue;
      }
    } else if (roll < 0.46) {
      // Probabilistic giveaway / easy question
      const picked =
        pullOneFromPool((q) => Boolean(q.isGiveawayCandidate), true, 3) ??
        pullOneFromPool((q) => q.difficulty === 'EASY', true, 4);
      if (picked) {
        nonTrapItems.push({ ...picked, isTrapWarning: false, isGiveaway: true });
        continue;
      }
    }

    const targetDiff = sampleTargetDifficulty(weights, rng);
    const picked =
      pullOneFromPool((q) => q.difficulty === targetDiff, true, 4) ??
      pullOneFromPool(() => true, true, 5) ??
      pullOneFromPool(() => true, false, count);
    if (picked) {
      nonTrapItems.push({ ...picked, isTrapWarning: false, isGiveaway: false });
    }
  }

  if (workingDeck.length === 0) {
    workingDeck = createShuffledQuestionDeck(contextObj);
  }

  // Keep Q1 non-trap whenever available; mix remaining non-traps & all traps randomly across Q2..Q10
  const nonTrapMixed = shuffleArray(nonTrapItems, rng);
  const trapMixed = shuffleArray(trapItems, rng);
  const slots: TriviaQuestion[] = [];
  if (nonTrapMixed.length > 0) {
    slots.push(nonTrapMixed[0]);
    slots.push(...shuffleArray([...nonTrapMixed.slice(1), ...trapMixed], rng));
  } else {
    slots.push(...trapMixed);
  }

  const finalQuestions: TriviaQuestion[] = [];
  const questionOrders: string[] = [];
  for (const q of slots) {
    const { question, orderIndices } = shuffleQuestionOptionsWithMeta(q, rng);
    finalQuestions.push(question);
    questionOrders.push(encodeQuestionOrderSpec(orderIndices, q.isTrapWarning, q.isGiveaway));
  }

  const nextRecentIds = [
    ...validRecent,
    ...finalQuestions.map((q) => q.id),
  ].slice(-RECENT_QUESTION_COOLDOWN);

  return {
    questions: finalQuestions,
    questionOrders,
    nextDeck: workingDeck,
    nextRecentIds,
  };
}
