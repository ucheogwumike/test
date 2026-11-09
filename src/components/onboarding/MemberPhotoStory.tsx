import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image as PortraitImage, type ImageSource } from 'expo-image';
import { T } from './kit';
import { preparedTestimonialPortrait } from './testimonialPortraits';

export type Member = { key: string; name: string; age: number; role?: string; quote: string; photo: number | ImageSource };

const GRAIN = require('../../../assets/images/testimonial-grain.png');

/** Static navy tonal field with a tiled grain texture. No animation, no touch handling. */
export function TestimonialBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="testimonial-backdrop">
      <LinearGradient colors={['#22394a', '#1c3242', '#142633']} locations={[0, 0.5, 1]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <Image source={GRAIN} resizeMode="repeat" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.18 }]} accessible={false} />
    </View>
  );
}

const TILT = ['-7deg', '5deg'];
const CARD_TILT = ['1.2deg', '-1deg'];

/**
 * Photos overlap as one collage, with a separate upper layer of readable quote cards.
 * Larger accessibility text switches to a flowing layout rather than clipping the quotes.
 */
export function MemberPhotoStory({ members, width, testID = 'member-photo-story' }: { members: [Member, Member]; width: number; testID?: string }) {
  const W = Math.min(width, 460);
  const { fontScale, height } = useWindowDimensions();
  const [availableHeight, setAvailableHeight] = useState(0);
  const [quoteHeights, setQuoteHeights] = useState<[number, number]>([0, 0]);
  // The parent reserves the header and sticky dock before this area is measured.
  const H = Math.max(0, (availableHeight || height * 0.55) - 36);
  const flowing = fontScale > 1.1 || W < 330 || H < 320;
  const compact = H < 430 || W < 370;
  const pw = Math.round(Math.min(W * 0.6, H * 0.44));
  const ph = Math.round(pw * 1.4);
  const cw = Math.round(W * 0.62);
  const photoTops = [12, H - ph - 12];
  const quoteTops = [4, H - (quoteHeights[1] || 190) - 10];
  const Content = flowing ? ScrollView : View;
  return (
    <View testID={testID} style={{ width: W, alignSelf: 'center', flex: 1, minHeight: 0 }}
      onLayout={({ nativeEvent }) => setAvailableHeight((previous) => Math.abs(previous - nativeEvent.layout.height) > 1 ? nativeEvent.layout.height : previous)}>
      <Content testID="testimonial-content" style={{ flex: 1 }} {...(flowing ? { showsVerticalScrollIndicator: false } : {})}>
      <View testID="testimonial-collage" style={flowing ? undefined : { height: H }}>
      {members.map((m, i) => {
        const left = i % 2 === 0;
        const photo = (
            <View testID={`member-photo-${m.key}`} style={[st.print, { width: pw, height: ph, top: flowing ? 0 : Math.round(photoTops[i]), transform: [{ rotate: TILT[i] }], zIndex: 1 }, left ? { left: 0 } : { right: 0 }]}>
              <PortraitImage source={preparedTestimonialPortrait(m.key) ?? m.photo} contentFit="cover" transition={0}
                cachePolicy="memory-disk" priority="high" style={st.photo} accessibilityRole="image"
                accessibilityLabel={`Illustrative AI-generated portrait representing ${m.name}, ${m.age}`} accessibilityIgnoresInvertColors />
            </View>
        );
        const card = (
            <View onLayout={({ nativeEvent }) => {
              const measured = nativeEvent.layout.height;
              setQuoteHeights((previous) => {
                if (Math.abs(previous[i] - measured) <= 1) return previous;
                const next: [number, number] = [...previous];
                next[i] = measured;
                return next;
              });
            }} style={[st.card, { width: flowing ? Math.round(W * 0.68) : cw, transform: [{ rotate: CARD_TILT[i] }], zIndex: 2 },
              flowing
                ? { marginTop: Math.round(ph * 0.72), alignSelf: left ? 'flex-end' : 'flex-start', marginHorizontal: 10 }
                : { position: 'absolute', top: Math.round(quoteTops[i]), ...(left ? { right: 8 } : { left: 8 }) }]}>
              <Text maxFontSizeMultiplier={1.3} style={st.who}>
                <Text style={st.mark}>{'“  '}</Text>{m.name}, {m.age}
              </Text>
              {m.role ? <Text maxFontSizeMultiplier={1.3} style={st.role}>{m.role}</Text> : null}
              <Text testID={`member-quote-${m.key}`} maxFontSizeMultiplier={1.3} style={[st.quote, compact && { fontSize: 15.5, lineHeight: 19 }]}>{m.quote}</Text>
            </View>
        );
        return flowing
          ? <View key={m.key} style={{ marginTop: i === 0 ? 0 : 18, minHeight: ph }}>{photo}{card}</View>
          : <React.Fragment key={m.key}>{photo}{card}</React.Fragment>;
      })}
      </View>
      </Content>
    </View>
  );
}

const st = StyleSheet.create({
  print: { position: 'absolute', top: 0, borderRadius: 6, overflow: 'hidden', backgroundColor: '#2a4556', borderWidth: 3, borderColor: '#f5efe4',
    shadowColor: '#08131b', shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  photo: { width: '100%', height: '100%' },
  card: { backgroundColor: '#f6f1e7', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14,
    shadowColor: '#08131b', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
  who: { color: '#8a5a1c', fontFamily: T.sansSemi, fontSize: 12.5, lineHeight: 16 },
  mark: { color: T.gold, fontFamily: T.serifBold, fontSize: 15 },
  role: { color: 'rgba(28,50,66,0.62)', fontFamily: T.sans, fontSize: 11.5, lineHeight: 15, marginTop: 1 },
  quote: { color: T.navy, fontFamily: T.serifBold, fontSize: 17, lineHeight: 21, marginTop: 6 },
});
