import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarCheck2,
  CalendarPlus,
  Check,
  Download,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { ScheduleTask } from '../types';
import {
  clearGoogleCalendarToken,
  connectGoogleCalendar,
  getGoogleCalendarEmail,
  getGoogleCalendarToken,
} from '../services/authService';
import {
  CalendarApiError,
  GOOGLE_CALENDAR_NAME,
  REMINDER_OPTIONS,
  loadCalendarPrefs,
  saveCalendarPrefs,
  syncBlocosToGoogleCalendar,
  type ReminderMinutes,
} from '../services/googleCalendarService';
import { batchLinkBlocosGoogleEvents } from '../services/mentoriaService';
import { downloadWeeklyIcs } from '../utils/icsExport';

export interface ActiveCalendarSession {
  enabled: boolean;
  accessToken: string | null;
  calendarId: string | null;
  reminderMinutes: ReminderMinutes;
}

interface GoogleCalendarSyncCardProps {
  alunoId: string;
  alunoNome: string;
  blocos: ScheduleTask[];
  readOnlyPreview?: boolean;
  onSyncStateChange?: (state: ActiveCalendarSession) => void;
}

interface PendingConfirmState {
  mode: 'sync-all';
  createCount: number;
  updateCount: number;
  accessToken: string;
  connectedEmail: string;
}

