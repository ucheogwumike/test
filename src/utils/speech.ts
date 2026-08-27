import { Platform } from 'react-native';

// Try to load expo-speech dynamically so the app won't crash if it is not installed
let ExpoSpeech: any = null;
try {
  ExpoSpeech = require('expo-speech');
} catch (e) {
  // package not installed
}

export const speakText = (text: string, language = 'en', onDone?: () => void) => {
  if (Platform.OS === 'web') {
    if ('speechSynthesis' in window) {
      // Cancel any ongoing speech first
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language;
      if (onDone) {
        utterance.onend = onDone;
        utterance.onerror = onDone;
      }
      window.speechSynthesis.speak(utterance);
    } else {
      onDone?.();
    }
  } else if (ExpoSpeech) {
    try {
      ExpoSpeech.stop();
      ExpoSpeech.speak(text, { language, onDone, onStopped: onDone, onError: onDone });
    } catch (e) {
      console.warn('ExpoSpeech failed to speak:', e);
      onDone?.();
    }
  } else {
    console.log('[Speech TTS Alternate]:', text);
    onDone?.();
  }
};

export const stopSpeaking = () => {
  if (Platform.OS === 'web') {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } else if (ExpoSpeech) {
    try {
      ExpoSpeech.stop();
    } catch (e) {}
  }
};
