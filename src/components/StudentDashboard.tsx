import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CalendarDays,
  Check,
  Download,
  Feather,
  LayoutDashboard,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
  Share,
  Timer,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CATEGORY_META,
  DAYS_OF_WEEK,
  SOCIAL_LINKS,
  type DayKey,
  type Mentorado,
  type RedacaoRegistro,
  type RedacaoSaveInput,
  type ScheduleTask,
  type SimuladoRegistro,
  type SimuladoSaveInput,
  type Usuario,
} from '../types';
import {
  logUsuarioFocusSession,
  resolveStudentMentorado,
  subscribeBlocos,
  toggleBlocoCompleted,
  updateUsuarioGoal,
} from '../services/mentoriaService';
import {
  saveSimuladoSemanal,
  subscribeSimulados,
} from '../services/simuladosService';
import {
  deleteRedacaoSemanal,
  saveRedacaoSemanal,
  subscribeRedacoes,
} from '../services/redacoesService';
import { reloadCurrentUser, sendVerificationLink, signOutUser } from '../services/authService';
import { PomodoroTimer } from './PomodoroTimer';
import { WeeklyOverviewGrid } from './WeeklyOverviewGrid';
import { TaskDetailModal } from './TaskDetailModal';
import { WhatsAppIcon } from './SocialLinks';
import { SimuladosFaixasSection } from './SimuladosFaixasSection';
import { RedacaoSection } from './RedacaoSection';
import {
  StudentPanoramaSection,
  type StudentTopicKey,
} from './StudentPanoramaSection';
import { GoogleCalendarSyncCard } from './GoogleCalendarSyncCard';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface StudentDashboardProps {
  user: User;
  usuario: Usuario;
  previewMentorado?: Mentorado;
  onExitPreview?: () => void;
  onUserRefreshed: (user: User) => void;
  onBackToHome: () => void;
  onSignedOut: () => void;
}

type DaySelection = DayKey | 'todos';
type StatusFilter = 'todas' | 'pendentes' | 'concluidas';

