import {
  MATH_QUESTIONS_PART_A,
  type MathCategory,
  type MathQuestionSeed,
  type QuestionDifficulty,
} from './mathQuestionsA.ts';
import { MATH_QUESTIONS_PART_B } from './mathQuestionsB.ts';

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
    lossTaunt: '「嗚哇⋯⋯挑戰失敗被打屁股了！我的小屁股好痛，快點選其他主角替我繼續挑戰吧⋯⋯」',
  },
  protag_3: {
    catchphrase: '面對倒數計時保持冷靜，關鍵時刻就用冷靜凍結爭取 +3 秒思考空間。',
    winTaunt: '「計算毫無誤差，這關的測驗順利完成了。」',
    lossTaunt: '「剛剛被老師打屁股了⋯⋯我的小屁股還麻麻的，請換其他主角幫我接手關卡吧。」',
  },
  protag_4: {
    catchphrase: '只要保持穩定的連對節奏，就能把愛心能量補回來，一起加油吧！',
    winTaunt: '「大成功！開心通過老師的數學關卡囉！」',
    lossTaunt: '「哎呀～被打屁股好痛喔！我的小屁股現在紅通通的，先讓其他主角幫忙過關吧！」',
  },
  protag_5: {
    catchphrase: '多出兩秒的充裕時間，不管是四則運算還是應用題都能穩穩拿下！',
    winTaunt: '「節奏完全掌握在手裡，這關輕鬆通關！」',
    lossTaunt: '「失手被打屁股了⋯⋯我的小屁股好燙，請改選其他主角繼續把關卡破下去吧。」',
  },
  protag_6: {
    catchphrase: '看穿選項破綻再爭取額外兩秒！這場數學對決的節奏就由我來主導！',
    winTaunt: '「漂亮！靈感瞬察發揮得恰到好處，完美過關！」',
    lossTaunt: '「哎呀呀⋯⋯剛剛被打屁股了，我的小屁股被拍得好響，先交給其他主角繼續闖關吧！」',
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
      '「嗚⋯⋯剛剛數學測驗失手被打屁股了！我的小屁股現在紅通通又發燙，拜託請先選其他主角幫我繼續闖關吧！」',
    ultimatePunished:
      '「嗚嗚⋯⋯被狠狠施以終極打屁股，我的小屁股連隔著內褲都覺得好燙好害羞⋯⋯先讓其他主角代替我挑戰吧！」',
  },
  protag_2: {
    punished:
      '「嗚哇⋯⋯剛才大意算錯被打屁股了，我的小屁股痛到揉個不停⋯⋯快選其他主角幫我挑戰接下來的關卡喔！」',
    ultimatePunished:
      '「終極打屁股太羞人了啦⋯⋯我的小屁股腫腫的好痛，連內褲磨到都在發熱，請快選其他主角去贏回來吧！」',
  },
  protag_3: {
    punished:
      '「這次計算失準被打屁股了⋯⋯我的小屁股還留著清脆的掌印，請先挑選其他主角繼續推進關卡。」',
    ultimatePunished:
      '「承受完終極打屁股後，我的小屁股隔著內褲都覺得一陣陣發麻⋯⋯實在太丟臉了，請更換其他主角接力應戰。」',
  },
  protag_4: {
    punished:
      '「哎呀～剛剛被打屁股了啦！我的小屁股紅撲撲的都在發熱⋯⋯請你先選擇其他主角替我繼續加油喔！」',
    ultimatePunished:
      '「嗚嗚⋯⋯終極打屁股真的好痛喔！我的小屁股跟內褲之間貼得好熱，眼淚都要掉下來了，快選其他主角去挑戰老師吧！」',
  },
  protag_5: {
    punished:
      '「配速出錯被打屁股了⋯⋯我的小屁股又麻又痛，請先選擇其他主角繼續完成這場數學挑戰！」',
    ultimatePunished:
      '「咬牙撐完終極打屁股了⋯⋯我的小屁股發燙到連內褲的布料都覺得好刺痛，先交給其他主角繼續推進關卡吧！」',
  },
  protag_6: {
    punished:
      '「哎呀～難得算錯被打屁股了⋯⋯我的小屁股被拍得好響好疼，請點選其他主角幫我繼續闖關喔！」',
    ultimatePunished:
      '「終極打屁股威力太驚人了⋯⋯我的小屁股連隔著內褲都一陣發燙，暫時要好好趴著揉一揉，先讓其他主角接手吧！」',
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
      moodLabel: '挑戰失敗 · 紅腫小屁股',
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
    catchphrase: '第 1 關每題有整整 15 秒喔！加減乘除都要算仔細，遇到紅框提示題時可別大意失手囉！',
    punishLine: '「嘿嘿～連基礎算術都算錯喔？既然挑戰失敗了，就乖乖站好讓老師打屁股長長記性吧！」',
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
    catchphrase: '歡迎來到第 2 關，這關每題限時 14 秒。小數與單位概念都出在考卷裡了，紅框題目記得再檢查一遍喔！',
    punishLine: '「這麼基礎的步驟也算錯啦？兩顆愛心用完就得接受圖書館特別輔導——打屁股囉！」',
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
    catchphrase: '第 3 關每題 13 秒，考題包含分數與單位換算，遇到紅框警示題時要保持細心不要把數字看反了喔。',
    punishLine: '「哎呀，怎麼算到一半就失誤了呢？老師這頓溫柔卻響亮的打屁股，會幫你把觀念記進心裡喔。」',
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
    catchphrase: '來到第 4 關，每題限時縮短至 12 秒，幾何與單位計算混合登場，粗心大意可是會直接上講台領罰的！',
    punishLine: '「上課講過的觀念全忘了嗎？不用找藉口，直接上講台領取這頓愛的教育！」',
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
    catchphrase: '第 5 關每題只有 11 秒！實況鏡頭已經對準你的計算紙了，小心紅框陷阱題，手速跟不上就準備公開受罰吧！',
    punishLine: '「哈哈哈～時間到又算錯了對吧！攝影機剛好拍清楚，乖乖站好接受這頓清脆打屁股實況吧！」',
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
    catchphrase: '進入第 6 關，每題只剩黃金 10 秒！全國轉播正在進行，一旦答錯紅框提示題可會立刻宣告敗北喔！',
    punishLine: '「即時快報！挑戰者在 10 秒考驗中失手落敗，現場立刻執行打屁股處罰！」',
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
    catchphrase: '第 7 關每題僅剩 9 秒，題目節奏更加刁鑽緊湊。只要猶豫兩秒鐘或誤踩紅框題，本小姐就要親手給你教訓了。',
    punishLine: '「在 9 秒高壓下還是露出破綻了呢？既然挑戰失敗，就由本小姐親手賞你一頓優雅又響亮的教訓吧！」',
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
    catchphrase: '第 8 關起進入每題極限 8 秒！高壓考題與紅框提示題隨時出現，只有保持冷靜才能過關，愛心歸零就準備受罰！',
    punishLine: '「在 8 秒數學殿堂倒下了嗎？乖乖接受這頓響徹考場的打屁股懲罰吧！」',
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
    catchphrase: '第 9 關維持 8 秒極限時限，考卷挑戰強度再升級，同時穿插意想不到的簡單題與紅框提示題，可別輕敵被騙囉！',
    punishLine: '「星象早就算出你這題會算錯了♪ 乖乖趴在觀測台上，讓露娜老師賞你一頓清脆的巴掌吧！」',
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
    catchphrase: '歡迎來到第 10 關！計時維持 8 秒，結合高強度試題與不定出現的紅框陷阱題，全力測試你的極限穩定度！',
    punishLine: '「實驗數據證實你的抗壓度不足喔！現在就在實驗室接受這頓精準又響亮的懲罰紀錄吧！」',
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
    catchphrase: '踏入第 11 關鏡像考場，每場將隨機召喚前十位老師之一親自出題！維持 8 秒倒數與終極考驗等你來破！',
    punishLine: '「鏡像考官的突襲測驗宣告失敗！無論面對哪位老師，算錯題目都只能乖乖受罰囉！」',
    trapMockLine: '鏡像老師笑著調侃：「在終極秘境裡連這道紅框提醒的考題也失手啦？趕緊看清楚正確解法吧：」',
    clearLine: '「不可思議的數學王者！你已經制霸全 11 關與隨機鏡像終極考場！」',
  },
];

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
  boss_mai: '「算仔細，別粗心喔！」',
  boss_student: '「步驟看清楚了嗎？」',
  boss_saori: '「別把數字看反囉。」',
  boss_teacher: '「圖形看清楚再選！」',
  boss_mio: '「手速跟得上倒數嗎？」',
  boss_anchor: '「直播中，專心作答！」',
  boss_kotone: '「猶豫太久就扣心囉。」',
  boss_queen: '「8 秒極限，專心！」',
  boss_luna: '「星象可不等人喔♪」',
  boss_reina: '「精準算出答案吧。」',
  boss_mirror: '「接招吧，別看錯囉！」',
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
        '「啪！基礎計算還敢粗心大意，這記清脆手掌幫你提神醒腦！」',
        '「加減乘除順序又算錯了吧？乖乖趴好再收下一掌！」',
        '「操場哨聲響起，這記打屁股教會你下次看清楚數字再下筆！」',
        '「最後一掌乾淨俐落，下次可別在第一關就翻車囉！」',
      ];
    case 'boss_student':
      return [
        '「這記掌擊幫你把漏掉的公因數與小數點觀念拍進腦袋！」',
        '「在圖書館答輸助教，就要乖乖領受錯題訂正的掌罰！」',
        '「下課鐘還沒響呢，這記手掌先幫你複習這道題的算式！」',
        '「最後一掌提醒你，計算紙要寫整齊才不會抄錯數字！」',
      ];
    case 'boss_saori':
      return [
        '「老師出手會控制力道，但這頓拍打一定要讓你牢記通分步驟喔。」',
        '「看題目要一字一句讀清楚，這記巴掌當作分數換算的小提醒。」',
        '「愛心歸零太可惜了，站好接受老師溫柔卻響亮的處罰吧。」',
        '「最後這掌收尾，休息一下再請其他同學幫忙闖關喔。」',
      ];
    case 'boss_teacher':
      return [
        '「三角形面積忘記除以 2 可是大失誤，上講台領受這記愛的巴掌！」',
        '「周長和面積又搞混了對吧？這掌幫你把幾何公式好好分清楚！」',
        '「隨堂測驗愛心歸零不及格，老師親自動手執行教育！」',
        '「最後一記響亮教育掌，下次幾何題記得多畫圖輔助思考！」',
      ];
    case 'boss_mio':
      return [
        '「實況主親手送上清脆打屁股懲罰！11 秒倒數可不是開玩笑的！」',
        '「心算手速跟不上對吧？這記連擊巴掌直接幫你重新開機！」',
        '「麥克風收音超清楚的「啪！」一聲，下次計算可別再卡頓囉！」',
        '「GG 收工！這最後一掌送給今天勇於挑戰速算攝影棚的你！」',
      ];
    case 'boss_anchor':
      return [
        '「全國觀眾正在見證這記頭條等級的清脆掌擊！」',
        '「10 秒倒數壓迫感十足對吧？主播親手補上一記現場教訓！」',
        '「提詞機也顯示答錯必罰，這掌幫你記住這題的單位換算！」',
        '「新聞播報最後補上一掌，快換下位隊友來雪恥吧！」',
      ];
    case 'boss_kotone':
      return [
        '「9 秒都撐不住嗎？乖乖領受本小姐這記優雅卻毫不留情的掌擊！」',
        '「在資優講堂出錯可真難看，這掌替你長點記性。」',
        '「手掌落下清脆得剛剛好，下次答題可不許再這麼毛躁了。」',
        '「最後這記落款收尾，請讓更冷靜的夥伴來應試吧。」',
      ];
    case 'boss_queen':
      return [
        '「在 8 秒數學殿堂落敗，乖乖領受這記威嚴十足的殿堂掌擊！」',
        '「極限時間裡的每一秒都彌足珍貴，這頓拍打幫你記住教訓！」',
        '「數學女王面前無人能僥倖過關，再收下這記清脆懲處！」',
        '「最後一掌完美定音，調整好狀態再帶著夥伴回來挑戰吧！」',
      ];
    case 'boss_luna':
      return [
        '「星象早已揭示你的失誤！在天文台領受這記星空響掌吧♪」',
        '「題目還沒難倒你，卻被倒數計時追上了呢，啪！」',
        '「觀測儀可沒辦法幫你驗算喔，乖乖再承受這一掌！」',
        '「最後一掌順應星軌落下，去看看剛剛的算術詳解吧！」',
      ];
    case 'boss_reina':
      return [
        '「實驗紀錄寫入：受試者計算失誤，執行標準強度手掌拍擊！」',
        '「這記清脆反應就是最誠實的實驗結果，不許閃躲喔！」',
        '「精確算式可容不下一點誤差，再補上一記研究員矯正掌！」',
        '「實驗階段結束！先仔細閱讀詳解分析再換下一位受試者吧！」',
      ];
    default:
      return [
        '手掌高高舉起，「啪！」一聲清脆打在屁股上！',
        '使出一記紮實的掌擊，提醒下次計算一定要更仔細！',
        '掌風俐落揮下，把這題的正確算法牢牢記進心裡！',
        '最後一記清脆掌聲落定，快去看看剛剛的錯題詳解吧！',
      ];
  }
}

