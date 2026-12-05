import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudLightning,
  Crosshair,
  Flame,
  Music,
  Plane,
  Radio,
  RotateCcw,
  ShieldAlert,
  Volume2,
  VolumeX,
  Waves,
  Wrench,
} from 'lucide-react';
import {
  GAME_CONSTANTS,
  HudSnapshot,
  ToastItem,
  UpgradeKey,
  UpgradeLevels,
  WeatherType,
} from '../game/types';
import { WorkshopModal } from './WorkshopModal';

interface TacticalHudProps {
  hud: HudSnapshot;
  toasts: ToastItem[];
  spiceBank: number;
  upgradeLevels: UpgradeLevels;
  pregameWorkshopOpen: boolean;
  onSetPregameWorkshopOpen: (open: boolean) => void;
  onOpenMusicStudio: () => void;
  bgmPlaying: boolean;
  onPurchaseUpgrade: (key: UpgradeKey) => void;
  onStart: () => void;
  onReplay: () => void;
  onActivateOrnithopter: () => void;
  onDeployThumper: () => void;
  onDeployTurret: (type: 'MG' | 'SONIC') => void;
  onResetCamera: () => void;
  onToggleAudio: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = Math.floor(sec % 60)
    .toString()
    .padStart(2, '0');
  return `${m}:${s}`;
}

function getWeatherDisplayName(weather: Exclude<WeatherType, 'CLEAR'>): string {
  if (weather === 'SANDSTORM') return '超級沙暴';
  if (weather === 'HEAT_WAVE') return '極端熱浪';
  return '離子風暴';
}

