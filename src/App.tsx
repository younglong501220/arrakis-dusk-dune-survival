/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { DuneEngine } from './game/DuneEngine';
import { GAME_CONSTANTS, HudSnapshot, ToastItem, UpgradeKey } from './game/types';
import {
  UPGRADE_DEFINITIONS,
  WorkshopProgress,
  getUpgradeCost,
  loadWorkshopProgress,
  saveWorkshopProgress,
} from './game/upgrades';
import { TacticalHud } from './components/TacticalHud';
import { GeneratedTrack, MusicStudioModal } from './components/MusicStudioModal';

const INITIAL_HUD: HudSnapshot = {
  running: false,
  gameOver: false,
  elapsed: 0,
  spice: 40,
  totalSpiceCollected: 0,
  kills: 0,
  orniEnergy: 100,
  orniActive: false,
  orniTimer: 0,
  thumperCooldown: 0,
  tremor: 18,
  weather: 'CLEAR',
  nextWeather: 'SANDSTORM',
  weatherCountdown: GAME_CONSTANTS.WEATHER_INTERVAL,
  weatherActiveTimer: 0,
  turretsDisabled: false,
  activeTurretsCount: 0,
  wormMode: 'SUBMERGED',
  wormSlowTimer: 0,
  hasDecoy: false,
  squad: [
    { idx: 0, label: '步槍隊長', alive: true, hp: 100, maxHp: 100 },
    { idx: 1, label: '突擊兵', alive: true, hp: 100, maxHp: 100 },
    { idx: 2, label: '電鋸先鋒', alive: true, hp: 100, maxHp: 100 },
  ],
  audioEnabled: true,
  damageFlashActive: false,
  contextLost: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DuneEngine | null>(null);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const toastIdRef = useRef(0);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [workshop, setWorkshop] = useState<WorkshopProgress>(() => loadWorkshopProgress());
  const [pregameWorkshopOpen, setPregameWorkshopOpen] = useState(false);

  const [musicStudioOpen, setMusicStudioOpen] = useState(false);
  const [currentTrack, setCurrentTrack] = useState<GeneratedTrack | null>(null);
  const [activeBgmUrl, setActiveBgmUrl] = useState<string | null>(null);
  const [bgmPlaying, setBgmPlaying] = useState(false);

  const pushToast = useCallback((message: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev.slice(-3), { id, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2400);
  }, []);

  const handleGameOver = useCallback(
    (spiceEarned: number) => {
      if (spiceEarned <= 0) return;
      setWorkshop((prev) => {
        const next: WorkshopProgress = {
          ...prev,
          spiceBank: prev.spiceBank + spiceEarned,
        };
        saveWorkshopProgress(next);
        return next;
      });
    },
    [],
  );

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new DuneEngine(mountEl, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onToast: pushToast,
      onGameOver: handleGameOver,
    });
    engine.setUpgrades(workshop.levels);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pushToast, handleGameOver]);

  const handlePurchaseUpgrade = useCallback(
    (key: UpgradeKey) => {
      const def = UPGRADE_DEFINITIONS.find((d) => d.key === key);
      if (!def) return;

      setWorkshop((prev) => {
        const currentLv = prev.levels[key];
        if (currentLv >= def.maxLevel) return prev;
        const cost = getUpgradeCost(def, currentLv);
        if (prev.spiceBank < cost) return prev;

        const next: WorkshopProgress = {
          spiceBank: prev.spiceBank - cost,
          levels: {
            ...prev.levels,
            [key]: currentLv + 1,
          },
        };
        saveWorkshopProgress(next);
        engineRef.current?.setUpgrades(next.levels);
        pushToast(`${def.title} 升級至 Lv.${currentLv + 1}`);
        return next;
      });
    },
    [pushToast],
  );

  const handleTrackGenerated = useCallback((track: GeneratedTrack) => {
    setCurrentTrack((prev) => {
      if (prev?.audioUrl && prev.audioUrl !== activeBgmUrl) {
        URL.revokeObjectURL(prev.audioUrl);
      }
      return track;
    });
  }, [activeBgmUrl]);

  const handleToggleBgm = useCallback(() => {
    const audioEl = bgmAudioRef.current;
    if (!audioEl || !currentTrack) return;

    if (bgmPlaying && activeBgmUrl === currentTrack.audioUrl) {
      audioEl.pause();
      setBgmPlaying(false);
    } else {
      if (activeBgmUrl && activeBgmUrl !== currentTrack.audioUrl) {
        URL.revokeObjectURL(activeBgmUrl);
      }
      setActiveBgmUrl(currentTrack.audioUrl);
      audioEl.src = currentTrack.audioUrl;
      audioEl.volume = 0.45;
      void audioEl.play().then(() => {
        setBgmPlaying(true);
      }).catch(() => {
        setBgmPlaying(false);
      });
    }
  }, [bgmPlaying, activeBgmUrl, currentTrack]);

  useEffect(() => {
    return () => {
      if (activeBgmUrl) URL.revokeObjectURL(activeBgmUrl);
    };
  }, [activeBgmUrl]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#1a0c05]">
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />
      <audio ref={bgmAudioRef} loop className="hidden" />

      <TacticalHud
        hud={hud}
        toasts={toasts}
        spiceBank={workshop.spiceBank}
        upgradeLevels={workshop.levels}
        pregameWorkshopOpen={pregameWorkshopOpen}
        onSetPregameWorkshopOpen={setPregameWorkshopOpen}
        onOpenMusicStudio={() => setMusicStudioOpen(true)}
        bgmPlaying={bgmPlaying}
        onPurchaseUpgrade={handlePurchaseUpgrade}
        onStart={() => engineRef.current?.startGame(workshop.levels)}
        onReplay={() => engineRef.current?.replayGame(workshop.levels)}
        onActivateOrnithopter={() => engineRef.current?.activateOrnithopter()}
        onDeployThumper={() => engineRef.current?.deployThumper()}
        onDeployTurret={(type) => engineRef.current?.deployTurret(type)}
        onResetCamera={() => engineRef.current?.resetCamera()}
        onToggleAudio={() => engineRef.current?.toggleAudio()}
      />

      {musicStudioOpen && (
        <MusicStudioModal
          activeBgmUrl={activeBgmUrl}
          bgmPlaying={bgmPlaying}
          currentTrack={currentTrack}
          onTrackGenerated={handleTrackGenerated}
          onToggleBgm={handleToggleBgm}
          onClose={() => setMusicStudioOpen(false)}
        />
      )}
    </div>
  );
}
