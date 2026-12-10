"use client";

import { motion, useReducedMotion } from "framer-motion";

export default function TabTransition() {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      aria-hidden="true"
      className="tab-transition"
      initial={{ opacity: reducedMotion ? 0 : 0.12 }}
      animate={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    />
  );
}
