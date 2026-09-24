import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Moon, Footprints, DeviceMobile, Eye, SunHorizon } from 'phosphor-react-native';
import colors from '../../../../constants/colors';
import { CanelaText, Archivo } from '../../../../constants/fonts';
import { hexAlpha } from '../../../../constants/accentColors';
import { PreviewBadge } from './PreviewBadge';
import type { DailySignal, SignalVisualData } from './types';

// Per-signal expanded visuals, ported from the reference app's Patterns screen.
// Each one renders whatever the signal builder put in `signal.visual` — real
// data where available, clearly-flagged sample data (`preview`) where the
// backend has no history yet.

const ChartProgressContext = React.createContext(1);
const useChartProgress = () => React.useContext(ChartProgressContext);

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const stepped = (progress: number, index: number, count: number) => clamp01(progress * count - index);
const fmtHm = (minutes: number) => `${Math.floor(minutes / 60)}h${String(Math.round(minutes % 60)).padStart(2, '0')}`;

function ChartReplay({ replayKey, reducedMotion, slow, children }: {
  replayKey: string; reducedMotion: boolean; slow: boolean; children: React.ReactNode;
}) {
  const progress = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const [value, setValue] = useState(reducedMotion ? 1 : 0);

  useEffect(() => {
    const id = progress.addListener(({ value: v }) => setValue(v));
    progress.stopAnimation();
    if (reducedMotion) {
      progress.setValue(1); setValue(1);
      return () => progress.removeListener(id);
    }
    progress.setValue(0); setValue(0);
    const anim = Animated.timing(progress, { toValue: 1, duration: slow ? 1400 : 1050, useNativeDriver: false });
    anim.start();
    return () => { anim.stop(); progress.removeListener(id); };
  }, [replayKey, reducedMotion]);

  return (
    <ChartProgressContext.Provider value={value}>
      <View accessible={false}>{children}</View>
    </ChartProgressContext.Provider>
  );
}

function VisualCard({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.insightVisual, { backgroundColor: hexAlpha(colors.seaDeep, 0.48), borderColor: hexAlpha(colors.notificationInfo, 0.24) }]}
    >
      {children}
    </View>
  );
}

