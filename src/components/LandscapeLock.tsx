import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

export function LandscapeLock() {
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    const check = () => {
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const isPortrait = window.innerHeight > window.innerWidth;
      setLocked(isTouch && isPortrait);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!locked) return null;

  return (
    <div className="fixed inset-0 z-[200] bg-black flex flex-col items-center justify-center p-8 text-center">
      <div className="mb-8 text-red-700 animate-rotate-phone">
        <Smartphone className="w-16 h-16 stroke-[1.5]" />
      </div>
      <h2 className="text-xl font-bold tracking-wider text-zinc-100 uppercase mb-3">
        BẮT BUỘC XOAY NGANG MÀN HÌNH
      </h2>
      <p className="text-sm text-zinc-400 max-w-xs leading-relaxed">
        Trải nghiệm thế giới mở và điều khiển hai tay yêu cầu chế độ màn hình ngang (Landscape).
      </p>
    </div>
  );
}
