import { Platform } from 'react-native';
import { calendarApi, outlookCalendarApi, appleCalendarApi } from '../api/account';
import type { Meeting, MeetingDensity } from '../types/api';

export type CalendarSource = 'api' | 'apple_calendar' | 'outlook_calendar';

export function calendarApiFor(source: CalendarSource) {
  if (source === 'apple_calendar') return appleCalendarApi;
  if (source === 'outlook_calendar') return outlookCalendarApi;
  return calendarApi;
}

// Apple Calendar (EventKit) is iOS-only — it reads events directly off the
// device, no account involved. Google and Outlook are available everywhere.
export function availableCalendarSources(platform: typeof Platform.OS): CalendarSource[] {
  return platform === 'ios'
    ? ['apple_calendar', 'api', 'outlook_calendar']
    : ['api', 'outlook_calendar'];
}

export function mergeMeetingArrays(lists: Meeting[][]): Meeting[] {
  return lists.flat().sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

export function mergeMeetingDensities(list: MeetingDensity[]): MeetingDensity {
  const hourly_meeting_counts: Record<string, number> = {};
  for (const d of list) {
    for (const [hour, count] of Object.entries(d.hourly_meeting_counts ?? {})) {
      hourly_meeting_counts[hour] = (hourly_meeting_counts[hour] ?? 0) + count;
    }
  }
  return {
    date: list[0]?.date ?? '',
    total_meeting_count: list.reduce((sum, d) => sum + d.total_meeting_count, 0),
    total_duration_minutes: list.reduce((sum, d) => sum + d.total_duration_minutes, 0),
    after_hours_meeting_count: list.reduce((sum, d) => sum + d.after_hours_meeting_count, 0),
    after_hours_duration_minutes: list.reduce((sum, d) => sum + d.after_hours_duration_minutes, 0),
    hourly_meeting_counts,
  };
}
