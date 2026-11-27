import type { Transition, Variants } from "framer-motion";

/**
 * PinFetch — animation vocabulary.
 *
 * Restrained by design: short distances, short durations, one easing family.
 * `MotionConfig reducedMotion` (user or always) neutralises everything when
 * the user or system asks for less motion.
 */

export const EASE: Transition["ease"] = [0.25, 0.1, 0.25, 1];

/** Page / view entrance: fade + slight upward movement. */
export const viewVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.2, ease: EASE } },
};

/** Staggered container for hero / list entrances. */
export const staggerContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE } },
};

/** Media preview: fade + scale without layout jump. */
export const mediaReveal: Variants = {
  hidden: { opacity: 0, scale: 0.98 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.3, ease: EASE } },
};

/** Error feedback: gentle horizontal shake. */
export const shake: Variants = {
  hidden: { x: 0 },
  show: { x: [0, -9, 9, -6, 6, -2, 0], transition: { duration: 0.42 } },
};

/** Drop overlay: spring entrance. */
export const overlayVariants: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: {
    opacity: 1,
    scale: 1,
    transition: { type: "spring", stiffness: 420, damping: 34 },
  },
  exit: { opacity: 0, scale: 0.97, transition: { duration: 0.18, ease: EASE } },
};

export const springSoft: Transition = { type: "spring", stiffness: 380, damping: 30 };
