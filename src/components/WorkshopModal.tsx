import React from 'react';
import { ArrowUpRight, Flame, Shield, Sparkles, Crosshair, Zap } from 'lucide-react';
import { UpgradeKey, UpgradeLevels } from '../game/types';
import {
  UPGRADE_DEFINITIONS,
  getUpgradeCost,
} from '../game/upgrades';

interface WorkshopModalProps {
  mode: 'gameover' | 'pregame';
  spiceBank: number;
  levels: UpgradeLevels;
  runStats?: {
    spiceEarned: number;
    kills: number;
    elapsedFormatted: string;
  };
  onPurchaseUpgrade: (key: UpgradeKey) => void;
  onPrimaryAction: () => void;
  onClose?: () => void;
}

const UPGRADE_ICONS: Record<UpgradeKey, React.ReactNode> = {
  fireRate: <Crosshair className="w-4 h-4 text-[#ff9d3b]" aria-hidden="true" />,
  moveSpeed: <Zap className="w-4 h-4 text-[#2ee6ff]" aria-hidden="true" />,
  turretHealth: <Shield className="w-4 h-4 text-[#d4a64a]" aria-hidden="true" />,
  maxHealth: <Flame className="w-4 h-4 text-[#ff6b4a]" aria-hidden="true" />,
};

export const WorkshopModal: React.FC<WorkshopModalProps> = ({
  mode,
  spiceBank,
  levels,
  runStats,
  onPurchaseUpgrade,
  onPrimaryAction,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090604]/88 p-4 sm:p-6 overflow-y-auto">
      <div className="chamfer-modal w-full max-w-[680px] border-2 border-[#d4a64a] bg-[#140e09] p-6 sm:p-7 shadow-2xl my-auto">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <div className="text-xs font-semibold text-[#ff9d3b] mb-1">
              {mode === 'gameover' ? '作戰結算 · 沙漠研發工坊' : '沙漠研發工坊'}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#fff2d6] text-balance">
              {mode === 'gameover' ? '小隊已遭沙漠吞噬' : '前哨裝備強化實驗室'}
            </h1>
          </div>

          <div className="border border-[#2ee6ff]/50 bg-[#0b1f26] px-3.5 py-2 text-right">
            <div className="text-[11px] text-[#9ecdd6]">工坊香料儲備</div>
            <div className="font-telemetry text-xl font-bold text-[#2ee6ff] flex items-center justify-end gap-1.5">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{spiceBank}</span>
            </div>
          </div>
        </div>

        {mode === 'gameover' && runStats && (
          <div className="grid grid-cols-3 gap-2.5 mb-5">
            <div className="border border-[#7d5f26] bg-black/50 p-2.5 text-center">
              <div className="font-telemetry text-xl font-bold text-[#2ee6ff]">
                +{runStats.spiceEarned}
              </div>
              <div className="text-[11px] text-[#b8a382] mt-0.5">本局採集香料</div>
            </div>
            <div className="border border-[#7d5f26] bg-black/50 p-2.5 text-center">
              <div className="font-telemetry text-xl font-bold text-[#ff9d3b]">
                {runStats.kills}
              </div>
              <div className="text-[11px] text-[#b8a382] mt-0.5">擊毀沙盜機器人</div>
            </div>
            <div className="border border-[#7d5f26] bg-black/50 p-2.5 text-center">
              <div className="font-telemetry text-xl font-bold text-[#ff9d3b]">
                {runStats.elapsedFormatted}
              </div>
              <div className="text-[11px] text-[#b8a382] mt-0.5">沙漠存活時間</div>
            </div>
          </div>
        )}

        <div className="mb-2 flex items-center justify-between text-xs text-[#b8a382]">
          <span>使用香料進行永久強化，所有升級將保留至後續每一場作戰</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          {UPGRADE_DEFINITIONS.map((def) => {
            const currentLv = levels[def.key];
            const isMax = currentLv >= def.maxLevel;
            const cost = getUpgradeCost(def, currentLv);
            const canAfford = !isMax && spiceBank >= cost;

            return (
              <div
                key={def.key}
                className="flex flex-col justify-between border border-[#7d5f26]/70 bg-white/[0.03] p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 font-semibold text-sm text-[#f4ead5]">
                      {UPGRADE_ICONS[def.key]}
                      <span>{def.title}</span>
                    </div>
                    <span className="font-telemetry text-xs text-[#d4a64a]">
                      Lv.{currentLv}/{def.maxLevel}
                    </span>
                  </div>
                  <p className="text-xs text-[#b8a382] mb-2">{def.subtitle}</p>
                  <div className="text-xs font-medium text-[#2ee6ff] mb-2.5">
                    目前加成：{def.effectLabel(currentLv)}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#7d5f26]/30">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: def.maxLevel }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 w-4 ${
                          idx < currentLv ? 'bg-[#ff9d3b]' : 'bg-white/15'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onPurchaseUpgrade(def.key)}
                    disabled={!canAfford}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold border border-[#d4a64a] bg-[#2a1d11] text-[#f4ead5] hover:border-[#ff9d3b] hover:bg-[#3d2815] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    {isMax ? (
                      <span>已滿級</span>
                    ) : (
                      <>
                        <span>升級</span>
                        <span className="font-telemetry text-[#2ee6ff]">{cost}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="flex-1 py-3 text-sm font-bold tracking-wider text-[#160a02] border border-[#ffd28a] cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap"
            style={{ background: 'linear-gradient(90deg, #d85712, #ff8f2b)' }}
          >
            {mode === 'gameover' ? '套用強化並重新出擊' : '開始生存作戰'}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 text-sm font-semibold border border-[#7d5f26] bg-[#1c140d] text-[#d4a64a] hover:border-[#ff9d3b] hover:text-white cursor-pointer whitespace-nowrap"
            >
              返回
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
