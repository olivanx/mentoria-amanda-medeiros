import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CalendarDays,
  Camera,
  Check,
  Eye,
  Feather,
  LayoutDashboard,
  Loader2,
  LogOut,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CATEGORY_META,
  DAYS_OF_WEEK,
  type DayKey,
  type Mentorado,
  type MentoradoInput,
  type RedacaoRegistro,
  type RedacaoSaveInput,
  type ScheduleTask,
  type SimuladoRegistro,
  type SimuladoSaveInput,
  type SiteMediaMap,
  type TaskInput,
  type Usuario,
} from '../types';
import {
  clearDayBlocos,
  copyDayBlocos,
  createBloco,
  createMentorado,
  deleteBloco,
  deleteMentorado,
  deleteMultipleBlocos,
  duplicateBloco,
  linkBlocoGoogleEvent,
  listMentorados,
  restoreBloco,
  restoreMultipleBlocos,
  seedStarterBlocos,
  sortBlocos,
  subscribeBlocos,
  toggleBlocoCompleted,
  updateBloco,
  updateMentorado,
} from '../services/mentoriaService';
import {
  deleteSimuladoSemanal,
  saveSimuladoSemanal,
  subscribeSimulados,
} from '../services/simuladosService';
import {
  deleteRedacaoSemanal,
  saveRedacaoSemanal,
  subscribeRedacoes,
} from '../services/redacoesService';
import {
  deleteGoogleCalendarEvent,
  upsertGoogleCalendarEvent,
} from '../services/googleCalendarService';
import {
  ENEM_AREAS,
  computeAreaSummary,
  getIsoWeekRef,
  getTodayIsoDate,
} from '../utils/faixas';
import { signOutUser } from '../services/authService';
import { getMediaTransformStyle } from '../services/siteMediaService';
import { TaskModal } from './TaskModal';
import { MentoradoModal } from './MentoradoModal';
import { SiteMediaModal } from './SiteMediaModal';
import { WeeklyOverviewGrid } from './WeeklyOverviewGrid';
import { StudentDashboard } from './StudentDashboard';
import { SimuladosFaixasSection } from './SimuladosFaixasSection';
import { RedacaoSection } from './RedacaoSection';
import {
  GoogleCalendarSyncCard,
  type ActiveCalendarSession,
} from './GoogleCalendarSyncCard';

import {
  buildStudentColorMap,
  loadTurmaAggregate,
  type StudentAggregateSnapshot,
} from '../services/turmaAnalyticsService';
import { MentorVisaoGeralSection } from './MentorVisaoGeralSection';

interface MentorDashboardProps {
  user: User;
  usuario: Usuario;
  mentorPhotoUrl: string;
  siteMedia: SiteMediaMap;
  onMentorPhotoUpdated: (url: string) => void;
  onBackToHome: () => void;
  onSignedOut: () => void;
}

type DaySelection = DayKey | 'todos';
type StatusFilter = 'todas' | 'pendentes' | 'concluidas';
type MentorTopicKey = 'visao-geral' | 'alunos' | 'cronogramas' | 'simulados' | 'redacoes';

const MENTOR_TOPICS: Array<{
  id: MentorTopicKey;
  label: string;
  shortLabel: string;
}> = [
  { id: 'visao-geral', label: 'Visão Geral', shortLabel: 'Visão Geral' },
  { id: 'alunos', label: 'Alunos & Vínculos', shortLabel: 'Alunos' },
  { id: 'cronogramas', label: 'Cronogramas', shortLabel: 'Cronogramas' },
  { id: 'simulados', label: 'Simulados & Erros', shortLabel: 'Simulados' },
  { id: 'redacoes', label: 'Redações', shortLabel: 'Redações' },
];

function getCurrentDayKey(): DayKey {
  const jsDay = new Date().getDay();
  return (['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'] as DayKey[])[jsDay] ?? 'seg';
}

function getNextDayKey(day: DayKey): DayKey {
  const idx = DAYS_OF_WEEK.findIndex((d) => d.key === day);
  return DAYS_OF_WEEK[(idx + 1) % DAYS_OF_WEEK.length].key;
}

type UndoEntry =
  | { kind: 'restore-single'; label: string; bloco: ScheduleTask }
  | { kind: 'restore-multiple'; label: string; blocos: ScheduleTask[] }
  | { kind: 'delete-ids'; label: string; ids: string[] };

