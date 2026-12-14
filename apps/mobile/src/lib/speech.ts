// Speaking instead of typing.
// On phones the keyboard already has a 🎤 button, so the app adds none (see speech.web.ts for the website).

export type SpeechSession = { stop: () => void };

export type SpeechHandlers = {
  onText: (text: string, final: boolean) => void;
  onEnd: () => void;
  onError: (code: 'not-allowed' | 'no-speech' | 'other') => void;
};

export const speechSupported = (): boolean => false;

export function startSpeech(_language: string, _handlers: SpeechHandlers): SpeechSession | null {
  return null;
}
