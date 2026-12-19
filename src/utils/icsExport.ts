import { CATEGORY_META, type DayKey, type ScheduleTask } from '../types';
import {
  GOOGLE_CALENDAR_NAME,
  getCurrentWeekDateForDay,
  type ReminderMinutes,
} from '../services/googleCalendarService';

const DAY_TO_RRULE: Record<DayKey, string> = {
  seg: 'MO',
  ter: 'TU',
  qua: 'WE',
  qui: 'TH',
  sex: 'FR',
  sab: 'SA',
  dom: 'SU',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatUtcIcsDateTime(date: Date, timeHHMM: string): string {
  const [hStr, mStr] = timeHHMM.split(':');
  const local = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Number.isFinite(Number(hStr)) ? Number(hStr) : 8,
    Number.isFinite(Number(mStr)) ? Number(mStr) : 0,
    0,
  );
  return (
    `${local.getUTCFullYear()}${pad2(local.getUTCMonth() + 1)}${pad2(local.getUTCDate())}` +
    `T${pad2(local.getUTCHours())}${pad2(local.getUTCMinutes())}${pad2(local.getUTCSeconds())}Z`
  );
}

function formatUtcStamp(): string {
  const now = new Date();
  return (
    `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}` +
    `T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`
  );
}

function slugifyFileName(value: string): string {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'aluno';
}

export function buildWeeklyIcsContent(
  blocos: ScheduleTask[],
  alunoNome: string,
  reminderMinutes: ReminderMinutes,
): string {
  const dtStamp = formatUtcStamp();
  const calName = alunoNome ? `${GOOGLE_CALENDAR_NAME} · ${alunoNome}` : GOOGLE_CALENDAR_NAME;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mentoria Amanda Medeiros//Cronograma Semanal//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
  ];

  blocos.forEach((bloco) => {
    const dayDate = getCurrentWeekDateForDay(bloco.day);
    const dtStart = formatUtcIcsDateTime(dayDate, bloco.startTime);
    const dtEnd = formatUtcIcsDateTime(dayDate, bloco.endTime);
    const byDay = DAY_TO_RRULE[bloco.day] ?? 'MO';
    const categoryLabel = CATEGORY_META[bloco.category]?.label ?? 'Estudo';

    const title = bloco.title.trim();
    const subject = bloco.subject.trim();
    const summary =
      subject && !title.toLowerCase().includes(subject.toLowerCase())
        ? `${title} · ${subject}`
        : title;

    const descParts = [`Categoria: ${categoryLabel}`, `Matéria: ${subject}`];
    if (bloco.description.trim()) {
      descParts.push('', bloco.description.trim());
    }
    descParts.push('', GOOGLE_CALENDAR_NAME);

    lines.push(
      'BEGIN:VEVENT',
      `UID:${bloco.id}-${bloco.alunoId}@mentoria-amanda-medeiros`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Em ${reminderMinutes} min: ${summary}`)}`,
      `TRIGGER:-PT${reminderMinutes}M`,
      'END:VALARM',
      'END:VEVENT',
    );
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadWeeklyIcs(
  blocos: ScheduleTask[],
  alunoNome: string,
  reminderMinutes: ReminderMinutes,
): boolean {
  if (blocos.length === 0) return false;
  const content = buildWeeklyIcsContent(blocos, alunoNome, reminderMinutes);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `cronograma-${slugifyFileName(alunoNome)}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
