import { UpgradeKey, UpgradeLevels } from './types';

export interface UpgradeDefinition {
  key: UpgradeKey;
  title: string;
  subtitle: string;
  effectLabel: (level: number) => string;
  baseCost: number;
  costStep: number;
  maxLevel: number;
}

export const UPGRADE_DEFINITIONS: UpgradeDefinition[] = [
  {
    key: 'fireRate',
    title: '高頻射控核心',
    subtitle: '提升小隊武器與防禦塔射擊速率',
    effectLabel: (lv) => `射速 +${lv * 15}%`,
    baseCost: 25,
    costStep: 25,
    maxLevel: 5,
  },
  {
    key: 'moveSpeed',
    title: '沙地動能推進器',
    subtitle: '永久提升小隊沙丘行進與閃避速度',
    effectLabel: (lv) => `移速 +${lv * 12}%`,
    baseCost: 20,
    costStep: 22,
    maxLevel: 5,
  },
  {
    key: 'turretHealth',
    title: '防禦塔複合裝甲',
    subtitle: '大幅提升前哨防禦塔耐久度與運作時間',
    effectLabel: (lv) => `耐久 +${lv * 30}% · 時效 +${lv * 20}%`,
    baseCost: 25,
    costStep: 28,
    maxLevel: 5,
  },
  {
    key: 'maxHealth',
    title: '蒸餾隔熱防護服',
    subtitle: '增加倖存者生命上限並降低熱浪灼傷',
    effectLabel: (lv) => `生命 +${lv * 25} · 熱抗 +${lv * 12}%`,
    baseCost: 30,
    costStep: 30,
    maxLevel: 5,
  },
];

export interface WorkshopProgress {
  spiceBank: number;
  levels: UpgradeLevels;
}

const STORAGE_KEY = 'arrakis_dune_workshop_v1';

export const DEFAULT_UPGRADES: UpgradeLevels = {
  fireRate: 0,
  moveSpeed: 0,
  turretHealth: 0,
  maxHealth: 0,
};

export function loadWorkshopProgress(): WorkshopProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { spiceBank: 0, levels: { ...DEFAULT_UPGRADES } };
    }
    const parsed = JSON.parse(raw) as Partial<WorkshopProgress>;
    return {
      spiceBank: typeof parsed.spiceBank === 'number' && parsed.spiceBank >= 0 ? Math.floor(parsed.spiceBank) : 0,
      levels: {
        fireRate: clampLv(parsed.levels?.fireRate),
        moveSpeed: clampLv(parsed.levels?.moveSpeed),
        turretHealth: clampLv(parsed.levels?.turretHealth),
        maxHealth: clampLv(parsed.levels?.maxHealth),
      },
    };
  } catch {
    return { spiceBank: 0, levels: { ...DEFAULT_UPGRADES } };
  }
}

export function saveWorkshopProgress(progress: WorkshopProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function getUpgradeCost(def: UpgradeDefinition, currentLevel: number): number {
  return def.baseCost + currentLevel * def.costStep;
}

function clampLv(val: unknown): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return 0;
  return Math.max(0, Math.min(5, Math.floor(val)));
}
