// Speaking instead of typing, on the website: uses the browser's speech recognition (Chrome, Edge, Safari).

export type SpeechSession = { stop: () => void };

export type SpeechHandlers = {
  onText: (text: string, final: boolean) => void;
  onEnd: () => void;
  onError: (code: 'not-allowed' | 'no-speech' | 'other') => void;
};

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

/** The app language as the browser expects it. */
const LOCALES: Record<string, string> = { en: 'en-US', ar: 'ar-IL', he: 'he-IL' };

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechSupported = (): boolean => recognitionClass() !== null;

/** Starts listening. Text comes in while speaking (final = false) and once more at the end (final = true). */
export function startSpeech(language: string, handlers: SpeechHandlers): SpeechSession | null {
  const Recognition = recognitionClass();
  if (!Recognition) return null;
  const r = new Recognition();
  r.lang = LOCALES[language] ?? 'en-US';
  r.interimResults = true;
  r.continuous = false;
  r.onresult = (e) => {
    let text = '';
    let final = true;
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
      if (!e.results[i].isFinal) final = false;
    }
    handlers.onText(text.trim(), final);
  };
  r.onerror = (e) =>
    handlers.onError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'not-allowed' : e.error === 'no-speech' ? 'no-speech' : 'other');
  r.onend = handlers.onEnd;
  try {
    r.start();
  } catch {
    return null;
  }
  return { stop: () => r.stop() };
}
