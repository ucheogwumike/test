import { configureStore } from '@reduxjs/toolkit';

const mockSave = jest.fn();
jest.mock('../../api/intelligence', () => ({
  intelligenceApi: { saveVoiceSettings: (change: unknown) => mockSave(change) },
}));

import voice, { saveVoiceChoice } from './voiceSlice';

const answer = (voice_id: string) => ({
  data: { data: { enabled: true, voices: [], voice_id, spoken_replies: true } },
});
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

it('saves quick taps one at a time, so the last one wins', async () => {
  const store = configureStore({ reducer: { voice } });
  const finish: ((value: unknown) => void)[] = [];
  mockSave.mockImplementation(() => new Promise((resolve) => { finish.push(resolve); }));

  store.dispatch(saveVoiceChoice({ voice_id: 'voice_2' }));
  store.dispatch(saveVoiceChoice({ voice_id: 'voice_3' }));
  await settle();
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(store.getState().voice.choice.voice_id).toBe('voice_3'); // shown at once

  finish[0](answer('voice_2'));
  await settle();
  finish[1](answer('voice_3'));
  await settle();
  expect(store.getState().voice.choice.voice_id).toBe('voice_3');
  expect(store.getState().voice.saved.voice_id).toBe('voice_3');
});

it('still saves after an earlier save failed, and puts back a failed choice', async () => {
  const store = configureStore({ reducer: { voice } });
  mockSave.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(answer('voice_4'))
    .mockRejectedValueOnce(new Error('offline'));
  await store.dispatch(saveVoiceChoice({ voice_id: 'voice_2' }));
  await store.dispatch(saveVoiceChoice({ voice_id: 'voice_4' }));
  expect(store.getState().voice.choice.voice_id).toBe('voice_4');
  await store.dispatch(saveVoiceChoice({ voice_id: 'voice_1' }));
  expect(store.getState().voice.choice.voice_id).toBe('voice_4');
  expect(store.getState().voice.error).toBeTruthy();
});
