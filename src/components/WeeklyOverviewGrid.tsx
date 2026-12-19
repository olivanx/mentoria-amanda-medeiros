import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  CATEGORY_META,
  DAYS_OF_WEEK,
  type DayKey,
  type ScheduleTask,
  type TaskCategory,
} from '../types';

const START_HOUR = 6;
const END_HOUR = 22; // 06:00 -> 23:00 (17 full hour rows)
const TOTAL_HOURS = END_HOUR - START_HOUR + 1;
const MIN_MINUTE = START_HOUR * 60; // 360
const MAX_MINUTE = (END_HOUR + 1) * 60; // 1380
const SNAP_MINUTES = 30;
const HOUR_HEIGHT = 58; // px per hour
const GRID_HEIGHT = TOTAL_HOURS * HOUR_HEIGHT;
const HOURS = Array.from({ length: TOTAL_HOURS }, (_, idx) => START_HOUR + idx);

const BLOCK_STYLES: Record<
  TaskCategory,
  { bg: string; border: string; badgeDot: string }
> = {
  estudo: {
    bg: 'bg-[#DCE8DC]/92 backdrop-blur-sm hover:bg-[#D2E2D2]',
    border: 'border-[#A7C4A7]',
    badgeDot: 'bg-[#5F8762]',
  },
  pratica: {
    bg: 'bg-[#FFD5D1]/88 backdrop-blur-sm hover:bg-[#FFC7C2]',
    border: 'border-[#E69C96]',
    badgeDot: 'bg-[#D97872]',
  },
  revisao: {
    bg: 'bg-[#E6E2F0]/92 backdrop-blur-sm hover:bg-[#DBD5EA]',
    border: 'border-[#BEB4D6]',
    badgeDot: 'bg-[#7D6FA3]',
  },
  descanso: {
    bg: 'bg-[#EDEAE4]/92 backdrop-blur-sm hover:bg-[#E4E0D8]',
    border: 'border-[#CFC9BE]',
    badgeDot: 'bg-[#78716C]',
  },
};

function parseMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return MIN_MINUTE;
  return h * 60 + m;
}

function formatMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function snapToHalfHour(minute: number): number {
  return Math.round(minute / SNAP_MINUTES) * SNAP_MINUTES;
}

interface PositionedTask {
  task: ScheduleTask;
  top: number;
  height: number;
  colIndex: number;
  colCount: number;
  hasConflict: boolean;
}

function layoutDayTasks(dayTasks: ScheduleTask[]): {
  positioned: PositionedTask[];
  conflictPairs: number;
} {
  const normalized = dayTasks
    .map((task) => {
      const rawStart = parseMinutes(task.startTime);
      const rawEnd = parseMinutes(task.endTime);
      const start = Math.max(MIN_MINUTE, Math.min(MAX_MINUTE - SNAP_MINUTES, rawStart));
      const minDuration = rawEnd > rawStart ? rawEnd - rawStart : 45;
      const end = Math.min(MAX_MINUTE, Math.max(start + SNAP_MINUTES, start + minDuration));
      return { task, start, end };
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);

  // Detect conflicts
  const conflictIds = new Set<string>();
  let conflictPairs = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    for (let j = i + 1; j < normalized.length; j += 1) {
      if (normalized[j].start < normalized[i].end) {
        conflictIds.add(normalized[i].task.id);
        conflictIds.add(normalized[j].task.id);
        conflictPairs += 1;
      }
    }
  }

  // Assign columns inside overlapping clusters
  const results: PositionedTask[] = [];
  let cluster: typeof normalized = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const laneEnds: number[] = [];
    const assignments: { item: (typeof normalized)[number]; colIndex: number }[] = [];

    cluster.forEach((item) => {
      let assigned = laneEnds.findIndex((endMin) => endMin <= item.start);
      if (assigned === -1) {
        assigned = laneEnds.length;
        laneEnds.push(item.end);
      } else {
        laneEnds[assigned] = item.end;
      }
      assignments.push({ item, colIndex: assigned });
    });

    const colCount = Math.max(1, laneEnds.length);
    assignments.forEach(({ item, colIndex }) => {
      const top = ((item.start - MIN_MINUTE) / 60) * HOUR_HEIGHT;
      const height = Math.max(36, ((item.end - item.start) / 60) * HOUR_HEIGHT);
      results.push({
        task: item.task,
        top,
        height,
        colIndex,
        colCount,
        hasConflict: conflictIds.has(item.task.id),
      });
    });

    cluster = [];
    clusterEnd = -1;
  };

  normalized.forEach((item) => {
    if (cluster.length === 0 || item.start < clusterEnd) {
      cluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.end);
    } else {
      flushCluster();
      cluster.push(item);
      clusterEnd = item.end;
    }
  });
  flushCluster();

  return { positioned: results, conflictPairs };
}

