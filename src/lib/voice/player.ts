import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import apiClient from '../../api/client';
import { API_BASE_URL, API_KEY } from '../../constants';

/**
 * Plays one clip of Reviel's voice at a time. A new clip, or stopSpeech(),
 * ends the one before it, including while it is still being fetched.
 */
export type SpeechResult = 'finished' | 'stopped' | 'failed';

const FETCH_MS = 35_000; // the server gives up on Google before this
const START_MS = 10_000;
const LONGEST_MS = 180_000;

let endCurrent: ((result: SpeechResult) => void) | null = null;
let clips = 0;

export function stopSpeech(): void {
  endCurrent?.('stopped');
}

export function playSpeech(path: string, onStart?: () => void): Promise<SpeechResult> {
  stopSpeech();

  return new Promise<SpeechResult>((resolve) => {
    let done = false;
    let started = false;
    let player: AudioPlayer | null = null;
    let timer: ReturnType<typeof setTimeout>;
    // What Reviel says is private, so each clip is deleted once played.
    const file = new File(Paths.cache, `reviel_voice_${Date.now()}_${++clips}.wav`);
    const removeFile = () => {
      try { if (file.exists) file.delete(); } catch {}
    };

    const end = (result: SpeechResult) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (endCurrent === end) endCurrent = null;
      try { player?.pause(); } catch {}
      try { player?.remove(); } catch {}
      removeFile();
      resolve(result);
    };
    const failAfter = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => end('failed'), ms);
    };
    endCurrent = end;
    failAfter(FETCH_MS);

    (async () => {
      try {
        const auth = apiClient.defaults.headers.common?.Authorization;
        await File.downloadFileAsync(`${API_BASE_URL}${path}`, file, {
          headers: { 'x-api-key': API_KEY, ...(auth ? { Authorization: String(auth) } : {}) },
          idempotent: true,
        });
        if (done) return removeFile();
        // Listening leaves the phone in recording mode, where playback can be
        // quiet or come out of the earpiece.
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
          interruptionMode: 'duckOthers',
        });
        if (done) return;
        failAfter(START_MS);
        player = createAudioPlayer({ uri: file.uri });
        player.addListener('playbackStatusUpdate', (status) => {
          if (done) return;
          if (status.playing && !started) {
            started = true;
            failAfter(LONGEST_MS);
            onStart?.();
          }
          if (status.didJustFinish) end('finished');
        });
        player.play();
      } catch (error) {
        // Off, over today's limit or no network: the reply is on screen anyway.
        if (!done) console.warn('[Voice] could not speak:', (error as Error)?.message);
        end('failed');
      }
    })();
  });
}
