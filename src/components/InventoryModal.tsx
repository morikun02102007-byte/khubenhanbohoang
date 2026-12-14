import { X, Zap, KeyRound } from 'lucide-react';
import { ITEMS_CATALOG, ItemId, PlayerHudSnapshot } from '../types/game';

interface InventoryModalProps {
  hud: PlayerHudSnapshot;
  onClose: () => void;
  onUseItem: (id: ItemId) => void;
}

export function InventoryModal({ hud, onClose, onUseItem }: InventoryModalProps) {
  const sanityPct = Math.round(((hud.brainSanity - 0.45) / 0.55) * 100);
  const scale = hud.brainSanity.toFixed(3);
  const isCritical = hud.brainSanity < 0.65;
  const genCount = hud.generatorsActivated.filter(Boolean).length;

  // Color shift from living pink-crimson (#c86d78) to necrotic purple-grey (#584c5e)
  const t = Math.max(0, Math.min(1, (hud.brainSanity - 0.45) / 0.55));
  const r = Math.round(88 + (200 - 88) * t);
  const g = Math.round(76 + (109 - 76) * t);
  const b = Math.round(94 + (120 - 94) * t);
  const brainFill = `rgb(${r}, ${g}, ${b})`;

  const brainDiagnosis =
    sanityPct > 75
      ? 'Ổn định — Nhận thức bình thường'
      : sanityPct > 45
      ? 'Hoang tưởng — Nghe thấy tiếng bước chân ảo giác'
      : 'Teo Não Nghiêm Trọng — Hoại tử thần kinh';

  return (
    <div className="fixed inset-0 z-[90] bg-zinc-950/95 flex flex-col p-5 sm:p-8 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-wider text-zinc-100 uppercase">
            HÀNH TRANG & TÌNH TRẠNG
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            Mục tiêu: Khởi động 3 Máy Phát Điện · Tìm Chìa Khóa Cổng Chính · Thoát ra ngoài
          </p>
        </div>
        <button
          onClick={onClose}
          className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <span>Đóng</span>
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
        {/* LEFT PANEL: Scavenged Inventory & Mission Progress */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Mission Objectives Strip */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 bg-zinc-900 border border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Zap className={`w-4 h-4 ${genCount === 3 ? 'text-emerald-400' : 'text-amber-500'}`} />
                <span className="text-xs sm:text-sm font-semibold text-zinc-200">Máy Phát Điện</span>
              </div>
              <span className="font-mono tabular-nums text-sm font-bold text-zinc-100">
                {genCount} / 3
              </span>
            </div>

            <div className="p-3.5 bg-zinc-900 border border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound className={`w-4 h-4 ${hud.hasMasterKey ? 'text-amber-400' : 'text-zinc-600'}`} />
                <span className="text-xs sm:text-sm font-semibold text-zinc-200">Chìa Khóa Cổng</span>
              </div>
              <span className={`text-xs font-bold uppercase ${hud.hasMasterKey ? 'text-emerald-400' : 'text-zinc-500'}`}>
                {hud.hasMasterKey ? 'Đã có' : 'Chưa tìm thấy'}
              </span>
            </div>
          </div>

          {/* Empty State or Item Grid */}
          {hud.inventory.length === 0 ? (
            <div className="flex-1 min-h-[240px] border border-dashed border-zinc-800 bg-zinc-900/40 flex flex-col items-center justify-center p-8 text-center">
              <p className="text-sm sm:text-base font-bold tracking-widest text-zinc-400 uppercase">
                TRỐNG RỖNG — HÃY TÌM KIẾM VẬT PHẨM TRONG BÓNG TỐI...
              </p>
              <p className="text-xs text-zinc-500 mt-2 max-w-sm">
                Kiểm tra bàn tiếp tân, các phòng bệnh, nhà xác ngập nước và trạm biến áp để thu thập đèn pin, vũ khí và vật tư y tế.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {hud.inventory.map((slot) => {
                const meta = ITEMS_CATALOG[slot.id];
                const isEquipped = hud.equipped === slot.id;
                let extraNote = '';
                if (slot.id === 'flashlight') extraNote = `Pin: ${Math.round(hud.batteryLevel)}%`;
                if (slot.id === 'revolver') extraNote = `Đạn trong ổ: ${hud.revolverLoaded}/3`;
                if (slot.id === 'flare_gun') extraNote = `Pháo sẵn sàng: ${hud.flareLoaded}/2`;

                return (
                  <div
                    key={slot.id}
                    className={`p-4 border flex flex-col justify-between gap-3 ${
                      isEquipped
                        ? 'bg-red-950/35 border-red-700'
                        : 'bg-zinc-900/80 border-zinc-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-zinc-100">{meta.name}</span>
                        <span className="font-mono tabular-nums text-xs text-zinc-400">
                          x{slot.count}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                        {meta.description}
                      </p>
                      {extraNote && (
                        <p className="text-xs font-mono text-amber-400 mt-2">{extraNote}</p>
                      )}
                    </div>

                    {(meta.equippable || meta.usableDirectly) && (
                      <button
                        onClick={() => onUseItem(slot.id)}
                        className={`w-full py-2 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          isEquipped
                            ? 'bg-red-800 text-white'
                            : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
                        }`}
                      >
                        {meta.equippable ? (isEquipped ? 'ĐANG CẦM TRÊN TAY' : 'TRANG BỊ') : 'SỬ DỤNG'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT PANEL: TRẠNG THÁI NÃO BỘ (Shrinking Anatomical Human Brain) */}
        <div className="lg:col-span-5 bg-zinc-900/70 border border-zinc-800 p-6 flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between border-b border-zinc-800 pb-3">
            <h3 className="text-sm sm:text-base font-extrabold tracking-wider text-zinc-100 uppercase">
              TRẠNG THÁI NÃO BỘ
            </h3>
            <span className={`font-mono tabular-nums text-sm font-bold ${isCritical ? 'text-red-500' : 'text-zinc-300'}`}>
              {sanityPct}% ({Number(scale).toFixed(2)}x)
            </span>
          </div>

          {/* Anatomical Human Brain SVG that physically shrinks, shrivels, turns necrotic, and twitches */}
          <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center my-4">
            <div
              className={`transition-transform duration-500 ${isCritical ? 'animate-brain-twitch' : ''}`}
              style={{ transform: `scale(${scale})` }}
            >
              <svg viewBox="0 0 220 200" className="w-52 h-48 drop-shadow-[0_0_24px_rgba(120,10,20,0.45)]">
                {/* Brainstem */}
                <path
                  d="M104 148 C100 165, 98 182, 102 192 L120 192 C122 178, 120 164, 118 148 Z"
                  fill={brainFill}
                  stroke="#1c1917"
                  strokeWidth="3"
                />
                {/* Cerebellum */}
                <path
                  d="M118 134 C146 132, 166 146, 158 164 C148 178, 122 172, 114 156 Z"
                  fill={brainFill}
                  stroke="#1c1917"
                  strokeWidth="3"
                />
                {/* Left & Right Cerebral Lobes */}
                <path
                  d="M42 114 C24 98, 26 56, 54 38 C76 22, 118 20, 146 32 C178 44, 194 74, 188 106 C182 130, 158 142, 126 144 C102 146, 62 138, 42 114 Z"
                  fill={brainFill}
                  stroke="#18181b"
                  strokeWidth="3.5"
                />
                {/* Sulci & Gyri anatomical folds */}
                <g fill="none" stroke="#231922" strokeWidth="3.2" strokeLinecap="round">
                  <path d="M52 68 C72 56, 86 78, 106 64 C126 52, 142 74, 166 64" />
                  <path d="M48 96 C74 88, 92 108, 114 94 C138 82, 158 106, 178 96" />
                  <path d="M68 44 C78 60, 74 86, 88 118" />
                  <path d="M114 34 C118 58, 112 88, 124 128" />
                  <path d="M148 44 C154 68, 142 94, 154 122" />
                </g>
                {/* Pulsing necrotic veins */}
                <g fill="none" stroke={isCritical ? '#991b1b' : '#7f1d1d'} strokeWidth="2" opacity="0.85">
                  <path d="M74 126 L88 94 L106 76" />
                  <path d="M138 130 L128 96 L146 72" />
                  <path d="M56 84 L82 78" />
                </g>
              </svg>
            </div>
          </div>

          {/* Health & Bleeding Status */}
          <div className="w-full space-y-2.5 border-t border-zinc-800 pt-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Chẩn đoán thần kinh:</span>
              <span className={`font-semibold ${isCritical ? 'text-red-400' : 'text-zinc-200'}`}>
                {brainDiagnosis}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Thể trạng & Máu:</span>
              <span className={`font-semibold ${hud.bleeding ? 'text-red-500' : 'text-emerald-400'}`}>
                {hud.bleeding ? 'ĐANG CHẢY MÁU (Cần Băng Gạc)' : hud.health > 0.7 ? 'Khỏe mạnh' : 'Bị thương'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