type InteractionState =
  | {
      kind: 'move';
      task: ScheduleTask;
      durationMin: number;
      startClientX: number;
      startClientY: number;
      grabOffsetMin: number;
      previewDay: DayKey;
      previewStartMin: number;
      moved: boolean;
    }
  | {
      kind: 'resize';
      task: ScheduleTask;
      startMin: number;
      startClientY: number;
      previewEndMin: number;
      moved: boolean;
    };

export interface WeeklyOverviewGridProps {
  tasks: ScheduleTask[];
  /** When true, enables drag-and-drop, resize, empty-slot creation, toolbar, and hover actions (Mentora only). */
  editable?: boolean;
  undoLabel?: string | null;
  onSelectTask: (task: ScheduleTask) => void;
  onSelectEmptySlot?: (day: DayKey, startHour: string, endHour: string) => void;
  onMoveOrResizeTask?: (
    task: ScheduleTask,
    next: { day: DayKey; startTime: string; endTime: string },
    kind: 'move' | 'resize',
  ) => void;
  onToggleTaskComplete?: (task: ScheduleTask) => void;
  onDuplicateTask?: (task: ScheduleTask) => void;
  onDeleteTask?: (task: ScheduleTask) => void;
  onCopyDay?: (sourceDay: DayKey, targetDay: DayKey) => void;
  onClearDay?: (day: DayKey) => void;
  onUndo?: () => void;
}

