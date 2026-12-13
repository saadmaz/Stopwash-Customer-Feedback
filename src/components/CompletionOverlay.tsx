import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { SentimentType } from '../types/feedback';

interface CompletionOverlayProps {
  sentiment: SentimentType;
  syncedToCloud: boolean;
  onReset: () => void;
}

const DROPLETS = [
  { angle: -65, dist: 112, size: 10, delay: 0.12 },
  { angle: -28, dist: 128, size: 12, delay: 0.16 },
  { angle: 18, dist: 122, size: 9, delay: 0.14 },
  { angle: 58, dist: 116, size: 11, delay: 0.18 },
  { angle: 120, dist: 118, size: 10, delay: 0.15 },
  { angle: 162, dist: 126, size: 12, delay: 0.19 },
  { angle: -145, dist: 120, size: 9, delay: 0.13 },
  { angle: -110, dist: 114, size: 11, delay: 0.17 },
];

export const CompletionOverlay: React.FC<CompletionOverlayProps> = ({
  sentiment,
  syncedToCloud,
  onReset,
}) => {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onReset();
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [onReset]);

  const title =
    sentiment === 'happy'
      ? 'Thank you for choosing STOPWASH!'
      : sentiment === 'neutral'
      ? 'Thank you for your feedback!'
      : 'We appreciate your honest feedback';

  const subtitle =
    sentiment === 'happy'
      ? 'We are thrilled you had a great visit. Drive safe and see you again soon.'
      : sentiment === 'neutral'
      ? 'Your rating helps us keep every outlet sharp, clean, and fast.'
      : 'Our outlet team reviews every concern closely so we can serve you better next time.';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061326]/85 backdrop-blur-sm p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Feedback submitted"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        className="relative w-full max-w-lg rounded-3xl bg-[#0B1F3A] border border-[#1C4073] p-8 md:p-10 text-center text-white shadow-2xl overflow-hidden"
      >
        {/* Animated Concentric Lime Water Ripples */}
        <div className="relative mx-auto mb-7 flex h-36 w-36 items-center justify-center">
          <motion.span
            initial={{ scale: 0.5, opacity: 0.7 }}
            animate={{ scale: 1.9, opacity: 0 }}
            transition={{ duration: 1.3, ease: 'easeOut', repeat: Infinity, repeatDelay: 0.5 }}
            className="absolute inset-0 rounded-full border-2 border-[#A3E635]"
          />
          <motion.span
            initial={{ scale: 0.5, opacity: 0.6 }}
            animate={{ scale: 1.55, opacity: 0 }}
            transition={{ duration: 1.3, ease: 'easeOut', delay: 0.25, repeat: Infinity, repeatDelay: 0.5 }}
            className="absolute inset-0 rounded-full border-2 border-[#84CC16]"
          />

          {/* Splash Droplets */}
          {DROPLETS.map((drop, idx) => {
            const rad = (drop.angle * Math.PI) / 180;
            const x = Math.cos(rad) * drop.dist;
            const y = Math.sin(rad) * drop.dist;
            return (
              <motion.span
                key={idx}
                initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                animate={{
                  x: [0, x * 0.85, x],
                  y: [0, y * 0.85, y],
                  scale: [0, 1.15, 0],
                  opacity: [0, 1, 0],
                }}
                transition={{ duration: 0.85, delay: drop.delay, ease: 'easeOut' }}
                style={{ width: drop.size, height: drop.size }}
                className="absolute rounded-full bg-[#A3E635]"
              />
            );
          })}

          {/* Central Navy & Lime Checkmark Badge */}
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 20, delay: 0.05 }}
            className="relative flex h-24 w-24 items-center justify-center rounded-full bg-[#A3E635] shadow-lg"
          >
            <svg
              viewBox="0 0 48 48"
              className="h-12 w-12 text-[#0B1F3A]"
              fill="none"
              stroke="currentColor"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <motion.path
                d="M11 25 L20 34 L37 15"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.42, delay: 0.2, ease: 'easeOut' }}
              />
            </svg>
          </motion.div>
        </div>

        <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white text-balance">
          {title}
        </h2>
        <p className="mt-3 text-base text-slate-300 leading-relaxed max-w-md mx-auto">
          {subtitle}
        </p>

        <p className="mt-4 text-xs font-medium text-[#A3E635]">
          {syncedToCloud
            ? 'Saved to STOPWASH Cloud'
            : 'Saved offline on tablet · Will sync automatically when online'}
        </p>

        {/* 3.6s Auto-Reset Progress Bar */}
        <div className="mt-6 h-1.5 w-full rounded-full bg-[#122D52] overflow-hidden">
          <motion.div
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: 3.6, ease: 'linear' }}
            style={{ transformOrigin: 'left' }}
            className="h-full w-full bg-[#A3E635]"
          />
        </div>

        <button
          type="button"
          onClick={onReset}
          className="mt-6 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 px-6 py-3 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
        >
          <span>Next Customer</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </motion.div>
    </motion.div>
  );
};
