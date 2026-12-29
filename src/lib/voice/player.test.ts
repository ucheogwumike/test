const mockFiles: { uri: string; delete: jest.Mock; exists: boolean }[] = [];
const mockPlayers: any[] = [];
const mockDownload = jest.fn();
const mockMode = jest.fn(async (_mode: unknown) => {});

jest.mock('expo-file-system', () => {
  class File {
    uri: string; exists = true; delete = jest.fn();
    constructor(_dir: string, name: string) { this.uri = `file://${name}`; mockFiles.push(this as any); }
    static downloadFileAsync(...args: unknown[]) { return mockDownload(...args); }
  }
  return { File, Paths: { cache: '' } };
});
jest.mock('expo-audio', () => ({
  setAudioModeAsync: (mode: unknown) => mockMode(mode),
  createAudioPlayer: () => {
    const player: any = { play: jest.fn(), pause: jest.fn(), remove: jest.fn() };
    player.addListener = (_: string, listener: unknown) => { player.emit = listener; };
    mockPlayers.push(player);
    return player;
  },
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { defaults: { headers: { common: { Authorization: 'Bearer t' } } } },
}));

import { playSpeech, stopSpeech } from './player';

const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

beforeEach(() => {
  jest.useFakeTimers();
  mockFiles.length = 0;
  mockPlayers.length = 0;
  mockDownload.mockReset().mockResolvedValue({});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { stopSpeech(); jest.useRealTimers(); });

it('fetches with the sign-in, plays, and deletes the clip at the end', async () => {
  const onStart = jest.fn();
  const result = playSpeech('/speech/1', onStart);
  await settle();
  expect(mockDownload.mock.calls[0][2].headers.Authorization).toBe('Bearer t');
  expect(onStart).not.toHaveBeenCalled();
  mockPlayers[0].emit({ playing: true });
  expect(onStart).toHaveBeenCalledTimes(1);
  mockPlayers[0].emit({ playing: false, didJustFinish: true });
  expect(await result).toBe('finished');
  expect(mockPlayers[0].remove).toHaveBeenCalled();
  expect(mockFiles[0].delete).toHaveBeenCalled();
});

it('never plays a clip that was stopped while it was being fetched', async () => {
  let arrive: (value: unknown) => void = () => {};
  mockDownload.mockReturnValue(new Promise((resolve) => { arrive = resolve; }));
  const result = playSpeech('/speech/1');
  stopSpeech();
  expect(await result).toBe('stopped');
  arrive({});
  await settle();
  expect(mockPlayers).toHaveLength(0);
  expect(mockFiles[0].delete).toHaveBeenCalledTimes(2);
});

it('lets a new clip replace the old one', async () => {
  const first = playSpeech('/speech/1');
  await settle();
  const second = playSpeech('/speech/2');
  expect(await first).toBe('stopped');
  await settle();
  mockPlayers[1].emit({ didJustFinish: true });
  expect(await second).toBe('finished');
});

it('fails quietly when the server refuses, or the sound never starts', async () => {
  mockDownload.mockRejectedValueOnce(new Error('429'));
  expect(await playSpeech('/speech/1')).toBe('failed');
  const stuck = playSpeech('/speech/2');
  await settle();
  jest.advanceTimersByTime(10_000);
  expect(await stuck).toBe('failed');
});
