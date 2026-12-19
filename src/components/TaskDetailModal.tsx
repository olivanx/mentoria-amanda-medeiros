import { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { CATEGORY_META, DAYS_OF_WEEK, type ScheduleTask } from '../types';

interface TaskDetailModalProps {
  task: ScheduleTask | null;
  onClose: () => void;
  onToggleComplete: (task: ScheduleTask) => void;
}

export function TaskDetailModal({ task, onClose, onToggleComplete }: TaskDetailModalProps) {
  useEffect(() => {
    if (!task) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [task, onClose]);

  if (!task) return null;

  const dayMeta = DAYS_OF_WEEK.find((d) => d.key === task.day);
  const categoryMeta = CATEGORY_META[task.category];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/30 px-4 py-8 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="glass-modal relative w-full max-w-md rounded-[2.5rem] p-7 sm:p-9">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar detalhes do bloco"
          className="absolute top-5 right-5 flex h-10 w-10 items-center justify-center rounded-full text-[#78716C] transition-colors hover:bg-stone-200/60 hover:text-[#292524]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-wrap items-center gap-2 pr-8 text-xs text-[#78716C]">
          <span className="font-medium text-[#292524]">{dayMeta?.label ?? task.day}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {task.startTime} – {task.endTime}
          </span>
          <span aria-hidden="true">·</span>
          <span className={categoryMeta.textClass}>{categoryMeta.label}</span>
        </div>

        <h2
          id="task-detail-title"
          className={`mt-4 text-2xl leading-snug font-medium tracking-tight text-[#292524] ${
            task.completed ? 'line-through decoration-stone-400 text-[#78716C]' : ''
          }`}
        >
          {task.title}
        </h2>

        <p className="mt-1 text-sm font-medium text-[#78716C]">{task.subject}</p>

        {task.description && (
          <p className="mt-4 rounded-3xl bg-white p-4 text-sm leading-relaxed text-[#57534E] shadow-soft">
            {task.description}
          </p>
        )}

        <div className="mt-7 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onToggleComplete(task);
              onClose();
            }}
            className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-sm font-medium shadow-soft transition-all duration-200 hover:scale-[1.01] ${
              task.completed
                ? 'border border-stone-200 bg-white text-[#292524] hover:bg-stone-50'
                : 'bg-[#FFB7B2] text-[#292524] hover:bg-[#FFA6A0]'
            }`}
          >
            <Check className="h-4 w-4" />
            {task.completed ? 'Marcar como pendente' : 'Marcar como concluída'}
          </button>
        </div>
      </div>
    </div>
  );
}