export function WeeklyOverviewGrid({
  tasks,
  editable = false,
  undoLabel = null,
  onSelectTask,
  onSelectEmptySlot,
  onMoveOrResizeTask,
  onToggleTaskComplete,
  onDuplicateTask,
  onDeleteTask,
  onCopyDay,
  onClearDay,
  onUndo,
}: WeeklyOverviewGridProps) {
  const daysGridRef = useRef<HTMLDivElement | null>(null);
  const [interaction, setInteraction] = useState<InteractionState | null>(null);
  const interactionRef = useRef<InteractionState | null>(null);
  interactionRef.current = interaction;

  // Calendar toolbar filter state (local visual filtering only)
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'todas'>('todas');
  const [subjectFilter, setSubjectFilter] = useState<string>('todas');
  const [hideCompleted, setHideCompleted] = useState(false);

  // Productivity popovers (Mentora only)
  const [copyPopoverOpen, setCopyPopoverOpen] = useState(false);
  const [copySource, setCopySource] = useState<DayKey>('seg');
  const [copyTarget, setCopyTarget] = useState<DayKey>('qua');

  const [clearPopoverOpen, setClearPopoverOpen] = useState(false);
  const [clearDay, setClearDay] = useState<DayKey>('seg');
  const [confirmClear, setConfirmClear] = useState(false);

  const uniqueSubjects = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => {
      if (t.subject.trim()) set.add(t.subject.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (categoryFilter !== 'todas' && task.category !== categoryFilter) return false;
      if (subjectFilter !== 'todas' && task.subject.trim() !== subjectFilter) return false;
      if (hideCompleted && task.completed) return false;
      return true;
    });
  }, [tasks, categoryFilter, subjectFilter, hideCompleted]);

  const { positionedByDay, outsideRangeTasks, totalConflicts } = useMemo(() => {
    const byDay: Record<DayKey, ScheduleTask[]> = {
      seg: [],
      ter: [],
      qua: [],
      qui: [],
      sex: [],
      sab: [],
      dom: [],
    };
    const outside: ScheduleTask[] = [];

    filteredTasks.forEach((task) => {
      const startMin = parseMinutes(task.startTime);
      if (startMin < MIN_MINUTE || startMin >= MAX_MINUTE) {
        outside.push(task);
      } else {
        byDay[task.day].push(task);
      }
    });

    let conflicts = 0;
    const positioned = DAYS_OF_WEEK.reduce(
      (acc, day) => {
        const result = layoutDayTasks(byDay[day.key]);
        conflicts += result.conflictPairs;
        return { ...acc, [day.key]: result.positioned };
      },
      {} as Record<DayKey, PositionedTask[]>,
    );

    return {
      positionedByDay: positioned,
      outsideRangeTasks: outside,
      totalConflicts: conflicts,
    };
  }, [filteredTasks]);

  const currentJsDay = new Date().getDay();
  const todayKey: DayKey = (['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'] as DayKey[])[
    currentJsDay
  ];

  // Global pointer tracking for smooth drag-and-drop & 30-min resize
  useEffect(() => {
    if (!interaction) return;

    const handlePointerMove = (event: PointerEvent) => {
      const curr = interactionRef.current;
      const gridEl = daysGridRef.current;
      if (!curr || !gridEl) return;

      const rect = gridEl.getBoundingClientRect();

      if (curr.kind === 'move') {
        const dist = Math.hypot(
          event.clientX - curr.startClientX,
          event.clientY - curr.startClientY,
        );
        const moved = curr.moved || dist > 5;

        const relX = Math.max(0, Math.min(rect.width - 1, event.clientX - rect.left));
        const colIdx = Math.max(0, Math.min(6, Math.floor((relX / rect.width) * 7)));
        const nextDay = DAYS_OF_WEEK[colIdx].key;

        const relY = event.clientY - rect.top;
        const rawMin = MIN_MINUTE + (relY / HOUR_HEIGHT) * 60 - curr.grabOffsetMin;
        const maxStart = MAX_MINUTE - curr.durationMin;
        const snappedStart = Math.max(
          MIN_MINUTE,
          Math.min(maxStart, snapToHalfHour(rawMin)),
        );

        setInteraction({
          ...curr,
          moved,
          previewDay: nextDay,
          previewStartMin: snappedStart,
        });
      } else {
        const dist = Math.abs(event.clientY - curr.startClientY);
        const moved = curr.moved || dist > 3;

        const relY = event.clientY - rect.top;
        const rawEnd = MIN_MINUTE + (relY / HOUR_HEIGHT) * 60;
        const snappedEnd = Math.max(
          curr.startMin + SNAP_MINUTES,
          Math.min(MAX_MINUTE, snapToHalfHour(rawEnd)),
        );

        setInteraction({
          ...curr,
          moved,
          previewEndMin: snappedEnd,
        });
      }
    };

    const handlePointerUp = () => {
      const curr = interactionRef.current;
      setInteraction(null);
      if (!curr) return;

      if (curr.kind === 'move') {
        if (!curr.moved) {
          onSelectTask(curr.task);
          return;
        }
        const nextStart = formatMinutes(curr.previewStartMin);
        const nextEnd = formatMinutes(curr.previewStartMin + curr.durationMin);
        const changed =
          curr.previewDay !== curr.task.day ||
          nextStart !== curr.task.startTime ||
          nextEnd !== curr.task.endTime;
        if (changed && onMoveOrResizeTask) {
          onMoveOrResizeTask(
            curr.task,
            { day: curr.previewDay, startTime: nextStart, endTime: nextEnd },
            'move',
          );
        }
      } else if (curr.moved) {
        const nextEnd = formatMinutes(curr.previewEndMin);
        if (nextEnd !== curr.task.endTime && onMoveOrResizeTask) {
          onMoveOrResizeTask(
            curr.task,
            { day: curr.task.day, startTime: curr.task.startTime, endTime: nextEnd },
            'resize',
          );
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [Boolean(interaction), onMoveOrResizeTask, onSelectTask]);

  const startMove = (event: React.PointerEvent, task: ScheduleTask) => {
    if (!editable || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button[data-block-action="true"]')) {
      return;
    }
    const gridEl = daysGridRef.current;
    if (!gridEl) return;

    event.preventDefault();
    const rect = gridEl.getBoundingClientRect();
    const rawStart = parseMinutes(task.startTime);
    const rawEnd = parseMinutes(task.endTime);
    const durationMin = rawEnd > rawStart ? Math.max(SNAP_MINUTES, rawEnd - rawStart) : 60;
    const pointerMin = MIN_MINUTE + ((event.clientY - rect.top) / HOUR_HEIGHT) * 60;
    const grabOffsetMin = Math.max(0, Math.min(durationMin, pointerMin - rawStart));

    setInteraction({
      kind: 'move',
      task,
      durationMin,
      startClientX: event.clientX,
      startClientY: event.clientY,
      grabOffsetMin,
      previewDay: task.day,
      previewStartMin: Math.max(MIN_MINUTE, Math.min(MAX_MINUTE - durationMin, rawStart)),
      moved: false,
    });
  };

  const startResize = (event: React.PointerEvent, task: ScheduleTask) => {
    if (!editable || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const startMin = parseMinutes(task.startTime);
    const rawEnd = parseMinutes(task.endTime);
    const endMin = rawEnd > startMin ? rawEnd : startMin + 45;

    setInteraction({
      kind: 'resize',
      task,
      startMin,
      startClientY: event.clientY,
      previewEndMin: Math.min(MAX_MINUTE, Math.max(startMin + SNAP_MINUTES, endMin)),
      moved: false,
    });
  };

  const copySourceCount = tasks.filter((t) => t.day === copySource).length;
  const clearDayCount = tasks.filter((t) => t.day === clearDay).length;

  return (
    <section aria-labelledby="visao-geral-titulo" className="mt-14">
      {/* Header & soft legend */}
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2
            id="visao-geral-titulo"
            className="text-2xl font-normal tracking-[-0.025em] text-[#292524] sm:text-3xl"
          >
            Visão Geral da Semana
          </h2>
          <p className="mt-1.5 text-sm text-[#78716C]">
            {editable
              ? 'Sincronizada em tempo real. Arraste blocos, redimensione a borda inferior ou clique em um horário livre para criar.'
              : 'Grade horária das 06:00 às 22:00 sincronizada com o seu cronograma. Clique em um bloco para ver os detalhes ou concluir.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#78716C]">
          {(['estudo', 'pratica', 'revisao', 'descanso'] as TaskCategory[]).map((cat) => (
            <span key={cat} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 rounded-full ${BLOCK_STYLES[cat].badgeDot}`}
              />
              {CATEGORY_META[cat].label}
            </span>
          ))}
        </div>
      </div>

      {/* Mentora Direct-Editing & Productivity Toolbar */}
      {editable && (
        <div className="relative z-20 mb-4 rounded-3xl bg-white p-3.5 shadow-soft ring-1 ring-stone-100 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-0.5 rounded-full bg-[#FDFCF8] p-1 ring-1 ring-stone-200/60">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('todas')}
                  className={`h-7 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors ${
                    categoryFilter === 'todas'
                      ? 'bg-[#292524] text-white'
                      : 'text-[#78716C] hover:text-[#292524]'
                  }`}
                >
                  Todas
                </button>
                {(['estudo', 'pratica', 'revisao', 'descanso'] as TaskCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`h-7 whitespace-nowrap rounded-full px-2.5 text-xs font-medium transition-colors ${
                      categoryFilter === cat
                        ? 'bg-[#292524] text-white'
                        : 'text-[#78716C] hover:text-[#292524]'
                    }`}
                  >
                    {CATEGORY_META[cat].label}
                  </button>
                ))}
              </div>

              {uniqueSubjects.length > 0 && (
                <select
                  aria-label="Filtrar por matéria"
                  value={subjectFilter}
                  onChange={(event) => setSubjectFilter(event.target.value)}
                  className="h-9 rounded-full border border-stone-200/80 bg-[#FDFCF8] px-3.5 text-xs font-medium text-[#292524] focus:border-[#FFB7B2] focus:outline-none"
                >
                  <option value="todas">Todas matérias</option>
                  {uniqueSubjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setHideCompleted((prev) => !prev)}
                className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-colors ${
                  hideCompleted
                    ? 'bg-[#EFEDF4] text-[#4E4661]'
                    : 'bg-[#FDFCF8] text-[#78716C] ring-1 ring-stone-200/70 hover:text-[#292524]'
                }`}
              >
                {hideCompleted ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {hideCompleted ? 'Mostrar concluídos' : 'Ocultar concluídos'}
              </button>
            </div>

            {/* Productivity actions */}
            <div className="flex flex-wrap items-center gap-2">
              {totalConflicts > 0 && (
                <span className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FFE4E1] px-3.5 text-xs font-medium text-[#7C3E3B]">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {totalConflicts} conflito{totalConflicts === 1 ? '' : 's'}
                </span>
              )}

              {onCopyDay && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setCopyPopoverOpen((open) => !open);
                      setClearPopoverOpen(false);
                      setConfirmClear(false);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E8EFE8]/85 px-3.5 text-xs font-medium text-[#3F513F] transition-colors hover:bg-[#DCE7DC]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copiar dia
                  </button>

                  {copyPopoverOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-3xl bg-white p-4 shadow-soft-lg ring-1 ring-stone-100">
                      <p className="mb-3 text-xs font-medium text-[#292524]">
                        Copiar blocos de um dia para outro
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[11px] text-[#78716C]">
                          De
                          <select
                            value={copySource}
                            onChange={(e) => setCopySource(e.target.value as DayKey)}
                            className="mt-1 h-9 w-full rounded-full border border-stone-200 bg-[#FDFCF8] px-2.5 text-xs text-[#292524]"
                          >
                            {DAYS_OF_WEEK.map((d) => (
                              <option key={d.key} value={d.key}>
                                {d.label.split('-')[0]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="text-[11px] text-[#78716C]">
                          Para
                          <select
                            value={copyTarget}
                            onChange={(e) => setCopyTarget(e.target.value as DayKey)}
                            className="mt-1 h-9 w-full rounded-full border border-stone-200 bg-[#FDFCF8] px-2.5 text-xs text-[#292524]"
                          >
                            {DAYS_OF_WEEK.map((d) => (
                              <option key={d.key} value={d.key}>
                                {d.label.split('-')[0]}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-stone-400">
                          {copySourceCount} bloco{copySourceCount === 1 ? '' : 's'}
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCopyPopoverOpen(false)}
                            className="h-8 rounded-full px-3 text-xs text-[#78716C]"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={copySource === copyTarget || copySourceCount === 0}
                            onClick={() => {
                              onCopyDay(copySource, copyTarget);
                              setCopyPopoverOpen(false);
                            }}
                            className="h-8 rounded-full bg-[#292524] px-3.5 text-xs font-medium text-white disabled:opacity-40"
                          >
                            Copiar
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {onClearDay && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setClearPopoverOpen((open) => !open);
                      setCopyPopoverOpen(false);
                      setConfirmClear(false);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FDFCF8] px-3.5 text-xs font-medium text-[#78716C] ring-1 ring-stone-200/70 transition-colors hover:bg-[#FFE4E1]/60 hover:text-[#7C3E3B]"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Limpar dia
                  </button>

                  {clearPopoverOpen && (
                    <div className="absolute right-0 mt-2 w-60 rounded-3xl bg-white p-4 shadow-soft-lg ring-1 ring-stone-100">
                      <p className="mb-2 text-xs font-medium text-[#292524]">
                        Limpar todos os blocos de:
                      </p>
                      <select
                        value={clearDay}
                        onChange={(e) => {
                          setClearDay(e.target.value as DayKey);
                          setConfirmClear(false);
                        }}
                        className="h-9 w-full rounded-full border border-stone-200 bg-[#FDFCF8] px-3 text-xs text-[#292524]"
                      >
                        {DAYS_OF_WEEK.map((d) => (
                          <option key={d.key} value={d.key}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-stone-400">
                          {clearDayCount} bloco{clearDayCount === 1 ? '' : 's'}
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setClearPopoverOpen(false);
                              setConfirmClear(false);
                            }}
                            className="h-8 rounded-full px-3 text-xs text-[#78716C]"
                          >
                            Não
                          </button>
                          {!confirmClear ? (
                            <button
                              type="button"
                              disabled={clearDayCount === 0}
                              onClick={() => setConfirmClear(true)}
                              className="h-8 rounded-full bg-[#FFE4E1] px-3.5 text-xs font-medium text-[#7C3E3B] disabled:opacity-40"
                            >
                              Limpar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onClearDay(clearDay);
                                setClearPopoverOpen(false);
                                setConfirmClear(false);
                              }}
                              className="h-8 rounded-full bg-[#7C3E3B] px-3.5 text-xs font-medium text-white"
                            >
                              Confirmar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {onUndo && (
                <button
                  type="button"
                  disabled={!undoLabel}
                  onClick={onUndo}
                  title={undoLabel ? `Desfazer: ${undoLabel}` : 'Nada para desfazer'}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FDFCF8] px-3.5 text-xs font-medium text-[#292524] ring-1 ring-stone-200/70 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Desfazer
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Scrollable rounded calendar container */}
      <div className="overflow-hidden rounded-3xl bg-white/90 shadow-soft backdrop-blur-sm">
        <div className="overflow-x-auto">
          <div className="min-w-[880px] lg:min-w-0">
            {/* Day header row */}
            <div className="flex border-b border-[rgba(41,37,36,0.10)] bg-[#FDFCF8]/95">
              <div className="sticky left-0 z-30 flex w-[68px] shrink-0 items-center justify-center border-r border-[rgba(41,37,36,0.08)] bg-[#FDFCF8]/95 py-3.5 text-[11px] font-medium text-[#57534E]">
                Hora
              </div>
              <div className="grid flex-1 grid-cols-7 divide-x divide-[rgba(41,37,36,0.08)]">
                {DAYS_OF_WEEK.map((day) => {
                  const isToday = day.key === todayKey;
                  const count = positionedByDay[day.key].length;
                  return (
                    <div
                      key={day.key}
                      className={`px-2 py-3.5 text-center transition-colors ${
                        isToday ? 'bg-[#FFE4E1]/40' : ''
                      }`}
                    >
                      <span
                        className={`block text-[13px] font-medium ${
                          isToday ? 'text-[#292524]' : 'text-[#57534E]'
                        }`}
                      >
                        {day.label.split('-')[0]}
                      </span>
                      <span className="mt-0.5 block text-[11px] tabular-nums text-[#57534E]/80">
                        {count === 0 ? 'livre' : `${count} bloco${count === 1 ? '' : 's'}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Time grid body */}
            <div
              className={`relative flex ${interaction ? 'select-none' : ''}`}
              style={{ height: `${GRID_HEIGHT}px` }}
            >
              {/* Fixed left time axis */}
              <div className="sticky left-0 z-20 w-[68px] shrink-0 border-r border-[rgba(41,37,36,0.08)] bg-[#FDFCF8]/92 backdrop-blur-sm">
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: `${HOUR_HEIGHT}px` }}
                    className="calendar-hour-line relative flex items-start justify-end pr-3 pt-1.5"
                  >
                    <span className="text-[11px] font-medium tabular-nums text-[#57534E]">
                      {formatHour(hour)}
                    </span>
                  </div>
                ))}
              </div>

              {/* 7 day columns */}
              <div
                ref={daysGridRef}
                className="grid flex-1 grid-cols-7 divide-x divide-[rgba(41,37,36,0.08)]"
              >
                {DAYS_OF_WEEK.map((day) => {
                  const dayItems = positionedByDay[day.key];
                  const isToday = day.key === todayKey;
                  const movePreviewHere =
                    interaction?.kind === 'move' &&
                    interaction.moved &&
                    interaction.previewDay === day.key
                      ? interaction
                      : null;

                  return (
                    <div
                      key={day.key}
                      className={`relative ${isToday ? 'bg-[#FFE4E1]/[0.07]' : 'bg-white'}`}
                      style={{ height: `${GRID_HEIGHT}px` }}
                    >
                      {/* Hour slot rows with full-hour and soft dashed half-hour lines */}
                      {HOURS.map((hour) => {
                        const startLabel = formatHour(hour);
                        const endLabel = formatHour(Math.min(23, hour + 1));
                        if (!editable || !onSelectEmptySlot) {
                          return (
                            <div
                              key={hour}
                              style={{ height: `${HOUR_HEIGHT}px` }}
                              className="calendar-hour-line relative w-full"
                            >
                              <div
                                aria-hidden="true"
                                className="calendar-half-line pointer-events-none absolute inset-x-0 top-1/2"
                              />
                            </div>
                          );
                        }
                        return (
                          <button
                            key={hour}
                            type="button"
                            onClick={() => onSelectEmptySlot(day.key, startLabel, endLabel)}
                            aria-label={`Adicionar bloco em ${day.label} às ${startLabel}`}
                            style={{ height: `${HOUR_HEIGHT}px` }}
                            className="calendar-hour-line relative block w-full transition-colors hover:bg-[#F3EFE8]/70 focus-visible:z-10 focus-visible:bg-[#FFE4E1]/25 focus-visible:outline-none"
                          >
                            <span
                              aria-hidden="true"
                              className="calendar-half-line pointer-events-none absolute inset-x-0 top-1/2"
                            />
                          </button>
                        );
                      })}

                      {/* Live drop ghost preview while dragging */}
                      {movePreviewHere && (
                        <div
                          aria-hidden="true"
                          style={{
                            top: `${((movePreviewHere.previewStartMin - MIN_MINUTE) / 60) * HOUR_HEIGHT + 2}px`,
                            height: `${Math.max(32, (movePreviewHere.durationMin / 60) * HOUR_HEIGHT - 4)}px`,
                          }}
                          className="pointer-events-none absolute right-1 left-1 z-30 rounded-2xl border-2 border-dashed border-[#FFB7B2] bg-[#FFE4E1]/40 px-2.5 py-1.5"
                        >
                          <span className="text-[10px] font-medium tabular-nums text-[#7C3E3B]">
                            {formatMinutes(movePreviewHere.previewStartMin)}–
                            {formatMinutes(
                              movePreviewHere.previewStartMin + movePreviewHere.durationMin,
                            )}
                          </span>
                        </div>
                      )}

                      {/* Positioned task blocks */}
                      {dayItems.map(({ task, top, height, colIndex, colCount, hasConflict }) => {
                        const styles = BLOCK_STYLES[task.category];
                        const isBeingMoved =
                          interaction?.kind === 'move' &&
                          interaction.moved &&
                          interaction.task.id === task.id;
                        const isBeingResized =
                          interaction?.kind === 'resize' && interaction.task.id === task.id;

                        const renderTop = top + 2;
                        const renderHeight = isBeingResized
                          ? Math.max(
                              32,
                              ((interaction.previewEndMin - interaction.startMin) / 60) *
                                HOUR_HEIGHT -
                                4,
                            )
                          : Math.max(34, height - 4);
                        const displayEnd = isBeingResized
                          ? formatMinutes(interaction.previewEndMin)
                          : task.endTime;

                        const widthPct = 100 / colCount;
                        const leftPct = widthPct * colIndex;
                        const isCompact = renderHeight < 52;

                        return (
                          <div
                            key={task.id}
                            role="button"
                            tabIndex={0}
                            onPointerDown={(event) => {
                              if (editable) {
                                startMove(event, task);
                              }
                            }}
                            onClick={() => {
                              if (!editable) onSelectTask(task);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                onSelectTask(task);
                              }
                            }}
                            title={`${task.startTime}–${displayEnd} · ${task.subject}: ${task.title}`}
                            style={{
                              top: `${renderTop}px`,
                              height: `${renderHeight}px`,
                              left: `calc(${leftPct}% + 3px)`,
                              width: `calc(${widthPct}% - 6px)`,
                            }}
                            className={`group absolute z-10 flex flex-col overflow-hidden rounded-2xl border px-2.5 py-1.5 text-left shadow-[0_2px_10px_-2px_rgba(41,37,36,0.06)] transition-[box-shadow,opacity,background-color] duration-200 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#292524] ${styles.bg} ${
                              hasConflict
                                ? 'border-[#D97872] ring-1 ring-dashed ring-[#D97872]/80'
                                : styles.border
                            } ${editable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${
                              task.completed ? 'opacity-60' : 'opacity-100'
                            } ${isBeingMoved ? 'opacity-30' : ''} ${
                              isBeingResized ? 'z-30 shadow-soft-lg' : 'hover:z-20 hover:shadow-soft'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-[10px] font-medium tabular-nums text-[#57534E]">
                                {task.startTime}–{displayEnd}
                              </span>

                              <div className="flex shrink-0 items-center gap-0.5">
                                {hasConflict && (
                                  <span
                                    title="Conflito de horário"
                                    className="text-[#B8534D]"
                                  >
                                    <AlertCircle className="h-3 w-3" />
                                  </span>
                                )}
                                {task.completed && (
                                  <span
                                    aria-label="Concluído"
                                    className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#292524] text-white"
                                  >
                                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                                  </span>
                                )}
                              </div>
                            </div>

                            <span
                              className={`mt-0.5 truncate text-[12px] leading-tight font-medium text-[#292524] ${
                                task.completed ? 'line-through decoration-stone-500/70' : ''
                              }`}
                            >
                              {task.title}
                            </span>

                            {!isCompact && (
                              <span className="mt-0.5 truncate text-[10px] text-[#57534E]">
                                {task.subject}
                              </span>
                            )}

                            {/* Mentora hover quick actions */}
                            {editable && (
                              <div className="pointer-events-none absolute top-1 right-1 flex items-center gap-0.5 rounded-full bg-white/95 p-0.5 opacity-0 shadow-soft backdrop-blur-sm transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100">
                                {onToggleTaskComplete && (
                                  <button
                                    type="button"
                                    data-block-action="true"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onToggleTaskComplete(task);
                                    }}
                                    title={task.completed ? 'Reabrir' : 'Concluir'}
                                    aria-label={task.completed ? 'Reabrir bloco' : 'Concluir bloco'}
                                    className="flex h-5 w-5 items-center justify-center rounded-full text-[#3F513F] hover:bg-[#E8EFE8]"
                                  >
                                    <Check className="h-3 w-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  data-block-action="true"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectTask(task);
                                  }}
                                  title="Editar"
                                  aria-label="Editar bloco"
                                  className="flex h-5 w-5 items-center justify-center rounded-full text-[#57534E] hover:bg-stone-100"
                                >
                                  <Pencil className="h-2.5 w-2.5" />
                                </button>
                                {onDuplicateTask && (
                                  <button
                                    type="button"
                                    data-block-action="true"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDuplicateTask(task);
                                    }}
                                    title="Duplicar no próximo dia"
                                    aria-label="Duplicar bloco"
                                    className="flex h-5 w-5 items-center justify-center rounded-full text-[#574E6B] hover:bg-[#EFEDF4]"
                                  >
                                    <Copy className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {onDeleteTask && (
                                  <button
                                    type="button"
                                    data-block-action="true"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteTask(task);
                                    }}
                                    title="Excluir"
                                    aria-label="Excluir bloco"
                                    className="flex h-5 w-5 items-center justify-center rounded-full text-[#7C3E3B] hover:bg-[#FFE4E1]"
                                  >
                                    <Trash2 className="h-2.5 w-2.5" />
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Bottom edge resize handle (Mentora only, 30-min snapping) */}
                            {editable && (
                              <div
                                role="separator"
                                aria-orientation="horizontal"
                                aria-label={`Ajustar duração de ${task.title}`}
                                onPointerDown={(event) => startResize(event, task)}
                                className="absolute right-2 bottom-0 left-2 flex h-2.5 cursor-ns-resize items-center justify-center"
                              >
                                <span className="h-1 w-7 rounded-full bg-[#292524]/15 transition-colors group-hover:bg-[#292524]/35" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {outsideRangeTasks.length > 0 && (
        <div className="mt-4 rounded-3xl bg-white p-5 shadow-soft">
          <p className="mb-3 text-xs font-medium text-[#78716C]">
            Blocos fora da faixa 06:00–22:59
          </p>
          <div className="flex flex-wrap gap-2.5">
            {outsideRangeTasks.map((task) => {
              const styles = BLOCK_STYLES[task.category];
              const dayLabel = DAYS_OF_WEEK.find((d) => d.key === task.day)?.shortLabel ?? task.day;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs text-[#292524] transition-colors ${styles.bg} ${styles.border} ${
                    task.completed ? 'opacity-60 line-through' : ''
                  }`}
                >
                  <span className="tabular-nums font-medium">
                    {dayLabel} {task.startTime}
                  </span>
                  <span>·</span>
                  <span>{task.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className="mt-3 text-center text-xs text-stone-400 sm:hidden">
        Deslize lateralmente para ver os 7 dias da semana →
      </p>
    </section>
  );
}