function VisualHeading({ eyebrow, title, preview, right }: {
  eyebrow: string; title: string; preview?: boolean; right?: React.ReactNode;
}) {
  return (
    <View style={styles.visualTopRow}>
      <View style={{ flex: 1 }}>
        <View style={styles.eyebrowRow}>
          <Text style={styles.visualEyebrow}>{eyebrow}</Text>
          {preview ? <PreviewBadge /> : null}
        </View>
        <Text style={styles.visualTitle}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

// ─── Trend (HRV / resting HR) ────────────────────────────────────────────────

function TrendVisual({ signal, data }: { signal: DailySignal; data: Extract<SignalVisualData, { kind: 'trend' }> }) {
  const progress = useChartProgress();
  const chartWidth = 286;
  const chartHeight = 92;
  const all = [...data.values, data.usual];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const padding = Math.max((max - min) * 0.3, 1);
  const lower = min - padding;
  const upper = max + padding;
  const points = data.values.map((value, index) => ({
    x: 10 + index * ((chartWidth - 20) / Math.max(data.values.length - 1, 1)),
    y: chartHeight - 10 - ((value - lower) / (upper - lower)) * (chartHeight - 20),
  }));
  const visibleCount = Math.max(1, Math.ceil(progress * points.length));
  const visible = points.slice(0, visibleCount);
  if (visible.length < points.length) {
    const seg = progress * points.length - Math.floor(progress * points.length);
    const from = points[visible.length - 1];
    const to = points[visible.length];
    if (to && seg > 0) visible.push({ x: from.x + (to.x - from.x) * seg, y: from.y + (to.y - from.y) * seg });
  }
  const toPath = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const linePath = toPath(points);
  const visiblePath = toPath(visible);
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${chartHeight - 5} L 10 ${chartHeight - 5} Z`;
  const visibleArea = `${visiblePath} L ${visible[visible.length - 1].x} ${chartHeight - 5} L 10 ${chartHeight - 5} Z`;
  const usualY = chartHeight - 10 - ((data.usual - lower) / (upper - lower)) * (chartHeight - 20);
  const accent = signal.comparisonTone === 'support' ? colors.success : colors.sand;

  return (
    <VisualCard label={`${signal.label} seven day trend. Today is ${signal.value}.`}>
      <VisualHeading
        eyebrow="LAST 7 DAYS" title={data.title} preview={data.preview}
        right={
          <View style={[styles.visualValuePill, { backgroundColor: hexAlpha(accent, 0.14) }]}>
            <Text style={[styles.visualValueText, { color: accent }]}>{signal.value}</Text>
          </View>
        }
      />
      <View style={styles.trendChart}>
        <Svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
          <Defs>
            <LinearGradient id={`area-${signal.id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.notificationInfo} stopOpacity="0.42" />
              <Stop offset="1" stopColor={colors.notificationInfo} stopOpacity="0.02" />
            </LinearGradient>
            <LinearGradient id={`line-${signal.id}`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={colors.notificationInfo} />
              <Stop offset="1" stopColor={accent} />
            </LinearGradient>
          </Defs>
          <Path d={progress >= 1 ? areaPath : visibleArea} fill={`url(#area-${signal.id})`} />
          <Path d={`M 8 ${usualY} L ${chartWidth - 8} ${usualY}`} stroke={hexAlpha(colors.paper, 0.28)} strokeWidth="1" strokeDasharray="5 5" />
          <Path d={visiblePath} fill="none" stroke={hexAlpha(colors.seaDeep, 0.78)} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <Path d={visiblePath} fill="none" stroke={`url(#line-${signal.id})`} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          {points.slice(0, Math.floor(progress * points.length)).map((p, i) => (
            <Circle
              key={i} cx={p.x} cy={p.y} r={i === points.length - 1 ? 5 : 2.5}
              fill={i === points.length - 1 ? accent : colors.notificationInfo}
              stroke={i === points.length - 1 ? colors.paper : colors.seaDeep}
              strokeWidth={i === points.length - 1 ? 2 : 1}
            />
          ))}
        </Svg>
      </View>
      <View style={styles.visualFooter}>
        <Text style={styles.footerMuted}>{data.values.length - 1} days ago</Text>
        <View style={styles.visualLegend}>
          <View style={[styles.visualLegendDash, { backgroundColor: hexAlpha(colors.paper, 0.4) }]} />
          <Text style={styles.footerMuted}>Your usual</Text>
        </View>
        <Text style={[styles.footerMuted, { color: colors.paper }]}>Today</Text>
      </View>
    </VisualCard>
  );
}

// ─── Column charts (sleep nights / steps days) ───────────────────────────────

function ColumnBars({ values, labels, max, accent, lastFill, band, usualY }: {
  values: number[]; labels: string[]; max: number; accent: string; lastFill: string;
  band?: { top: number; bottom: number }; usualY?: number | null;
}) {
  const progress = useChartProgress();
  const chartHeight = 76;
  const count = values.length;
  const slot = 270 / count;
  const barW = Math.min(25, slot * 0.62);
  return (
    <View style={styles.columnChart}>
      <Svg width="100%" height={chartHeight + 20} viewBox={`0 0 286 ${chartHeight + 20}`}>
        {band && <Rect x="8" y={band.top} width="270" height={Math.max(band.bottom - band.top, 2)} rx="4" fill={hexAlpha(colors.notificationInfo, 0.14)} />}
        {usualY != null && <Path d={`M 8 ${usualY} L 278 ${usualY}`} stroke={hexAlpha(colors.paper, 0.35)} strokeWidth="1" strokeDasharray="4 4" />}
        {values.map((value, index) => {
          const height = (clamp01(value / max)) * chartHeight * stepped(progress, index, count);
          const x = 8 + index * slot + (slot - barW) / 2;
          const isLast = index === count - 1;
          return (
            <React.Fragment key={index}>
              <Rect x={x + 2} y={chartHeight - height + 3} width={barW} height={height} rx="7" fill={hexAlpha(colors.seaDeep, 0.72)} />
              <Rect x={x} y={chartHeight - height} width={barW} height={height} rx="7" fill={isLast ? lastFill : accent} opacity={isLast ? 1 : 0.56} />
            </React.Fragment>
          );
        })}
      </Svg>
      <View style={styles.columnLabels}>
        {labels.map((label, index) => (
          <Text key={index} style={[styles.columnLabel, { color: index === labels.length - 1 ? lastFill : colors.mutedForeground }]}>{label}</Text>
        ))}
      </View>
    </View>
  );
}

function SleepBarsVisual({ data }: { data: Extract<SignalVisualData, { kind: 'sleep' }> }) {
  const chartHeight = 76;
  const max = Math.max(8, Math.max(...data.values) + 0.5);
  const top = chartHeight - (data.usualHigh / max) * chartHeight;
  const bottom = chartHeight - (data.usualLow / max) * chartHeight;
  return (
    <VisualCard label={`Sleep duration over the last seven nights. ${data.lastLabel}.`}>
      <VisualHeading eyebrow="LAST 7 NIGHTS" title="Sleep duration, night by night" preview={data.preview} right={<Moon size={19} color={colors.notificationInfo} weight="duotone" />} />
      <ColumnBars values={data.values} labels={data.labels} max={max} accent={colors.notificationInfo} lastFill={colors.success} band={{ top, bottom }} />
      <View style={styles.visualLegend}>
        <View style={[styles.legendSwatch, { backgroundColor: hexAlpha(colors.notificationInfo, 0.2) }]} />
        <Text style={styles.footerMuted}>{data.usualLabel}</Text>
        <Text style={[styles.footerMuted, { color: colors.success }]}>{data.lastLabel}</Text>
      </View>
      {data.preview && <Text style={styles.visualNote}>Only last night is measured. Earlier nights are sample data until nightly history is available.</Text>}
    </VisualCard>
  );
}

function StepsBarsVisual({ data }: { data: Extract<SignalVisualData, { kind: 'steps' }> }) {
  const chartHeight = 76;
  const max = Math.max(...data.values, data.usual ?? 0, 1000) * 1.12;
  const usualY = data.usual != null ? chartHeight - (data.usual / max) * chartHeight : null;
  return (
    <VisualCard label={`Steps over seven comparable days. ${data.timing} is ${data.valueLabel} steps.`}>
      <VisualHeading eyebrow={data.eyebrow} title={data.title} preview={data.preview} right={<Footprints size={20} color={colors.notificationInfo} weight="duotone" />} />
      <ColumnBars values={data.values} labels={data.labels} max={max} accent={colors.notificationInfo} lastFill={colors.sand} usualY={usualY} />
      <View style={styles.visualFooter}>
        {data.usual != null ? (
          <View style={styles.visualLegend}>
            <View style={[styles.visualLegendDash, { backgroundColor: hexAlpha(colors.paper, 0.4) }]} />
            <Text style={styles.footerMuted}>{data.usualCaption} · {data.usual.toLocaleString()}</Text>
          </View>
        ) : <View />}
        <Text style={[styles.footerMuted, { color: colors.sand }]}>{data.timing} · {data.valueLabel}</Text>
      </View>
    </VisualCard>
  );
}

// ─── Calendar timeline ───────────────────────────────────────────────────────

function CalendarVisual({ signal, data }: { signal: DailySignal; data: Extract<SignalVisualData, { kind: 'calendar' }> }) {
  const progress = useChartProgress();
  return (
    <VisualCard label={`Today’s calendar timeline. ${data.title}.`}>
      <VisualHeading eyebrow="TODAY’S CALENDAR" title={data.title} />
      <View style={styles.calendarChart}>
        <Svg width="100%" height={68} viewBox="0 0 286 68">
          <Defs>
            <LinearGradient id={`calendar-${signal.id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.notificationInfo} />
              <Stop offset="1" stopColor={colors.seaDeep} />
            </LinearGradient>
          </Defs>
          <Rect x="8" y="29" width="270" height="4" rx="2" fill={hexAlpha(colors.paper, 0.18)} />
          {data.afterHours && data.workdayEndLabel && (
            <Rect x="221" y="8" width="2" height="48" rx="1" fill={colors.sand} opacity="0.75" />
          )}
          {data.blocks.map((block, index) => {
            const p = stepped(progress, index, Math.max(data.blocks.length, 1));
            return (
              <React.Fragment key={index}>
                <Rect x={block.x + 2} y="21" width={block.width * p} height="26" rx="8" fill={hexAlpha(colors.seaDeep, 0.75)} />
                <Rect x={block.x} y="17" width={block.width * p} height="26" rx="8" fill={block.after ? colors.sand : `url(#calendar-${signal.id})`} />
              </React.Fragment>
            );
          })}
        </Svg>
      </View>
      <View style={styles.visualFooter}>
        <Text style={styles.footerMuted}>9 AM</Text>
        {data.afterHours && data.workdayEndLabel && <Text style={[styles.footerMuted, { color: colors.sand }]}>Workday ends · {data.workdayEndLabel}</Text>}
        <Text style={[styles.footerMuted, { color: colors.paper }]}>8 PM</Text>
      </View>
    </VisualCard>
  );
}

