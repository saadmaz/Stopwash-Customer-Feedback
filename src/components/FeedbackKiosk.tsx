import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Delete,
  Phone,
  RotateCcw,
  Star,
} from 'lucide-react';
import {
  FEEDBACK_CONSTRAINTS,
  FeedbackDraft,
  SentimentType,
} from '../types/feedback';

interface FeedbackKioskProps {
  activeOutlet: string;
  onStepChange?: (step: 1 | 2) => void;
  onSubmit: (draft: FeedbackDraft) => Promise<void>;
  isSubmitting: boolean;
}

const RATING_TOPICS = [
  {
    key: 'serviceQualityRating' as const,
    label: 'Wash & Service Quality',
    hint: 'Exterior shine, interior finish & care',
  },
  {
    key: 'customerServiceRating' as const,
    label: 'Customer Service',
    hint: 'Team friendliness & helpfulness',
  },
  {
    key: 'outletQualityRating' as const,
    label: 'Speed & Outlet Quality',
    hint: 'Turnaround time, cleanliness & comfort',
  },
];

function FaceIcon({
  type,
  size = 'lg',
}: {
  type: SentimentType;
  size?: 'lg' | 'md' | 'sm';
}) {
  const dims =
    size === 'lg'
      ? 'h-24 w-24'
      : size === 'md'
      ? 'h-12 w-12'
      : 'h-5 w-5';

  if (type === 'happy') {
    return (
      <svg viewBox="0 0 80 80" className={dims} fill="none" aria-hidden="true">
        <circle
          cx="40"
          cy="40"
          r="35"
          fill="#D9F99D"
          stroke="#65A30D"
          strokeWidth={size === 'sm' ? '5' : '4'}
        />
        <circle cx="29" cy="33" r={size === 'sm' ? '4.5' : '3.8'} fill="#0B1F3A" />
        <circle cx="51" cy="33" r={size === 'sm' ? '4.5' : '3.8'} fill="#0B1F3A" />
        {size === 'lg' && (
          <>
            <circle cx="23" cy="41" r="3" fill="#BEF264" />
            <circle cx="57" cy="41" r="3" fill="#BEF264" />
          </>
        )}
        <path
          d="M25 45 C29 54 34 57.5 40 57.5 C46 57.5 51 54 55 45"
          stroke="#0B1F3A"
          strokeWidth={size === 'sm' ? '5' : '4.2'}
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (type === 'neutral') {
    return (
      <svg viewBox="0 0 80 80" className={dims} fill="none" aria-hidden="true">
        <circle
          cx="40"
          cy="40"
          r="35"
          fill="#FEF08A"
          stroke="#CA8A04"
          strokeWidth={size === 'sm' ? '5' : '4'}
        />
        <circle cx="29" cy="33" r={size === 'sm' ? '4.5' : '3.8'} fill="#0B1F3A" />
        <circle cx="51" cy="33" r={size === 'sm' ? '4.5' : '3.8'} fill="#0B1F3A" />
        <line
          x1="28"
          y1="50"
          x2="52"
          y2="50"
          stroke="#0B1F3A"
          strokeWidth={size === 'sm' ? '5' : '4.2'}
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 80 80" className={dims} fill="none" aria-hidden="true">
      <circle
        cx="40"
        cy="40"
        r="35"
        fill="#FECACA"
        stroke="#DC2626"
        strokeWidth={size === 'sm' ? '5' : '4'}
      />
      {size !== 'sm' && (
        <>
          <line
            x1="24"
            y1="25"
            x2="32"
            y2="22"
            stroke="#0B1F3A"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <line
            x1="56"
            y1="25"
            x2="48"
            y2="22"
            stroke="#0B1F3A"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </>
      )}
      <circle cx="29" cy="35" r={size === 'sm' ? '4.5' : '3.6'} fill="#0B1F3A" />
      <circle cx="51" cy="35" r={size === 'sm' ? '4.5' : '3.6'} fill="#0B1F3A" />
      <path
        d="M27 54 C31 46 35 43.5 40 43.5 C45 43.5 49 46 53 54"
        stroke="#0B1F3A"
        strokeWidth={size === 'sm' ? '5' : '4.2'}
        strokeLinecap="round"
      />
    </svg>
  );
}

export const FeedbackKiosk: React.FC<FeedbackKioskProps> = ({
  activeOutlet,
  onStepChange,
  onSubmit,
  isSubmitting,
}) => {
  const [sentiment, setSentiment] = useState<SentimentType | null>(null);
  const [serviceQualityRating, setServiceQualityRating] = useState<number>(0);
  const [customerServiceRating, setCustomerServiceRating] = useState<number>(0);
  const [outletQualityRating, setOutletQualityRating] = useState<number>(0);
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [comment, setComment] = useState<string>('');

  const ratingsMap = {
    serviceQualityRating,
    customerServiceRating,
    outletQualityRating,
  };

  const handleSelectSentiment = (chosen: SentimentType) => {
    setSentiment(chosen);
    onStepChange?.(2);
  };

  const handleStartOver = () => {
    setSentiment(null);
    setServiceQualityRating(0);
    setCustomerServiceRating(0);
    setOutletQualityRating(0);
    setPhoneNumber('');
    setComment('');
    onStepChange?.(1);
  };

  const setRatingForKey = (
    key: 'serviceQualityRating' | 'customerServiceRating' | 'outletQualityRating',
    value: number
  ) => {
    const current = ratingsMap[key];
    const next = current === value ? 0 : value;
    if (key === 'serviceQualityRating') setServiceQualityRating(next);
    if (key === 'customerServiceRating') setCustomerServiceRating(next);
    if (key === 'outletQualityRating') setOutletQualityRating(next);
  };

  const handleKeypadPress = (value: string) => {
    setPhoneNumber((prev) => {
      if (value === '+94') {
        if (prev.startsWith('+94')) return prev;
        const candidate = `+94 ${prev}`.trim();
        return candidate.slice(0, FEEDBACK_CONSTRAINTS.phoneMaxLength);
      }
      if (prev.length >= FEEDBACK_CONSTRAINTS.phoneMaxLength) return prev;
      return prev + value;
    });
  };

  const handleBackspace = () => {
    setPhoneNumber((prev) => prev.slice(0, -1));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sentiment) return;

    await onSubmit({
      outletName: activeOutlet,
      sentiment,
      serviceQualityRating,
      customerServiceRating,
      outletQualityRating,
      phoneNumber,
      comment,
    });

    handleStartOver();
  };

  const step2Heading =
    sentiment === 'happy'
      ? 'Glad you loved your wash!'
      : sentiment === 'neutral'
      ? 'Thanks for visiting STOPWASH!'
      : "We're sorry it wasn't perfect";

  return (
    <div className="w-full flex-1 flex items-center justify-center py-4">
      <AnimatePresence mode="wait">
        {sentiment === null ? (
          /* STEP 1: Clean 3-Face Touchscreen Prompt */
          <motion.section
            key="step-1"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-5xl mx-auto text-center px-2"
            aria-label="Select your overall experience"
          >
            <p className="text-sm font-semibold text-[#4D7C0F]">
              {activeOutlet}
            </p>
            <h1 className="mt-2 font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0B1F3A] text-balance">
              How was your visit today?
            </h1>
            <p className="mt-3 text-base sm:text-lg text-slate-500">
              Tap a face to rate our service — takes just a few seconds.
            </p>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-4xl mx-auto">
              {(
                [
                  {
                    type: 'happy' as const,
                    title: 'Happy',
                    subtitle: 'Great service',
                    subClass: 'text-[#4D7C0F]',
                    hoverClass: 'hover:border-[#84CC16] hover:shadow-md',
                  },
                  {
                    type: 'neutral' as const,
                    title: 'Neutral',
                    subtitle: 'It was okay',
                    subClass: 'text-amber-700',
                    hoverClass: 'hover:border-amber-400 hover:shadow-md',
                  },
                  {
                    type: 'sad' as const,
                    title: 'Sad',
                    subtitle: 'Needs work',
                    subClass: 'text-rose-600',
                    hoverClass: 'hover:border-rose-400 hover:shadow-md',
                  },
                ] as const
              ).map((item) => (
                <motion.button
                  key={item.type}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.14 }}
                  onClick={() => handleSelectSentiment(item.type)}
                  className={`group flex flex-col items-center justify-center rounded-3xl bg-white border border-slate-200/90 shadow-sm px-6 py-10 sm:py-12 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] ${item.hoverClass}`}
                >
                  <FaceIcon type={item.type} size="lg" />
                  <span className="mt-6 font-display text-2xl font-bold text-[#0B1F3A]">
                    {item.title}
                  </span>
                  <span className={`mt-1 text-sm font-medium ${item.subClass}`}>
                    {item.subtitle}
                  </span>
                </motion.button>
              ))}
            </div>
          </motion.section>
        ) : (
          /* STEP 2: Optional 3-Topic Star Ratings + Always-Ready Touch Keypad */
          <motion.form
            key="step-2"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onSubmit={handleFormSubmit}
            className="w-full max-w-5xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden"
          >
            {/* Card Header with Active Sentiment + Quick Switcher */}
            <div className="px-6 py-5 md:px-8 md:py-6 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex items-center gap-4">
                <FaceIcon type={sentiment} size="md" />
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#0B1F3A] tracking-tight">
                    {step2Heading}
                  </h1>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Rate any topic below if you like, or tap submit right away.
                  </p>
                </div>
              </div>

              {/* Segmented Sentiment Switcher */}
              <div
                className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-slate-100 self-start md:self-auto"
                role="group"
                aria-label="Change selected sentiment"
              >
                {(
                  [
                    { type: 'happy' as const, label: 'Happy' },
                    { type: 'neutral' as const, label: 'Neutral' },
                    { type: 'sad' as const, label: 'Sad' },
                  ] as const
                ).map((opt) => {
                  const active = sentiment === opt.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => setSentiment(opt.type)}
                      aria-pressed={active}
                      className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#0B1F3A] text-white shadow-xs'
                          : 'text-slate-600 hover:text-[#0B1F3A]'
                      }`}
                    >
                      <FaceIcon type={opt.type} size="sm" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2-Column Split Body */}
            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
              {/* Left Column: 3 Optional Star Ratings + Note */}
              <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-between space-y-6">
                <div>
                  <div className="flex items-baseline justify-between mb-3">
                    <h2 className="text-sm font-bold text-[#0B1F3A]">
                      Rate our service
                    </h2>
                    <span className="text-xs font-medium text-slate-400">
                      Tap stars or skip
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {RATING_TOPICS.map((topic) => {
                      const currentRating = ratingsMap[topic.key];
                      return (
                        <div
                          key={topic.key}
                          className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2">
                              <span className="font-display text-base font-bold text-[#0B1F3A]">
                                {topic.label}
                              </span>
                              <span className="text-xs text-slate-400">
                                Optional
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              {topic.hint}
                            </p>
                          </div>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            role="group"
                            aria-label={topic.label}
                          >
                            {[1, 2, 3, 4, 5].map((starValue) => {
                              const filled = starValue <= currentRating;
                              return (
                                <motion.button
                                  key={starValue}
                                  type="button"
                                  whileTap={{ scale: 0.9 }}
                                  onClick={() =>
                                    setRatingForKey(topic.key, starValue)
                                  }
                                  aria-label={`${starValue} out of 5 stars for ${topic.label}`}
                                  aria-pressed={filled}
                                  className={`h-11 w-11 flex items-center justify-center rounded-xl border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] ${
                                    filled
                                      ? 'bg-[#0B1F3A] border-[#0B1F3A] text-[#A3E635]'
                                      : 'bg-slate-50 border-slate-200 text-slate-300 hover:border-[#84CC16] hover:text-[#65A30D]'
                                  }`}
                                >
                                  <Star
                                    className="h-5 w-5"
                                    fill={filled ? 'currentColor' : 'none'}
                                    strokeWidth={1.8}
                                  />
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Comment Box */}
                <div className="pt-2 border-t border-slate-100">
                  <label
                    htmlFor="kiosk-comment"
                    className="block text-sm font-medium text-slate-600 mb-2"
                  >
                    Anything else to share? (optional)
                  </label>
                  <input
                    id="kiosk-comment"
                    type="text"
                    value={comment}
                    maxLength={FEEDBACK_CONSTRAINTS.commentMaxLength}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="e.g. Fast crew, spotless interior, longer wait..."
                    className="w-full min-h-[48px] rounded-2xl border border-slate-200 bg-slate-50/80 px-4 text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#0B1F3A] focus:ring-2 focus:ring-[#A3E635]"
                  />
                </div>
              </div>

              {/* Right Column: Phone Number & Always-Visible Touch Keypad */}
              <div className="lg:col-span-5 p-6 md:p-8 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                      <Phone className="h-4 w-4 text-slate-500" />
                      <span>Phone Number</span>
                    </span>
                    <span className="text-xs font-medium text-slate-400">
                      Optional
                    </span>
                  </div>

                  {/* Phone Display Input */}
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phoneNumber}
                    maxLength={FEEDBACK_CONSTRAINTS.phoneMaxLength}
                    onChange={(e) =>
                      setPhoneNumber(
                        e.target.value.replace(/[^0-9+\-()\s]/g, '')
                      )
                    }
                    placeholder="077 123 4567"
                    aria-label="Customer phone number"
                    className="w-full min-h-[54px] rounded-2xl border border-slate-200 bg-slate-50 px-4 font-mono text-lg font-medium text-[#0B1F3A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#0B1F3A] focus:ring-2 focus:ring-[#A3E635]"
                  />

                  {/* 4x3 Touch Keypad */}
                  <div className="mt-3 grid grid-cols-3 gap-2.5">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '+94', '0'].map(
                      (key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleKeypadPress(key)}
                          className="min-h-[50px] rounded-xl border border-slate-200 bg-white font-display text-base font-bold text-[#0B1F3A] hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
                        >
                          {key}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={handleBackspace}
                      aria-label="Backspace phone digit"
                      className="min-h-[50px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-600 active:scale-95 transition-all cursor-pointer"
                    >
                      <Delete className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-400 pt-1">
                  Only used if follow-up on your service is needed. Never shared.
                </p>
              </div>
            </div>

            {/* Card Footer: Start Over & Submit Feedback */}
            <div className="px-6 py-4 md:px-8 md:py-5 border-t border-slate-200/80 bg-white flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={handleStartOver}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Start over</span>
              </button>

              <motion.button
                type="submit"
                disabled={isSubmitting}
                whileTap={{ scale: 0.98 }}
                className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-[#9EE617] hover:bg-[#84CC16] px-8 py-3 font-display text-base font-bold text-[#0B1F3A] shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <span>{isSubmitting ? 'Submitting...' : 'Submit Feedback'}</span>
                <ArrowRight className="h-5 w-5" />
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
};
