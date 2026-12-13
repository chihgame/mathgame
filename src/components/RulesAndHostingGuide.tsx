import React from 'react';
import { BookOpen, Heart, AlertTriangle, Users, Swords, Layers } from 'lucide-react';
import { BOSS_PROFILES, GAME_CONFIG, getProtagonistAbility } from '../shared/gameData';
import { PROTAGONIST_ROLES } from '../clientAssets';

export const RulesAndHostingGuide: React.FC = () => {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <section className="rounded-2xl border border-slate-700/70 bg-[#162038] p-6 shadow-xl">
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-5 w-5 text-amber-400" />
          <h2 className="text-xl font-black text-white">
            國小數學 {BOSS_PROFILES.length} 關闖關與連線對戰規則
          </h2>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          題庫涵蓋國小數學五大主題（數與計算、分數小數、幾何測量、時間單位、應用邏輯），不特別區分年級介面，讓玩家專注於即時思考。支援單人{' '}
          {BOSS_PROFILES.length} 大關卡挑戰及即時 1v1 連線對戰，每場固定{' '}
          {GAME_CONFIG.QUESTIONS_PER_MATCH} 題！
        </p>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-semibold">測驗機制</th>
                <th className="py-2.5 pl-4 font-semibold text-amber-300">規則說明</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">關卡與時間下限</td>
                <td className="py-3 pl-4 font-semibold text-amber-300">
                  共 {BOSS_PROFILES.length} 大關卡，第 1 關每題 15 秒逐關少 1 秒，最低減至第 8 關的「8 秒極限」。第 8～11 關皆維持 8 秒，改以更高權重的挑戰題及第 11 關「隨機鏡像老師監考」區分強度！
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-sky-400" />
                    <span>出題比例與動態權重</span>
                  </span>
                </td>
                <td className="py-3 pl-4 text-sky-200">
                  每關皆穩定包含至少 3 題紅框提示考題，其餘題目則依機率與背景關卡權重隨機配置；紅框提示與送分題涵蓋極簡基礎算式，也可能出現考驗細心度的小小陷阱！
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <Heart className="h-4 w-4 text-rose-400" />
                    <span>愛心生命與懲罰分支</span>
                  </span>
                </td>
                <td className="py-3 pl-4">
                  每場擁有 {GAME_CONFIG.INITIAL_HEARTS} 顆愛心，一般題答錯或超時扣 1 心。第 6 題前（含第 6 題）歸零進入「終極打屁股」；第 7～10 題歸零進入「打屁股」。
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-rose-400" />
                    <span>紅框警示題</span>
                  </span>
                </td>
                <td className="py-3 pl-4 font-semibold text-rose-300">
                  出現紅框與「請小心作答，答錯就失敗了」提示時，若答錯或超時無論剩餘愛心數將立即挑戰失敗，直接進入「終極打屁股」並由老師調侃詳解。
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <Swords className="h-4 w-4 text-emerald-400" />
                    <span>1v1 連線對戰規則</span>
                  </span>
                </td>
                <td className="py-3 pl-4 text-emerald-200">
                  雙方可任選全 {PROTAGONIST_ROLES.length} 位主角即時對決 10 題，加秒技能各自獨立計算於本人計時器（最多 +3 秒）。愛心先歸零者落敗依上述規則受罰；若 10 題作答完且雙方答對數相同（包含十題全對）直接平手免罰！
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-sky-400" />
                    <span>{PROTAGONIST_ROLES.length} 位主角輪替</span>
                  </span>
                </td>
                <td className="py-3 pl-4 text-slate-200">
                  單人模式提供 {PROTAGONIST_ROLES.length} 位主角切換；失敗被打屁股的主角會先在場邊休息，請換其他主角繼續闖關。全數 {PROTAGONIST_ROLES.length} 位皆失敗時會顯示「點選進入遊戲結束畫面」，可於結算後「全部重來」重置關卡與主角。
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-6 border-t border-slate-800 pt-5">
          <h3 className="text-sm font-black text-white">
            全 {PROTAGONIST_ROLES.length} 位主角專屬能力一覽（加秒技能上限 +3 秒）
          </h3>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {PROTAGONIST_ROLES.map((role) => {
              const ability = getProtagonistAbility(role.id);
              return (
                <div
                  key={role.id}
                  className="rounded-xl border border-slate-700/70 bg-[#0E1629] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-white">
                      {role.name} · <span className="font-semibold text-slate-400">{role.tagline}</span>
                    </span>
                    <span className="font-bold text-amber-300">{ability.name}</span>
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-300">{ability.summary}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