// ─── Screen time / late night / scrolling ────────────────────────────────────

function ScreenTimeVisual({ data }: { data: Extract<SignalVisualData, { kind: 'screen' }> }) {
  const progress = useChartProgress();
  const max = Math.max(data.usualMinutes, data.todayMinutes, 1);
  return (
    <VisualCard label={`Screen time today is ${fmtHm(data.todayMinutes)}.`}>
      <VisualHeading eyebrow="TODAY SO FAR" title="Time spent looking down" preview={data.preview} right={<DeviceMobile size={20} color={colors.sand} weight="duotone" />} />
      <View style={styles.comparisonBars}>
        <View style={styles.directBarRow}>
          <Text style={styles.directBarLabel}>Your usual</Text>
          <View style={[styles.directBarTrack, { backgroundColor: hexAlpha(colors.paper, 0.1) }]}>
            <View style={[styles.directBarFill, { width: `${(data.usualMinutes / max) * 100 * stepped(progress, 0, 2)}%`, backgroundColor: colors.notificationInfo }]} />
          </View>
          <Text style={[styles.directBarValue, { color: colors.paper }]}>{fmtHm(data.usualMinutes)}</Text>
        </View>
        <View style={styles.directBarRow}>
          <Text style={styles.directBarLabel}>Today</Text>
          <View style={[styles.directBarTrack, { backgroundColor: hexAlpha(colors.paper, 0.1) }]}>
            <View style={[styles.directBarShadow, { width: `${(data.todayMinutes / max) * 100 * stepped(progress, 1, 2)}%`, backgroundColor: hexAlpha(colors.seaDeep, 0.8) }]} />
            <View style={[styles.directBarFill, { width: `${(data.todayMinutes / max) * 100 * stepped(progress, 1, 2)}%`, backgroundColor: colors.sand }]} />
          </View>
          <Text style={[styles.directBarValue, { color: colors.sand }]}>{fmtHm(data.todayMinutes)}</Text>
        </View>
      </View>
      <Text style={styles.visualNote}>
        {data.preview ? 'Today is measured. “Your usual” is a sample until a few days of history exist.' : 'Same point in the day, compared only with your own recent history.'}
      </Text>
    </VisualCard>
  );
}