let rngInvocationCounter = 0;

function mixSeed32(seed: number): number {
  let z = (seed | 0) + 0x9e3779b9;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
  return (z ^ (z >>> 16)) >>> 0;
}

function hashString32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let state = mixSeed32(seed) || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MultiParamSeedContext {
  stageNumber?: number;
  bossId?: string;
  protagonistId?: string;
  cooldownCount?: number;
  seedHint?: number;
}

export function createTimeSeededRng(seedHintOrContext?: number | MultiParamSeedContext): () => number {
  rngInvocationCounter = (rngInvocationCounter + 1) >>> 0;
  const nowMs = Date.now();
  const loTime = nowMs & 0xffffffff;
  const hiTime = Math.floor(nowMs / 0x100000000) & 0xffffffff;
  const perfNow =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? Math.floor(performance.now() * 1000) >>> 0
      : 0;

  let cryptoEnt = 0;
  try {
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const buf = new Uint32Array(2);
      globalThis.crypto.getRandomValues(buf);
      cryptoEnt = (buf[0] ^ Math.imul(buf[1], 0x9e3779b1)) >>> 0;
    }
  } catch {
    cryptoEnt = 0;
  }

  const mathSalt = Math.floor(Math.random() * 0xffffffff) >>> 0;
  let paramMix = 0;
  if (typeof seedHintOrContext === 'number' && Number.isFinite(seedHintOrContext)) {
    paramMix = mixSeed32(seedHintOrContext >>> 0);
  } else if (seedHintOrContext && typeof seedHintOrContext === 'object') {
    const stageWeight = Math.imul((seedHintOrContext.stageNumber ?? 1) + 7, 0x27d4eb2d);
    const bossWeight = seedHintOrContext.bossId ? hashString32(seedHintOrContext.bossId) : 0;
    const protagWeight = seedHintOrContext.protagonistId
      ? hashString32(seedHintOrContext.protagonistId)
      : 0;
    const cooldownWeight = Math.imul((seedHintOrContext.cooldownCount ?? 0) + 13, 0x165667b1);
    const hintWeight =
      typeof seedHintOrContext.seedHint === 'number' && Number.isFinite(seedHintOrContext.seedHint)
        ? seedHintOrContext.seedHint >>> 0
        : 0;
    paramMix =
      (mixSeed32(stageWeight ^ bossWeight) ^
        mixSeed32(protagWeight ^ cooldownWeight) ^
        mixSeed32(hintWeight)) >>>
      0;
  }

  const combinedSeed =
    (mixSeed32(loTime) ^
      mixSeed32(hiTime + rngInvocationCounter * 0x45d9f3b) ^
      mixSeed32(perfNow) ^
      paramMix ^
      cryptoEnt ^
      mathSalt) >>>
    0;

  return createMulberry32(combinedSeed);
}

