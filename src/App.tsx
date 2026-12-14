import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AUDIO_PREF_KEY,
  Difficulty,
  GamePhase,
  ItemId,
  PlayerHudSnapshot,
  SAVE_STORAGE_KEY,
} from './types/game';
import { GameEngine, MobileInputState } from './engine/GameEngine';
import { LandscapeLock } from './components/LandscapeLock';
import { StudioIntro } from './components/StudioIntro';
import { MainMenu } from './components/MainMenu';
import { ZeroHudOverlay } from './components/ZeroHudOverlay';
import { InventoryModal } from './components/InventoryModal';
import {
  EndScreenModal,
  PauseModal,
  SurvivalGuideModal,
} from './components/PauseAndEndModals';

const INITIAL_HUD: PlayerHudSnapshot = {
  inventory: [],
  equipped: 'none',
  flashlightOn: false,
  batteryLevel: 100,
  revolverLoaded: 3,
  flareLoaded: 2,
  stamina: 1,
  health: 1,
  bleeding: false,
  brainSanity: 1,
  isCrouching: false,
  isHiding: false,
  curfewActive: false,
  curfewRemaining: 0,
  generatorsActivated: [false, false, false],
  hasMasterKey: false,
  currentZone: 'CENTRAL_HOSPITAL',
  interactPrompt: null,
  statusBanner: null,
  jumpscareMonster: null,
  deathReason: '',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const isInitRef = useRef(false);

  const [phase, setPhase] = useState<GamePhase>('INTRO_STUDIO');
  const [hud, setHud] = useState<PlayerHudSnapshot>(INITIAL_HUD);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [audioOn, setAudioOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUDIO_PREF_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [hasSave, setHasSave] = useState<boolean>(() => {
    try {
      return !!localStorage.getItem(SAVE_STORAGE_KEY);
    } catch {
      return false;
    }
  });
  const [guideOpen, setGuideOpen] = useState(false);
  const [isMobile] = useState(() =>
    typeof window !== 'undefined'
      ? 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 900
      : false
  );

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount || isInitRef.current) return;
    isInitRef.current = true;

    const engine = new GameEngine(
      mount,
      (snap) => setHud(snap),
      (nextPhase) => {
        setPhase(nextPhase);
        try {
          setHasSave(!!localStorage.getItem(SAVE_STORAGE_KEY));
        } catch {
          // ignore
        }
      }
    );
    engine.audio.setEnabled(audioOn);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      isInitRef.current = false;
    };
  }, []);

  const handleUnlockAudio = useCallback(() => {
    engineRef.current?.audio.init();
  }, []);

  const handleAdvanceIntro = useCallback((next: GamePhase) => {
    engineRef.current?.setPhase(next);
  }, []);

  const handleStartNew = useCallback(() => {
    engineRef.current?.startNewGame(difficulty);
  }, [difficulty]);

  const handleContinue = useCallback(() => {
    const ok = engineRef.current?.loadSavedGame();
    if (!ok) engineRef.current?.startNewGame(difficulty);
  }, [difficulty]);

  const handleToggleDifficulty = useCallback(() => {
    setDifficulty((prev) => {
      const next: Difficulty = prev === 'normal' ? 'nightmare' : 'normal';
      engineRef.current?.setDifficulty(next);
      return next;
    });
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioOn((prev) => {
      const next = !prev;
      engineRef.current?.audio.setEnabled(next);
      try {
        localStorage.setItem(AUDIO_PREF_KEY, next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleLookDelta = useCallback((dx: number, dy: number) => {
    engineRef.current?.lookDelta(dx, dy);
  }, []);

  const handleMobileMove = useCallback((input: MobileInputState) => {
    if (engineRef.current) {
      engineRef.current.mobileInput = input;
    }
  }, []);

  const handleUseItem = useCallback((id: ItemId) => {
    engineRef.current?.useInventoryItem(id);
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.setPhase('PLAYING');
    engineRef.current?.requestDesktopPointerLock();
  }, []);

  const handleSaveAndMenu = useCallback(() => {
    engineRef.current?.saveGame();
    engineRef.current?.setPhase('MENU');
  }, []);

  return (
    <div className="relative w-screen h-screen bg-black overflow-hidden">
      {/* Dedicated Isolated WebGL Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full z-0" />

      {/* Mandatory Landscape Lock on Portrait Touch Devices */}
      <LandscapeLock />

      {/* Stage 1 & 2: Extended Studio Intro & 18+ Warning */}
      <StudioIntro
        phase={phase}
        onUnlockAudio={handleUnlockAudio}
        onAdvance={handleAdvanceIntro}
      />

      {/* Stage 3: Live 3D Main Menu */}
      {phase === 'MENU' && (
        <MainMenu
          hasSave={hasSave}
          difficulty={difficulty}
          audioOn={audioOn}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onToggleDifficulty={handleToggleDifficulty}
          onOpenGuide={() => setGuideOpen(true)}
          onToggleAudio={handleToggleAudio}
        />
      )}

      {/* Zero-HUD Gameplay Overlay + Mobile Controls */}
      {phase === 'PLAYING' && (
        <ZeroHudOverlay
          hud={hud}
          isMobile={isMobile}
          onLookDelta={handleLookDelta}
          onMobileMoveChange={handleMobileMove}
          onCrouch={() => engineRef.current?.toggleCrouch()}
          onFlashlight={() => engineRef.current?.toggleFlashlight()}
          onPrimaryAction={() => engineRef.current?.triggerPrimaryAction()}
          onToggleMap={() => engineRef.current?.togglePaperMap()}
          onOpenInventory={() => engineRef.current?.setPhase('INVENTORY')}
          onPause={() => engineRef.current?.setPhase('PAUSED')}
        />
      )}

      {/* Fullscreen AAA Inventory & Shrinking Brain */}
      {phase === 'INVENTORY' && (
        <InventoryModal
          hud={hud}
          onClose={handleResume}
          onUseItem={handleUseItem}
        />
      )}

      {/* Pause Modal */}
      {phase === 'PAUSED' && (
        <PauseModal
          onResume={handleResume}
          onOpenInventory={() => engineRef.current?.setPhase('INVENTORY')}
          onSaveAndMenu={handleSaveAndMenu}
        />
      )}

      {/* Survival Guide Modal */}
      {guideOpen && <SurvivalGuideModal onClose={() => setGuideOpen(false)} />}

      {/* Jumpscare Flash, Death & Victory Screens */}
      <EndScreenModal
        phase={phase}
        deathReason={hud.deathReason}
        onRetry={() => engineRef.current?.startNewGame(difficulty)}
        onMenu={() => engineRef.current?.setPhase('MENU')}
      />
    </div>
  );
}
