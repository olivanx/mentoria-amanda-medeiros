import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Loader2, Trash2, X } from 'lucide-react';
import {
  CATEGORY_META,
  DAYS_OF_WEEK,
  SCHEMA_LIMITS,
  type DayKey,
  type ScheduleTask,
  type TaskCategory,
  type TaskInput,
} from '../types';

interface TaskModalProps {
  open: boolean;
  defaultDay: DayKey;
  defaultStartTime?: string;
  defaultEndTime?: string;
  editingTask: ScheduleTask | null;
  onClose: () => void;
  onSave: (input: TaskInput, editingTaskId?: string) => Promise<void>;
  onDuplicate?: (task: ScheduleTask, nextDay?: boolean) => Promise<void>;
  onDelete?: (task: ScheduleTask) => Promise<void>;
  onToggleComplete?: (task: ScheduleTask) => Promise<void>;
}

const CATEGORIES: TaskCategory[] = ['estudo', 'pratica', 'revisao', 'descanso'];

export function TaskModal({
  open,
  defaultDay,
  defaultStartTime = '08:00',
  defaultEndTime = '09:30',
  editingTask,
  onClose,
  onSave,
  onDuplicate,
  onDelete,
  onToggleComplete,
}: TaskModalProps) {
  const [day, setDay] = useState<DayKey>(defaultDay);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:30');
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TaskCategory>('estudo');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setDay(editingTask.day);
      setStartTime(editingTask.startTime);
      setEndTime(editingTask.endTime);
      setSubject(editingTask.subject);
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setCategory(editingTask.category);
    } else {
      setDay(defaultDay);
      setStartTime(defaultStartTime);
      setEndTime(defaultEndTime);
      setSubject('');
      setTitle('');
      setDescription('');
      setCategory('estudo');
    }
    setError('');
  }, [open, editingTask, defaultDay, defaultStartTime, defaultEndTime]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (!subject.trim()) {
      setError('Informe a matéria ou frente de foco.');
      return;
    }
    if (!title.trim()) {
      setError('Escreva um título curto para o bloco.');
      return;
    }
    if (!SCHEMA_LIMITS.timePattern.test(startTime) || !SCHEMA_LIMITS.timePattern.test(endTime)) {
      setError('Use horários válidos no formato HH:mm.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          day,
          startTime,
          endTime,
          subject: subject.trim().slice(0, SCHEMA_LIMITS.subjectMax),
          title: title.trim().slice(0, SCHEMA_LIMITS.titleMax),
          description: description.trim().slice(0, SCHEMA_LIMITS.descriptionMax),
          category,
        },
        editingTask?.id,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar este bloco agora. Tente novamente.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/30 px-4 py-8 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="glass-modal relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[2.5rem] p-7 sm:p-9">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar formulário"
          className="absolute top-5 right-5 flex h-10 w-10 items-center justify-center rounded-full text-[#78716C] transition-colors hover:bg-stone-200/60 hover:text-[#292524]"
        >
          <X className="h-5 w-5" />
        </button>

        <h2
          id="task-modal-title"
          className="pr-10 text-2xl font-medium tracking-tight text-[#292524]"
        >
          {editingTask ? 'Editar bloco' : 'Novo bloco na semana'}
        </h2>
        <p className="mt-1 text-sm text-[#78716C]">
          Organize um passo viável com horário claro e descrição objetiva.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <span className="mb-2 block text-xs font-medium text-[#78716C]">Dia da semana</span>
            <div className="grid grid-cols-7 gap-1.5">
              {DAYS_OF_WEEK.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setDay(item.key)}
                  className={`flex h-10 items-center justify-center rounded-full text-xs font-medium transition-colors ${
                    day === item.key
                      ? 'bg-[#292524] text-white'
                      : 'bg-white text-[#78716C] hover:bg-stone-100 hover:text-[#292524]'
                  }`}
                >
                  {item.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="task-start" className="mb-1.5 block pl-3 text-xs font-medium text-[#78716C]">
                Início
              </label>
              <input
                id="task-start"
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                className="h-11 w-full rounded-full border border-stone-200/80 bg-white px-4 text-sm tabular-nums text-[#292524] focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
              />
            </div>
            <div>
              <label htmlFor="task-end" className="mb-1.5 block pl-3 text-xs font-medium text-[#78716C]">
                Término
              </label>
              <input
                id="task-end"
                type="time"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                className="h-11 w-full rounded-full border border-stone-200/80 bg-white px-4 text-sm tabular-nums text-[#292524] focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="task-subject" className="mb-1.5 block pl-3 text-xs font-medium text-[#78716C]">
              Matéria ou frente
            </label>
            <input
              id="task-subject"
              type="text"
              maxLength={SCHEMA_LIMITS.subjectMax}
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="Ex.: Biologia, Redação, Revisão leve"
              className="h-11 w-full rounded-full border border-stone-200/80 bg-white px-4 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
            />
          </div>

          <div>
            <label htmlFor="task-title" className="mb-1.5 block pl-3 text-xs font-medium text-[#78716C]">
              O que você vai fazer
            </label>
            <input
              id="task-title"
              type="text"
              maxLength={SCHEMA_LIMITS.titleMax}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex.: Resolver 12 questões de cinemática"
              className="h-11 w-full rounded-full border border-stone-200/80 bg-white px-4 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
            />
          </div>

          <div>
            <label htmlFor="task-desc" className="mb-1.5 block pl-3 text-xs font-medium text-[#78716C]">
              Orientação (opcional)
            </label>
            <textarea
              id="task-desc"
              rows={3}
              maxLength={SCHEMA_LIMITS.descriptionMax}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Um lembrete curto para manter o foco sem exagero."
              className="w-full resize-none rounded-3xl border border-stone-200/80 bg-white px-4 py-3 text-sm leading-relaxed text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
            />
          </div>

          <div>
            <span className="mb-2 block pl-3 text-xs font-medium text-[#78716C]">Categoria</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  className={`h-10 rounded-full text-xs font-medium transition-colors ${
                    category === item
                      ? `${CATEGORY_META[item].surfaceClass} ${CATEGORY_META[item].textClass} ring-1 ring-stone-300/70`
                      : 'bg-white text-[#78716C] hover:bg-stone-100'
                  }`}
                >
                  {CATEGORY_META[item].label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-[#FFE4E1]/70 px-4 py-3 text-xs leading-relaxed text-[#7C3E3B]"
            >
              {error}
            </p>
          )}

          {editingTask && (onToggleComplete || onDuplicate || onDelete) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-stone-200/70 pt-4">
              {onToggleComplete && (
                <button
                  type="button"
                  onClick={() => {
                    void onToggleComplete(editingTask);
                    onClose();
                  }}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors ${
                    editingTask.completed
                      ? 'bg-stone-100 text-[#292524] hover:bg-stone-200/80'
                      : 'bg-[#E8EFE8] text-[#3F513F] hover:bg-[#DAE5DA]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  {editingTask.completed ? 'Reabrir' : 'Concluir'}
                </button>
              )}
              {onDuplicate && (
                <button
                  type="button"
                  onClick={() => {
                    void onDuplicate(editingTask, true);
                    onClose();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#EFEDF4] px-3.5 text-xs font-medium text-[#4E4661] transition-colors hover:bg-[#E4E0ED]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicar no próximo dia
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    void onDelete(editingTask);
                    onClose();
                  }}
                  className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FFE4E1]/80 px-3.5 text-xs font-medium text-[#7C3E3B] transition-colors hover:bg-[#FFB7B2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-full border border-stone-200 bg-white px-6 text-sm font-medium text-[#78716C] transition-colors hover:text-[#292524]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#292524] px-7 text-sm font-medium text-white transition-transform duration-200 hover:scale-[1.02] disabled:opacity-70"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? 'Salvando...' : editingTask ? 'Salvar ajustes' : 'Adicionar bloco'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