function NightUsageVisual({ data }: { data: Extract<SignalVisualData, { kind: 'night' }> }) {
  const progress = useChartProgress();
  // The track spans 10 PM → 12 AM; wind-down sits at the midpoint, so 60 min fills the right half.
  const half = (mins: number) => Math.min((mins / 60) * 50, 50);
  return (
    <VisualCard label={`Late night phone use last night was ${data.lastMinutes} minutes.`}>
      <VisualHeading eyebrow="LAST NIGHT" title="The handoff into sleep" preview={data.preview} right={<Eye size={20} color={colors.sand} weight="duotone" />} />
      <View style={styles.nightTimeline}>
        <View style={styles.nightTimelineLabels}>
          <Text style={styles.footerMuted}>10 PM</Text>
          <Text style={styles.footerMuted}>Wind-down</Text>
          <Text style={[styles.footerMuted, { color: colors.paper }]}>12 AM</Text>
        </View>
        <View style={[styles.nightTrack, { backgroundColor: hexAlpha(colors.paper, 0.1) }]}>
          <View style={[styles.nightBar, { width: `${half(data.usualMinutes) * stepped(progress, 0, 2)}%`, height: 15, backgroundColor: hexAlpha(colors.notificationInfo, 0.42) }]} />
          <View style={[styles.nightBar, { width: `${half(data.lastMinutes) * stepped(progress, 1, 2)}%`, top: 4, height: 15, backgroundColor: hexAlpha(colors.seaDeep, 0.84) }]} />
          <View style={[styles.nightBar, { width: `${half(data.lastMinutes) * stepped(progress, 1, 2)}%`, height: 11, borderRadius: 6, backgroundColor: colors.sand }]} />
        </View>
        <View style={styles.nightLegendRow}>
          <View style={styles.visualLegend}>
            <View style={[styles.legendSwatch, { backgroundColor: hexAlpha(colors.notificationInfo, 0.58) }]} />
            <Text style={styles.footerMuted}>Usual · {data.usualMinutes} min{data.preview ? ' (sample)' : ''}</Text>
          </View>
          <Text style={[styles.footerMuted, { color: colors.sand }]}>Last night · {data.lastMinutes} min</Text>
        </View>
      </View>
    </VisualCard>
  );
}

