"use client";

import { useEffect, useState } from "react";

const THEME_KEY = "svar-color-theme";

export function useColorTheme() {
  const [dark, setDark] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setDark(localStorage.getItem(THEME_KEY) === "dark");
      } catch (storageError) {
        console.error("Could not read the theme preference.", storageError);
        setError(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch (storageError) {
      console.error("Could not save the theme preference.", storageError);
      setError(true);
    }
  };

  return { dark, error, toggle };
}
