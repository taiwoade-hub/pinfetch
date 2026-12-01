import type { Transition, Variants } from "framer-motion";

/**
 * PinFetch — fast, crisp micro-transitions.
 *
 * Short durations so view switches and previews feel instantaneous.
 */

export const EASE: Transition["ease"] = [0.2, 0, 0, 1];

export const viewVariants: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.14, ease: EASE } },
  exit: { opacity: 0, transition: { duration: 0.08, ease: EASE } },
};

export const staggerContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.025 } },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.14, ease: EASE } },
};

export const mediaReveal: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.14, ease: EASE } },
};

export const shake: Variants = {
  hidden: { x: 0 },
  show: { x: [0, -6, 6, -3, 3, 0], transition: { duration: 0.28 } },
};

export const overlayVariants: Variants = {
  hidden: { opacity: 0, scale: 0.98 },
  show: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.12, ease: EASE },
  },
  exit: { opacity: 0, transition: { duration: 0.1, ease: EASE } },
};

export const springSoft: Transition = { duration: 0.12, ease: EASE };
