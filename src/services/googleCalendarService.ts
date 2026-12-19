import { CATEGORY_META, type DayKey, type ScheduleTask } from '../types';

export const GOOGLE_CALENDAR_NAME = 'Mentoria · Amanda Medeiros';
export const REMINDER_OPTIONS = [5, 10, 15, 30] as const;
export type ReminderMinutes = (typeof REMINDER_OPTIONS)[number];

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

const DAY_TO_RRULE: Record<DayKey, string> = {
  seg: 'MO',
  ter: 'TU',
  qua: 'WE',
  qui: 'TH',
  sex: 'FR',
  sab: 'SA',
  dom: 'SU',
};

const DAY_TO_WEEK_OFFSET: Record<DayKey, number> = {
  seg: 0,
  ter: 1,
  qua: 2,
  qui: 3,
  sex: 4,
  sab: 5,
  dom: 6,
};

const PREFS_PREFIX = 'amanda_mentoria_gcal_prefs_v1_';

export interface GoogleCalendarPrefs {
  autoSync: boolean;
  reminderMinutes: ReminderMinutes;
  calendarId?: string;
}

export function loadCalendarPrefs(alunoId: string): GoogleCalendarPrefs {
  const fallback: GoogleCalendarPrefs = {
    autoSync: false,
    reminderMinutes: 15,
  };
  try {
    const raw = window.localStorage.getItem(`${PREFS_PREFIX}${alunoId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GoogleCalendarPrefs>;
    const validMinutes: ReminderMinutes = REMINDER_OPTIONS.includes(
      parsed.reminderMinutes as ReminderMinutes,
    )
      ? (parsed.reminderMinutes as ReminderMinutes)
      : 15;
    return {
      autoSync: Boolean(parsed.autoSync),
      reminderMinutes: validMinutes,
      calendarId:
        typeof parsed.calendarId === 'string' && parsed.calendarId.trim()
          ? parsed.calendarId.trim()
          : undefined,
    };
  } catch {
    return fallback;
  }
}

export function saveCalendarPrefs(alunoId: string, prefs: GoogleCalendarPrefs): void {
  try {
    window.localStorage.setItem(`${PREFS_PREFIX}${alunoId}`, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Fortaleza';
  } catch {
    return 'America/Fortaleza';
  }
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Returns the YYYY-MM-DD local date for a given weekday inside the current Monday–Sunday week.
 */
export function getCurrentWeekDateForDay(day: DayKey): Date {
  const now = new Date();
  const jsDay = now.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  const offset = DAY_TO_WEEK_OFFSET[day] ?? 0;
  return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset);
}

function buildLocalIsoDateTime(date: Date, timeHHMM: string): string {
  const [hStr, mStr] = timeHHMM.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  return `${yyyy}-${mm}-${dd}T${pad2(Number.isFinite(h) ? h : 8)}:${pad2(Number.isFinite(m) ? m : 0)}:00`;
}

function buildEventSummary(bloco: ScheduleTask): string {
  const title = bloco.title.trim();
  const subject = bloco.subject.trim();
  if (!subject) return title;
  if (title.toLowerCase().includes(subject.toLowerCase())) return title;
  return `${title} · ${subject}`;
}

function buildEventDescription(bloco: ScheduleTask, alunoNome?: string): string {
  const categoryLabel = CATEGORY_META[bloco.category]?.label ?? 'Estudo';
  const lines = [`Categoria: ${categoryLabel}`, `Matéria: ${bloco.subject.trim()}`];
  if (bloco.description.trim()) {
    lines.push('', bloco.description.trim());
  }
  lines.push(
    '',
    alunoNome ? `${GOOGLE_CALENDAR_NAME} — ${alunoNome}` : GOOGLE_CALENDAR_NAME,
  );
  return lines.join('\n');
}

function buildEventPayload(
  bloco: ScheduleTask,
  reminderMinutes: ReminderMinutes,
  alunoNome?: string,
) {
  const date = getCurrentWeekDateForDay(bloco.day);
  const timeZone = getBrowserTimeZone();
  const byDay = DAY_TO_RRULE[bloco.day] ?? 'MO';

  return {
    summary: buildEventSummary(bloco),
    description: buildEventDescription(bloco, alunoNome),
    start: {
      dateTime: buildLocalIsoDateTime(date, bloco.startTime),
      timeZone,
    },
    end: {
      dateTime: buildLocalIsoDateTime(date, bloco.endTime),
      timeZone,
    },
    recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${byDay}`],
    reminders: {
      useDefault: false,
      overrides: [{ method: 'popup', minutes: reminderMinutes }],
    },
    extendedProperties: {
      private: {
        mentoriaAlunoId: bloco.alunoId,
        mentoriaBlocoId: bloco.id,
      },
    },
  };
}

