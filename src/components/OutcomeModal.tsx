import { BookOpen, Play, RotateCcw } from 'lucide-react';
import type { BattleStats } from '../game/types';

interface OutcomeModalProps {
  kind: 'paused' | 'victory' | 'defeat';
  stats: BattleStats;
  onResume?: () => void;
  onPlayAgain: () => void;
  onOpenPortfolio: () => void;
  onReturnTitle: () => void;
}

export function OutcomeModal({
  kind,
  stats,
  onResume,
  onPlayAgain,
  onOpenPortfolio,
  onReturnTitle,
}: OutcomeModalProps) {
  const title =
    kind === 'victory'
      ? 'VICTORY · ชัยชนะแห่งรุ่งอรุณ'
      : kind === 'defeat'
      ? 'DEFEAT · แสงแห่งคณะเดินทางดับลง'
      : 'PAUSED · พักการต่อสู้';

  const subtitle =
    kind === 'victory'
      ? 'เหล่าผู้พิทักษ์สามารถทำลายเกราะและปราบปรามจอมราชาแห่งสุริยคราสได้สำเร็จ'
      : kind === 'defeat'
      ? 'ลานวิหารถูกปกคลุมด้วยความมืด ลองจัดจังหวะ Break และ Boost ใหม่อีกครั้ง'
      : 'การจำลองการต่อสู้หยุดชั่วคราว';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="outcome-modal-title"
        className="w-full max-w-md p-7 rounded-xl border border-amber-400/35"
        style={{
          backgroundColor: 'rgba(11, 14, 25, 0.96)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.85)',
        }}
      >
        <h2 id="outcome-modal-title" className="font-display text-2xl font-bold text-amber-100">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">{subtitle}</p>

        {/* Tabular Run Metrics */}
        <div className="mt-5 grid grid-cols-2 gap-3 p-4 rounded-lg border border-white/10 bg-white/[0.03]">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Turns</div>
            <div className="font-mono-num text-xl font-bold text-slate-50">
              {stats.turnsElapsed}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Total Damage</div>
            <div className="font-mono-num text-xl font-bold text-amber-300">
              {stats.totalDamageDealt.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Shield Breaks</div>
            <div className="font-mono-num text-xl font-bold text-sky-300">
              {stats.breaksTriggered}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Parries</div>
            <div className="font-mono-num text-xl font-bold text-emerald-300">
              {stats.parriesLanded}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          {kind === 'paused' && onResume && (
            <button
              type="button"
              onClick={onResume}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>เล่นต่อ · Resume</span>
            </button>
          )}

          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold cursor-pointer ${
              kind === 'paused'
                ? 'text-slate-100 border border-white/15 hover:bg-white/5'
                : 'text-slate-950 bg-amber-400 hover:bg-amber-300'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{kind === 'paused' ? 'เริ่มใหม่ · Restart' : 'สู้ใหม่อีกครั้ง · Play Again'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenPortfolio}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-amber-100 border border-amber-300/35 hover:bg-amber-400/10 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-amber-300" />
            <span>เปิดพอร์ตโฟลิโอ · Character Portfolio</span>
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full px-4 py-2 rounded-lg text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            กลับหน้าหลัก · Title Screen
          </button>
        </div>
      </div>
    </div>
  );
}