function getCurrentDayKey(): DayKey {
  const jsDay = new Date().getDay();
  return (['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'] as DayKey[])[jsDay] ?? 'seg';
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

export function StudentDashboard({
  user,
  usuario,
  previewMentorado,
  onExitPreview,
  onUserRefreshed,
  onBackToHome,
  onSignedOut,
}: StudentDashboardProps) {
  const isPreview = Boolean(previewMentorado);

  const [mentorado, setMentorado] = useState<Mentorado | null>(previewMentorado ?? null);
  const [blocos, setBlocos] = useState<ScheduleTask[]>([]);
  const [simulados, setSimulados] = useState<SimuladoRegistro[]>([]);
  const [loadingSimulados, setLoadingSimulados] = useState(true);
  const [simuladosError, setSimuladosError] = useState('');

  const [redacoes, setRedacoes] = useState<RedacaoRegistro[]>([]);
  const [loadingRedacoes, setLoadingRedacoes] = useState(true);
  const [redacoesError, setRedacoesError] = useState('');

  const [activeTopic, setActiveTopic] = useState<StudentTopicKey>('panorama');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');

  const [selectedDay, setSelectedDay] = useState<DaySelection>(getCurrentDayKey());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todas');
  const [detailTask, setDetailTask] = useState<ScheduleTask | null>(null);

  const [goalDraft, setGoalDraft] = useState(usuario.weeklyGoalLabel || '');
  const [weeklyGoalLabel, setWeeklyGoalLabel] = useState(
    usuario.weeklyGoalLabel || 'Constância com calma',
  );
  const [editingGoal, setEditingGoal] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);

  const [focusMinutes, setFocusMinutes] = useState(usuario.totalFocusMinutes ?? 0);
  const [focusSessions, setFocusSessions] = useState(usuario.totalFocusSessions ?? 0);

  const [resendingEmail, setResendingEmail] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  // PWA install shortcut state
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isStandaloneDisplayMode());
  const [showIosInstallModal, setShowIosInstallModal] = useState(false);
  const [installingPwa, setInstallingPwa] = useState(false);

  const isEmailVerified = isPreview || user.emailVerified;

  const firstName = useMemo(() => {
    const raw =
      previewMentorado?.nome || mentorado?.nome || usuario.nome || user.displayName || 'você';
    return raw.trim().split(' ')[0];
  }, [previewMentorado?.nome, mentorado?.nome, usuario.nome, user.displayName]);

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
    setActionError('');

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

  useEffect(() => {
    let active = true;
    let unsubscribeBlocos: (() => void) | null = null;
    let unsubscribeSimulados: (() => void) | null = null;
    let unsubscribeRedacoes: (() => void) | null = null;

    async function connect() {
      if (!isEmailVerified) {
        setLoading(false);
        setLoadingSimulados(false);
        setLoadingRedacoes(false);
        return;
      }

      setLoading(true);
      setLoadingSimulados(true);
      setLoadingRedacoes(true);
      setLoadError('');
      setSimuladosError('');
      setRedacoesError('');
      try {
        const linked = previewMentorado ?? (await resolveStudentMentorado(user));
        if (!active) return;
        setMentorado(linked);

        const alunoId = linked?.id ?? user.uid;
        unsubscribeBlocos = subscribeBlocos(
          alunoId,
          (liveBlocos) => {
            if (!active) return;
            setBlocos(liveBlocos);
            setLoadError('');
            setLoading(false);
          },
          () => {
            if (!active) return;
            setLoadError('Não conseguimos sincronizar seu cronograma agora.');
            setLoading(false);
          },
        );

        unsubscribeSimulados = subscribeSimulados(
          alunoId,
          (liveSimulados) => {
            if (!active) return;
            setSimulados(liveSimulados);
            setSimuladosError('');
            setLoadingSimulados(false);
          },
          () => {
            if (!active) return;
            setSimuladosError('Não conseguimos sincronizar seus simulados agora.');
            setLoadingSimulados(false);
          },
        );

        unsubscribeRedacoes = subscribeRedacoes(
          alunoId,
          (liveRedacoes) => {
            if (!active) return;
            setRedacoes(liveRedacoes);
            setRedacoesError('');
            setLoadingRedacoes(false);
          },
          () => {
            if (!active) return;
            setRedacoesError('Não conseguimos sincronizar suas redações agora.');
            setLoadingRedacoes(false);
          },
        );
      } catch (err) {
        if (!active) return;
        setLoadError('Não conseguimos abrir seu cronograma agora. Tente atualizar em instantes.');
        setLoading(false);
        setLoadingSimulados(false);
        setLoadingRedacoes(false);
        console.error(err);
      }
    }

    void connect();
    return () => {
      active = false;
      if (unsubscribeBlocos) unsubscribeBlocos();
      if (unsubscribeSimulados) unsubscribeSimulados();
      if (unsubscribeRedacoes) unsubscribeRedacoes();
    };
  }, [user, previewMentorado, isEmailVerified]);

  const totalCount = blocos.length;
  const completedCount = useMemo(() => blocos.filter((t) => t.completed).length, [blocos]);
  const progressPercent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  const visibleBlocos = useMemo(() => {
    return blocos.filter((task) => {
      const matchDay = selectedDay === 'todos' || task.day === selectedDay;
      const matchStatus =
        statusFilter === 'todas' ||
        (statusFilter === 'pendentes' ? !task.completed : task.completed);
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
    blocos.forEach((t) => {
      map[t.day].total += 1;
      if (t.completed) map[t.day].done += 1;
    });
    return map;
  }, [blocos]);

  const handleToggleComplete = async (task: ScheduleTask) => {
    setActionError('');
    const targetAlunoId = mentorado?.id ?? user.uid;
    const next = !task.completed;
    setBlocos((prev) =>
      prev.map((item) => (item.id === task.id ? { ...item, completed: next } : item)),
    );

    try {
      await toggleBlocoCompleted(targetAlunoId, task.id, next);
    } catch {
      setBlocos((prev) =>
        prev.map((item) => (item.id === task.id ? { ...item, completed: task.completed } : item)),
      );
      setActionError('Não foi possível salvar a conclusão agora. Tente novamente.');
    }
  };

  const handleSaveFocusMinutes = async (minutes: number) => {
    const saved = await logUsuarioFocusSession(user.uid, minutes);
    setFocusMinutes((prev) => prev + saved);
    setFocusSessions((prev) => prev + 1);
  };

  const handleSaveSimulado = async (
    input: SimuladoSaveInput,
    existingRecord: SimuladoRegistro | null,
  ) => {
    const targetAlunoId = mentorado?.id ?? user.uid;
    await saveSimuladoSemanal({
      alunoId: targetAlunoId,
      actorUid: user.uid,
      actorRole: 'aluno',
      input,
      existingRecord,
    });
  };

  const handleSaveRedacao = async (
    input: RedacaoSaveInput,
    existingRecord: RedacaoRegistro | null,
  ) => {
    const targetAlunoId = mentorado?.id ?? user.uid;
    await saveRedacaoSemanal({
      alunoId: targetAlunoId,
      actorUid: user.uid,
      actorRole: 'aluno',
      input,
      existingRecord,
    });
  };

  const handleDeleteRedacao = async (redacaoId: string) => {
    const targetAlunoId = mentorado?.id ?? user.uid;
    try {
      await deleteRedacaoSemanal(targetAlunoId, redacaoId);
    } catch {
      setRedacoesError('Não foi possível excluir esta redação agora.');
    }
  };

  const handleSaveGoal = async () => {
    if (!goalDraft.trim()) {
      setEditingGoal(false);
      return;
    }
    setSavingGoal(true);
    try {
      const saved = await updateUsuarioGoal(user.uid, goalDraft);
      setWeeklyGoalLabel(saved);
      setEditingGoal(false);
    } catch {
      setActionError('Não foi possível salvar sua intenção da semana.');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingEmail(true);
    setEmailFeedback('');
    try {
      await sendVerificationLink(user);
      setEmailFeedback('Enviamos um novo link de confirmação para o seu e-mail.');
    } catch {
      setEmailFeedback('Aguarde alguns instantes antes de pedir um novo link.');
    } finally {
      setResendingEmail(false);
    }
  };

  const handleCheckVerification = async () => {
    setCheckingEmail(true);
    setEmailFeedback('');
    try {
      const refreshed = await reloadCurrentUser();
      if (refreshed?.emailVerified) {
        onUserRefreshed(refreshed);
      } else {
        setEmailFeedback(
          'Ainda não recebemos a confirmação. Clique no link enviado ao seu e-mail e tente de novo.',
        );
      }
    } catch {
      setEmailFeedback('Não foi possível verificar agora.');
    } finally {
      setCheckingEmail(false);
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

  const renderTaskRow = (task: ScheduleTask) => {
    const meta = CATEGORY_META[task.category];
    return (
      <article
        key={task.id}
        className={`group rounded-3xl bg-white p-5 shadow-soft transition-all duration-300 sm:p-6 ${
          task.completed ? 'opacity-70' : 'opacity-100 hover:-translate-y-0.5'
        }`}
      >
        <div className="flex items-start gap-4">
          <button
            type="button"
            onClick={() => void handleToggleComplete(task)}
            aria-label={
              task.completed
                ? `Desmarcar "${task.title}" como concluída`
                : `Marcar "${task.title}" como concluída`
            }
            aria-pressed={task.completed}
            className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB7B2]"
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-300 ${
                task.completed
                  ? 'animate-check-pop border-[#FFB7B2] bg-[#FFB7B2] text-[#292524]'
                  : 'border-stone-300 bg-[#FDFCF8] text-transparent group-hover:border-[#FFB7B2]'
              }`}
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#78716C]">
              <span className="tabular-nums font-medium text-[#292524]">
                {task.startTime} – {task.endTime}
              </span>
              <span aria-hidden="true">·</span>
              <span>{task.subject}</span>
              <span aria-hidden="true">·</span>
              <span className={meta.textClass}>{meta.label}</span>
            </div>

            <h3
              className={`mt-1.5 text-[17px] leading-snug font-medium text-[#292524] transition-all ${
                task.completed ? 'line-through decoration-stone-400 text-[#78716C]' : ''
              }`}
            >
              {task.title}
            </h3>

            {task.description && (
              <p className="mt-1.5 text-sm leading-relaxed text-[#78716C]">{task.description}</p>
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

      {/* Preview banner when mentor inspects a student's isolated screen */}
      {isPreview && onExitPreview && (
        <div className="sticky top-0 z-40 flex items-center justify-center gap-3 bg-[#292524] px-4 py-2 text-xs text-white">
          <span>
            Pré-visualização isolada da área de{' '}
            <strong className="font-medium">{previewMentorado?.nome}</strong>
          </span>
          <button
            type="button"
            onClick={onExitPreview}
            className="rounded-full bg-[#FFB7B2] px-3 py-1 font-medium text-[#292524] transition-colors hover:bg-[#FFA6A0]"
          >
            Voltar ao painel da mentora
          </button>
        </div>
      )}

      {/* Top Floating Pill Navigation */}
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4 sm:pt-4">
        <div className="glass-bar mx-auto max-w-7xl rounded-[2rem] px-3 py-2 sm:rounded-full sm:px-4 sm:py-0">
          <div className="flex items-center justify-between gap-3 sm:h-14">
            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={isPreview && onExitPreview ? onExitPreview : onBackToHome}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-[#78716C] transition-colors hover:bg-stone-100 hover:text-[#292524]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">{isPreview ? 'Voltar' : 'Início'}</span>
              </button>
              <span className="flex items-center gap-2 whitespace-nowrap text-sm font-medium text-[#292524]">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FFB7B2]">
                  <span className="h-2 w-2 rounded-full bg-white" />
                </span>
                <span>Área do aluno</span>
              </span>
            </div>

            {/* Desktop inline topic pills */}
            {isEmailVerified && (
              <nav
                aria-label="Tópicos da Área do aluno"
                className="no-scrollbar hidden min-w-0 flex-1 items-center justify-center overflow-x-auto px-2 lg:flex"
              >
                <div className="glass-pill-rail inline-flex items-center gap-1 rounded-full p-1">
                  {(
                    [
                      { id: 'panorama', label: 'Panorama', icon: LayoutDashboard },
                      { id: 'cronograma', label: 'Cronograma semanal', icon: CalendarDays },
                      { id: 'simulados', label: 'Simulados & Revisões', icon: Award },
                      { id: 'redacao', label: 'Redação', icon: Feather },
                      { id: 'foco', label: 'Modo Foco', icon: Timer },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = activeTopic === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTopic(item.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-all ${
                          active
                            ? 'bg-[#292524] text-white shadow-soft'
                            : 'text-[#78716C] hover:bg-white hover:text-[#292524]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </nav>
            )}

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {!isInstalled && !isPreview && (
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  disabled={installingPwa}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FFB7B2]/80 bg-[#FFE4E1]/70 px-3 text-xs font-medium text-[#292524] transition-all hover:bg-[#FFB7B2]/45 disabled:opacity-70"
                  title="Instalar aplicativo no celular"
                >
                  {installingPwa ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5 text-[#C86660]" />
                  )}
                  <span className="hidden sm:inline">Instalar app</span>
                </button>
              )}

              <button
                type="button"
                onClick={isPreview && onExitPreview ? onExitPreview : handleSignOut}
                disabled={signingOut}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#292524] px-4 text-xs font-medium text-white transition-all hover:bg-stone-700 disabled:opacity-70"
              >
                {signingOut ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                {isPreview ? 'Fechar prévia' : 'Sair'}
              </button>
            </div>
          </div>

          {/* Mobile / Tablet horizontal scrolling topic pills */}
          {isEmailVerified && (
            <nav
              aria-label="Tópicos da Área do aluno"
              className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto border-t border-stone-200/50 pb-1 pt-2 lg:hidden"
            >
              {(
                [
                  { id: 'panorama', label: 'Panorama', icon: LayoutDashboard },
                  { id: 'cronograma', label: 'Cronograma semanal', icon: CalendarDays },
                  { id: 'simulados', label: 'Simulados & Revisões', icon: Award },
                  { id: 'redacao', label: 'Redação', icon: Feather },
                  { id: 'foco', label: 'Modo Foco', icon: Timer },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activeTopic === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTopic(item.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-all ${
                      active
                        ? 'bg-[#292524] text-white shadow-soft'
                        : 'bg-[#FDFCF8] text-[#78716C] ring-1 ring-stone-200/70 hover:text-[#292524]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pt-10 sm:px-6 sm:pt-14">
        {!isEmailVerified ? (
          <section className="mx-auto max-w-lg rounded-[2.5rem] bg-white p-8 text-center shadow-soft-lg sm:p-10">
            <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#E8EFE8] text-[#3F513F]">
              <MailCheck className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-medium tracking-tight text-[#292524]">
              Confirme seu e-mail para começar
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#78716C]">
              Enviamos um link de confirmação para{' '}
              <span className="font-medium text-[#292524]">{user.email}</span>. Assim que confirmar,
              mostramos seu cronograma aqui.
            </p>
            {emailFeedback && (
              <p className="mt-5 rounded-2xl bg-[#EFEDF4] px-4 py-3 text-xs text-[#4E4661]">
                {emailFeedback}
              </p>
            )}
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={handleCheckVerification}
                disabled={checkingEmail}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#292524] px-6 text-sm font-medium text-white disabled:opacity-70"
              >
                {checkingEmail ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Já confirmei meu e-mail
              </button>
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resendingEmail}
                className="inline-flex h-11 items-center justify-center rounded-full border border-stone-200 bg-white px-6 text-sm font-medium text-[#292524] disabled:opacity-70"
              >
                {resendingEmail ? 'Reenviando...' : 'Reenviar link'}
              </button>
            </div>
          </section>
        ) : (
          <>
            {actionError && (
              <p
                role="alert"
                className="mb-6 rounded-2xl bg-[#FFE4E1]/75 px-5 py-3 text-sm text-[#7C3E3B]"
              >
                {actionError}
              </p>
            )}

            {activeTopic === 'panorama' ? (
              <>
                {/* Welcome greeting */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div>
                    <h1 className="text-[clamp(2rem,4vw,3rem)] leading-[1.1] font-normal tracking-[-0.025em] text-[#292524]">
                      Olá,{' '}
                      <span className="font-hand text-[1.28em] text-[#D97872]">{firstName}</span>
                    </h1>

                    {mentorado?.focoSemanal && (
                      <p className="mt-2 max-w-xl rounded-2xl bg-[#E8EFE8]/65 px-4 py-2 text-xs leading-relaxed text-[#3F513F]">
                        Recado da mentora: {mentorado.focoSemanal}
                      </p>
                    )}

                    {!isPreview &&
                      (editingGoal ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            maxLength={120}
                            value={goalDraft}
                            onChange={(event) => setGoalDraft(event.target.value)}
                            placeholder="Qual é a sua intenção desta semana?"
                            className="h-9 rounded-full border border-stone-200 bg-white px-4 text-sm text-[#292524] focus:border-[#FFB7B2] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveGoal()}
                            disabled={savingGoal}
                            className="h-9 rounded-full bg-[#292524] px-4 text-xs font-medium text-white"
                          >
                            {savingGoal ? 'Salvando...' : 'Salvar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingGoal(false)}
                            className="h-9 px-2 text-xs text-[#78716C]"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <p className="mt-2 flex items-center gap-2 text-sm text-[#78716C]">
                          <span>
                            Intenção da semana:{' '}
                            <span className="text-[#292524]">{weeklyGoalLabel}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setGoalDraft(weeklyGoalLabel);
                              setEditingGoal(true);
                            }}
                            className="text-xs text-stone-400 underline underline-offset-4 hover:text-[#292524]"
                          >
                            editar
                          </button>
                        </p>
                      ))}
                  </div>
                </div>

                <StudentPanoramaSection
                  totalBlocos={totalCount}
                  completedBlocos={completedCount}
                  progressPercent={progressPercent}
                  focusMinutes={focusMinutes}
                  focusSessions={focusSessions}
                  simulados={simulados}
                  redacoes={redacoes}
                  loadingSimulados={loadingSimulados}
                  loadingRedacoes={loadingRedacoes}
                  onNavigateTopic={(topic) => {
                    setActiveTopic(topic);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              </>
            ) : activeTopic === 'simulados' ? (
              <SimuladosFaixasSection
                actorRole="aluno"
                simulados={simulados}
                loading={loadingSimulados}
                errorMessage={simuladosError}
                readOnlyPreview={isPreview}
                onSaveSimulado={handleSaveSimulado}
              />
            ) : activeTopic === 'redacao' ? (
              <RedacaoSection
                actorRole="aluno"
                redacoes={redacoes}
                loading={loadingRedacoes}
                errorMessage={redacoesError}
                readOnlyPreview={isPreview}
                onSaveRedacao={handleSaveRedacao}
                onDeleteRedacao={handleDeleteRedacao}
              />
            ) : activeTopic === 'foco' ? (
              <section aria-label="Modo Foco" className="space-y-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
                    <Timer className="h-3.5 w-3.5 text-[#D97872]" />
                    Ambiente silencioso de concentração
                  </p>
                  <h1 className="mt-1 text-2xl font-normal tracking-tight text-[#292524] sm:text-3xl">
                    Modo <span className="font-hand text-[1.28em] text-[#D97872]">Foco</span>

                  </h1>
                  <p className="mt-1 text-sm text-[#78716C]">
                    Cada ciclo concluído é salvo automaticamente no seu Panorama semanal.
                  </p>
                </div>

                <PomodoroTimer
                  tasks={blocos}
                  totalFocusMinutes={focusMinutes}
                  totalFocusSessions={focusSessions}
                  onSaveFocusMinutes={handleSaveFocusMinutes}
                />
              </section>
            ) : loading ? (
              <div className="mt-6 flex flex-col items-center justify-center rounded-[2.5rem] bg-white py-20 shadow-soft">
                <Loader2 className="h-7 w-7 animate-spin text-[#FFB7B2]" />
                <p className="mt-4 text-sm text-[#78716C]">Carregando seu cronograma...</p>
              </div>
            ) : loadError ? (
              <div className="mt-10 rounded-[2.5rem] bg-white p-10 text-center shadow-soft">
                <p className="text-sm text-[#7C3E3B]">{loadError}</p>
              </div>
            ) : blocos.length === 0 ? (
              <section className="mt-10 rounded-[2.5rem] bg-white px-6 py-16 text-center shadow-soft sm:px-12">
                <p className="font-hand text-4xl text-stone-400">quase pronto</p>
                <h2 className="mt-2 text-2xl font-normal tracking-tight text-[#292524]">
                  Seu cronograma está sendo preparado
                </h2>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#78716C]">
                  Assim que a Amanda publicar os blocos da sua semana para o e-mail{' '}
                  <span className="font-medium text-[#292524]">{user.email}</span>, eles aparecerão
                  automaticamente aqui.
                </p>
                <a
                  href={SOCIAL_LINKS.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#E8EFE8] px-6 text-sm font-medium text-[#292524] transition-colors hover:bg-[#DAE5DA]"
                >
                  <WhatsAppIcon className="h-4 w-4 text-[#3F513F]" />
                  Avisar a mentora no WhatsApp
                </a>
              </section>
            ) : (
              <>
                <div className="mb-5">
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E]">
                    <CalendarDays className="h-3.5 w-3.5 text-[#5F8762]" />
                    Lista de blocos e grade semanal sincronizada (06:00–22:00)
                  </p>
                  <h1 className="mt-1 text-2xl font-normal tracking-tight text-[#292524] sm:text-3xl">
                    Cronograma{' '}
                    <span className="font-hand text-[1.28em] text-[#D97872]">semanal</span>
                  </h1>
                </div>

                <div className="mb-5">
                  <GoogleCalendarSyncCard
                    alunoId={mentorado?.id ?? user.uid}
                    alunoNome={previewMentorado?.nome || mentorado?.nome || usuario.nome || firstName}
                    blocos={blocos}
                    readOnlyPreview={isPreview}
                  />
                </div>

                {/* Day tabs + Status filters */}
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
                          className={`inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-medium transition-all ${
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
                      className={`inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-full px-5 text-sm font-medium transition-all ${
                        selectedDay === 'todos'
                          ? 'bg-[#FFB7B2] text-[#292524] shadow-soft'
                          : 'bg-white text-[#78716C] shadow-soft hover:text-[#292524]'
                      }`}
                    >
                      Semana toda
                    </button>
                  </div>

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
                        className={`h-9 rounded-full px-4 text-xs font-medium transition-colors ${
                          statusFilter === opt.id
                            ? 'bg-white text-[#292524] shadow-soft'
                            : 'text-[#78716C] hover:text-[#292524]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Task List */}
                <section className="mt-6 space-y-3.5">
                  {visibleBlocos.length === 0 ? (
                    <div className="rounded-[2.25rem] bg-white px-6 py-12 text-center shadow-soft">
                      <p className="font-hand text-3xl text-stone-400">espaço livre</p>
                      <p className="mt-2 text-sm text-[#78716C]">
                        Nenhum bloco{' '}
                        {statusFilter === 'pendentes'
                          ? 'pendente'
                          : statusFilter === 'concluidas'
                            ? 'concluído'
                            : 'agendado'}{' '}
                        neste filtro.
                      </p>
                    </div>
                  ) : (
                    visibleBlocos.map(renderTaskRow)
                  )}
                </section>

                {/* Read-only + click-to-toggle synchronized weekly overview */}
                <WeeklyOverviewGrid
                  tasks={blocos}
                  editable={false}
                  onSelectTask={(task) => setDetailTask(task)}
                />
              </>
            )}
          </>
        )}
      </main>

      <TaskDetailModal
        task={detailTask}
        onClose={() => setDetailTask(null)}
        onToggleComplete={(task) => void handleToggleComplete(task)}
      />

      {showIosInstallModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#292524]/40 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="w-full max-w-sm rounded-[2rem] bg-white p-6 text-[#292524] shadow-soft-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/icon-192.png"
                  alt="Mentoria Amanda Medeiros"
                  className="h-11 w-11 rounded-2xl object-cover ring-1 ring-stone-200"
                />
                <div>
                  <h2 id="pwa-install-title" className="text-base font-medium">
                    Instalar aplicativo
                  </h2>
                  <p className="text-xs text-[#78716C]">Mentoria Amanda Medeiros</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIosInstallModal(false)}
                aria-label="Fechar instruções de instalação"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#78716C] hover:bg-stone-100 hover:text-[#292524]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#78716C]">
              {isIosSafariDevice()
                ? 'No iPhone ou iPad (Safari), adicione o portal à tela inicial em dois toques:'
                : 'Se o botão automático não abrir neste navegador, adicione o atalho pelo menu:'}
            </p>

            <ol className="mt-3 space-y-2.5 text-sm text-[#292524]">
              <li className="flex items-center gap-2.5 rounded-2xl bg-[#FDFCF8] px-3.5 py-2.5 ring-1 ring-stone-200/70">
                <Share className="h-4 w-4 shrink-0 text-[#D97872]" />
                <span>
                  Toque em <strong>Compartilhar</strong> (ou no menu <strong>⋮</strong> do navegador).
                </span>
              </li>
              <li className="flex items-center gap-2.5 rounded-2xl bg-[#FDFCF8] px-3.5 py-2.5 ring-1 ring-stone-200/70">
                <Download className="h-4 w-4 shrink-0 text-[#5F8762]" />
                <span>
                  Escolha <strong>Adicionar à Tela de Início</strong> / <strong>Instalar app</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosInstallModal(false)}
              className="mt-5 h-10 w-full rounded-full bg-[#292524] text-sm font-medium text-white hover:bg-stone-700"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
