import { BookOpen, Swords } from 'lucide-react';

interface TitleScreenProps {
  onStartBattle: () => void;
  onOpenPortfolio: () => void;
}

export function TitleScreen({ onStartBattle, onOpenPortfolio }: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Upper-left negative-space hero lockup so courtyard sprites remain clear */}
      <div className="flex flex-col gap-3">
        <div className="text-xs tracking-[0.22em] uppercase text-amber-200/85 font-medium">
          HD-2D Tactical Expedition Simulator
        </div>

        <div className="max-w-lg pointer-events-auto">
          <div
            className="p-6 md:p-7 rounded-xl border border-amber-400/25"
            style={{
              background:
                'linear-gradient(135deg, rgba(10, 13, 24, 0.90) 0%, rgba(16, 20, 36, 0.80) 100%)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
            }}
          >
            <div className="mb-3 flex items-center gap-3">
              <svg
                viewBox="0 0 48 48"
                className="w-9 h-9 shrink-0"
                aria-hidden="true"
              >
                <circle
                  cx="24"
                  cy="24"
                  r="18"
                  fill="none"
                  stroke="#d4af37"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
                <polygon
                  points="24,3 28,17 42,17 31,26 35,41 24,32 13,41 17,26 6,17 20,17"
                  fill="#fbbf24"
                  fillOpacity="0.22"
                  stroke="#fbbf24"
                  strokeWidth="1.6"
                />
                <circle cx="24" cy="24" r="4.5" fill="#fef08a" />
              </svg>
              <span className="text-xs tracking-[0.2em] uppercase text-amber-300/90 font-semibold">
                Chronicles of the Solstice
              </span>
            </div>

            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-wide text-amber-50 leading-[1.12] [text-wrap:balance]">
              SOLARIS CHRONICLES
            </h1>
            <p className="mt-2.5 text-sm text-slate-200/90 leading-relaxed">
              จำลองการต่อสู้กึ่ง 3 มิติสไตล์ HD-2D ผสานระบบทำลายเกราะ{' '}
              <span className="text-amber-300 font-medium">Break &amp; Boost</span>{' '}
              และจังหวะโต้กลับแบบเรียลไทม์ พร้อมพอร์ตโฟลิโอตัวละครและเอฟเฟกต์สกิลเต็มรูปแบบ
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={onStartBattle}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm text-slate-950 bg-amber-400 hover:bg-amber-300 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-lg"
              >
                <Swords className="w-4 h-4" />
                <span>เริ่มการต่อสู้ · Enter Battle</span>
              </button>

              <button
                type="button"
                onClick={onOpenPortfolio}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm text-amber-100 border border-amber-300/35 hover:border-amber-300/70 hover:bg-amber-400/10 transition-all cursor-pointer whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'rgba(18, 22, 38, 0.85)' }}
              >
                <BookOpen className="w-4 h-4 text-amber-300" />
                <span>พอร์ตโฟลิโอตัวละคร · Portfolio</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Flat borderless bottom control hint */}
      <div className="text-xs text-slate-300/85 tracking-wide">
        Skills [1–4] · Boost [Q / E] · Expedition Parry [Space] · Click Enemy to Target · Pause [Esc]
      </div>
    </div>
  );
}