export class CalendarApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function calendarFetch(
  accessToken: string,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const res = await fetch(`${CALENDAR_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  return res;
}

/**
 * Finds the dedicated "Mentoria · Amanda Medeiros" secondary calendar, creating it if absent.
 * Falls back cleanly to "primary" only if secondary calendar creation is forbidden.
 */
export async function findOrCreateMentoriaCalendar(
  accessToken: string,
  preferredCalendarId?: string,
): Promise<{ calendarId: string; calendarName: string; isDedicated: boolean }> {
  // Verify remembered calendar ID first if present
  if (preferredCalendarId && preferredCalendarId !== 'primary') {
    const checkRes = await calendarFetch(
      accessToken,
      `/calendars/${encodeURIComponent(preferredCalendarId)}`,
    );
    if (checkRes.status === 401) {
      throw new CalendarApiError('Sessão do Google Agenda expirada.', 401);
    }
    if (checkRes.ok) {
      const data = (await checkRes.json()) as { id?: string; summary?: string };
      if (data.id) {
        return {
          calendarId: data.id,
          calendarName: data.summary || GOOGLE_CALENDAR_NAME,
          isDedicated: true,
        };
      }
    }
  }

  // Search existing calendar list for our dedicated calendar
  const listRes = await calendarFetch(accessToken, '/users/me/calendarList?minAccessRole=owner');
  if (listRes.status === 401) {
    throw new CalendarApiError('Sessão do Google Agenda expirada.', 401);
  }
  if (listRes.ok) {
    const listData = (await listRes.json()) as {
      items?: Array<{ id?: string; summary?: string }>;
    };
    const match = (listData.items ?? []).find(
      (item) => item.summary?.trim() === GOOGLE_CALENDAR_NAME && item.id,
    );
    if (match?.id) {
      return {
        calendarId: match.id,
        calendarName: match.summary || GOOGLE_CALENDAR_NAME,
        isDedicated: true,
      };
    }
  }

  // Create dedicated secondary calendar so personal events stay uncluttered
  const createRes = await calendarFetch(accessToken, '/calendars', {
    method: 'POST',
    body: JSON.stringify({
      summary: GOOGLE_CALENDAR_NAME,
      description: 'Blocos semanais de estudo e lembretes sincronizados pelo portal da mentoria.',
      timeZone: getBrowserTimeZone(),
    }),
  });

  if (createRes.status === 401) {
    throw new CalendarApiError('Sessão do Google Agenda expirada.', 401);
  }

  if (createRes.ok) {
    const created = (await createRes.json()) as { id?: string; summary?: string };
    if (created.id) {
      return {
        calendarId: created.id,
        calendarName: created.summary || GOOGLE_CALENDAR_NAME,
        isDedicated: true,
      };
    }
  }

  // Fallback to primary calendar if secondary creation is restricted
  return {
    calendarId: 'primary',
    calendarName: 'Agenda principal',
    isDedicated: false,
  };
}

export async function upsertGoogleCalendarEvent(params: {
  accessToken: string;
  calendarId: string;
  bloco: ScheduleTask;
  reminderMinutes: ReminderMinutes;
  alunoNome?: string;
}): Promise<{ eventId: string; calendarId: string; action: 'created' | 'updated' }> {
  const { accessToken, calendarId, bloco, reminderMinutes, alunoNome } = params;
  const payload = buildEventPayload(bloco, reminderMinutes, alunoNome);
  const targetCalendarId = calendarId;

  // Attempt update when we already have an event ID in the same calendar
  if (bloco.googleEventId && (!bloco.googleCalendarId || bloco.googleCalendarId === targetCalendarId)) {
    const patchRes = await calendarFetch(
      accessToken,
      `/calendars/${encodeURIComponent(targetCalendarId)}/events/${encodeURIComponent(bloco.googleEventId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
    if (patchRes.status === 401) {
      throw new CalendarApiError('Sessão do Google Agenda expirada.', 401);
    }
    if (patchRes.ok) {
      const updated = (await patchRes.json()) as { id?: string };
      return {
        eventId: updated.id || bloco.googleEventId,
        calendarId: targetCalendarId,
        action: 'updated',
      };
    }
    // 404/410 means user deleted it in Google Calendar — fall through to recreate
    if (patchRes.status !== 404 && patchRes.status !== 410) {
      throw new CalendarApiError('Não foi possível atualizar um evento no Google Agenda.', patchRes.status);
    }
  }

  const createRes = await calendarFetch(
    accessToken,
    `/calendars/${encodeURIComponent(targetCalendarId)}/events`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  if (createRes.status === 401) {
    throw new CalendarApiError('Sessão do Google Agenda expirada.', 401);
  }
  if (!createRes.ok) {
    throw new CalendarApiError('Não foi possível criar evento no Google Agenda.', createRes.status);
  }
  const created = (await createRes.json()) as { id: string };
  return {
    eventId: created.id,
    calendarId: targetCalendarId,
    action: 'created',
  };
}

export async function deleteGoogleCalendarEvent(params: {
  accessToken: string;
  calendarId: string;
  eventId: string;
}): Promise<boolean> {
  const { accessToken, calendarId, eventId } = params;
  const res = await calendarFetch(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' },
  );
  if (res.status === 401) {
    throw new CalendarApiError('Sessão do Google Agenda expirada.', 401);
  }
  // 204/200 deleted, 404/410 already absent
  return res.ok || res.status === 404 || res.status === 410;
}

export interface SyncBlocosResult {
  calendarId: string;
  calendarName: string;
  isDedicated: boolean;
  createdCount: number;
  updatedCount: number;
  failedCount: number;
  links: Array<{ blocoId: string; googleEventId: string; googleCalendarId: string }>;
}

/**
 * Syncs all provided weekly schedule blocks to Google Calendar (creating or updating recurring events).
 */
export async function syncBlocosToGoogleCalendar(params: {
  accessToken: string;
  blocos: ScheduleTask[];
  reminderMinutes: ReminderMinutes;
  preferredCalendarId?: string;
  alunoNome?: string;
}): Promise<SyncBlocosResult> {
  const { accessToken, blocos, reminderMinutes, preferredCalendarId, alunoNome } = params;
  const target = await findOrCreateMentoriaCalendar(accessToken, preferredCalendarId);

  let createdCount = 0;
  let updatedCount = 0;
  let failedCount = 0;
  const links: Array<{ blocoId: string; googleEventId: string; googleCalendarId: string }> = [];

  for (const bloco of blocos) {
    try {
      const result = await upsertGoogleCalendarEvent({
        accessToken,
        calendarId: target.calendarId,
        bloco,
        reminderMinutes,
        alunoNome,
      });
      if (result.action === 'created') createdCount += 1;
      else updatedCount += 1;

      if (
        result.eventId !== bloco.googleEventId ||
        result.calendarId !== bloco.googleCalendarId
      ) {
        links.push({
          blocoId: bloco.id,
          googleEventId: result.eventId,
          googleCalendarId: result.calendarId,
        });
      }
    } catch (err) {
      if (err instanceof CalendarApiError && err.status === 401) {
        throw err;
      }
      failedCount += 1;
    }
  }

  return {
    calendarId: target.calendarId,
    calendarName: target.calendarName,
    isDedicated: target.isDedicated,
    createdCount,
    updatedCount,
    failedCount,
    links,
  };
}
