import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const INTRO_STORAGE_KEY = 'cineverse_intro_seen_warm_v1';

/**
 * Lightweight, fast (~1.5s) first-visit cinematic intro on Warm Ivory.
 * - Plays once per browser session (never replays on route navigation)
 * - Click anywhere or press Escape/Space/Enter to skip immediately
 * - Respects prefers-reduced-motion
 */
export function LandingIntro() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const alreadySeen = sessionStorage.getItem(INTRO_STORAGE_KEY) === '1';
      if (reducedMotion || alreadySeen) {
        return;
      }
      sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
      setVisible(true);
      const timer = window.setTimeout(() => setVisible(false), 1500);
      return () => window.clearTimeout(timer);
    } catch {
      // Storage blocked — skip intro cleanly
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        setVisible(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="presentation"
          aria-label="Cineverse opening title"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-[120] flex cursor-pointer flex-col items-center justify-center bg-[#F5F0E8] px-6 text-center"
        >
          <div className="relative flex flex-col items-center">
            <motion.svg
              width="58"
              height="58"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              aria-hidden="true"
              className="mb-6"
            >
              <rect x="2" y="5" width="24" height="18" rx="2.5" stroke="#25211E" strokeWidth="1.35" />
              <line x1="2" y1="9.25" x2="26" y2="9.25" stroke="rgba(189,128,104,0.65)" strokeWidth="1.1" />
              <line x1="2" y1="18.75" x2="26" y2="18.75" stroke="rgba(189,128,104,0.65)" strokeWidth="1.1" />
              <motion.path
                d="M12 11.4L17.4 14L12 16.6V11.4Z"
                fill="#873B45"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.22, duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              />
            </motion.svg>

            <motion.div
              initial={{ opacity: 0, y: 12, letterSpacing: '0.16em' }}
              animate={{ opacity: 1, y: 0, letterSpacing: '0.28em' }}
              transition={{ delay: 0.14, duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
              className="font-serif text-3xl font-semibold text-[#25211E] sm:text-5xl"
            >
              CINEVERSE
            </motion.div>

            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: 0.36, duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
              className="my-5 h-[2px] w-20 origin-center bg-[#873B45]"
            />

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.48, duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
              className="font-serif text-2xl italic tracking-wide text-[#766D65] sm:text-3xl"
            >
              Every Story Deserves a Screen.
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
