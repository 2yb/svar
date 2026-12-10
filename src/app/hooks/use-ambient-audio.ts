"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SOUND_KEY = "svar-ambient-sound";
const ENTERED_KEY = "svar-entered";

export function useAmbientAudio() {
  const [ready, setReady] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState(false);
  const mutedRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const frameRef = useRef(0);

  const persist = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch (storageError) {
      console.error("Could not save the sound preference.", storageError);
      setError(true);
    }
  };

  const fade = useCallback((audio: HTMLAudioElement, target: number, pause: boolean) => {
    cancelAnimationFrame(frameRef.current);
    const from = audio.volume;
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - started) / 250, 1);
      audio.volume = from + (target - from) * progress;
      if (progress < 1) frameRef.current = requestAnimationFrame(tick);
      else if (pause) audio.pause();
    };
    frameRef.current = requestAnimationFrame(tick);
  }, []);

  const start = useCallback(() => {
    if (mutedRef.current || document.hidden) return;
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio();
      audio.loop = true;
      audio.preload = "none";
      audio.src = audio.canPlayType('audio/ogg; codecs="vorbis"')
        ? "/audio/ambient.ogg"
        : "/audio/ambient.mp3";
      audio.volume = 0;
      audioRef.current = audio;
    }
    const currentAudio = audio;
    void currentAudio.play().then(() => {
      if (mutedRef.current || document.hidden) {
        currentAudio.pause();
        return;
      }
      setError(false);
      fade(currentAudio, 0.12, false);
    }).catch((playError: unknown) => {
      console.error("Could not play ambient audio.", playError);
      setError(true);
    });
  }, [fade]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedMuted = localStorage.getItem(SOUND_KEY) === "off";
        mutedRef.current = savedMuted;
        setMuted(savedMuted);
        setShowIntro(localStorage.getItem(ENTERED_KEY) !== "yes");
      } catch (storageError) {
        console.error("Could not read the sound preference.", storageError);
        setError(true);
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready || showIntro) return;
    const startOnInteraction = () => {
      if (!audioRef.current && !mutedRef.current) start();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(frameRef.current);
        audioRef.current?.pause();
      } else if (audioRef.current && !mutedRef.current) {
        start();
      }
    };
    window.addEventListener("pointerdown", startOnInteraction);
    window.addEventListener("keydown", startOnInteraction);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pointerdown", startOnInteraction);
      window.removeEventListener("keydown", startOnInteraction);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [ready, showIntro, start]);

  useEffect(() => () => {
    cancelAnimationFrame(frameRef.current);
    audioRef.current?.pause();
  }, []);

  const enter = () => {
    persist(ENTERED_KEY, "yes");
    setShowIntro(false);
    start();
  };

  const toggle = () => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    persist(SOUND_KEY, nextMuted ? "off" : "on");
    if (nextMuted) {
      if (audioRef.current) fade(audioRef.current, 0, true);
    } else {
      start();
    }
  };

  return { ready, showIntro, muted, error, enter, toggle };
}
