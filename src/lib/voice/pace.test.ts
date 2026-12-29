import { createPaceMeter } from './pace';

function speak(words: number, seconds: number, silence = 0) {
  const meter = createPaceMeter();
  for (let i = 1; i <= words; i++) {
    meter.heard(Array(i).fill('word').join(' '), 5000 + ((i - 1) * seconds * 1000) / (words - 1));
  }
  if (silence) meter.heard(Array(words).fill('word').join(' '), 5000 + (seconds + silence) * 1000);
  return meter.pace();
}

describe('createPaceMeter', () => {
  it('tells slow, normal and fast apart', () => {
    expect(speak(21, 15)).toBe('slow'); // 80 a minute
    expect(speak(21, 8)).toBe('normal'); // 150
    expect(speak(21, 5)).toBe('fast'); // 240
  });
  it('ignores the silence that ends a message', () => {
    expect(speak(21, 5, 30)).toBe('fast');
  });
  it('does not judge by a few words', () => {
    expect(speak(4, 10)).toBe('normal');
    expect(createPaceMeter().pace()).toBe('normal');
  });
});