export function MentorDashboard({
  user,
  usuario,
  mentorPhotoUrl,
  siteMedia,
  onMentorPhotoUpdated,
  onBackToHome,
  onSignedOut,
}: MentorDashboardProps) {
  const [mentorados, setMentorados] = useState<Mentorado[]>([]);
  const [selectedMentoradoId, setSelectedMentoradoId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loadingRoster, setLoadingRoster] = useState(true);

  const [blocos, setBlocos] = useState<ScheduleTask[]>([]);
  const [loadingBlocos, setLoadingBlocos] = useState(false);

  const [simulados, setSimulados] = useState<SimuladoRegistro[]>([]);
  const [loadingSimulados, setLoadingSimulados] = useState(false);
  const [simuladosError, setSimuladosError] = useState('');

  const [redacoes, setRedacoes] = useState<RedacaoRegistro[]>([]);
  const [loadingRedacoes, setLoadingRedacoes] = useState(false);
  const [redacoesError, setRedacoesError] = useState('');

  const [activeTopic, setActiveTopic] = useState<MentorTopicKey>('visao-geral');
  const [turmaSnapshots, setTurmaSnapshots] = useState<StudentAggregateSnapshot[]>([]);
  const [loadingTurma, setLoadingTurma] = useState(false);
  const [turmaError, setTurmaError] = useState('');
  const [togglingStatusId, setTogglingStatusId] = useState<string | null>(null);

  const [selectedDay, setSelectedDay] = useState<DaySelection>(getCurrentDayKey());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todas');

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ScheduleTask | null>(null);
  const [slotPreset, setSlotPreset] = useState<{
    day: DayKey;
    startTime: string;
    endTime: string;
  } | null>(null);

  const [mentoradoModalOpen, setMentoradoModalOpen] = useState(false);
  const [editingMentorado, setEditingMentorado] = useState<Mentorado | null>(null);

  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);

  const [seeding, setSeeding] = useState(false);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [previewAsStudent, setPreviewAsStudent] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [calendarSession, setCalendarSession] = useState<ActiveCalendarSession>({
    enabled: false,
    accessToken: null,
    calendarId: null,
    reminderMinutes: 15,
  });

  const selectedMentorado = useMemo(
    () => mentorados.find((m) => m.id === selectedMentoradoId) ?? null,
    [mentorados, selectedMentoradoId],
  );

  const studentColorMap = useMemo(() => buildStudentColorMap(mentorados), [mentorados]);

  const filteredMentorados = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return mentorados;
    return mentorados.filter(
      (item) =>
        item.nome.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        (item.meta || '').toLowerCase().includes(q),
    );
  }, [mentorados, searchTerm]);

  const refreshTurma = useCallback(async (roster: Mentorado[]) => {
    if (roster.length === 0) {
      setTurmaSnapshots([]);
      setTurmaError('');
      setLoadingTurma(false);
      return;
    }
    setLoadingTurma(true);
    setTurmaError('');
    try {
      const data = await loadTurmaAggregate(roster);
      setTurmaSnapshots(data);
    } catch (err) {
      console.error('Erro ao consolidar turma:', err);
      setTurmaError('Não conseguimos consolidar os indicadores da turma agora.');
    } finally {
      setLoadingTurma(false);
    }
  }, []);

  const mentoradoIdsKey = useMemo(
    () => mentorados.map((m) => `${m.id}:${m.status}`).join('|'),
    [mentorados],
  );

  useEffect(() => {
    if (loadingRoster) return;
    void refreshTurma(mentorados);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingRoster, mentoradoIdsKey]);

  // Keep the selected student's card/charts in Visão Geral fresh with zero extra reads
  useEffect(() => {
    if (!selectedMentoradoId || loadingBlocos || loadingSimulados || loadingRedacoes) return;
    const currentWeek = getIsoWeekRef(getTodayIsoDate());
    setTurmaSnapshots((prev) => {
      const idx = prev.findIndex((item) => item.aluno.id === selectedMentoradoId);
      if (idx === -1) return prev;
      const latestAluno = mentorados.find((m) => m.id === selectedMentoradoId) ?? prev[idx].aluno;
      const totalBlocos = blocos.length;
      const completedBlocos = blocos.filter((b) => b.completed).length;
      const aderenciaPercent =
        totalBlocos === 0 ? 0 : Math.round((completedBlocos / totalBlocos) * 100);
      const hasCurrentWeekSimulado = simulados.some(
        (s) =>
          s.semanaRef === currentWeek ||
          (Boolean(s.dataAplicacao) && getIsoWeekRef(s.dataAplicacao!) === currentWeek),
      );
      const next = [...prev];
      next[idx] = {
        ...prev[idx],
        aluno: latestAluno,
        blocos,
        simulados,
        redacoes,
        totalBlocos,
        completedBlocos,
        aderenciaPercent,
        latestSimulado: simulados[0] ?? null,
        latestRedacao: redacoes[0] ?? null,
        hasCurrentWeekSimulado,
      };
      return next;
    });
  }, [
    selectedMentoradoId,
    mentorados,
    blocos,
    simulados,
    redacoes,
    loadingBlocos,
    loadingSimulados,
    loadingRedacoes,
  ]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingRoster(true);
      setErrorMessage('');
      try {
        const list = await listMentorados();
        if (!active) return;
        setMentorados(list);
        if (list.length > 0) {
          setSelectedMentoradoId((prev) => prev && list.some((m) => m.id === prev) ? prev : list[0].id);
        }
      } catch (err) {
        if (!active) return;
        setErrorMessage('Não conseguimos carregar sua lista de mentorados agora.');
        console.error(err);
      } finally {
        if (active) setLoadingRoster(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setUndoStack([]);
    if (!selectedMentoradoId) {
      setBlocos([]);
      setLoadingBlocos(false);
      return;
    }

    setLoadingBlocos(true);
    setErrorMessage('');
    const unsubscribe = subscribeBlocos(
      selectedMentoradoId,
      (liveBlocos) => {
        setBlocos(liveBlocos);
        setErrorMessage('');
        setLoadingBlocos(false);
      },
      () => {
        setErrorMessage('Não conseguimos sincronizar o cronograma deste aluno agora.');
        setLoadingBlocos(false);
      },
    );

    return () => unsubscribe();
  }, [selectedMentoradoId]);

  useEffect(() => {
    if (!selectedMentoradoId) {
      setSimulados([]);
      setLoadingSimulados(false);
      setSimuladosError('');
      return;
    }

    setLoadingSimulados(true);
    setSimuladosError('');
    const unsubscribe = subscribeSimulados(
      selectedMentoradoId,
      (liveSimulados) => {
        setSimulados(liveSimulados);
        setSimuladosError('');
        setLoadingSimulados(false);
      },
      () => {
        setSimuladosError('Não conseguimos sincronizar os simulados deste aluno agora.');
        setLoadingSimulados(false);
      },
    );

    return () => unsubscribe();
  }, [selectedMentoradoId]);

  useEffect(() => {
    if (!selectedMentoradoId) {
      setRedacoes([]);
      setLoadingRedacoes(false);
      setRedacoesError('');
      return;
    }

    setLoadingRedacoes(true);
    setRedacoesError('');
    const unsubRedacoes = subscribeRedacoes(
      selectedMentoradoId,
      (liveRedacoes) => {
        setRedacoes(liveRedacoes);
        setRedacoesError('');
        setLoadingRedacoes(false);
      },
      () => {
        setRedacoesError('Não conseguimos sincronizar as redações deste aluno agora.');
        setLoadingRedacoes(false);
      },
    );

    return () => {
      unsubRedacoes();
    };
  }, [selectedMentoradoId]);

  const areaSummaries = useMemo(
    () => ENEM_AREAS.map((area) => computeAreaSummary(simulados, area.key)),
    [simulados],
  );

  const totalCount = blocos.length;
  const completedCount = useMemo(() => blocos.filter((b) => b.completed).length, [blocos]);
  const progressPercent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  const visibleBlocos = useMemo(() => {
    return blocos.filter((item) => {
      const matchDay = selectedDay === 'todos' || item.day === selectedDay;
      const matchStatus =
        statusFilter === 'todas' ||
        (statusFilter === 'pendentes' ? !item.completed : item.completed);
      return matchDay && matchStatus;
    });
  }, [blocos, selectedDay, statusFilter]);

  const dayCounts = useMemo(() => {
    const map: Record<DayKey, { total: number; done: number }> = {
      seg: { total: 0, done: 0 },
      ter: { total: 0, done: 0 },
      qua: { total: 0, done: 0 },
      qui: { total: 0, done: 0 },
      sex: { total: 0, done: 0 },
      sab: { total: 0, done: 0 },
      dom: { total: 0, done: 0 },
    };
    blocos.forEach((b) => {
      map[b.day].total += 1;
      if (b.completed) map[b.day].done += 1;
    });
    return map;
  }, [blocos]);

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? '' : curr));
    }, 3500);
  };

  const handleSaveMentorado = async (
    input: MentoradoInput,
    options: { editingId?: string; seedStarter: boolean },
  ) => {
    setErrorMessage('');
    if (options.editingId) {
      const clean = await updateMentorado(options.editingId, input);
      setMentorados((prev) =>
        prev
          .map((item) => (item.id === options.editingId ? { ...item, ...clean } : item))
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      );
      showNotice('Cadastro do aluno atualizado.');
    } else {
      const { mentorado, blocos: initialBlocos } = await createMentorado(
        user.uid,
        input,
        options.seedStarter,
      );
      setMentorados((prev) =>
        [...prev, mentorado].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      );
      setSelectedMentoradoId(mentorado.id);
      setBlocos(initialBlocos);
      showNotice(`Mentorado ${mentorado.nome} vinculado.`);
    }
  };

  const handleDeleteMentorado = async (alunoId: string) => {
    setErrorMessage('');
    const prevList = mentorados;
    setMentorados((curr) => curr.filter((m) => m.id !== alunoId));
    setConfirmDeleteStudentId(null);
    if (selectedMentoradoId === alunoId) {
      const remaining = prevList.filter((m) => m.id !== alunoId);
      setSelectedMentoradoId(remaining[0]?.id ?? null);
    }

    try {
      await deleteMentorado(alunoId);
      showNotice('Aluno removido da lista.');
    } catch {
      setMentorados(prevList);
      setErrorMessage('Não conseguimos remover este aluno agora.');
    }
  };

  const handleToggleMentoradoStatus = async (aluno: Mentorado) => {
    const nextStatus = aluno.status === 'ativo' ? 'pausado' : 'ativo';
    setTogglingStatusId(aluno.id);
    setErrorMessage('');
    try {
      const clean = await updateMentorado(aluno.id, {
        nome: aluno.nome,
        email: aluno.email,
        meta: aluno.meta ?? '',
        focoSemanal: aluno.focoSemanal ?? '',
        status: nextStatus,
      });
      setMentorados((prev) =>
        prev
          .map((item) => (item.id === aluno.id ? { ...item, ...clean } : item))
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      );
      showNotice(
        nextStatus === 'ativo'
          ? `${aluno.nome} reativado com sucesso.`
          : `${aluno.nome} marcado como pausado.`,
      );
    } catch {
      setErrorMessage('Não conseguimos alterar o status deste aluno agora.');
    } finally {
      setTogglingStatusId(null);
    }
  };

  const openStudentTopic = (alunoId: string, topic: MentorTopicKey) => {
    setSelectedMentoradoId(alunoId);
    setActiveTopic(topic);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openStudentPreview = (alunoId: string) => {
    setSelectedMentoradoId(alunoId);
    setPreviewAsStudent(true);
  };

  const pushUndo = (entry: UndoEntry) => {
    setUndoStack((prev) => [...prev.slice(-14), entry]);
  };

  const syncUpsertToCalendar = useCallback(
    async (alunoId: string, bloco: ScheduleTask) => {
      if (!calendarSession.enabled || !calendarSession.accessToken || !calendarSession.calendarId) {
        return;
      }
      try {
        const res = await upsertGoogleCalendarEvent({
          accessToken: calendarSession.accessToken,
          calendarId: calendarSession.calendarId,
          bloco,
          reminderMinutes: calendarSession.reminderMinutes,
          alunoNome: selectedMentorado?.nome,
        });
        if (res.eventId !== bloco.googleEventId || res.calendarId !== bloco.googleCalendarId) {
          await linkBlocoGoogleEvent(alunoId, bloco.id, res.eventId, res.calendarId);
        }
      } catch {
        // Non-blocking: Firestore schedule remains source of truth
      }
    },
    [calendarSession, selectedMentorado?.nome],
  );

  const syncDeleteFromCalendar = useCallback(
    async (bloco?: ScheduleTask) => {
      if (
        !bloco?.googleEventId ||
        !calendarSession.enabled ||
        !calendarSession.accessToken
      ) {
        return;
      }
      const targetCalendarId = bloco.googleCalendarId || calendarSession.calendarId;
      if (!targetCalendarId) return;
      try {
        await deleteGoogleCalendarEvent({
          accessToken: calendarSession.accessToken,
          calendarId: targetCalendarId,
          eventId: bloco.googleEventId,
        });
      } catch {
        // Non-blocking: Firestore schedule remains source of truth
      }
    },
    [calendarSession],
  );

  const handleSaveBloco = async (input: TaskInput, editingTaskId?: string) => {
    if (!selectedMentoradoId) return;
    setErrorMessage('');
    if (editingTaskId) {
      const previous = blocos.find((item) => item.id === editingTaskId);
      setBlocos((prev) =>
        sortBlocos(prev.map((item) => (item.id === editingTaskId ? { ...item, ...input } : item))),
      );
      const clean = await updateBloco(selectedMentoradoId, editingTaskId, input);
      const updatedBloco: ScheduleTask | null = previous ? { ...previous, ...clean } : null;
      setBlocos((prev) =>
        sortBlocos(prev.map((item) => (item.id === editingTaskId ? { ...item, ...clean } : item))),
      );
      if (previous) {
        pushUndo({ kind: 'restore-single', label: `edição de "${previous.title}"`, bloco: previous });
      }
      if (updatedBloco) {
        void syncUpsertToCalendar(selectedMentoradoId, updatedBloco);
      }
      showNotice('Bloco atualizado na semana.');
    } else {
      const created = await createBloco(selectedMentoradoId, input);
      setBlocos((prev) => sortBlocos([...prev, created]));
      pushUndo({ kind: 'delete-ids', label: `criação de "${created.title}"`, ids: [created.id] });
      void syncUpsertToCalendar(selectedMentoradoId, created);
      showNotice('Novo bloco adicionado.');
    }
  };

  const handleMoveOrResizeTask = async (
    task: ScheduleTask,
    next: { day: DayKey; startTime: string; endTime: string },
    kind: 'move' | 'resize',
  ) => {
    if (!selectedMentoradoId) return;
    setErrorMessage('');
    const previous = { ...task };
    const updatedInput: TaskInput = {
      day: next.day,
      startTime: next.startTime,
      endTime: next.endTime,
      subject: task.subject,
      title: task.title,
      description: task.description,
      category: task.category,
    };

    // Instant optimistic update shared by list and calendar
    setBlocos((prev) =>
      sortBlocos(prev.map((item) => (item.id === task.id ? { ...item, ...next } : item))),
    );

    try {
      await updateBloco(selectedMentoradoId, task.id, updatedInput);
      void syncUpsertToCalendar(selectedMentoradoId, { ...task, ...next });
      pushUndo({
        kind: 'restore-single',
        label: kind === 'move' ? `mover "${task.title}"` : `duração de "${task.title}"`,
        bloco: previous,
      });
      showNotice(kind === 'move' ? 'Bloco movido na grade.' : 'Duração ajustada.');
    } catch {
      setBlocos((prev) =>
        sortBlocos(prev.map((item) => (item.id === task.id ? previous : item))),
      );
      setErrorMessage('Não foi possível salvar a alteração de horário.');
    }
  };

  const handleToggleComplete = async (task: ScheduleTask) => {
    if (!selectedMentoradoId) return;
    const next = !task.completed;
    const previous = { ...task };
    setBlocos((prev) =>
      prev.map((item) => (item.id === task.id ? { ...item, completed: next } : item)),
    );
    try {
      await toggleBlocoCompleted(selectedMentoradoId, task.id, next);
      pushUndo({
        kind: 'restore-single',
        label: next ? `conclusão de "${task.title}"` : `reabertura de "${task.title}"`,
        bloco: previous,
      });
    } catch {
      setBlocos((prev) =>
        prev.map((item) => (item.id === task.id ? { ...item, completed: task.completed } : item)),
      );
      setErrorMessage('Não foi possível atualizar o status deste bloco.');
    }
  };

  const handleDuplicateBloco = async (task: ScheduleTask, toNextDay = true) => {
    if (!selectedMentoradoId) return;
    setErrorMessage('');
    const targetDay = toNextDay ? getNextDayKey(task.day) : task.day;
    try {
      const created = await duplicateBloco(selectedMentoradoId, task, targetDay);
      setBlocos((prev) => sortBlocos([...prev, created]));
      void syncUpsertToCalendar(selectedMentoradoId, created);
      pushUndo({
        kind: 'delete-ids',
        label: `cópia de "${task.title}"`,
        ids: [created.id],
      });
      const dayName = DAYS_OF_WEEK.find((d) => d.key === targetDay)?.label.split('-')[0] ?? targetDay;
      showNotice(`Bloco duplicado para ${dayName}.`);
    } catch {
      setErrorMessage('Não foi possível duplicar este bloco agora.');
    }
  };

  const handleDeleteBloco = async (blocoId: string) => {
    if (!selectedMentoradoId) return;
    const removed = blocos.find((b) => b.id === blocoId);
    const prev = blocos;
    setBlocos((curr) => curr.filter((b) => b.id !== blocoId));
    setConfirmDeleteTaskId(null);
    try {
      await deleteBloco(selectedMentoradoId, blocoId);
      if (removed) {
        void syncDeleteFromCalendar(removed);
        pushUndo({ kind: 'restore-single', label: `exclusão de "${removed.title}"`, bloco: removed });
      }
      showNotice('Bloco excluído.');
    } catch {
      setBlocos(prev);
      setErrorMessage('Não foi possível excluir este bloco agora.');
    }
  };

  const handleCopyDay = async (sourceDay: DayKey, targetDay: DayKey) => {
    if (!selectedMentoradoId || sourceDay === targetDay) return;
    const sourceBlocos = blocos.filter((b) => b.day === sourceDay);
    if (sourceBlocos.length === 0) return;

    setErrorMessage('');
    try {
      const created = await copyDayBlocos(selectedMentoradoId, targetDay, sourceBlocos);
      if (created.length > 0) {
        pushUndo({
          kind: 'delete-ids',
          label: `cópia de ${DAYS_OF_WEEK.find((d) => d.key === sourceDay)?.shortLabel}`,
          ids: created.map((c) => c.id),
        });
      }
      const targetName = DAYS_OF_WEEK.find((d) => d.key === targetDay)?.label.split('-')[0] ?? targetDay;
      showNotice(`${created.length} bloco(s) copiados para ${targetName}.`);
    } catch {
      setErrorMessage('Não foi possível copiar os blocos deste dia.');
    }
  };

  const handleClearDay = async (day: DayKey) => {
    if (!selectedMentoradoId) return;
    const dayBlocos = blocos.filter((b) => b.day === day);
    if (dayBlocos.length === 0) return;

    const prev = blocos;
    setBlocos((curr) => curr.filter((b) => b.day !== day));
    setErrorMessage('');
    try {
      await clearDayBlocos(selectedMentoradoId, dayBlocos);
      pushUndo({
        kind: 'restore-multiple',
        label: `limpeza de ${DAYS_OF_WEEK.find((d) => d.key === day)?.shortLabel}`,
        blocos: dayBlocos,
      });
      showNotice('Dia limpo.');
    } catch {
      setBlocos(prev);
      setErrorMessage('Não foi possível limpar este dia agora.');
    }
  };

  const handleUndo = async () => {
    if (!selectedMentoradoId || undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setErrorMessage('');

    try {
      if (last.kind === 'restore-single') {
        await restoreBloco(selectedMentoradoId, last.bloco);
      } else if (last.kind === 'restore-multiple') {
        await restoreMultipleBlocos(selectedMentoradoId, last.blocos);
      } else {
        await deleteMultipleBlocos(selectedMentoradoId, last.ids);
      }
      showNotice(`Desfeito: ${last.label}.`);
    } catch {
      setErrorMessage('Não foi possível desfazer a última ação.');
    }
  };

  const handleSeedStarter = async () => {
    if (!selectedMentoradoId) return;
    setSeeding(true);
    setErrorMessage('');
    try {
      const seeded = await seedStarterBlocos(selectedMentoradoId);
      setBlocos(seeded);
      setMentorados((prev) =>
        prev.map((m) =>
          m.id === selectedMentoradoId ? { ...m, hasSeededSchedule: true } : m,
        ),
      );
      setSelectedDay('todos');
      showNotice('Semana modelo carregada para este aluno.');
    } catch {
      setErrorMessage('Não foi possível carregar a semana modelo agora.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveSimulado = async (
    input: SimuladoSaveInput,
    existingRecord: SimuladoRegistro | null,
  ) => {
    if (!selectedMentoradoId) return;
    await saveSimuladoSemanal({
      alunoId: selectedMentoradoId,
      actorUid: user.uid,
      actorRole: 'mentora',
      input,
      existingRecord,
    });
    showNotice(existingRecord ? 'Simulado e feedback atualizados.' : 'Simulado registrado.');
  };

  const handleDeleteSimulado = async (simuladoId: string) => {
    if (!selectedMentoradoId) return;
    try {
      await deleteSimuladoSemanal(selectedMentoradoId, simuladoId);
      showNotice('Simulado removido.');
    } catch {
      setSimuladosError('Não foi possível excluir este registro agora.');
    }
  };

  const handleSaveRedacao = async (
    input: RedacaoSaveInput,
    existingRecord: RedacaoRegistro | null,
  ) => {
    if (!selectedMentoradoId) return;
    await saveRedacaoSemanal({
      alunoId: selectedMentoradoId,
      actorUid: user.uid,
      actorRole: 'mentora',
      input,
      existingRecord,
    });
    showNotice(existingRecord ? 'Redação atualizada.' : 'Redação adicionada.');
  };

  const handleDeleteRedacao = async (redacaoId: string) => {
    if (!selectedMentoradoId) return;
    try {
      await deleteRedacaoSemanal(selectedMentoradoId, redacaoId);
      showNotice('Redação removida.');
    } catch {
      setRedacoesError('Não foi possível excluir esta redação agora.');
    }
  };


  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
      onSignedOut();
    } finally {
      setSigningOut(false);
    }
  };

  // Preview isolated student view for the selected student right inside the mentor panel
  if (previewAsStudent && selectedMentorado) {
    return (
      <StudentDashboard
        user={user}
        usuario={usuario}
        previewMentorado={selectedMentorado}
        onExitPreview={() => setPreviewAsStudent(false)}
        onUserRefreshed={() => {}}
        onBackToHome={onBackToHome}
        onSignedOut={onSignedOut}
      />
    );
  }

  const renderBlocoRow = (task: ScheduleTask) => {
    const meta = CATEGORY_META[task.category];
    const isConfirming = confirmDeleteTaskId === task.id;

    return (
      <article
        key={task.id}
        className={`group rounded-3xl bg-white p-5 shadow-soft transition-all duration-300 ${
          task.completed ? 'opacity-70' : 'opacity-100 hover:-translate-y-0.5'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <button
            type="button"
            onClick={() => void handleToggleComplete(task)}
            aria-label={task.completed ? `Desmarcar "${task.title}"` : `Concluir "${task.title}"`}
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border transition-all ${
                task.completed
                  ? 'animate-check-pop border-[#FFB7B2] bg-[#FFB7B2] text-[#292524]'
                  : 'border-stone-300 bg-[#FDFCF8] text-transparent group-hover:border-[#FFB7B2]'
              }`}
            >
              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#78716C]">
              <span className="tabular-nums font-medium text-[#292524]">
                {task.startTime} – {task.endTime}
              </span>
              <span aria-hidden="true">·</span>
              <span>{task.subject}</span>
              <span aria-hidden="true">·</span>
              <span className={meta.textClass}>{meta.label}</span>
            </div>
            <h3
              className={`mt-1 text-[16px] leading-snug font-medium text-[#292524] ${
                task.completed ? 'line-through decoration-stone-400 text-[#78716C]' : ''
              }`}
            >
              {task.title}
            </h3>
            {task.description && (
              <p className="mt-1 text-sm leading-relaxed text-[#78716C]">{task.description}</p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {isConfirming ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleDeleteBloco(task.id)}
                  className="h-8 rounded-full bg-[#FFE4E1] px-3 text-xs font-medium text-[#7C3E3B]"
                >
                  Excluir
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTaskId(null)}
                  className="h-8 rounded-full bg-stone-100 px-3 text-xs font-medium text-[#78716C]"
                >
                  Não
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSlotPreset(null);
                    setEditingTask(task);
                    setTaskModalOpen(true);
                  }}
                  aria-label={`Editar "${task.title}"`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-stone-100 hover:text-[#292524]"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTaskId(task.id)}
                  aria-label={`Excluir "${task.title}"`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-[#FFE4E1]/70 hover:text-[#7C3E3B]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F3EFE8] pb-28 sm:pb-24">
      <div
        aria-hidden="true"
        className="animate-float-blob pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full bg-[#FFE4E1]/40 blur-[100px]"
      />
      <div
        aria-hidden="true"
        className="animate-float-blob-delayed pointer-events-none fixed top-40 -right-24 h-80 w-80 rounded-full bg-[#E6E6FA]/45 blur-[100px]"
      />

      {/* Sticky Floating Top Pill Header */}
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4 sm:pt-4">
        <div className="glass-bar mx-auto max-w-7xl rounded-[1.75rem] px-3 sm:rounded-full sm:px-4">
          <div className="flex h-14 items-center justify-between gap-2 sm:gap-3">
            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-[#78716C] transition-colors hover:bg-stone-100 hover:text-[#292524]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Início</span>
              </button>
              <span className="flex items-center gap-2 whitespace-nowrap text-sm font-medium text-[#292524]">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FFB7B2]">
                  <span className="h-2 w-2 rounded-full bg-white" />
                </span>
                <span>Painel da Mentora</span>
              </span>
            </div>

            {/* Desktop Inline Top Topic Pills */}
            <nav
              aria-label="Navegação do painel da mentora"
              className="glass-pill-rail hidden items-center gap-1 rounded-full p-1 lg:flex"
            >
              {MENTOR_TOPICS.map((topic) => {
                const isActive = activeTopic === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setActiveTopic(topic.id)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-all xl:px-3.5 ${
                      isActive
                        ? 'bg-[#292524] text-white shadow-soft'
                        : 'text-[#78716C] hover:bg-stone-100/80 hover:text-[#292524]'
                    }`}
                  >
                    {topic.id === 'visao-geral' && <LayoutDashboard className="h-3.5 w-3.5" />}
                    {topic.id === 'alunos' && <Users className="h-3.5 w-3.5" />}
                    {topic.id === 'cronogramas' && <CalendarDays className="h-3.5 w-3.5" />}
                    {topic.id === 'simulados' && <Award className="h-3.5 w-3.5" />}
                    {topic.id === 'redacoes' && <Feather className="h-3.5 w-3.5" />}
                    <span>{topic.shortLabel}</span>
                  </button>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setMediaModalOpen(true)}
                title="Gerenciar fotos de perfil e da página inicial"
                aria-label="Gerenciar fotos do site"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-stone-200 bg-white px-2.5 text-xs font-medium text-[#292524] transition-colors hover:border-[#FFB7B2] hover:bg-[#FFE4E1]/25 sm:h-10 sm:px-3.5"
              >
                <span className="h-5 w-5 shrink-0 overflow-hidden rounded-full bg-[#FFE4E1]/60 ring-1 ring-stone-200/70">
                  <img
                    src={mentorPhotoUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    style={getMediaTransformStyle(siteMedia.perfil, 50, 20)}
                  />
                </span>
                <Camera className="h-3.5 w-3.5 text-[#78716C]" />
                <span>Fotos</span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#292524] px-3.5 text-xs font-medium text-white transition-colors hover:bg-stone-700 disabled:opacity-70 sm:h-10 sm:px-4"
              >
                {signingOut ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">Sair</span>
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Scrollable Topic Pills */}
          <nav
            aria-label="Tópicos do painel da mentora"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-stone-200/50 py-2 lg:hidden"
          >
            {MENTOR_TOPICS.map((topic) => {
              const isActive = activeTopic === topic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setActiveTopic(topic.id)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-[#292524] text-white shadow-soft'
                      : 'bg-[#FDFCF8] text-[#78716C] ring-1 ring-stone-200/70 hover:text-[#292524]'
                  }`}
                >
                  {topic.id === 'visao-geral' && <LayoutDashboard className="h-3.5 w-3.5" />}
                  {topic.id === 'alunos' && <Users className="h-3.5 w-3.5" />}
                  {topic.id === 'cronogramas' && <CalendarDays className="h-3.5 w-3.5" />}
                  {topic.id === 'simulados' && <Award className="h-3.5 w-3.5" />}
                  {topic.id === 'redacoes' && <Feather className="h-3.5 w-3.5" />}
                  <span>{topic.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 pt-7 sm:px-6 sm:pt-10">
        {/* Contextual Calm Page Greeting */}
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-[clamp(1.9rem,3.6vw,2.6rem)] leading-tight font-normal tracking-[-0.025em] text-[#292524]">
              {activeTopic === 'visao-geral' && (
                <>
                  Olá, <span className="font-hand text-[1.28em] text-[#D97872]">Amanda</span>
                </>
              )}
              {activeTopic === 'alunos' && 'Alunos & Vínculos'}
              {activeTopic === 'cronogramas' && 'Cronogramas'}
              {activeTopic === 'simulados' && 'Simulados & Erros'}
              {activeTopic === 'redacoes' && 'Redações'}
            </h1>
            <p className="mt-1 text-sm text-[#78716C]">
              {activeTopic === 'visao-geral' &&
                'Acompanhamento comparativo da turma em simulados, redações e aderência semanal.'}
              {activeTopic === 'alunos' &&
                'Gerencie cadastros, status de acompanhamento e acesse a visão isolada de cada mentorado.'}
              {activeTopic === 'cronogramas' &&
                'Edite blocos e a grade semanal sincronizada de segunda a domingo, das 06:00 às 22:00.'}
              {activeTopic === 'simulados' &&
                'Consulte faixas por área, lance resultados semanais e acompanhe a revisão obrigatória de erros.'}
              {activeTopic === 'redacoes' &&
                'Corrija redações, registre notas por competência C1–C5 e acompanhe a evolução.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {activeTopic !== 'visao-geral' && activeTopic !== 'alunos' && selectedMentorado && (
              <button
                type="button"
                onClick={() => setPreviewAsStudent(true)}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-stone-200 bg-white px-4 text-xs font-medium text-[#292524] shadow-soft transition-colors hover:bg-stone-50"
              >
                <Eye className="h-3.5 w-3.5 text-[#78716C]" />
                Ver como aluno
              </button>
            )}
            {(activeTopic === 'visao-geral' || activeTopic === 'alunos') && (
              <button
                type="button"
                onClick={() => {
                  setEditingMentorado(null);
                  setMentoradoModalOpen(true);
                }}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#292524] px-6 text-sm font-medium text-white shadow-soft transition-transform hover:scale-[1.02]"
              >
                <UserPlus className="h-4 w-4" />
                Novo aluno
              </button>
            )}
          </div>
        </div>

        {statusNotice && (
          <p
            role="status"
            className="mb-5 rounded-2xl bg-[#E8EFE8] px-5 py-3 text-sm font-medium text-[#3F513F]"
          >
            {statusNotice}
          </p>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="mb-5 rounded-2xl bg-[#FFE4E1]/75 px-5 py-3 text-sm text-[#7C3E3B]"
          >
            {errorMessage}
          </p>
        )}

        {/* TOPIC 1: VISÃO GERAL (Multi-Student Analytics) */}
        {activeTopic === 'visao-geral' && (
          <MentorVisaoGeralSection
            snapshots={turmaSnapshots}
            loading={loadingRoster || loadingTurma}
            errorMessage={turmaError}
            onRefresh={() => void refreshTurma(mentorados)}
            onOpenCronograma={(alunoId) => openStudentTopic(alunoId, 'cronogramas')}
            onOpenSimulados={(alunoId) => openStudentTopic(alunoId, 'simulados')}
            onOpenRedacoes={(alunoId) => openStudentTopic(alunoId, 'redacoes')}
            onPreviewStudent={openStudentPreview}
            onGoToAlunos={() => setActiveTopic('alunos')}
            onNewStudent={() => {
              setEditingMentorado(null);
              setMentoradoModalOpen(true);
            }}
          />
        )}

        {/* TOPIC 2: ALUNOS & VÍNCULOS */}
        {activeTopic === 'alunos' && (
          <section className="space-y-5">
            <div className="flex flex-col justify-between gap-3 rounded-[2rem] bg-white p-4 shadow-soft sm:flex-row sm:items-center sm:px-6">
              <div className="relative flex-1 sm:max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Buscar por nome, e-mail ou meta..."
                  className="h-10 w-full rounded-full border border-stone-200/80 bg-[#FDFCF8] pr-4 pl-10 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
                />
              </div>
              <p className="text-xs text-[#78716C] tabular-nums">
                {mentorados.filter((m) => m.status === 'ativo').length} ativos · {mentorados.length}{' '}
                {mentorados.length === 1 ? 'cadastrado' : 'cadastrados'}
              </p>
            </div>

            {loadingRoster ? (
              <div className="flex items-center justify-center rounded-[2.25rem] bg-white py-20 shadow-soft">
                <Loader2 className="h-6 w-6 animate-spin text-[#FFB7B2]" />
              </div>
            ) : filteredMentorados.length === 0 ? (
              <div className="rounded-[2.5rem] bg-white px-6 py-20 text-center shadow-soft">
                <p className="font-hand text-4xl text-stone-400">
                  {mentorados.length === 0 ? 'nenhum aluno ainda' : 'nada encontrado'}
                </p>
                <p className="mx-auto mt-3 max-w-md text-sm text-[#78716C]">
                  {mentorados.length === 0
                    ? 'Cadastre seu primeiro mentorado pelo e-mail para liberar o cronograma, simulados e redações.'
                    : 'Tente buscar por outro nome, e-mail ou meta.'}
                </p>
                {mentorados.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMentorado(null);
                      setMentoradoModalOpen(true);
                    }}
                    className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#FFB7B2] px-6 text-sm font-medium text-[#292524] shadow-soft hover:bg-[#FFA6A0]"
                  >
                    <UserPlus className="h-4 w-4" />
                    Criar primeiro aluno
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredMentorados.map((aluno) => {
                  const color = studentColorMap[aluno.id];
                  const snap = turmaSnapshots.find((s) => s.aluno.id === aluno.id);
                  const confirming = confirmDeleteStudentId === aluno.id;
                  const toggling = togglingStatusId === aluno.id;

                  return (
                    <article
                      key={aluno.id}
                      className="flex flex-col justify-between rounded-[2rem] bg-white p-5 shadow-soft transition-all hover:-translate-y-0.5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full"
                              style={{ backgroundColor: color?.strokeHex ?? '#D97872' }}
                            />
                            <div className="min-w-0">
                              <h2 className="truncate text-base font-medium text-[#292524]">
                                {aluno.nome}
                              </h2>
                              <p className="truncate text-xs text-[#78716C]">{aluno.email}</p>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              aluno.status === 'ativo'
                                ? 'bg-[#E8EFE8] text-[#2F4A32]'
                                : 'bg-stone-100 text-stone-500'
                            }`}
                          >
                            {aluno.status === 'ativo' ? 'Ativo' : 'Pausado'}
                          </span>
                        </div>

                        {aluno.meta && (
                          <p className="mt-3 text-xs font-medium text-[#574E6B]">{aluno.meta}</p>
                        )}
                        {aluno.focoSemanal && (
                          <p className="mt-1 line-clamp-2 text-xs text-[#78716C]">
                            {aluno.focoSemanal}
                          </p>
                        )}

                        {snap && (
                          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[#FDFCF8] p-3 text-center">
                            <div>
                              <p className="text-[10px] text-[#78716C]">Aderência</p>
                              <p className="text-sm font-medium tabular-nums text-[#292524]">
                                {snap.aderenciaPercent}%
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[#78716C]">Simulados</p>
                              <p className="text-sm font-medium tabular-nums text-[#292524]">
                                {snap.simulados.length}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[#78716C]">Redação</p>
                              <p className="text-sm font-medium tabular-nums text-[#292524]">
                                {snap.latestRedacao ? snap.latestRedacao.notaTotal : '—'}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 space-y-2.5 border-t border-stone-100 pt-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => openStudentTopic(aluno.id, 'cronogramas')}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#FDFCF8] px-3 text-xs font-medium text-[#292524] ring-1 ring-stone-200 hover:bg-[#FFB7B2]/35 hover:ring-[#FFB7B2]"
                          >
                            <CalendarDays className="h-3.5 w-3.5 text-[#78716C]" />
                            Cronograma
                          </button>
                          <button
                            type="button"
                            onClick={() => openStudentTopic(aluno.id, 'simulados')}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#FDFCF8] px-3 text-xs font-medium text-[#292524] ring-1 ring-stone-200 hover:bg-stone-100"
                          >
                            <Award className="h-3.5 w-3.5 text-[#78716C]" />
                            Simulados
                          </button>
                          <button
                            type="button"
                            onClick={() => openStudentTopic(aluno.id, 'redacoes')}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#FDFCF8] px-3 text-xs font-medium text-[#292524] ring-1 ring-stone-200 hover:bg-stone-100"
                          >
                            <Feather className="h-3.5 w-3.5 text-[#78716C]" />
                            Redações
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openStudentPreview(aluno.id)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#EFEDF4] px-3 text-[11px] font-medium text-[#4E4661] transition-colors hover:bg-[#E2DEEC]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Ver como aluno
                          </button>

                          <div className="flex items-center gap-1">
                            {confirming ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMentorado(aluno.id)}
                                  className="h-8 rounded-full bg-[#FFE4E1] px-3 text-[11px] font-medium text-[#7C3E3B]"
                                >
                                  Remover
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStudentId(null)}
                                  className="h-8 rounded-full bg-stone-100 px-3 text-[11px] text-[#78716C]"
                                >
                                  Não
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleMentoradoStatus(aluno)}
                                  disabled={toggling}
                                  title={
                                    aluno.status === 'ativo' ? 'Pausar aluno' : 'Ativar aluno'
                                  }
                                  aria-label={
                                    aluno.status === 'ativo'
                                      ? `Pausar ${aluno.nome}`
                                      : `Ativar ${aluno.nome}`
                                  }
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#78716C] transition-colors hover:bg-stone-100 hover:text-[#292524] disabled:opacity-50"
                                >
                                  {toggling ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : aluno.status === 'ativo' ? (
                                    <PauseCircle className="h-4 w-4" />
                                  ) : (
                                    <PlayCircle className="h-4 w-4 text-[#5F8762]" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMentorado(aluno);
                                    setMentoradoModalOpen(true);
                                  }}
                                  aria-label={`Editar ${aluno.nome}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#78716C] transition-colors hover:bg-stone-100 hover:text-[#292524]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStudentId(aluno.id)}
                                  aria-label={`Remover ${aluno.nome}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#78716C] transition-colors hover:bg-[#FFE4E1]/70 hover:text-[#7C3E3B]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TOPICS 3, 4, 5: PER-STUDENT WORKSPACES (Cronogramas, Simulados & Erros, Redações) */}
        {(activeTopic === 'cronogramas' ||
          activeTopic === 'simulados' ||
          activeTopic === 'redacoes') && (
          <div className="space-y-6">
            {/* Compact Student Selector Strip */}
            <section className="rounded-[2rem] bg-white p-4 shadow-soft sm:px-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="text-xs font-medium text-[#78716C]">
                  Aluno selecionado ({mentorados.length})
                </p>
                <div className="flex items-center gap-2">
                  {mentorados.length > 5 && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                      <input
                        type="search"
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        placeholder="Filtrar aluno..."
                        className="h-8 w-44 rounded-full border border-stone-200 bg-[#FDFCF8] pr-3 pl-8 text-xs text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMentorado(null);
                      setMentoradoModalOpen(true);
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#FFE4E1]/75 px-3 text-xs font-medium text-[#7C3E3B] hover:bg-[#FFB7B2]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Novo
                  </button>
                </div>
              </div>

              {loadingRoster ? (
                <div className="mt-3 flex items-center gap-2 text-xs text-[#78716C]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#FFB7B2]" />
                  Carregando mentorados...
                </div>
              ) : filteredMentorados.length === 0 ? (
                <p className="mt-3 text-xs text-[#78716C]">
                  Nenhum aluno encontrado. Cadastre um aluno para começar.
                </p>
              ) : (
                <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto pb-1">
                  {filteredMentorados.map((aluno) => {
                    const active = aluno.id === selectedMentoradoId;
                    const color = studentColorMap[aluno.id];
                    return (
                      <button
                        key={aluno.id}
                        type="button"
                        onClick={() => setSelectedMentoradoId(aluno.id)}
                        className={`inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-xs font-medium transition-all ${
                          active
                            ? 'border-[#292524] bg-[#292524] text-white shadow-soft'
                            : 'border-stone-200/80 bg-[#FDFCF8] text-[#292524] hover:border-stone-300'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: active ? '#FFB7B2' : color?.strokeHex ?? '#D97872',
                          }}
                        />
                        <span>{aluno.nome}</span>
                        {aluno.status !== 'ativo' && (
                          <span
                            className={`text-[10px] ${
                              active ? 'text-stone-300' : 'text-stone-400'
                            }`}
                          >
                            (pausado)
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {!selectedMentorado ? (
              <div className="rounded-[2.5rem] bg-white px-6 py-20 text-center shadow-soft">
                <p className="font-hand text-4xl text-stone-400">pronto para começar</p>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#78716C]">
                  Cadastre ou selecione um aluno acima para gerenciar o cronograma, os simulados e
                  as redações.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMentorado(null);
                    setMentoradoModalOpen(true);
                  }}
                  className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#FFB7B2] px-7 text-sm font-medium text-[#292524] shadow-soft hover:bg-[#FFA6A0]"
                >
                  <UserPlus className="h-4 w-4" />
                  Vincular primeiro aluno
                </button>
              </div>
            ) : activeTopic === 'simulados' ? (
              <SimuladosFaixasSection
                alunoNome={selectedMentorado.nome}
                actorRole="mentora"
                simulados={simulados}
                loading={loadingSimulados}
                errorMessage={simuladosError}
                onSaveSimulado={handleSaveSimulado}
                onDeleteSimulado={handleDeleteSimulado}
              />
            ) : activeTopic === 'redacoes' ? (
              <RedacaoSection
                alunoNome={selectedMentorado.nome}
                actorRole="mentora"
                redacoes={redacoes}
                loading={loadingRedacoes}
                errorMessage={redacoesError}
                onSaveRedacao={handleSaveRedacao}
                onDeleteRedacao={handleDeleteRedacao}
              />
            ) : (
              <>
                {/* Selected student summary card for Cronogramas */}
                <section className="rounded-[2.25rem] bg-white p-6 shadow-soft sm:p-7">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <p className="flex items-center gap-2 text-xs text-[#78716C]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              studentColorMap[selectedMentorado.id]?.strokeHex ?? '#D97872',
                          }}
                        />
                        <span>Cronograma semanal · {selectedMentorado.email}</span>
                      </p>
                      <h2 className="mt-1 text-2xl font-medium tracking-tight text-[#292524]">
                        {selectedMentorado.nome}
                      </h2>
                      {selectedMentorado.focoSemanal && (
                        <p className="mt-1 text-sm text-[#78716C]">
                          {selectedMentorado.focoSemanal}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSlotPreset(null);
                        setEditingTask(null);
                        setTaskModalOpen(true);
                      }}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-full bg-[#FFB7B2] px-5 text-xs font-medium text-[#292524] shadow-soft transition-colors hover:bg-[#FFA6A0] sm:self-auto"
                    >
                      <Plus className="h-4 w-4" />
                      Novo bloco
                    </button>
                  </div>

                  <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
                    <div className="rounded-3xl bg-[#FDFCF8] p-4">
                      <p className="text-xs text-[#78716C]">Blocos</p>
                      <p className="mt-1 text-2xl font-normal tabular-nums text-[#292524]">
                        {totalCount}
                      </p>
                    </div>
                    <div className="rounded-3xl bg-[#E8EFE8]/85 p-4">
                      <p className="text-xs text-[#4F614F]">Concluídas</p>
                      <p className="mt-1 text-2xl font-normal tabular-nums text-[#292524]">
                        {completedCount}
                      </p>
                    </div>
                    <div className="rounded-3xl bg-[#EFEDF4] p-4">
                      <p className="text-xs text-[#574E6B]">Progresso</p>
                      <p className="mt-1 text-2xl font-normal tabular-nums text-[#292524]">
                        {progressPercent}%
                      </p>
                    </div>
                  </div>

                  {/* Quick 4-area belt summary side-by-side */}
                  <div className="mt-5 border-t border-stone-100 pt-4">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
                        <Award className="h-3.5 w-3.5 text-[#D97872]" />
                        Faixas atuais nas 4 áreas
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTopic('simulados')}
                        className="text-xs font-medium text-[#292524] underline decoration-[#FFB7B2] underline-offset-4 hover:text-[#D97872]"
                      >
                        Abrir simulados
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {areaSummaries.map(({ area, latestValue, faixaProgress }) => (
                        <button
                          key={area.key}
                          type="button"
                          onClick={() => setActiveTopic('simulados')}
                          className="flex flex-col items-start rounded-2xl bg-[#FDFCF8] px-3 py-2.5 text-left ring-1 ring-stone-200/60 transition-colors hover:bg-stone-50"
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span className={`text-[11px] font-medium ${area.accentTextClass}`}>
                              {area.label}
                            </span>
                            <span className="text-xs font-medium tabular-nums text-[#292524]">
                              {latestValue !== null ? `${latestValue}/45` : '—'}
                            </span>
                          </div>
                          {faixaProgress ? (
                            <span
                              className={`mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-0 text-[10px] font-medium ${faixaProgress.current.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${faixaProgress.current.dotClass}`}
                              />
                              {faixaProgress.current.shortLabel}
                            </span>
                          ) : (
                            <span className="mt-1.5 text-[10px] text-stone-400">Sem registro</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                <GoogleCalendarSyncCard
                  alunoId={selectedMentorado.id}
                  alunoNome={selectedMentorado.nome}
                  blocos={blocos}
                  onSyncStateChange={setCalendarSession}
                />

                {loadingBlocos ? (
                  <div className="flex items-center justify-center rounded-[2.25rem] bg-white py-16 shadow-soft">
                    <Loader2 className="h-6 w-6 animate-spin text-[#FFB7B2]" />
                  </div>
                ) : (
                  <>
                    {/* Day filter tabs */}
                    <section className="space-y-4">
                      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                        {DAYS_OF_WEEK.map((day) => {
                          const active = selectedDay === day.key;
                          const counts = dayCounts[day.key];
                          return (
                            <button
                              key={day.key}
                              type="button"
                              onClick={() => setSelectedDay(day.key)}
                              className={`inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-medium transition-all ${
                                active
                                  ? 'bg-[#292524] text-white shadow-soft'
                                  : 'bg-white text-[#78716C] shadow-soft hover:text-[#292524]'
                              }`}
                            >
                              <span>{day.shortLabel}</span>
                              {counts.total > 0 && (
                                <span
                                  className={`text-xs tabular-nums ${
                                    active ? 'text-stone-300' : 'text-stone-400'
                                  }`}
                                >
                                  {counts.done}/{counts.total}
                                </span>
                              )}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setSelectedDay('todos')}
                          className={`inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition-all ${
                            selectedDay === 'todos'
                              ? 'bg-[#FFB7B2] text-[#292524] shadow-soft'
                              : 'bg-white text-[#78716C] shadow-soft hover:text-[#292524]'
                          }`}
                        >
                          Semana toda
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center gap-1 rounded-full bg-stone-100/90 p-1">
                          {(
                            [
                              { id: 'todas', label: 'Todas' },
                              { id: 'pendentes', label: 'Pendentes' },
                              { id: 'concluidas', label: 'Concluídas' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setStatusFilter(opt.id)}
                              className={`h-8 rounded-full px-3.5 text-xs font-medium transition-colors ${
                                statusFilter === opt.id
                                  ? 'bg-white text-[#292524] shadow-soft'
                                  : 'text-[#78716C] hover:text-[#292524]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        {blocos.length === 0 && (
                          <button
                            type="button"
                            onClick={() => void handleSeedStarter()}
                            disabled={seeding}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#E8EFE8] px-4 text-xs font-medium text-[#3F513F] hover:bg-[#DAE5DA] disabled:opacity-60"
                          >
                            {seeding ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CalendarDays className="h-3.5 w-3.5" />
                            )}
                            Carregar semana modelo
                          </button>
                        )}
                      </div>
                    </section>

                    {/* Block List */}
                    <section className="space-y-3">
                      {visibleBlocos.length === 0 ? (
                        <div className="rounded-[2rem] bg-white px-6 py-10 text-center shadow-soft">
                          <p className="text-sm text-[#78716C]">
                            Nenhum bloco cadastrado neste filtro. Clique em “Novo bloco” ou escolha
                            um horário livre na grade abaixo.
                          </p>
                        </div>
                      ) : (
                        visibleBlocos.map(renderBlocoRow)
                      )}
                    </section>

                    {/* Full Monday–Sunday Hourly Calendar (06:00–22:00) synced bidirectionally */}
                    <WeeklyOverviewGrid
                      tasks={blocos}
                      editable
                      undoLabel={undoStack.length > 0 ? undoStack[undoStack.length - 1].label : null}
                      onSelectTask={(task) => {
                        setSlotPreset(null);
                        setEditingTask(task);
                        setTaskModalOpen(true);
                      }}
                      onSelectEmptySlot={(day, startTime, endTime) => {
                        setEditingTask(null);
                        setSlotPreset({ day, startTime, endTime });
                        setTaskModalOpen(true);
                      }}
                      onMoveOrResizeTask={(task, next, kind) =>
                        void handleMoveOrResizeTask(task, next, kind)
                      }
                      onToggleTaskComplete={(task) => void handleToggleComplete(task)}
                      onDuplicateTask={(task) => void handleDuplicateBloco(task, true)}
                      onDeleteTask={(task) => void handleDeleteBloco(task.id)}
                      onCopyDay={(sourceDay, targetDay) => void handleCopyDay(sourceDay, targetDay)}
                      onClearDay={(day) => void handleClearDay(day)}
                      onUndo={() => void handleUndo()}
                    />
                  </>
                )}
              </>
            )}
          </div>
        )}
      </main>

      <TaskModal
        open={taskModalOpen}
        defaultDay={slotPreset?.day ?? (selectedDay === 'todos' ? 'seg' : selectedDay)}
        defaultStartTime={slotPreset?.startTime}
        defaultEndTime={slotPreset?.endTime}
        editingTask={editingTask}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
          setSlotPreset(null);
        }}
        onSave={handleSaveBloco}
        onDuplicate={(task, nextDay) => handleDuplicateBloco(task, nextDay)}
        onDelete={(task) => handleDeleteBloco(task.id)}
        onToggleComplete={(task) => handleToggleComplete(task)}
      />

      <MentoradoModal
        open={mentoradoModalOpen}
        editingMentorado={editingMentorado}
        onClose={() => {
          setMentoradoModalOpen(false);
          setEditingMentorado(null);
        }}
        onSave={handleSaveMentorado}
      />

      <SiteMediaModal
        open={mediaModalOpen}
        mentorUid={user.uid}
        mentorPhotoFallback={mentorPhotoUrl}
        siteMedia={siteMedia}
        onClose={() => setMediaModalOpen(false)}
        onMediaSaved={(slotId, url) => {
          if (slotId === 'perfil' && url) {
            onMentorPhotoUpdated(url);
          }
          showNotice(
            slotId === 'perfil'
              ? 'Foto de perfil sincronizada no painel e na página inicial.'
              : 'Mídia da página inicial atualizada em tempo real.',
          );
        }}
      />
    </div>
  );
}
