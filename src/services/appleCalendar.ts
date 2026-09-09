import * as Calendar from 'expo-calendar';

export interface DeviceCalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  is_all_day: boolean;
}

const TAG = '[AppleCalendar]';

// Window of on-device events pushed to the backend on each sync — wide enough
// to cover recent after-hours history and near-term meeting-density lookups.
const SYNC_DAYS_BACK = 30;
const SYNC_DAYS_FORWARD = 90;

export async function checkPermissions(): Promise<boolean> {
  const { status } = await Calendar.getCalendarPermissionsAsync();
  return status === 'granted';
}

export async function requestPermissions(): Promise<boolean> {
  const { status } = await Calendar.requestCalendarPermissionsAsync();
  console.log(`${TAG} requestCalendarPermissionsAsync() -> ${status}`);
  return status === 'granted';
}

export async function revokePermissions(): Promise<void> {
  // EventKit has no programmatic revoke — the user has to remove access via
  // iOS Settings > Privacy > Calendars. Nothing to call here; the caller is
  // responsible for forgetting the connection locally.
}

// Returns null when calendar access isn't granted, distinct from an empty
// array (no events found) — callers should not sync a null read, since that
// would wipe the backend's copy of previously-synced events.
export async function readEvents(): Promise<DeviceCalendarEvent[] | null> {
  const granted = await checkPermissions();
  if (!granted) return null;

  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const calendarIds = calendars.map(c => c.id);
  if (!calendarIds.length) return [];

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - SYNC_DAYS_BACK);
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + SYNC_DAYS_FORWARD);

  const events = await Calendar.getEventsAsync(calendarIds, startDate, endDate);
  console.log(`${TAG} readEvents found=${events.length}`);

  return events.map(e => ({
    id: e.id,
    title: e.title ?? '',
    start: new Date(e.startDate).toISOString(),
    end: new Date(e.endDate).toISOString(),
    is_all_day: !!e.allDay,
  }));
}
