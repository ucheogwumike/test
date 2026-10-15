import { Platform } from 'react-native';
import { calendarApi, outlookCalendarApi, appleCalendarApi } from '../api/account';
import type { CalendarAccountSummary } from '../api/account';

export type CalendarSource = 'api' | 'apple_calendar' | 'outlook_calendar';

// Google and Outlook support multiple connected accounts; Apple Calendar
// (on-device EventKit, no OAuth) stays single — see
// docs/calendar-multi-account-api.md.
export type MultiAccountCalendarSource = 'api' | 'outlook_calendar';

export type CalendarAccount = CalendarAccountSummary;

export function calendarApiFor(source: CalendarSource) {
  if (source === 'apple_calendar') return appleCalendarApi;
  if (source === 'outlook_calendar') return outlookCalendarApi;
  return calendarApi;
}

export function calendarAccountsApiFor(source: MultiAccountCalendarSource) {
  return source === 'outlook_calendar' ? outlookCalendarApi : calendarApi;
}

// Apple Calendar (EventKit) is iOS-only — it reads events directly off the
// device, no account involved. Google and Outlook are available everywhere.
export function availableCalendarSources(platform: typeof Platform.OS): CalendarSource[] {
  return platform === 'ios'
    ? ['apple_calendar', 'api', 'outlook_calendar']
    : ['api', 'outlook_calendar'];
}
