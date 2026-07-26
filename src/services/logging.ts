import {
  error as writeErrorLog,
  info as writeInfoLog,
} from "@tauri-apps/plugin-log";
import { isTauriRuntime } from "./repository";

function formatValue(value: unknown): string {
  if (value instanceof Error) {
    return value.stack ?? `${value.name}: ${value.message}`;
  }
  if (typeof value === "string") {
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function initializeLogging(): void {
  if (!isTauriRuntime()) {
    return;
  }

  const originalError = console.error.bind(console);
  console.error = (...values: unknown[]) => {
    originalError(...values);
    void writeErrorLog(values.map(formatValue).join(" "));
  };

  window.addEventListener("error", (event) => {
    void writeErrorLog(
      `${event.message} (${event.filename}:${event.lineno}:${event.colno})`,
    );
  });
  window.addEventListener("unhandledrejection", (event) => {
    void writeErrorLog(
      `Unhandled promise rejection: ${formatValue(event.reason)}`,
    );
  });

  void writeInfoLog("memo-shiba started");
}