function ScrollingVisual({ data }: { data: Extract<SignalVisualData, { kind: 'scrolling' }> }) {
  const progress = useChartProgress();
  const scale = Math.max(30, ...data.sessions.map(s => s.minutes));
  return (
    <VisualCard label={`${data.count} long scrolling sessions today.`}>
      <VisualHeading
        eyebrow="TODAY’S SESSIONS"
        title={data.count === 0 ? 'A calm stretch' : 'Long scrolls, side by side'}
        right={<Text style={[styles.sessionCount, { color: colors.sand }]}>{data.count}</Text>}
      />
      {data.sessions.length > 0 ? (
        <View style={styles.sessionRows}>
          {data.sessions.map((session, index) => {
            const width = `${(session.minutes / scale) * 100 * stepped(progress, index, data.sessions.length)}%` as `${number}%`;
            const tint = index % 2 === 0 ? colors.notificationInfo : colors.sand;
            return (
              <View key={index} style={styles.sessionRow}>
                <Text style={styles.sessionTime}>{session.label}</Text>
                <View style={[styles.sessionTrack, { backgroundColor: hexAlpha(colors.paper, 0.1) }]}>
                  <View style={[styles.sessionShadow, { width, backgroundColor: hexAlpha(colors.seaDeep, 0.7) }]} />
                  <View style={[styles.sessionFill, { width, backgroundColor: tint }]} />
                </View>
                <Text style={[styles.sessionValue, { color: tint }]}>{session.minutes}m</Text>
              </View>
            );
          })}
        </View>
      ) : null}
      <Text style={styles.visualNote}>{data.count === 0 ? 'Nothing to chart. That is a good sign.' : data.note}</Text>
    </VisualCard>
  );
}

// ─── Weather ─────────────────────────────────────────────────────────────────

