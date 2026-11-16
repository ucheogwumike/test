import { Image, type ImageRef } from 'expo-image';

export const TESTIMONIAL_PHOTOS = {
  maya: require('../../../assets/images/testimonial-maya-user.jpg'),
  daniel: require('../../../assets/images/testimonial-daniel-user.jpg'),
  student: require('../../../assets/images/testimonial-emily-user.jpg'),
  priya: require('../../../assets/images/testimonial-priya-natural.jpg'),
} as const;

const prepared = new Map<string, ImageRef>();
const loading = new Map<string, Promise<void>>();

export function testimonialsReady() {
  return ['maya', 'daniel'].every((key) => prepared.has(key));
}

export function additionalTestimonialsReady() {
  return ['student', 'priya'].every((key) => prepared.has(key));
}

function preload(photos: Partial<typeof TESTIMONIAL_PHOTOS>): Promise<void> {
  return Promise.all(Object.entries(photos).map(([key, source]) => {
    if (prepared.has(key)) return Promise.resolve();
    let request = loading.get(key);
    if (!request) {
      request = Image.loadAsync(source).then((image) => { prepared.set(key, image); }).finally(() => { loading.delete(key); });
      loading.set(key, request);
    }
    return request;
  })).then(() => undefined);
}

/** Retain decoded images for the always-visible story before the onboarding gate. */
export function preloadTestimonialPortraits(): Promise<void> {
  return preload({ maya: TESTIMONIAL_PHOTOS.maya, daniel: TESTIMONIAL_PHOTOS.daniel });
}

/** Keep optional-story failures from blocking the primary testimonial. */
export function preloadAdditionalTestimonialPortraits(): Promise<void> {
  return preload({ student: TESTIMONIAL_PHOTOS.student, priya: TESTIMONIAL_PHOTOS.priya });
}

export function preparedTestimonialPortrait(key: string) {
  return prepared.get(key);
}
