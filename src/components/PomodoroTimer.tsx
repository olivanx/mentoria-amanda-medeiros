import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { ScheduleTask } from '../types';

type TimerPhase = 'focus' | 'short' | 'long';

interface CyclePreset {
  id: 'suave' | 'classico' | 'intenso';
  label: string;
  focus: number;
  short: number;
  long: number;
}

const CYCLE_PRESETS: CyclePreset[] = [
  { id: 'suave', label: 'Suave', focus: 15, short: 3, long: 10 },
  { id: 'classico', label: 'Clássico', focus: 25, short: 5, long: 15 },
  { id: 'intenso', label: 'Profundo', focus: 50, short: 10, long: 20 },
];

const PHASE_META: Record<
  TimerPhase,
  {
    label: string;
    subtitle: string;
    surfaceClass: string;
    strokeColor: string;
    accentText: string;
  }
> = {
  focus: {
    label: 'Foco',
    subtitle: 'Um bloco de atenção calma, sem distrações.',
    surfaceClass: 'bg-[#FFE4E1]/45',
    strokeColor: '#FFB7B2',
    accentText: 'text-[#8C4A46]',
  },
  short: {
    label: 'Pausa curta',
    subtitle: 'Levante, beba água e descanse o olhar.',
    surfaceClass: 'bg-[#E8EFE8]/75',
    strokeColor: '#98B498',
    accentText: 'text-[#3F513F]',
  },
  long: {
    label: 'Pausa longa',
    subtitle: 'Respire fundo antes de retomar o próximo ciclo.',
    surfaceClass: 'bg-[#EFEDF4]',
    strokeColor: '#ABA0C2',
    accentText: 'text-[#4E4661]',
  },
};