function WeatherVisual({ data }: { data: Extract<SignalVisualData, { kind: 'weather' }> }) {
  const progress = useChartProgress();
  const segmentWidth = 70.5;
  const segments = [
    { x: 2, color: colors.success, rounded: true },
    { x: 72.5, color: colors.sand },
    { x: 143, color: colors.notificationInfo },
    { x: 213.5, color: colors.notificationDanger, rounded: true },
  ];
  const starts = [0, 3, 6, 8];
  const ends = [3, 6, 8, 12];
  const idx = Math.max(0, ends.findIndex(e => data.uv < e));
  const segIndex = data.uv >= 12 ? 3 : idx;
  const frac = data.uv >= 12 ? 1 : clamp01((data.uv - starts[segIndex]) / (ends[segIndex] - starts[segIndex]));
  const markerX = 2 + (segIndex + frac) * segmentWidth - 1.5;
  const bandColor = data.uvBand === 'Low' ? colors.success : data.uvBand === 'Moderate' ? colors.sand : data.uvBand === 'High' ? colors.notificationInfo : colors.notificationDanger;

  return (
    <VisualCard label={`Current conditions: ${data.temp} and UV index ${data.uv}, ${data.uvBand}.`}>
      <View style={styles.weatherReadings}>
        <View style={[styles.temperatureTile, { backgroundColor: hexAlpha(colors.notificationInfo, 0.12) }]}>
          <SunHorizon size={24} color={colors.notificationInfo} weight="duotone" />
          <View>
            <Text style={styles.weatherTemperature}>{data.temp}</Text>
            <Text style={styles.weatherUnit}>{data.condition || 'Temperature now'}</Text>
          </View>
        </View>
        <View style={styles.aqiReading}>
          <View style={styles.aqiReadingHeader}>
            <View>
              <Text style={styles.visualEyebrow}>UV INDEX</Text>
              <Text style={styles.weatherTitle}>UV {data.uv} · {data.uvBand}</Text>
            </View>
            <View style={[styles.aqiPill, { backgroundColor: hexAlpha(bandColor, 0.15) }]}>
              <View style={[styles.aqiDot, { backgroundColor: bandColor }]} />
              <Text style={[styles.aqiText, { color: bandColor }]}>{data.uvBand}</Text>
            </View>
          </View>
          <View style={styles.aqiScale}>
            <Svg width="100%" height={28} viewBox="0 0 286 28">
              {segments.map((segment, index) => (
                <Rect key={segment.x} x={segment.x} y="10" width={segmentWidth * stepped(progress, index, segments.length)} height="8" rx={segment.rounded ? 4 : 0} fill={segment.color} opacity="0.84" />
              ))}
              <Rect x={markerX} y="3" width="3" height={22 * progress} rx="1.5" fill={colors.paper} />
            </Svg>
          </View>
          <View style={styles.aqiNumericAxis}>
            {['0', '3', '6', '8', '11+'].map(tick => <Text key={tick} style={styles.footerMuted}>{tick}</Text>)}
          </View>
          <Text style={styles.aqiScaleNote}>UV scale: Low 0 to 2 · Moderate 3 to 5 · High 6 to 7</Text>
        </View>
      </View>
    </VisualCard>
  );
}

// ─── Entry ───────────────────────────────────────────────────────────────────

export function SignalVisual({ signal, reducedMotion }: { signal: DailySignal; reducedMotion: boolean }) {
  const v = signal.visual;
  const slow = v.kind === 'trend' || v.kind === 'sleep' || v.kind === 'steps';
  return (
    <ChartReplay key={signal.id} replayKey={signal.id} reducedMotion={reducedMotion} slow={slow}>
      {v.kind === 'trend' ? <TrendVisual signal={signal} data={v} />
        : v.kind === 'sleep' ? <SleepBarsVisual data={v} />
        : v.kind === 'steps' ? <StepsBarsVisual data={v} />
        : v.kind === 'calendar' ? <CalendarVisual signal={signal} data={v} />
        : v.kind === 'screen' ? <ScreenTimeVisual data={v} />
        : v.kind === 'night' ? <NightUsageVisual data={v} />
        : v.kind === 'scrolling' ? <ScrollingVisual data={v} />
        : <WeatherVisual data={v} />}
    </ChartReplay>
  );
}

