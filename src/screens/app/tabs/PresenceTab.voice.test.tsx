// Talking to Reviel, on the real screen and store with a stand-in microphone,
// sound player and server.
import React from 'react';
// @ts-ignore: comes with jest-expo, without types
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Animated, TextInput } from 'react-native';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

const mockMics: any[] = [];
const mockPermission = jest.fn();
jest.mock('expo-speech-recognition', () => ({
  ExpoWebSpeechRecognition: class {
    onstart: any; onresult: any; onerror: any; onend: any;
    stop = jest.fn();
    constructor() { mockMics.push(this); }
    start() { this.onstart?.(); }
  },
  ExpoSpeechRecognitionModule: { requestPermissionsAsync: () => mockPermission() },
}));

const mockClips: any[] = [];
jest.mock('../../../lib/voice/player', () => ({
  playSpeech: (path: string, onStart: () => void) =>
    new Promise((end) => { mockClips.push({ path, onStart, end }); }),
  stopSpeech: () => mockClips[mockClips.length - 1]?.end('stopped'),
}));

const mockApi = { sendMessage: jest.fn(), newSession: jest.fn(), getVoiceSettings: jest.fn() };
jest.mock('../../../api/intelligence', () => ({
  get intelligenceApi() { return mockApi; },
  speechPath: (id: string, pace: string) => `/speech/${id}?pace=${pace}`,
}));
jest.mock('../../../lib/chatSession', () => ({
  chatSessionStore: { get: async () => null, save: async () => {}, clear: async () => {} },
}));
jest.mock('../../../lib/analytics/posthog', () => ({ capture: jest.fn(), captureFirstOnce: jest.fn() }));
jest.mock('../../../lib/sentry', () => ({ Sentry: { captureMessage: jest.fn() } }));
jest.mock('../../../lib/music', () => ({ playFromPlayMusicPayload: jest.fn() }));
jest.mock('../../../features/campaigns/CampaignSurfaces', () => ({
  CampaignPresenceBar: () => null, CampaignEntryPrompt: () => null,
}));
jest.mock('../../../components/BroadcastingOrb', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../components/TactilePressable', () => ({ TactilePressable: () => null }));
jest.mock('../resources/NowPlaying', () => ({ __esModule: true, default: () => null }));
jest.mock('../resources/NowPlayingBar', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../hooks/useResponsive', () => ({ useResponsive: () => ({ isTablet: false }) }));
jest.mock('../../../hooks/useThemeGlassSurface', () => ({ useThemeGlassSurface: () => 'rgba(0,0,0,0.5)' }));
jest.mock('phosphor-react-native', () => new Proxy({}, {
  get: (_, name) => (name === '__esModule' ? true : Object.assign(() => null, { displayName: String(name) })),
}));

import intelligence from '../../../store/slices/intelligenceSlice';
import voice from '../../../store/slices/voiceSlice';
import PresenceTab from './PresenceTab';

jest.setTimeout(30_000); // the first render loads the whole screen

const nothing = () => {};
let tree: ReactTestRenderer;
let store: any;

const reply = (chat_id: string) => ({ data: { message: '<p>Hi</p>', state: 'SUPPORT', chat_id } });
const sent = () => mockApi.sendMessage.mock.calls.map((call) => call[0]);
const openMics = () => mockMics.filter((mic) => mic.onresult).length;

const wait = (ms = 0) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const screen = (covered = false) => (
  <Provider store={store}>
    <PresenceTab
      covered={covered}
      onGoToBreathing={nothing} onGoToGrounding={nothing} onGoToCoping={nothing}
      onGoToReachOut={nothing} onGoToPerspective={nothing} onGoToVoiceNotes={nothing}
      onGoToPlanYourDay={nothing} onGoToHelp={nothing}
    />
  </Provider>
);
async function open(settings = {}) {
  mockApi.getVoiceSettings.mockResolvedValue({
    data: { data: { enabled: true, voice_id: 'voice_1', spoken_replies: true, voices: [], ...settings } },
  });
  store = configureStore({
    reducer: { intelligence, voice, auth: (state = { user: { user_id: 'u' } }) => state } as any,
  });
  await act(async () => { tree = create(screen()); });
  await wait();
}
async function tapMic() {
  let node: any = tree.root.findAll((n: any) => n.type?.displayName === 'Microphone')[0];
  while (!node.props.onPress) node = node.parent;
  await act(async () => { node.props.onPress(); });
  await wait();
}
const hear = (transcript: string, isFinal = true) => act(async () => {
  mockMics[mockMics.length - 1].onresult({
    resultIndex: 0, results: [Object.assign([{ transcript }], { isFinal })],
  });
});
/** Says it, then stays quiet until it has been sent. */
async function say(text: string) {
  await hear(text);
  await wait(2300);
  await wait(400);
}
const endClip = (result: string) => act(async () => { mockClips[mockClips.length - 1].end(result); });
/** The next message is only answered when the returned function is called. */
function holdReply() {
  let finish: { resolve: (v: unknown) => void; reject: (e: Error) => void };
  mockApi.sendMessage.mockImplementationOnce(
    () => new Promise((resolve, reject) => { finish = { resolve, reject }; }));
  return {
    arrive: (id: string) => act(async () => { finish.resolve(reply(id)); }),
    fail: () => act(async () => { finish.reject(new Error('offline')); }),
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  const still: any = { start: nothing, stop: nothing, reset: nothing };
  for (const name of ['parallel', 'timing', 'loop', 'sequence', 'spring'] as const) {
    jest.spyOn(Animated, name).mockReturnValue(still);
  }
  for (const name of ['log', 'warn', 'error'] as const) jest.spyOn(console, name).mockImplementation(nothing);
  mockMics.length = 0;
  mockClips.length = 0;
  mockPermission.mockReset().mockResolvedValue({ status: 'granted' });
  mockApi.newSession.mockReset().mockResolvedValue({ data: { chat_session_id: 'chat' } });
  mockApi.sendMessage.mockReset().mockImplementation(async () => reply(`c${sent().length}`));
});
afterEach(async () => {
  await act(async () => { tree.unmount(); });
  jest.useRealTimers();
});

it('answers out loud, listens again, and stays in the same chat', async () => {
  await open();
  await tapMic();
  await say('hello there');
  expect(mockClips[0].path).toBe('/speech/c1?pace=normal');
  expect(openMics()).toBe(0); // never hears itself
  await endClip('finished');
  await wait(500);
  expect(openMics()).toBe(1);
  await say('second');
  expect(mockApi.newSession).toHaveBeenCalledTimes(1);
  expect(mockApi.sendMessage.mock.calls.map((call) => call[2])).toEqual(['chat', 'chat']);
  expect(mockClips).toHaveLength(2);
});

it('closes a reopened mic after ten quiet seconds, even if it restarted', async () => {
  await open();
  await tapMic();
  await say('hello');
  await endClip('finished');
  await wait(5500);
  const old = mockMics[mockMics.length - 1];
  await act(async () => { old.onerror({ error: 'no-speech' }); });
  old.onresult = null;
  await wait();
  expect(openMics()).toBe(1);
  await wait(5000);
  expect(openMics()).toBe(0);
});

it('leaves the mic closed when the voice fails', async () => {
  await open();
  await tapMic();
  await say('hello');
  await endClip('failed');
  await wait(1000);
  expect(mockMics).toHaveLength(1);
});

it('is silent when spoken replies are off, or the message was typed', async () => {
  await open({ spoken_replies: false });
  await tapMic();
  await say('hello');
  expect(sent()).toEqual(['hello']);
  expect(mockClips).toHaveLength(0);
  await act(async () => { tree.unmount(); });

  await open();
  await act(async () => { tree.root.findByType(TextInput).props.onChangeText('typed'); });
  await act(async () => { tree.root.findByType(TextInput).props.onSubmitEditing(); });
  await wait(500);
  expect(sent()).toEqual(['hello', 'typed']);
  expect(mockClips).toHaveLength(0);
});

it('stops when another screen covers it', async () => {
  await open();
  await tapMic();
  await act(async () => { tree.update(screen(true)); });
  await wait(1000);
  expect(openMics()).toBe(0);
});

it('does not listen without permission', async () => {
  mockPermission.mockResolvedValue({ status: 'denied' });
  await open();
  await tapMic();
  expect(mockMics).toHaveLength(0);
});

it('listens when the mic is tapped while Reviel is speaking', async () => {
  await open();
  await tapMic();
  await say('hello');
  await tapMic();
  await wait(1000);
  expect(openMics()).toBe(1);
});

it('sends words the phone never marked final', async () => {
  await open();
  await tapMic();
  await hear('I feel anxious today', false);
  await act(async () => { mockMics[0].onend(); });
  await wait(3000);
  expect(sent()).toEqual(['I feel anxious today']);
});

describe('talking while Reviel is still thinking', () => {
  it('sends the words once the reply is in, and answers them out loud', async () => {
    await open();
    await tapMic();
    const first = holdReply();
    await say('first');
    await tapMic();
    await say('and another thing');
    expect(sent()).toEqual(['first']);
    await first.arrive('c1');
    await wait(500);
    expect(sent()).toEqual(['first', 'and another thing']);
    expect(mockClips.map((clip) => clip.path)).toEqual(['/speech/c2?pace=normal']);
  });

  it('does not cut the person off if they are talking again', async () => {
    await open();
    await tapMic();
    const first = holdReply();
    await say('first');
    await tapMic();
    await say('one');
    await tapMic();
    await hear('two');
    await first.arrive('c1');
    await wait(500);
    expect(openMics()).toBe(1);
    expect(sent()).toEqual(['first']);
    await wait(2300);
    await wait(400);
    expect(sent()).toEqual(['first', 'one two']);
  });

  it('keeps the words in the text box when the turn before failed', async () => {
    await open();
    await tapMic();
    const first = holdReply();
    await say('first');
    await tapMic();
    await say('second');
    await first.fail();
    await wait(500);
    expect(sent()).toEqual(['first']);
    expect(store.getState().intelligence.pendingUserText).toBe('first'); // still there to retry
    expect(tree.root.findByType(TextInput).props.value).toBe('second');
  });
});
