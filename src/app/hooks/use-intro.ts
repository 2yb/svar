"use client";

import { useEffect, useState } from "react";

const ENTERED_KEY = "svar-entered";

export function useIntro() {
  const [ready, setReady] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setShowIntro(localStorage.getItem(ENTERED_KEY) !== "yes");
      } catch (storageError) {
        console.error("Could not read the entry preference.", storageError);
        setError(true);
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const enter = () => {
    try {
      localStorage.setItem(ENTERED_KEY, "yes");
    } catch (storageError) {
      console.error("Could not save the entry preference.", storageError);
      setError(true);
    }
    setShowIntro(false);
  };

  return { ready, showIntro, error, enter };
}