export function shuffleArray<T>(
  items: readonly T[],
  rng: () => number = createTimeSeededRng(),
): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const COMBINED_RAW_BANK: MathQuestionSeed[] = [
  ...MATH_QUESTIONS_PART_A,
  ...MATH_QUESTIONS_PART_B,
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

const RECENT_QUESTION_COOLDOWN = 40;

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
 * Uniform + Silent Stage-Weighted Question Selection:
 * 1. Every stage guarantees at least 3 trap warning questions (`isTrapWarning`) drawn from
 *    `isTrapCandidate` across ALL grades (1-6), covering overly simple items & little traps.
 * 2. All remaining slots (7 of 10) are decided by probability:
 *    - Probabilistic chance to roll extra red-border trap questions,
 *    - Probabilistic chance to roll giveaway questions (`isGiveawayCandidate`),
 *    - Otherwise draw standard questions silently weighted by `getStageDifficultyWeights(stageNumber)`.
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

  const validRecent = recentIds
    .filter((id) => TRIVIA_BY_ID.has(id))
    .slice(-RECENT_QUESTION_COOLDOWN);
  const cooldownSet = new Set<string>(validRecent);
  const chosenIds = new Set<string>();
  const categoryCountInMatch = new Map<TriviaCategory, number>();

  const pullOneFromPool = (
    predicate: (q: TriviaQuestion) => boolean,
    preferNoCooldown: boolean,
    maxPerCat: number,
  ): TriviaQuestion | null => {
    const findInDeck = (deck: string[], honorCd: boolean, capCat: number): TriviaQuestion | null => {
      for (let i = 0; i < deck.length; i++) {
        const id = deck[i];
        if (chosenIds.has(id)) continue;
        if (honorCd && cooldownSet.has(id)) continue;
        const q = TRIVIA_BY_ID.get(id);
        if (!q || !predicate(q)) continue;
        if ((categoryCountInMatch.get(q.category) ?? 0) >= capCat) continue;
        return q;
      }
      return null;
    };

    let found = findInDeck(workingDeck, preferNoCooldown, maxPerCat);
    if (!found && preferNoCooldown) {
      found = findInDeck(workingDeck, false, maxPerCat);
    }
    if (!found) {
      found = findInDeck(workingDeck, false, count);
    }
    if (!found) {
      // Refill from full bank shuffled so trap/giveaway or weighted items never starve
      const backupDeck = createShuffledQuestionDeck({
        ...contextObj,
        seedHint: (contextObj.seedHint ?? 0) ^ Math.floor(rng() * 0xffffffff),
      });
      found =
        findInDeck(backupDeck, true, maxPerCat) ??
        findInDeck(backupDeck, false, count);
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
    if (roll < 0.2) {
      // Probabilistic additional red-border trap question
      const picked =
        pullOneFromPool((q) => Boolean(q.isTrapCandidate), true, 4) ??
        pullOneFromPool((q) => q.difficulty === 'EASY', true, 4);
      if (picked) {
        trapItems.push({ ...picked, isTrapWarning: true, isGiveaway: false });
        continue;
      }
    } else if (roll < 0.38) {
      // Probabilistic giveaway / overly-simple question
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
    workingDeck = createShuffledQuestionDeck({
      ...contextObj,
      seedHint: (contextObj.seedHint ?? 0) ^ Math.floor(rng() * 0xffffffff),
    });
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
