// Bridges the bare "motion" import inside pulsoicon-core to the UMD build loaded by vendor/motion/motion.js.
export const animate = (...args) => globalThis.Motion.animate(...args);
