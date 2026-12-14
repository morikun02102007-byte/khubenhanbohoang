import { X, RotateCcw, Home, Play } from 'lucide-react';
import { GamePhase } from '../types/game';

interface PauseModalProps {
  onResume: () => void;
  onOpenInventory: () => void;
  onSaveAndMenu: () => void;
}

export function PauseModal({ onResume, onOpenInventory, onSaveAndMenu }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-[100] bg-black/88 flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 p-6 flex flex-col gap-3">
        <h2 className="text-xl font-extrabold tracking-wider text-zinc-100 uppercase mb-2 text-center">
          TẠM DỪNG
        </h2>
        <button
          onClick={onResume}
          className="w-full py-3 bg-red-900 hover:bg-red-800 text-white text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          <span>TIẾP TỤC CHƠI</span>
        </button>
        <button
          onClick={onOpenInventory}
          className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 text-sm font-semibold uppercase tracking-wider cursor-pointer"
        >
          MỞ HÀNH TRANG & NÃO BỘ
        </button>
        <button
          onClick={onSaveAndMenu}
          className="w-full py-3 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 text-zinc-300 text-sm font-medium uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>LƯU & VỀ MENU CHÍNH</span>
        </button>
      </div>
    </div>
  );
}

interface SurvivalGuideModalProps {
  onClose: () => void;
}

export function SurvivalGuideModal({ onClose }: SurvivalGuideModalProps) {
  return (
    <div className="fixed inset-0 z-[110] bg-black/92 flex items-center justify-center p-5">
      <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4 mb-5">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-wider text-zinc-100 uppercase">
            HƯỚNG DẪN SINH TỒN — KHU BỆNH ÁN BỎ HOANG
          </h2>
          <button
            onClick={onClose}
            className="p-2 bg-zinc-900 border border-zinc-700 text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 text-xs sm:text-sm text-zinc-300 leading-relaxed">
          <div>
            <h3 className="font-bold text-red-500 uppercase mb-1">1. Mục tiêu thoát thân</h3>
            <p>
              Bạn tỉnh dậy với hai bàn tay trắng trong Bệnh Viện Trung Tâm. Hãy nhặt <strong>Đèn Pin Cũ</strong> trên bàn tiếp tân, tìm <strong>3 Máy Phát Điện</strong> (Khu Cách Ly, Nhà Xác Ngập Nước, Trạm Biến Áp) và lấy <strong>Chìa Khóa Cổng Chính</strong> tại Nhà Xác để mở Cổng Chính.
            </p>
          </div>
          <div>
            <h3 className="font-bold text-red-500 uppercase mb-1">2. Ba Thực Thể Kinh Hoàng</h3>
            <ul className="list-disc pl-5 space-y-1 text-zinc-400">
              <li><strong>Lươn Đầu Người Khổng Lồ:</strong> Trườn qua hành lang và sân vườn, làm rung chuyển mặt đất.</li>
              <li><strong>Quái Vật Y Tá:</strong> Săn mồi theo tiếng súng, tiếng chạy, tiếng chai vỡ và vết máu rơi từ cơ thể bạn.</li>
              <li><strong>Cá Mập Trắng Đầu Người Màu Đỏ:</strong> Ẩn mình dưới nước hầm Nhà Xác và bất ngờ lao lên mặt nước.</li>
            </ul>
          </div>
          <div>
            <h3 className="font-bold text-red-500 uppercase mb-1">3. Súng, Não Bộ & Ẩn Nấp</h3>
            <p>
              Súng lục & Pháo sáng <strong>không thể tiêu diệt quái vật</strong>, nhưng làm chúng choáng <strong>4.5 giây</strong>. Tuy nhiên tiếng súng làm rung chấn Não Bộ (-6%) và kéo quái vật tới. Hãy dùng <strong>Băng Gạc</strong> khi chảy máu, <strong>Thuốc An Thần</strong> khi não teo, và trốn trong <strong>Xe Cứu Thương</strong> hoặc <strong>Tủ Sắt</strong> khi nghe loa <strong>Giờ Giới Nghiêm</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

interface EndScreenModalProps {
  phase: GamePhase;
  deathReason: string;
  onRetry: () => void;
  onMenu: () => void;
}

export function EndScreenModal({ phase, deathReason, onRetry, onMenu }: EndScreenModalProps) {
  if (phase === 'JUMPSCARE') {
    return (
      <div className="fixed inset-0 z-[130] pointer-events-none bg-red-900/35 animate-flicker" />
    );
  }

  if (phase === 'DEAD') {
    return (
      <div className="fixed inset-0 z-[130] bg-black/95 flex flex-col items-center justify-center p-6 text-center">
        <p className="text-xs tracking-[0.4em] text-red-600 uppercase font-bold mb-2">
          TỬ VONG TRONG BÓNG TỐI
        </p>
        <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-red-500 uppercase mb-4">
          BẠN ĐÃ BỊ NUỐT CHỬNG
        </h2>
        <p className="text-sm text-zinc-400 max-w-md mb-8">{deathReason}</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onRetry}
            className="px-6 py-3 bg-red-900 hover:bg-red-800 text-white text-sm font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>THỬ LẠI</span>
          </button>
          <button
            onClick={onMenu}
            className="px-6 py-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm font-semibold uppercase tracking-wider cursor-pointer"
          >
            VỀ MENU CHÍNH
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'ESCAPED') {
    return (
      <div className="fixed inset-0 z-[130] bg-zinc-950/95 flex flex-col items-center justify-center p-6 text-center">
        <p className="text-xs tracking-[0.4em] text-emerald-500 uppercase font-bold mb-2">
          ÁNH ĐÈN PHA RỌI SÁNG ĐÊM ĐEN
        </p>
        <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-zinc-100 uppercase mb-4">
          TRỐN THOÁT THÀNH CÔNG
        </h2>
        <p className="text-sm text-zinc-400 max-w-md mb-8">
          Bạn đã kích hoạt cả 3 máy phát điện, mở khóa Cổng Chính và thoát khỏi Khu Bệnh Án Bỏ Hoang.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onRetry}
            className="px-6 py-3 bg-emerald-800 hover:bg-emerald-700 text-white text-sm font-bold uppercase tracking-wider cursor-pointer"
          >
            CHƠI LẠI TỪ ĐẦU
          </button>
          <button
            onClick={onMenu}
            className="px-6 py-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm font-semibold uppercase tracking-wider cursor-pointer"
          >
            VỀ MENU CHÍNH
          </button>
        </div>
      </div>
    );
  }

  return null;
}