const styles = StyleSheet.create({
  insightVisual: { marginTop: 18, padding: 14, borderWidth: 1, borderRadius: 19, overflow: 'hidden' },
  visualTopRow: { minHeight: 39, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  visualEyebrow: { fontFamily: Archivo.Bold, fontSize: 8, lineHeight: 12, letterSpacing: 1, color: colors.notificationInfo },
  visualTitle: { marginTop: 3, fontFamily: CanelaText.Medium, fontSize: 13, lineHeight: 18, color: colors.paper },
  visualValuePill: { minHeight: 28, paddingHorizontal: 10, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  visualValueText: { fontFamily: Archivo.Bold, fontSize: 11, lineHeight: 15 },
  trendChart: { height: 92, marginTop: 7 },
  columnChart: { height: 96, marginTop: 8 },
  columnLabels: { position: 'absolute', left: 8, right: 8, bottom: 0, flexDirection: 'row', justifyContent: 'space-around' },
  columnLabel: { fontFamily: Archivo.SemiBold, fontSize: 8, lineHeight: 12 },
  legendSwatch: { width: 13, height: 7, borderRadius: 3 },
  visualFooter: { marginTop: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  footerMuted: { fontFamily: Archivo.Regular, fontSize: 8, lineHeight: 11, color: colors.mutedForeground },
  visualLegend: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  visualLegendDash: { width: 13, height: 1 },
  visualNote: { marginTop: 13, fontFamily: Archivo.Regular, fontSize: 9, lineHeight: 14, color: colors.mutedForeground },
  calendarChart: { height: 68, marginTop: 7 },
  comparisonBars: { marginTop: 18, gap: 14 },
  directBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  directBarLabel: { width: 55, fontFamily: Archivo.Medium, fontSize: 9, lineHeight: 13, color: colors.mutedForeground },
  directBarTrack: { flex: 1, height: 13, borderRadius: 7 },
  directBarShadow: { position: 'absolute', left: 2, top: 3, height: 13, borderRadius: 7 },
  directBarFill: { height: 10, borderRadius: 6 },
  directBarValue: { width: 40, fontFamily: Archivo.SemiBold, fontSize: 10, lineHeight: 14, textAlign: 'right' },
  nightTimeline: { marginTop: 19 },
  nightTimelineLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  nightTrack: { height: 15, marginTop: 11, borderRadius: 8 },
  nightBar: { position: 'absolute', left: '50%', borderRadius: 8 },
  nightLegendRow: { marginTop: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sessionCount: { fontFamily: Archivo.Bold, fontSize: 30, lineHeight: 34 },
  sessionRows: { marginTop: 15, gap: 12 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sessionTime: { width: 55, fontFamily: Archivo.Medium, fontSize: 9, lineHeight: 13, color: colors.mutedForeground },
  sessionValue: { width: 26, fontFamily: Archivo.SemiBold, fontSize: 9, lineHeight: 13, textAlign: 'right' },
  sessionTrack: { flex: 1, height: 13, borderRadius: 7 },
  sessionShadow: { position: 'absolute', left: 2, top: 3, height: 13, borderRadius: 7 },
  sessionFill: { height: 10, borderRadius: 6 },
  weatherReadings: { gap: 12 },
  temperatureTile: { minHeight: 64, paddingHorizontal: 14, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 11 },
  weatherTemperature: { fontFamily: Archivo.Bold, fontSize: 20, lineHeight: 24, color: colors.paper },
  weatherUnit: { fontFamily: Archivo.Regular, fontSize: 8, lineHeight: 11, textTransform: 'uppercase', color: colors.mutedForeground },
  aqiReading: { minHeight: 99 },
  aqiReadingHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  weatherTitle: { marginTop: 4, fontFamily: CanelaText.Medium, fontSize: 14, lineHeight: 19, color: colors.paper },
  aqiPill: { alignSelf: 'flex-start', minHeight: 27, marginTop: 10, paddingHorizontal: 9, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  aqiDot: { width: 6, height: 6, borderRadius: 3 },
  aqiText: { fontFamily: Archivo.SemiBold, fontSize: 9, lineHeight: 13 },
  aqiScale: { height: 28, marginTop: 8 },
  aqiNumericAxis: { marginTop: -1, flexDirection: 'row', justifyContent: 'space-between' },
  aqiScaleNote: { marginTop: 5, fontFamily: Archivo.Regular, fontSize: 8, lineHeight: 12, color: colors.mutedForeground },
});
