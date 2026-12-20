import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CalendarDays,
  Camera,
  Check,
  Download,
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
  Share,
  Trash2,
  UserPlus,
  Users,
  X,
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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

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

function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  );
}

function isIosSafariDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebKit = /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isWebKit;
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

  // PWA install shortcut state
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isStandaloneDisplayMode());
  const [showIosInstallModal, setShowIosInstallModal] = useState(false);
  const [installingPwa, setInstallingPwa] = useState(false);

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

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncInstalledState = () => {
      const installed = isStandaloneDisplayMode();
      setIsInstalled(installed);
      if (installed) {
        setDeferredPrompt(null);
        setShowIosInstallModal(false);
      }
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIosInstallModal(false);
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    syncInstalledState();

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery.addEventListener('change', syncInstalledState);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery.removeEventListener('change', syncInstalledState);
    };
  }, []);

  const handleInstallClick = async () => {
    if (isInstalled) return;
    setErrorMessage('');

    if (deferredPrompt) {
      setInstallingPwa(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDeferredPrompt(null);
        }
      } catch {
        setShowIosInstallModal(true);
      } finally {
        setInstallingPwa(false);
      }
      return;
    }

    setShowIosInstallModal(true);
  };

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
          setSelectedMentoradoId((prev) => (prev && list.some((m) => m.id === prev) ? prev : list[0].id));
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
                    setEditingTask
