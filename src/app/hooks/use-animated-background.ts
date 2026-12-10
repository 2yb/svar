"use client";

import { useEffect, useState } from "react";

const BACKGROUND_KEY = "svar-animated-background";

type BatteryStatus = EventTarget & { charging: boolean; level: number };

function isBatteryStatus(value: unknown): value is BatteryStatus {
  return value instanceof EventTarget &&
    "charging" in value && typeof value.charging === "boolean" &&
    "level" in value && typeof value.level === "number";
}

export function useAnimatedBackground() {
  const [enabled, setEnabled] = useState(false);
  const [eligible, setEligible] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let battery: BatteryStatus | undefined;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = "connection" in navigator ? navigator.connection : undefined;
    const update = () => {
      const saveData = typeof connection === "object" && connection !== null &&
        "saveData" in connection && connection.saveData === true;
      const memory = "deviceMemory" in navigator ? navigator.deviceMemory : undefined;
      const lowMemory = typeof memory === "number" && memory <= 2;
      const lowCpu = navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 2;
      const lowBattery = battery !== undefined && !battery.charging && battery.level <= 0.2;
      setEligible(!motion.matches && !saveData && !lowMemory && !lowCpu && !lowBattery);
      setVisible(!document.hidden);
    };
    const timer = window.setTimeout(() => {
      try {
        setEnabled(localStorage.getItem(BACKGROUND_KEY) !== "off");
      } catch (storageError) {
        console.error("Could not read the animated background preference.", storageError);
        setError(true);
      }
      update();
    }, 0);

    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    if (connection instanceof EventTarget) connection.addEventListener("change", update);
    if ("getBattery" in navigator && typeof navigator.getBattery === "function") {
      void Promise.resolve(navigator.getBattery()).then((value: unknown) => {
        if (!active || !isBatteryStatus(value)) return;
        battery = value;
        battery.addEventListener("chargingchange", update);
        battery.addEventListener("levelchange", update);
        update();
      }).catch((batteryError: unknown) => {
        console.error("Could not check battery status for the animated background.", batteryError);
      });
    }

    return () => {
      active = false;
      window.clearTimeout(timer);
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      if (connection instanceof EventTarget) connection.removeEventListener("change", update);
      battery?.removeEventListener("chargingchange", update);
      battery?.removeEventListener("levelchange", update);
    };
  }, []);

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    try {
      localStorage.setItem(BACKGROUND_KEY, next ? "on" : "off");
    } catch (storageError) {
      console.error("Could not save the animated background preference.", storageError);
      setError(true);
    }
  };

  return { enabled, animated: enabled && eligible, visible, error, toggle };
}
