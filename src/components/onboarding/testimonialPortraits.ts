import { Image, type ImageRef } from 'expo-image';

export const TESTIMONIAL_PHOTOS = {
  maya: require('../../../assets/images/testimonial-maya-warm-natural.jpg'),
  daniel: require('../../../assets/images/testimonial-daniel-natural.jpg'),
  student: require('../../../assets/images/testimonial-student-emily-natural.jpg'),
  priya: require('../../../assets/images/testimonial-priya-natural.jpg'),
} as const;

const prepared = new Map<string, ImageRef>();
let pending: Promise<void> | null = null;

export function testimonialsReady() {
  return Object.keys(TESTIMONIAL_PHOTOS).every((key) => prepared.has(key));
}

/** Retain decoded images, not just downloaded URLs, until the story is shown. */
export function preloadTestimonialPortraits(): Promise<void> {
  if (testimonialsReady()) return Promise.resolve();
  if (!pending) {
    pending = Promise.all(Object.entries(TESTIMONIAL_PHOTOS).map(async ([key, source]) => {
      if (!prepared.has(key)) prepared.set(key, await Image.loadAsync(source));
    })).then(() => undefined).catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}

export function preparedTestimonialPortrait(key: string) {
  return prepared.get(key);
}
