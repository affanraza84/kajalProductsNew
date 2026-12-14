"use client";

import React from "react";
import { motion } from "framer-motion";

interface GlobalSpinnerProps {
  size?: "sm" | "md" | "lg";
  label?: string;
  fullScreen?: boolean;
  className?: string;
}

export function GlobalSpinner({
  size = "md",
  label,
  fullScreen = false,
  className = "",
}: GlobalSpinnerProps) {
  if (size === "sm") {
    return (
      <span
        role="status"
        aria-label={label || "Loading"}
        className={`inline-flex items-center justify-center ${className}`}
      >
        <motion.span
          animate={{ rotate: 360 }}
          transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
          className="w-4 h-4 rounded-full border-2 border-current border-t-transparent"
        />
      </span>
    );
  }

  const ringSize = size === "lg" ? "w-20 h-20" : "w-14 h-14";
  const innerSize = size === "lg" ? "w-12 h-12" : "w-8 h-8";
  const coreSize = size === "lg" ? "w-3.5 h-3.5" : "w-2.5 h-2.5";

  const spinnerBody = (
    <div
      role="status"
      aria-label={label || "Loading"}
      className={`flex flex-col items-center justify-center gap-4 ${className}`}
    >
      <div className={`relative flex items-center justify-center ${ringSize}`}>
        {/* Ambient pulsing glow */}
        <motion.div
          animate={{ scale: [0.92, 1.18, 0.92], opacity: [0.35, 0.7, 0.35] }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-0 rounded-full bg-gradient-to-tr from-pink-300/60 via-rose-200/50 to-amber-200/50 blur-md"
        />

        {/* Outer rotating gradient arc */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.25, repeat: Infinity, ease: "linear" }}
          className="absolute inset-0 rounded-full border-[3px] border-pink-100 border-t-pink-600 border-r-rose-400"
        />

        {/* Inner counter-rotating ring */}
        <motion.div
          animate={{ rotate: -360 }}
          transition={{ duration: 1.75, repeat: Infinity, ease: "linear" }}
          className={`rounded-full border-[2.5px] border-rose-100 border-b-rose-500 border-l-amber-400 ${innerSize}`}
        />

        {/* Center breathing jewel */}
        <motion.div
          animate={{ scale: [0.8, 1.25, 0.8], opacity: [0.75, 1, 0.75] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
          className={`absolute rounded-full bg-gradient-to-tr from-pink-600 to-rose-400 shadow-sm shadow-pink-300 ${coreSize}`}
        />
      </div>

      {label && (
        <motion.p
          animate={{ opacity: [0.55, 1, 0.55] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          className="text-sm font-medium tracking-wide text-gray-600 font-serif"
        >
          {label}
        </motion.p>
      )}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-white/75 backdrop-blur-md">
        {spinnerBody}
      </div>
    );
  }

  return spinnerBody;
}
