import { Volume2, VolumeX, BookOpen, Play, RotateCcw, Skull } from 'lucide-react';
import { Difficulty } from '../types/game';

interface MainMenuProps {
  hasSave: boolean;
  difficulty: Difficulty;
  audioOn: boolean;
  onStartNew: () => void;
  onContinue: () => void;
  onToggleDifficulty: () => void;
  onOpenGuide: () => void;
  onToggleAudio: () => void;
}

export function MainMenu({
  hasSave,
  difficulty,
  audioOn,
  onStartNew,
  onContinue,
  onToggleDifficulty,
  onOpenGuide,
  onToggleAudio,
}: MainMenuProps) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between p-6 sm:p-10 md:p-14 bg-gradient-to-r from-black/90 via-black/55 to-transparent">
      {/* Top Studio Header */}
      <div className="flex items-center justify-between">
        <div className="text-xs sm:text-sm tracking-[0.3em] uppercase text-zinc-400 font-semibold">
          <span className="text-[#e2e8f0]">WebGL</span>
          <span className="text-[#991b1b]">Bros</span>
          <span className="mx-3 text-zinc-600">·</span>
          <span>Phiên bản Sinh tồn Thế giới mở</span>
        </div>
      </div>

      {/* Main Title & Actions */}
      <div className="max-w-xl my-auto">
        <p className="text-xs sm:text-sm tracking-[0.35em] text-red-600 font-bold uppercase mb-2">
          THE SLITHERING WARD
        </p>
        <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-zinc-100 leading-[1.08] uppercase">
          KHU BỆNH ÁN BỎ HOANG
        </h1>
        <p className="mt-3 text-xs sm:text-sm tracking-[0.22em] text-zinc-400 uppercase font-medium">
          GIỮ IM LẶNG • ĐỪNG NHÌN XUỐNG ĐẤT
        </p>

        <div className="mt-8 sm:mt-10 flex flex-col gap-2.5 max-w-sm">
          <button
            onClick={onStartNew}
            className="flex items-center justify-between px-5 py-3.5 bg-red-900 hover:bg-red-800 active:bg-red-950 text-zinc-100 font-bold tracking-wider uppercase text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>CHƠI MỚI</span>
            <Play className="w-4 h-4" />
          </button>

          {hasSave && (
            <button
              onClick={onContinue}
              className="flex items-center justify-between px-5 py-3 bg-zinc-900/95 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 font-semibold tracking-wider uppercase text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>TIẾP TỤC</span>
              <RotateCcw className="w-4 h-4 text-zinc-400" />
            </button>
          )}

          <button
            onClick={onToggleDifficulty}
            className="flex items-center justify-between px-5 py-3 bg-zinc-950/90 hover:bg-zinc-900 border border-zinc-800 text-zinc-200 font-medium tracking-wider uppercase text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>ĐỘ KHÓ: {difficulty === 'normal' ? 'BÌNH THƯỜNG' : 'ÁC MỘNG'}</span>
            <Skull className={`w-4 h-4 ${difficulty === 'nightmare' ? 'text-red-500' : 'text-zinc-500'}`} />
          </button>

          <button
            onClick={onOpenGuide}
            className="flex items-center justify-between px-5 py-3 bg-zinc-950/90 hover:bg-zinc-900 border border-zinc-800 text-zinc-200 font-medium tracking-wider uppercase text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>HƯỚNG DẪN SINH TỒN</span>
            <BookOpen className="w-4 h-4 text-zinc-400" />
          </button>

          <button
            onClick={onToggleAudio}
            className="flex items-center justify-between px-5 py-3 bg-zinc-950/90 hover:bg-zinc-900 border border-zinc-800 text-zinc-200 font-medium tracking-wider uppercase text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>ÂM THANH: {audioOn ? 'BẬT' : 'TẮT'}</span>
            {audioOn ? (
              <Volume2 className="w-4 h-4 text-zinc-300" />
            ) : (
              <VolumeX className="w-4 h-4 text-red-500" />
            )}
          </button>
        </div>
      </div>

      {/* Bottom Discrete Controls Tip */}
      <div className="text-[11px] sm:text-xs text-zinc-500 tracking-wider">
        PC: WASD di chuyển · Shift chạy · C ngồi · Q/E nghiêng · F đèn pin · M bản đồ · Tab túi đồ · Chuột trái dùng/bắn
      </div>
    </div>
  );
}
