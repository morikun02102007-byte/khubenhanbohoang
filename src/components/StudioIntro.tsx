import { useEffect } from 'react';
import { Headphones, AlertTriangle } from 'lucide-react';
import { GamePhase } from '../types/game';

interface StudioIntroProps {
  phase: GamePhase;
  onUnlockAudio: () => void;
  onAdvance: (next: GamePhase) => void;
}

export function StudioIntro({ phase, onUnlockAudio, onAdvance }: StudioIntroProps) {
  useEffect(() => {
    if (phase === 'INTRO_STUDIO') {
      const t = window.setTimeout(() => onAdvance('INTRO_WARNING'), 6500);
      return () => clearTimeout(t);
    }
    if (phase === 'INTRO_WARNING') {
      const t = window.setTimeout(() => onAdvance('MENU'), 5500);
      return () => clearTimeout(t);
    }
  }, [phase, onAdvance]);

  if (phase !== 'INTRO_STUDIO' && phase !== 'INTRO_WARNING') return null;

  const handleTap = () => {
    onUnlockAudio();
    onAdvance(phase === 'INTRO_STUDIO' ? 'INTRO_WARNING' : 'MENU');
  };

  if (phase === 'INTRO_STUDIO') {
    return (
      <div
        onClick={handleTap}
        className="fixed inset-0 z-[120] bg-black flex flex-col items-center justify-center cursor-pointer px-6"
      >
        <div className="animate-slow-zoom flex flex-col items-center text-center">
          <div className="animate-flicker text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight select-none">
            <span className="text-[#e2e8f0]">WebGL</span>
            <span className="text-[#991b1b]">Bros</span>
          </div>
          <p className="mt-5 text-xs sm:text-sm tracking-[0.42em] text-zinc-400 font-medium uppercase">
            TRÂN TRỌNG GIỚI THIỆU
          </p>
        </div>
        <span className="absolute bottom-8 text-[11px] tracking-[0.25em] text-zinc-600 uppercase">
          Chạm hoặc nhấn để tiếp tục
        </span>
      </div>
    );
  }

  return (
    <div
      onClick={handleTap}
      className="fixed inset-0 z-[120] bg-black flex flex-col items-center justify-center cursor-pointer px-6 text-center"
    >
      <div className="max-w-xl flex flex-col items-center">
        <div className="flex items-center gap-3 text-red-600 mb-5">
          <AlertTriangle className="w-7 h-7" />
          <span className="text-lg sm:text-2xl font-extrabold tracking-wider uppercase">
            [ 18+ ] KHUYẾN CÁO NỘI DUNG BẠO LỰC & KINH DỊ
          </span>
        </div>
        <p className="text-sm sm:text-base text-zinc-300 leading-relaxed mb-8">
          Trò chơi chứa hình ảnh máu me, kinh dị tâm lý nặng nề, tiếng động lớn bất ngờ (jumpscare) và hiệu ứng ánh sáng nhấp nháy. Không phù hợp với người yếu tim hoặc dưới 18 tuổi.
        </p>

        <div className="flex items-center gap-3 px-5 py-3.5 border border-zinc-800 bg-zinc-950 text-zinc-200">
          <Headphones className="w-5 h-5 text-red-500 shrink-0" />
          <span className="text-xs sm:text-sm font-semibold tracking-wider uppercase">
            ĐEO TAI NGHE & TẮT ĐÈN PHÒNG ĐỂ CÓ TRẢI NGHIỆM TỐT NHẤT
          </span>
        </div>
      </div>
      <span className="absolute bottom-8 text-[11px] tracking-[0.25em] text-zinc-600 uppercase">
        Chạm hoặc nhấn để bỏ qua
      </span>
    </div>
  );
}
