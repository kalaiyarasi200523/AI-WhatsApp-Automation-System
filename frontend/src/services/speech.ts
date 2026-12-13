import { LanguageCode } from '../types';

const LANG_TO_BCP47: Record<string, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  'en-hi': 'en-IN',
};

export function isSpeechRecognitionSupported(): boolean {
  return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported(): boolean {
  return 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakText(
  text: string,
  language: LanguageCode,
  rate = 1.0,
  onStart?: () => void,
  onEnd?: () => void
): void {
  if (!('speechSynthesis' in window) || !text.trim()) {
    onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const bcp47 = LANG_TO_BCP47[language] || 'en-IN';
  utterance.lang = bcp47;
  utterance.rate = rate;

  const voices = window.speechSynthesis.getVoices();
  const matchingVoice =
    voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(bcp47.slice(0, 2).toLowerCase()));
  if (matchingVoice) {
    utterance.voice = matchingVoice;
  }

  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);
}

export interface SttController {
  start: () => void;
  stop: () => void;
}

export function createSpeechRecognizer(options: {
  language: LanguageCode;
  onResult: (transcript: string, isFinal: boolean) => void;
  onError: (errorCode: string, humanMessage: string) => void;
  onStateChange?: (listening: boolean) => void;
}): SttController | null {
  const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SpeechRec) {
    return null;
  }

  const recognition = new SpeechRec();
  recognition.lang = LANG_TO_BCP47[options.language] || 'en-IN';
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onstart = () => options.onStateChange?.(true);
  recognition.onend = () => options.onStateChange?.(false);

  recognition.onresult = (event: any) => {
    let interim = '';
    let finalText = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      if (res.isFinal) {
        finalText += res[0].transcript;
      } else {
        interim += res[0].transcript;
      }
    }
    if (finalText.trim()) {
      options.onResult(finalText.trim(), true);
    } else if (interim.trim()) {
      options.onResult(interim.trim(), false);
    }
  };

  recognition.onerror = (event: any) => {
    const code = event?.error || 'unknown';
    const messages: Record<string, string> = {
      'not-allowed': 'Microphone permission was denied. Please allow microphone access in your browser or use the text input fallback.',
      'service-not-allowed': 'Speech recognition service is blocked by browser privacy settings.',
      'no-speech': 'No speech was detected from the microphone.',
      'audio-capture': 'No working microphone hardware was detected.',
      network: 'Browser speech recognition service encountered a network error.',
    };
    options.onError(code, messages[code] || `Speech recognition error: ${code}`);
    options.onStateChange?.(false);
  };

  return {
    start: () => {
      try {
        recognition.lang = LANG_TO_BCP47[options.language] || 'en-IN';
        recognition.start();
      } catch {
        // Ignore already-started errors
      }
    },
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors
      }
    },
  };
}
