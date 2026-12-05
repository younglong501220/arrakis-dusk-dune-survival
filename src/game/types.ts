export type WormMode = 'SUBMERGED' | 'WARNING' | 'BREACHING';

export type OrniPhase = 'IDLE' | 'DESCENDING' | 'FLYING' | 'ASCENDING';

export type WeatherType = 'CLEAR' | 'SANDSTORM' | 'HEAT_WAVE' | 'ION_STORM';

export type UpgradeKey = 'fireRate' | 'moveSpeed' | 'turretHealth' | 'maxHealth';

export interface UpgradeLevels {
  fireRate: number;
  moveSpeed: number;
  turretHealth: number;
  maxHealth: number;
}

export interface SquadStatusItem {
  idx: number;
  label: string;
  alive: boolean;
  hp: number;
  maxHp: number;
}

export interface HudSnapshot {
  running: boolean;
  gameOver: boolean;
  elapsed: number;
  spice: number;
  totalSpiceCollected: number;
  kills: number;
  orniEnergy: number;
  orniActive: boolean;
  orniTimer: number;
  thumperCooldown: number;
  tremor: number;
  weather: WeatherType;
  nextWeather: Exclude<WeatherType, 'CLEAR'>;
  weatherCountdown: number;
  weatherActiveTimer: number;
  turretsDisabled: boolean;
  activeTurretsCount: number;
  wormMode: WormMode;
  wormSlowTimer: number;
  hasDecoy: boolean;
  squad: SquadStatusItem[];
  audioEnabled: boolean;
  damageFlashActive: boolean;
  contextLost: boolean;
}

export interface ToastItem {
  id: number;
  message: string;
}

export const GAME_CONSTANTS = {
  ARENA_LIMIT: 122,
  COST_MG_TURRET: 30,
  COST_SONIC_TURRET: 45,
  WEATHER_INTERVAL: 26,
  WEATHER_DURATION: 12,
  WORM_SEGMENTS: 15,
  WORM_SPACING: 3.2,
  DUST_COUNT: 1000,
} as const;
