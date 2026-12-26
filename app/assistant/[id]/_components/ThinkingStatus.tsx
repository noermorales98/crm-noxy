"use client";

import { useEffect, useState } from "react";
import { waitingStatus } from "@/src/lib/assistant-answer";
import styles from "../assistant-chat.module.css";

export interface Waiting {
  /** El modelo ya aceptó la pregunta y está por escribir. */
  connected: boolean;
  /** Primera frase del agente («Déjame revisar la agenda…»); sin agente, la general. */
  opening?: string;
}

/** Los segundos se enseñan cuando la espera ya se nota. */
const SHOW_SECONDS_FROM = 5;

/**
 * La espera: una frase con lo que de verdad pasa, los segundos que lleva y tres renglones que se escriben donde irá el
 * texto. El lector de pantalla no la oye: ChatView le avisa una vez al empezar, si tarda y al terminar.
 */
export default function ThinkingStatus({ connected, opening }: Waiting) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  const { text, hint } = waitingStatus({ elapsedMs: seconds * 1000, connected, opening });
  return (
    <div className={styles.thinking} aria-hidden="true">
      <p className={styles.thinkingLine}>
        <span key={text} className={styles.thinkingText}>{text}</span>
        {seconds >= SHOW_SECONDS_FROM && <span className={styles.thinkingTime}>{seconds} s</span>}
      </p>
      {hint && <p className={styles.thinkingHint}>{hint}</p>}
      <div className={styles.thinkingLines}>
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