export function formatStudyDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return '0 min';
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}min`;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.25);
  } catch {
    // Ignore audio errors in restricted browser contexts
  }
}

interface PomodoroTimerProps {
  tasks: ScheduleTask[];
  totalFocusMinutes: number;
  totalFocusSessions: number;
  onSaveFocusMinutes: (minutes: number) => Promise<void>;
}

const RING_SIZE = 204;
const RING_STROKE = 9;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function PomodoroTimer({
  tasks,
  totalFocusMinutes,
  totalFocusSessions,
  onSaveFocusMinutes,
}: PomodoroTimerProps) {
  const [presetId, setPresetId] = useState<CyclePreset['id']>('classico');
  const [phase, setPhase] = useState<TimerPhase>('focus');
  const [isRunning, setIsRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [savingSession, setSavingSession] = useState(false);
  const [feedback, setFeedback] = useState('');

  const preset = useMemo(
    () => CYCLE_PRESETS.find((p) => p.id === presetId) ?? CYCLE_PRESETS[1],
    [presetId],
  );

  const phaseDurationSeconds = preset[phase] * 60;
  const [secondsLeft, setSecondsLeft] = useState(phaseDurationSeconds);
  const endTimestampRef = useRef<number | null>(null);
  const completingRef = useRef(false);

  const pendingTasks = useMemo(() => tasks.filter((task) => !task.completed), [tasks]);
  const elapsedMinutes = Math.floor((phaseDurationSeconds - secondsLeft) / 60);

  const handlePhaseComplete = useCallback(async () => {
    if (completingRef.current) return;
    completingRef.current = true;
    setIsRunning(false);
    endTimestampRef.current = null;

    if (soundEnabled) {
      playGentleChime();
    }

    if (phase === 'focus') {
      const completedMinutes = preset.focus;
      setSavingSession(true);
      try {
        await onSaveFocusMinutes(completedMinutes);
        setFeedback(`Ciclo concluído · +${completedMinutes} min salvos no seu perfil.`);
      } catch {
        setFeedback('Ciclo concluído, mas não conseguimos salvar agora.');
      } finally {
        setSavingSession(false);
      }
      setPhase('short');
      setSecondsLeft(preset.short * 60);
    } else {
      setFeedback('Pausa concluída · pronto para voltar com calma.');
      setPhase('focus');
      setSecondsLeft(preset.focus * 60);
    }

    completingRef.current = false;
  }, [onSaveFocusMinutes, phase, preset.focus, preset.short, soundEnabled]);

  const phaseCompleteRef = useRef(handlePhaseComplete);
  useEffect(() => {
    phaseCompleteRef.current = handlePhaseComplete;
  }, [handlePhaseComplete]);

  useEffect(() => {
    if (!isRunning) {
      endTimestampRef.current = null;
      return;
    }

    const timerId = window.setInterval(() => {
      if (endTimestampRef.current === null) return;
      const remaining = Math.ceil((endTimestampRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        setSecondsLeft(0);
        window.clearInterval(timerId);
        void phaseCompleteRef.current();
      } else {
        setSecondsLeft(remaining);
      }
    }, 250);

    return () => window.clearInterval(timerId);
  }, [isRunning]);

  const selectPhase = (nextPhase: TimerPhase) => {
    setIsRunning(false);
    endTimestampRef.current = null;
    setPhase(nextPhase);
    setSecondsLeft(preset[nextPhase] * 60);
    setFeedback('');
  };

  const selectPreset = (nextPreset: CyclePreset) => {
    setIsRunning(false);
    endTimestampRef.current = null;
    setPresetId(nextPreset.id);
    setSecondsLeft(nextPreset[phase] * 60);
    setFeedback('');
  };

  const handleToggleRun = () => {
    setFeedback('');
    if (isRunning) {
      setIsRunning(false);
      endTimestampRef.current = null;
    } else {
      endTimestampRef.current = Date.now() + secondsLeft * 1000;
      setIsRunning(true);
    }
  };

  const handleReset = () => {
    setIsRunning(false);
    endTimestampRef.current = null;
    setSecondsLeft(phaseDurationSeconds);
    setFeedback('');
  };

  const handleSaveEarly = async () => {
    if (phase !== 'focus' || elapsedMinutes < 1 || savingSession) return;
    setIsRunning(false);
    endTimestampRef.current = null;
    setSavingSession(true);
    try {
      await onSaveFocusMinutes(elapsedMinutes);
      setFeedback(`Tempo registrado · +${elapsedMinutes} min salvos no seu perfil.`);
      setSecondsLeft(phaseDurationSeconds);
    } catch {
      setFeedback('Não conseguimos salvar este tempo agora.');
    } finally {
      setSavingSession(false);
    }
  };

  const progress =
    phaseDurationSeconds === 0 ? 0 : (phaseDurationSeconds - secondsLeft) / phaseDurationSeconds;
  const dashOffset = RING_CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, progress)));
  const activeMeta = PHASE_META[phase];

  return (
    <section
      aria-labelledby="pomodoro-title"
      className="mt-8 rounded-[2.5rem] bg-white p-6 shadow-soft sm:p-9"
    >
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Calm radial countdown & controls */}
        <div className="flex flex-col items-center lg:col-span-5">
          {/* Phase selector pills */}
          <div className="mb-6 inline-flex items-center gap-1 rounded-full bg-stone-100/90 p-1">
            {(['focus', 'short', 'long'] as TimerPhase[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => selectPhase(item)}
                className={`h-9 whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-all duration-200 sm:px-4 ${
                  phase === item
                    ? 'bg-white text-[#292524] shadow-soft'
                    : 'text-[#78716C] hover:text-[#292524]'
                }`}
              >
                {PHASE_META[item].label}
              </button>
            ))}
          </div>

          {/* Radial SVG Clock */}
          <div
            className={`relative flex h-[212px] w-[212px] items-center justify-center rounded-full transition-colors duration-500 ${activeMeta.surfaceClass}`}
          >
            <svg
              width={RING_SIZE}
              height={RING_SIZE}
              viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.85"
                strokeWidth={RING_STROKE}
              />
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke={activeMeta.strokeColor}
                strokeWidth={RING_STROKE}
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-linear"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span
                aria-live="polite"
                className="text-[44px] leading-none font-normal tracking-tight tabular-nums text-[#292524]"
              >
                {formatClock(secondsLeft)}
              </span>
              <span className={`mt-2 text-xs font-medium ${activeMeta.accentText}`}>
                {activeMeta.label} · {preset[phase]} min
              </span>
            </div>
          </div>

          {/* Primary controls */}
          <div className="mt-6 flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleRun}
              className={`inline-flex h-12 min-h-[48px] items-center justify-center gap-2 rounded-full px-7 text-sm font-medium shadow-soft transition-all duration-200 hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] ${
                isRunning
                  ? 'bg-[#292524] text-white hover:bg-stone-700'
                  : 'bg-[#FFB7B2] text-[#292524] hover:bg-[#FFA6A0]'
              }`}
            >
              {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{isRunning ? 'Pausar' : 'Iniciar'}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Reiniciar cronômetro"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-stone-200 bg-white text-[#78716C] transition-colors hover:bg-stone-50 hover:text-[#292524]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-label={soundEnabled ? 'Silenciar alerta suave' : 'Ativar alerta suave'}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-stone-200 bg-white text-[#78716C] transition-colors hover:bg-stone-50 hover:text-[#292524]"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>

          {phase === 'focus' && elapsedMinutes >= 1 && (
            <button
              type="button"
              onClick={() => void handleSaveEarly()}
              disabled={savingSession}
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#E8EFE8] px-4 text-xs font-medium text-[#3F513F] transition-colors hover:bg-[#DAE5DA] disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              {savingSession
                ? 'Salvando...'
                : `Registrar ${elapsedMinutes} min agora`}
            </button>
          )}
        </div>

        {/* Right: Cycle presets, optional task focus, and dedicated time summary */}
        <div className="flex flex-col justify-between gap-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="pomodoro-title"
                className="text-2xl font-normal tracking-[-0.02em] text-[#292524]"
              >
                Sessão de foco
              </h2>
              <span className="font-hand text-2xl text-[#D97872]">sem pressa</span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#78716C]">
              {activeMeta.subtitle} Ao concluir um ciclo de foco, os minutos ficam salvos no seu
              perfil.
            </p>
          </div>

          {/* Preset selector */}
          <div>
            <p className="mb-2.5 text-xs font-medium text-[#78716C]">Ritmo do ciclo (foco / pausa)</p>
            <div className="grid grid-cols-3 gap-2.5">
              {CYCLE_PRESETS.map((item) => {
                const active = item.id === presetId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectPreset(item)}
                    className={`rounded-2xl px-3 py-3 text-left transition-all duration-200 sm:px-4 ${
                      active
                        ? 'bg-[#292524] text-white shadow-soft'
                        : 'bg-[#FDFCF8] text-[#292524] ring-1 ring-stone-200/70 hover:bg-stone-50'
                    }`}
                  >
                    <span className="block text-sm font-medium">{item.label}</span>
                    <span
                      className={`mt-0.5 block text-xs tabular-nums ${
                        active ? 'text-stone-300' : 'text-[#78716C]'
                      }`}
                    >
                      {item.focus} / {item.short} / {item.long} min
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional linked task selector */}
          {pendingTasks.length > 0 && (
            <div>
              <label
                htmlFor="pomodoro-task-select"
                className="mb-2 block text-xs font-medium text-[#78716C]"
              >
                Acompanhar um bloco do cronograma (opcional)
              </label>
              <select
                id="pomodoro-task-select"
                value={selectedTaskId}
                onChange={(event) => setSelectedTaskId(event.target.value)}
                className="h-11 w-full rounded-full border border-stone-200/80 bg-[#FDFCF8] px-4 text-sm text-[#292524] focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
              >
                <option value="">Sessão livre de estudo</option>
                {pendingTasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.subject} — {task.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Accumulated dedicated study time */}
          <div className="grid grid-cols-2 gap-3.5 pt-1">
            <div className="rounded-3xl bg-[#FDFCF8] p-4 ring-1 ring-stone-100">
              <p className="text-xs text-[#78716C]">Tempo dedicado salvo</p>
              <p className="mt-1 text-2xl font-normal tracking-tight tabular-nums text-[#292524]">
                {formatStudyDuration(totalFocusMinutes)}
              </p>
            </div>
            <div className="rounded-3xl bg-[#FDFCF8] p-4 ring-1 ring-stone-100">
              <p className="text-xs text-[#78716C]">Ciclos concluídos</p>
              <p className="mt-1 text-2xl font-normal tracking-tight tabular-nums text-[#292524]">
                {totalFocusSessions}
              </p>
            </div>
          </div>

          {feedback && (
            <p
              role="status"
              className="rounded-2xl bg-[#E8EFE8]/80 px-4 py-2.5 text-xs font-medium text-[#3F513F]"
            >
              {feedback}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
