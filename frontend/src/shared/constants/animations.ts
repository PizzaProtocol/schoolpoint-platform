import type { TargetAndTransition, Transition } from 'framer-motion';

export const PAGE_TRANSITION: { initial: TargetAndTransition; animate: TargetAndTransition; transition: Transition } = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, ease: 'easeOut' },
};