export function GoogleCalendarSyncCard({
  alunoId,
  alunoNome,
  blocos,
  readOnlyPreview = false,
  onSyncStateChange,
}: GoogleCalendarSyncCardProps) {
  const initialPrefs = useMemo(() => loadCalendarPrefs(alunoId), [alunoId]);

  const [autoSync, setAutoSync] = useState(initialPrefs.autoSync);
  const [reminderMinutes, setReminderMinutes] = useState<ReminderMinutes>(
    initialPrefs.reminderMinutes,
  );
  const [calendarId, setCalendarId] = useState<string | null>(initialPrefs.calendarId ?? null);

  const [accessToken, setAccessToken] = useState<string | null>(() => getGoogleCalendarToken());
  const [connectedEmail, setConnectedEmail] = useState<string>(() => getGoogleCalendarEmail() || '');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [lastCalendarName, setLastCalendarName] = useState<string>(GOOGLE_CALENDAR_NAME);

  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'info' | 'warning'; text: string } | null>(
    null,
  );
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmState | null>(null);

  // Sync prefs when switching selected student in Mentor Dashboard
  useEffect(() => {
    const nextPrefs = loadCalendarPrefs(alunoId);
    setAutoSync(nextPrefs.autoSync);
    setReminderMinutes(nextPrefs.reminderMinutes);
    setCalendarId(nextPrefs.calendarId ?? null);
    setLastSyncedAt(null);
    setNotice(null);
    setPendingConfirm(null);
  }, [alunoId]);

  // Persist non-sensitive UI preferences (never tokens!)
  useEffect(() => {
    saveCalendarPrefs(alunoId, {
      autoSync,
      reminderMinutes,
      calendarId: calendarId ?? undefined,
    });
  }, [alunoId, autoSync, reminderMinutes, calendarId]);

  const isConnected = Boolean(accessToken && autoSync);

  useEffect(() => {
    onSyncStateChange?.({
      enabled: isConnected,
      accessToken: isConnected ? accessToken : null,
      calendarId: isConnected ? calendarId : null,
      reminderMinutes,
    });
  }, [isConnected, accessToken, calendarId, reminderMinutes, onSyncStateChange]);

  const executeBatchSync = useCallback(
    async (token: string, email: string) => {
      if (blocos.length === 0) {
        setAutoSync(true);
        setAccessToken(token);
        setConnectedEmail(email);
        setNotice({
          kind: 'info',
          text: 'Google Agenda conectado. Assim que houver blocos no cronograma, você poderá sincronizá-los aqui.',
        });
        return;
      }

      setSyncing(true);
      setNotice(null);
      try {
        const result = await syncBlocosToGoogleCalendar({
          accessToken: token,
          blocos,
          reminderMinutes,
          preferredCalendarId: calendarId ?? undefined,
          alunoNome,
        });

        setCalendarId(result.calendarId);
        setLastCalendarName(result.calendarName);
        setAccessToken(token);
        setConnectedEmail(email);
        setAutoSync(true);
        setLastSyncedAt(new Date());

        if (result.links.length > 0 && !readOnlyPreview) {
          try {
            await batchLinkBlocosGoogleEvents(alunoId, result.links);
          } catch {
            // Keep sync UI positive even if linking metadata hit a transient error
          }
        }

        const parts: string[] = [];
        if (result.createdCount > 0) parts.push(`${result.createdCount} criado(s)`);
        if (result.updatedCount > 0) parts.push(`${result.updatedCount} atualizado(s)`);
        const summary = parts.length > 0 ? parts.join(' · ') : 'Nenhum bloco alterado';

        if (result.failedCount > 0) {
          setNotice({
            kind: 'warning',
            text: `Sincronizado parcialmente (${summary}, ${result.failedCount} com falha). Tente sincronizar novamente em instantes.`,
          });
        } else {
          setNotice({
            kind: 'success',
            text: `Agenda atualizada (${summary}) em “${result.calendarName}” com alerta ${reminderMinutes} min antes.`,
          });
        }
      } catch (error) {
        if (error instanceof CalendarApiError && error.status === 401) {
          clearGoogleCalendarToken();
          setAccessToken(null);
          setNotice({
            kind: 'warning',
            text: 'Sua conexão com o Google Agenda expirou. Ative o interruptor novamente para renovar a permissão.',
          });
        } else {
          setNotice({
            kind: 'warning',
            text: 'Não conseguimos atualizar o Google Agenda agora. Você pode usar “Exportar semana (.ics)” como alternativa imediata.',
          });
        }
      } finally {
        setSyncing(false);
      }
    },
    [alunoId, alunoNome, blocos, calendarId, readOnlyPreview, reminderMinutes],
  );

  const openSyncConfirmation = useCallback(
    (token: string, email: string) => {
      const updateCount = blocos.filter((b) => Boolean(b.googleEventId)).length;
      const createCount = Math.max(0, blocos.length - updateCount);
      setPendingConfirm({
        mode: 'sync-all',
        createCount,
        updateCount,
        accessToken: token,
        connectedEmail: email,
      });
    },
    [blocos],
  );

  const handleToggleSync = async () => {
    setNotice(null);

    if (isConnected) {
      setAutoSync(false);
      clearGoogleCalendarToken();
      setAccessToken(null);
      setNotice({
        kind: 'info',
        text: 'Sincronização pausada. Seus eventos já salvos no Google Agenda continuam intactos.',
      });
      return;
    }

    const existingToken = getGoogleCalendarToken();
    const existingEmail = getGoogleCalendarEmail() || '';
    if (existingToken) {
      setAccessToken(existingToken);
      setConnectedEmail(existingEmail);
      setAutoSync(true);
      if (blocos.length > 0) {
        openSyncConfirmation(existingToken, existingEmail);
      }
      return;
    }

    setConnecting(true);
    try {
      const outcome = await connectGoogleCalendar();
      if (!outcome.ok) {
        setAutoSync(false);
        setNotice({
          kind: outcome.error.kind === 'cancelled' ? 'info' : 'warning',
          text: outcome.error.message,
        });
        return;
      }

      setAccessToken(outcome.data.accessToken);
      setConnectedEmail(outcome.data.email);
      setAutoSync(true);

      if (blocos.length > 0) {
        openSyncConfirmation(outcome.data.accessToken, outcome.data.email);
      } else {
        setNotice({
          kind: 'success',
          text: 'Google Agenda conectado. Adicione blocos ao cronograma para sincronizá-los.',
        });
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleSyncNowClick = async () => {
    setNotice(null);
    if (!accessToken) {
      await handleToggleSync();
      return;
    }
    if (blocos.length === 0) {
      setNotice({
        kind: 'info',
        text: 'Ainda não há blocos no cronograma para enviar ao Google Agenda.',
      });
      return;
    }
    openSyncConfirmation(accessToken, connectedEmail);
  };

  const handleConfirmSync = async () => {
    if (!pendingConfirm) return;
    const { accessToken: token, connectedEmail: email } = pendingConfirm;
    setPendingConfirm(null);
    await executeBatchSync(token, email);
  };

  const handleExportIcs = () => {
    setNotice(null);
    const exported = downloadWeeklyIcs(blocos, alunoNome, reminderMinutes);
    if (exported) {
      setNotice({
        kind: 'success',
        text: `Arquivo .ics baixado (${blocos.length} bloco(s)) com alerta ${reminderMinutes} min antes. Abra para importar no Google Agenda ou Apple Calendar.`,
      });
    } else {
      setNotice({
        kind: 'info',
        text: 'Adicione pelo menos um bloco ao cronograma antes de exportar o arquivo .ics.',
      });
    }
  };

  const formattedSyncTime = useMemo(() => {
    if (!lastSyncedAt) return '';
    return lastSyncedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }, [lastSyncedAt]);

  return (
    <>
      <section
        aria-label="Sincronização com Google Agenda"
        className="glass-bar rounded-[1.75rem] p-4 sm:px-5 sm:py-4"
      >
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Left: Icon + Toggle + Status */}
          <div className="flex items-start gap-3 sm:items-center">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-colors ${
                isConnected
                  ? 'bg-[#E8EFE8] text-[#2F4A32] ring-1 ring-[#5F8762]/25'
                  : 'bg-[#EFEDF4] text-[#4E4661] ring-1 ring-[#4E4661]/15'
              }`}
            >
              {isConnected ? (
                <CalendarCheck2 className="h-5 w-5" />
              ) : (
                <CalendarPlus className="h-5 w-5" />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isConnected}
                  disabled={connecting || syncing || readOnlyPreview}
                  onClick={() => void handleToggleSync()}
                  className="inline-flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB7B2] disabled:opacity-65"
                >
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      isConnected
                        ? 'border-[#5F8762]/50 bg-[#5F8762]'
                        : 'border-stone-300 bg-stone-200/90'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                        isConnected ? 'translate-x-[22px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </span>
                  <span className="text-sm font-medium text-[#292524]">
                    Sincronizar com Google Agenda
                  </span>
                </button>

                {isConnected && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#5F8762]/30 bg-[#E8EFE8] px-2.5 py-0.5 text-[11px] font-medium text-[#2F4A32]">
                    <Check className="h-3 w-3 stroke-[2.5]" />
                    Sincronizado ✓
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                {connecting ? (
                  'Aguardando permissão na janela do Google...'
                ) : isConnected ? (
                  <>
                    {connectedEmail ? (
                      <span className="font-medium text-[#292524]">{connectedEmail}</span>
                    ) : (
                      'Conta Google conectada'
                    )}
                    {' · '}
                    <span>{lastCalendarName}</span>
                    {formattedSyncTime && <span className="tabular-nums"> · {formattedSyncTime}</span>}
                  </>
                ) : autoSync && !accessToken ? (
                  'Ative novamente para reconectar o Google Agenda nesta sessão ou exporte em .ics.'
                ) : (
                  'Google Agenda desconectado — ative para receber alertas no celular'
                )}
              </p>
            </div>
          </div>

          {/* Right: Reminder selector + Sync Now + .ics Fallback */}
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <div
              className="glass-pill-rail inline-flex items-center gap-1 rounded-full p-1"
              role="group"
              aria-label="Lembrete antes do bloco"
            >
              <span className="inline-flex items-center gap-1 pl-2 pr-1 text-[11px] font-medium text-[#57534E]">
                <Bell className="h-3 w-3" />
                <span className="hidden sm:inline">Alerta</span>
              </span>
              {REMINDER_OPTIONS.map((minutes) => {
                const active = reminderMinutes === minutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => setReminderMinutes(minutes)}
                    className={`h-7 rounded-full px-2.5 text-[11px] font-medium tabular-nums transition-all ${
                      active
                        ? 'bg-[#292524] text-white shadow-sm'
                        : 'text-[#57534E] hover:bg-white/80 hover:text-[#292524]'
                    }`}
                  >
                    {minutes} min
                  </button>
                );
              })}
            </div>

            {isConnected && (
              <button
                type="button"
                onClick={() => void handleSyncNowClick()}
                disabled={syncing || connecting || readOnlyPreview}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#292524] px-3.5 text-xs font-medium text-white shadow-soft transition-colors hover:bg-stone-700 disabled:opacity-60"
              >
                {syncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Sincronizar agora
              </button>
            )}

            <button
              type="button"
              onClick={handleExportIcs}
              disabled={blocos.length === 0}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#292524]/15 bg-white/85 px-3.5 text-xs font-medium text-[#292524] transition-colors hover:border-[#FFB7B2] hover:bg-[#FFE4E1]/35 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#57534E]" />
              Exportar semana (.ics)
            </button>
          </div>
        </div>

        {notice && (
          <div
            role={notice.kind === 'warning' ? 'alert' : 'status'}
            className={`mt-3 flex items-start justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
              notice.kind === 'success'
                ? 'border border-[#5F8762]/25 bg-[#E8EFE8]/90 text-[#2F4A32]'
                : notice.kind === 'warning'
                  ? 'border border-[#D97872]/30 bg-[#FFE4E1]/85 text-[#7C3E3B]'
                  : 'border border-[#4E4661]/15 bg-[#EFEDF4]/90 text-[#4E4661]'
            }`}
          >
            <div className="flex items-start gap-2">
              {notice.kind === 'warning' && <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Fechar aviso"
              className="rounded-full p-0.5 opacity-70 transition-opacity hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Explicit Confirmation Modal before creating/updating Google Calendar events */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gcal-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/30 p-4 backdrop-blur-sm"
        >
          <div className="glass-modal w-full max-w-md rounded-[2rem] p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8EFE8] text-[#2F4A32]">
                  <CalendarCheck2 className="h-5 w-5" />
                </span>
                <div>
                  <h2
                    id="gcal-confirm-title"
                    className="text-base font-medium tracking-tight text-[#292524]"
                  >
                    Confirmar sincronização
                  </h2>
                  <p className="text-xs text-[#57534E]">{GOOGLE_CALENDAR_NAME}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                aria-label="Fechar confirmação"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#57534E] hover:bg-stone-100 hover:text-[#292524]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#57534E]">
              Vamos enviar os blocos semanais de{' '}
              <span className="font-medium text-[#292524]">{alunoNome}</span> para a agenda dedicada{' '}
              <span className="font-medium text-[#292524]">“{GOOGLE_CALENDAR_NAME}”</span> com
              repetição semanal e notificação{' '}
              <span className="font-medium text-[#292524]">{reminderMinutes} min antes</span>.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl bg-[#F3EFE8]/80 p-3 text-center">
              <div>
                <p className="text-[11px] text-[#57534E]">Novos eventos</p>
                <p className="text-xl font-medium tabular-nums text-[#292524]">
                  {pendingConfirm.createCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#57534E]">Atualizações</p>
                <p className="text-xl font-medium tabular-nums text-[#292524]">
                  {pendingConfirm.updateCount}
                </p>
              </div>
            </div>

            <p className="mt-3 text-[11px] text-[#57534E]">
              Seus eventos pessoais fora dessa agenda dedicada não serão alterados.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="h-10 rounded-full border border-[#292524]/15 bg-white/80 px-5 text-xs font-medium text-[#292524] hover:bg-stone-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSync()}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#292524] px-5 text-xs font-medium text-white hover:bg-stone-700"
              >
                <Check className="h-3.5 w-3.5" />
                Confirmar e sincronizar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