export const TacticalHud: React.FC<TacticalHudProps> = ({
  hud,
  toasts,
  spiceBank,
  upgradeLevels,
  pregameWorkshopOpen,
  onSetPregameWorkshopOpen,
  onOpenMusicStudio,
  bgmPlaying,
  onPurchaseUpgrade,
  onStart,
  onReplay,
  onActivateOrnithopter,
  onDeployThumper,
  onDeployTurret,
  onResetCamera,
  onToggleAudio,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const aliveCount = hud.squad.filter((m) => m.alive).length;
  const energyPct = Math.floor(hud.orniEnergy);
  const tremorPct = Math.round(hud.tremor);
  const incomingAlert = hud.weather === 'CLEAR' && hud.weatherCountdown <= 6;

  let wormStatusLabel = '地底深處偵測到巨型生命體移動軌跡';
  let wormStatusColor = 'text-[#b8a382]';
  if (hud.wormMode === 'WARNING' || hud.wormMode === 'BREACHING') {
    wormStatusLabel = '極度危險：巨型沙蟲正在破土獵殺';
    wormStatusColor = 'text-[#ff5959] font-semibold';
  } else if (hud.wormSlowTimer > 0) {
    wormStatusLabel = `聲波干擾生效中 · 沙蟲減速 ${hud.wormSlowTimer.toFixed(1)}s`;
    wormStatusColor = 'text-[#2ee6ff] font-semibold';
  } else if (hud.hasDecoy) {
    wormStatusLabel = '沙蟲正被震動誘餌彈吸引遠離小隊';
  } else if (tremorPct > 72) {
    wormStatusLabel = '警戒：沙地劇烈震動，隨時可能破土';
    wormStatusColor = 'text-[#ff7847] font-semibold';
  }

  let weatherBannerClass = 'border-[#7d5f26]/50 bg-[#2b1a0e]/70 text-[#e6d5b8]';
  let weatherBannerText = `氣象穩定 · 預警 ${getWeatherDisplayName(hud.nextWeather)}`;
  if (hud.weather === 'SANDSTORM') {
    weatherBannerClass = 'border-[#ff6b1a] bg-[#5e210a]/85 text-[#ffd4a3]';
    weatherBannerText = '超級沙暴 · 機槍射速×2';
  } else if (hud.weather === 'HEAT_WAVE') {
    weatherBannerClass = 'border-[#ff3b1f] bg-[#661408]/90 text-[#ffcab8]';
    weatherBannerText = '極端熱浪 · 持續灼傷小隊生命';
  } else if (hud.weather === 'ION_STORM') {
    weatherBannerClass = 'border-[#2ee6ff] bg-[#10293d]/90 text-[#b8f4ff]';
    weatherBannerText = '離子風暴 · 防禦塔暫時癱瘓';
  } else if (incomingAlert) {
    weatherBannerClass = 'border-[#ffb703] bg-[#4a3108]/85 text-[#ffe699]';
    weatherBannerText = `氣象警報 · 即將發生${getWeatherDisplayName(hud.nextWeather)}`;
  }

  return (
    <>
      {/* Dynamic Weather Vignettes */}
      <div
        className={`fixed inset-0 pointer-events-none z-[2] transition-opacity duration-700 ${
          hud.weather !== 'CLEAR' ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            hud.weather === 'HEAT_WAVE'
              ? 'radial-gradient(circle at center, transparent 34%, rgba(235, 58, 12, 0.44) 100%)'
              : hud.weather === 'ION_STORM'
                ? 'radial-gradient(circle at center, transparent 36%, rgba(46, 175, 255, 0.34) 100%)'
                : 'radial-gradient(circle at center, transparent 36%, rgba(190, 82, 18, 0.42) 100%)',
        }}
      />

      {/* Damage Vignette */}
      <div
        className={`fixed inset-0 pointer-events-none z-[3] transition-opacity duration-150 ${
          hud.damageFlashActive ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at center, transparent 42%, rgba(255, 30, 15, 0.62) 100%)',
        }}
      />

      {/* WebGL Context Lost Banner */}
      {hud.contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#120b07]/95 p-6">
          <div className="max-w-md border border-[#d4a64a] bg-[#1a120b] p-6 text-center">
            <h2 className="font-display text-xl font-bold text-[#ff9d3b]">繪圖裝置暫時中斷</h2>
            <p className="mt-2 text-sm text-[#b8a382]">
              WebGL 渲染內容已重置，正在嘗試自動恢復沙漠場景。
            </p>
          </div>
        </div>
      )}

      {/* Top HUD Telemetry Row */}
      <div className="fixed top-0 left-0 right-0 z-10 pointer-events-none px-4 pt-3.5">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-start gap-3">
          {/* Top Left: Spice & Dynamic Weather Alert */}
          <div className="chamfer-panel max-w-[345px] bg-[#140f0a]/90 border border-[#7d5f26] px-3.5 py-2.5 shadow-lg">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#d4a64a] mb-1">
              <span>厄拉科斯物資</span>
              {hud.orniActive && (
                <span className="font-telemetry text-[#2ee6ff]">撲翼機升空中</span>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-1.5">
                <span className="font-telemetry text-2xl font-bold text-[#2ee6ff]">
                  {Math.floor(hud.spice)}
                </span>
                <span className="text-xs text-[#b8a382]">香料單位</span>
              </div>
              <div className="text-xs text-[#b8a382]">
                撲翼機充能{' '}
                <strong className="font-telemetry text-[#2ee6ff]">{energyPct}%</strong>
              </div>
            </div>
            <div className="mt-1.5 h-2 w-full bg-white/10 border border-[#d4a64a]/30 overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${energyPct}%`,
                  background: 'linear-gradient(90deg, #1b9aaa, #2ee6ff)',
                }}
              />
            </div>
            <div
              className={`mt-2 flex items-center justify-between gap-2 px-2.5 py-1 text-xs border ${weatherBannerClass}`}
            >
              <span className="flex items-center gap-1.5 truncate">
                {hud.weather === 'HEAT_WAVE' ? (
                  <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : hud.weather === 'ION_STORM' ? (
                  <CloudLightning className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : null}
                <span className="truncate">{weatherBannerText}</span>
              </span>
              <strong className="font-telemetry shrink-0">
                {Math.ceil(hud.weather !== 'CLEAR' ? hud.weatherActiveTimer : hud.weatherCountdown)}s
              </strong>
            </div>
          </div>

          {/* Top Center: Sandworm Tremor Meter + Active Weather Hazard Callout */}
          <div className="flex flex-col items-center gap-2">
            <div className="chamfer-panel min-w-[290px] lg:min-w-[330px] bg-[#140f0a]/90 border border-[#7d5f26] px-4 py-2.5 text-center shadow-lg">
              <div className="flex items-center justify-between text-xs font-semibold text-[#ff9d3b]">
                <span className="flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  沙蟲震動警戒
                </span>
                <span className="font-telemetry">{tremorPct}%</span>
              </div>
              <div className="my-1.5 h-2.5 w-full bg-black/70 border border-[#ff6b1a]/80 overflow-hidden">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${tremorPct}%`,
                    background: 'linear-gradient(90deg, #6ee74b, #ffb703 55%, #ff2e2e 90%)',
                  }}
                />
              </div>
              <div className={`text-[11px] min-h-[16px] ${wormStatusColor}`}>
                {wormStatusLabel}
              </div>
            </div>

            {hud.running && (hud.weather !== 'CLEAR' || incomingAlert) && (
              <div
                className={`px-3.5 py-1 text-xs font-semibold border shadow-md whitespace-nowrap ${
                  hud.weather === 'HEAT_WAVE'
                    ? 'border-[#ff4f2e] bg-[#4a1108]/95 text-[#ffd2c2]'
                    : hud.weather === 'ION_STORM'
                      ? 'border-[#2ee6ff] bg-[#0b2333]/95 text-[#c2f5ff]'
                      : hud.weather === 'SANDSTORM'
                        ? 'border-[#ff8c2b] bg-[#3d1c07]/95 text-[#ffe1b5]'
                        : 'border-[#ffb703] bg-[#362407]/95 text-[#ffe8a3]'
                }`}
              >
                {hud.weather === 'HEAT_WAVE' && '熱浪警報：高溫正在緩慢消耗小隊生命值（升空可避熱）'}
                {hud.weather === 'ION_STORM' && '離子風暴警報：所有前哨防禦塔暫時離線癱瘓'}
                {hud.weather === 'SANDSTORM' && '超級沙暴警報：自動機槍塔進入過載狀態（射速×2）'}
                {hud.weather === 'CLEAR' &&
                  incomingAlert &&
                  `天氣預警：${getWeatherDisplayName(hud.nextWeather)}將在 ${Math.ceil(hud.weatherCountdown)} 秒後抵達`}
              </div>
            )}
          </div>

          {/* Top Right: Squad HP & Telemetry + Utilities */}
          <div className="chamfer-panel lg:justify-self-end min-w-[295px] bg-[#140f0a]/90 border border-[#7d5f26] px-3.5 py-2.5 shadow-lg">
            <div className="flex items-center justify-between text-[11px] text-[#d4a64a] mb-1.5">
              <span>倖存者小隊</span>
              <span className="font-telemetry text-[#ff9d3b]">{aliveCount} / 3 存活</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 mb-2">
              {hud.squad.map((member) => {
                const hpPct = Math.max(0, Math.min(100, (member.hp / member.maxHp) * 100));
                return (
                  <div
                    key={member.idx}
                    className={`px-1.5 py-1 text-center text-[11px] border ${
                      member.alive
                        ? 'border-[#ff9d3b]/70 bg-[#ff9d3b]/10 text-[#f4ead5]'
                        : 'border-[#552828] bg-[#361111]/60 text-[#7d5a5a]'
                    }`}
                  >
                    <div className={`truncate ${!member.alive ? 'line-through' : ''}`}>
                      {member.label}
                    </div>
                    <div className="mt-1 h-1 w-full bg-black/60 overflow-hidden">
                      <div
                        className="h-full transition-all duration-150"
                        style={{
                          width: `${hpPct}%`,
                          backgroundColor:
                            hpPct > 55 ? '#52ff88' : hpPct > 25 ? '#ffb703' : '#ff3b3b',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#b8a382]">
              <span className="whitespace-nowrap">
                沙盜 <strong className="font-telemetry text-[#d4a64a]">{hud.kills}</strong>
                {' · '}
                <strong className="font-telemetry text-[#d4a64a]">{formatTime(hud.elapsed)}</strong>
              </span>
              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={onOpenMusicStudio}
                  className={`flex items-center gap-1 px-2 py-1 text-[11px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    bgmPlaying
                      ? 'border-[#2ee6ff] bg-[#102d36] text-[#2ee6ff]'
                      : 'border-[#7d5f26] bg-[#1e160e] text-[#d4a64a] hover:border-[#ff9d3b] hover:text-white'
                  }`}
                  title="AI 配樂工作室"
                >
                  <Music className="w-3 h-3" aria-hidden="true" />
                  <span>{bgmPlaying ? '配樂中' : 'AI 配樂'}</span>
                </button>
                <button
                  type="button"
                  onClick={onResetCamera}
                  className="flex items-center gap-1 px-2 py-1 text-[11px] border border-[#7d5f26] bg-[#1e160e] text-[#d4a64a] hover:border-[#ff9d3b] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="重置鏡頭"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>鏡頭</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleAudio}
                  className="flex items-center gap-1 px-2 py-1 text-[11px] border border-[#7d5f26] bg-[#1e160e] text-[#d4a64a] hover:border-[#ff9d3b] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="切換音效"
                >
                  {hud.audioEnabled ? (
                    <Volume2 className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{hud.audioEnabled ? '開' : '關'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tactical Toast Feed */}
      <div className="fixed top-36 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center gap-1.5">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="animate-toast bg-[#140e09]/95 border border-[#ff6b1a] px-4 py-1.5 text-xs font-semibold text-[#ffd79e] shadow-lg whitespace-nowrap"
          >
            {toast.message}
          </div>
        ))}
      </div>

      {/* Collapsible Unified Bottom Tactical Dock */}
      <div
        className={`fixed bottom-3 left-1/2 -translate-x-1/2 z-10 w-max max-w-[95vw] flex flex-col items-center transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-[#140f0a]/90 border border-[#7d5f26] text-[#d4a64a] hover:border-[#ff9d3b] hover:text-white transition-colors cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>展開戰術指揮列</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>收合戰術列</span>
            </>
          )}
        </button>

        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          <div className="hidden md:block bg-[#120d08]/90 border border-[#d4a64a]/25 px-3.5 py-1 text-[11px] text-[#b8a382] whitespace-nowrap">
            WASD / 點擊沙地引導小隊 · 拖曳旋轉鏡頭 · 滾輪縮放 · Q 撲翼機 · E 誘餌彈 · 1 / 2 空降防禦塔
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {/* Q: Ornithopter */}
            <button
              type="button"
              onClick={onActivateOrnithopter}
              disabled={hud.orniActive || hud.orniEnergy < 100}
              className={`chamfer-panel relative min-w-[162px] px-3.5 py-2.5 text-left border transition-transform duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                hud.orniActive
                  ? 'border-[#2ee6ff] bg-[#0e262e]/95'
                  : 'border-[#d4a64a] bg-[#1a130c]/95 hover:-translate-y-0.5 hover:border-[#ff9d3b]'
              }`}
            >
              <span className="font-telemetry absolute top-1.5 right-3 text-[10px] font-bold text-[#ff9d3b] border border-[#ff9d3b]/45 px-1">
                Q
              </span>
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#d4a64a] mb-0.5 whitespace-nowrap">
                <Plane className="w-3.5 h-3.5" aria-hidden="true" />
                <span>召喚撲翼機</span>
              </div>
              <div className="text-[11px] text-[#b8a382] whitespace-nowrap">
                {hud.orniActive
                  ? `升空掃射中 ${Math.max(0, hud.orniTimer).toFixed(1)}s`
                  : hud.orniEnergy >= 100
                    ? '就緒 · 8秒無敵空襲'
                    : `充能中 ${energyPct}%`}
              </div>
            </button>

            {/* E: Thumper Decoy */}
            <button
              type="button"
              onClick={onDeployThumper}
              disabled={hud.thumperCooldown > 0}
              className="chamfer-panel relative min-w-[162px] px-3.5 py-2.5 text-left border border-[#d4a64a] bg-[#1a130c]/95 hover:-translate-y-0.5 hover:border-[#ff9d3b] transition-transform duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span className="font-telemetry absolute top-1.5 right-3 text-[10px] font-bold text-[#ff9d3b] border border-[#ff9d3b]/45 px-1">
                E
              </span>
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#d4a64a] mb-0.5 whitespace-nowrap">
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>投擲震動誘餌彈</span>
              </div>
              <div className="text-[11px] text-[#b8a382] whitespace-nowrap">
                {hud.thumperCooldown > 0
                  ? `冷卻中 ${Math.ceil(hud.thumperCooldown)}s`
                  : '誘引沙蟲轉向'}
              </div>
            </button>

            {/* 1: MG Turret */}
            <button
              type="button"
              onClick={() => onDeployTurret('MG')}
              disabled={hud.spice < GAME_CONSTANTS.COST_MG_TURRET}
              className={`chamfer-panel relative min-w-[162px] px-3.5 py-2.5 text-left border transition-transform duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                hud.turretsDisabled
                  ? 'border-[#2ee6ff]/60 bg-[#0d1d26]/95'
                  : 'border-[#d4a64a] bg-[#1a130c]/95 hover:-translate-y-0.5 hover:border-[#ff9d3b]'
              }`}
            >
              <span className="font-telemetry absolute top-1.5 right-3 text-[10px] font-bold text-[#ff9d3b] border border-[#ff9d3b]/45 px-1">
                1
              </span>
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#d4a64a] mb-0.5 whitespace-nowrap">
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                <span>自動機槍塔</span>
                {hud.weather === 'SANDSTORM' && (
                  <span className="bg-[#ff6b1a] px-1 text-[10px] font-bold text-[#140b04]">
                    ×2
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#b8a382] whitespace-nowrap">
                <span>{hud.turretsDisabled ? '離子癱瘓中' : '防禦沙盜'}</span>
                <span className="font-telemetry font-bold text-[#2ee6ff]">
                  {GAME_CONSTANTS.COST_MG_TURRET} 香料
                </span>
              </div>
            </button>

            {/* 2: Sonic Turret */}
            <button
              type="button"
              onClick={() => onDeployTurret('SONIC')}
              disabled={hud.spice < GAME_CONSTANTS.COST_SONIC_TURRET}
              className={`chamfer-panel relative min-w-[162px] px-3.5 py-2.5 text-left border transition-transform duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                hud.turretsDisabled
                  ? 'border-[#2ee6ff]/60 bg-[#0d1d26]/95'
                  : 'border-[#d4a64a] bg-[#1a130c]/95 hover:-translate-y-0.5 hover:border-[#ff9d3b]'
              }`}
            >
              <span className="font-telemetry absolute top-1.5 right-3 text-[10px] font-bold text-[#ff9d3b] border border-[#ff9d3b]/45 px-1">
                2
              </span>
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#d4a64a] mb-0.5 whitespace-nowrap">
                <Waves className="w-3.5 h-3.5" aria-hidden="true" />
                <span>聲波震盪塔</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#b8a382] whitespace-nowrap">
                <span>{hud.turretsDisabled ? '離子癱瘓中' : '藍波減緩沙蟲'}</span>
                <span className="font-telemetry font-bold text-[#2ee6ff]">
                  {GAME_CONSTANTS.COST_SONIC_TURRET} 香料
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Start Mission Briefing Modal */}
      {!hud.running && !hud.gameOver && !pregameWorkshopOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090604]/85 p-5 overflow-y-auto">
          <div className="chamfer-modal w-full max-w-[600px] border-2 border-[#d4a64a] bg-[#140e09] p-7 shadow-2xl my-auto">
            <div className="text-xs font-semibold text-[#ff9d3b] mb-1.5">
              黎明再現 × 沙丘聯動生存作戰
            </div>
            <h1 className="font-display text-3xl font-bold text-[#fff2d6] mb-3 text-balance">
              厄拉科斯末日生存戰
            </h1>
            <p className="text-sm leading-relaxed text-[#b8a382] mb-5">
              在漫天黃沙的厄拉科斯星，率領三名末日倖存者小隊採集藍色香料礦、擊退沙盜機器人，並在 15 節地底巨型沙蟲與極端天氣中存活下來。
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
              <div className="border border-[#7d5f26]/60 bg-white/[0.03] p-3 text-xs leading-relaxed text-[#d8c9ae]">
                <strong className="block text-[#ff9d3b] mb-1">動態極端天氣系統</strong>
                除了過載機槍的超級沙暴外，罕見的「熱浪」會持續灼傷小隊，「離子風暴」則會暫時癱瘓所有防禦塔。
              </div>
              <div className="border border-[#7d5f26]/60 bg-white/[0.03] p-3 text-xs leading-relaxed text-[#d8c9ae]">
                <strong className="block text-[#ff9d3b] mb-1">研發工坊永久強化</strong>
                每局收集的香料將存入工坊儲備，可永久升級射速、移動速度、防禦塔裝甲與防護服生命。
              </div>
              <div className="border border-[#7d5f26]/60 bg-white/[0.03] p-3 text-xs leading-relaxed text-[#d8c9ae]">
                <strong className="block text-[#ff9d3b] mb-1">撲翼機空襲與誘餌彈 (Q / E)</strong>
                充能滿召喚四翼撲翼機進入 8 秒高空無敵掃射；投擲誘餌彈可吸引巨型沙蟲轉移目標。
              </div>
              <div className="border border-[#7d5f26]/60 bg-white/[0.03] p-3 text-xs leading-relaxed text-[#d8c9ae]">
                <strong className="block text-[#ff9d3b] mb-1">AI 配樂編曲室</strong>
                點擊右上角「AI 配樂」可透過文字描述或圖片，即時生成專屬沙漠戰場背景音樂或短曲。
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onStart}
                className="flex-1 py-3.5 text-sm font-bold tracking-wider text-[#160a02] border border-[#ffd28a] cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap"
                style={{ background: 'linear-gradient(90deg, #d85712, #ff8f2b)' }}
              >
                開始生存作戰
              </button>
              <button
                type="button"
                onClick={() => onSetPregameWorkshopOpen(true)}
                className="flex items-center gap-1.5 px-4 py-3.5 text-sm font-semibold border border-[#d4a64a] bg-[#1c140d] text-[#d4a64a] hover:border-[#ff9d3b] hover:text-white cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-4 h-4" aria-hidden="true" />
                <span>研發工坊 ({spiceBank})</span>
              </button>
              <button
                type="button"
                onClick={onOpenMusicStudio}
                className="flex items-center gap-1.5 px-4 py-3.5 text-sm font-semibold border border-[#2ee6ff]/70 bg-[#0d1f26] text-[#2ee6ff] hover:border-[#2ee6ff] cursor-pointer whitespace-nowrap"
              >
                <Music className="w-4 h-4" aria-hidden="true" />
                <span>AI 配樂</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pre-game Workshop Modal */}
      {!hud.running && !hud.gameOver && pregameWorkshopOpen && (
        <WorkshopModal
          mode="pregame"
          spiceBank={spiceBank}
          levels={upgradeLevels}
          onPurchaseUpgrade={onPurchaseUpgrade}
          onPrimaryAction={() => {
            onSetPregameWorkshopOpen(false);
            onStart();
          }}
          onClose={() => onSetPregameWorkshopOpen(false)}
        />
      )}

      {/* Game Over + Workshop Modal */}
      {hud.gameOver && (
        <WorkshopModal
          mode="gameover"
          spiceBank={spiceBank}
          levels={upgradeLevels}
          runStats={{
            spiceEarned: hud.totalSpiceCollected,
            kills: hud.kills,
            elapsedFormatted: formatTime(hud.elapsed),
          }}
          onPurchaseUpgrade={onPurchaseUpgrade}
          onPrimaryAction={onReplay}
        />
      )}
    </>
  );
};
