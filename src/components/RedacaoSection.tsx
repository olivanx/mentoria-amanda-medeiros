import { useMemo, useState } from 'react';
import {
  Feather,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  PeriodoPanorama,
  RedacaoRegistro,
  RedacaoSaveInput,
  UserRole,
} from '../types';
import { formatShortDate } from '../utils/faixas';
import { COMPETENCIAS_ENEM, getPeriodBucket } from '../utils/charts';
import { RedacaoModal } from './RedacaoModal';
import { PanoramaEvolucaoCard } from './PanoramaEvolucaoCard';

interface RedacaoSectionProps {
  alunoNome?: string;
  actorRole: UserRole;
  redacoes: RedacaoRegistro[];
  loading: boolean;
  errorMessage?: string;
  readOnlyPreview?: boolean;
  onSaveRedacao: (input: RedacaoSaveInput, existingRecord: RedacaoRegistro | null) => Promise<void>;
  onDeleteRedacao: (redacaoId: string) => Promise<void>;
}

export function RedacaoSection({
  alunoNome,
  actorRole,
  redacoes,
  loading,
  errorMessage,
  readOnlyPreview = false,
  onSaveRedacao,
  onDeleteRedacao,
}: RedacaoSectionProps) {
  const isMentora = actorRole === 'mentora' && !readOnlyPreview;
  const canEdit = !readOnlyPreview;

  const [periodo, setPeriodo] = useState<PeriodoPanorama>('mensal');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<RedacaoRegistro | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stats = useMemo(() => {
    if (redacoes.length === 0) {
      return {
        latest: null as RedacaoRegistro | null,
        best: null as number | null,
        average: null as number | null,
        compAvgs: COMPETENCIAS_ENEM.map((c) => ({ ...c, avg: 0 })),
      };
    }

    const latest = redacoes[0];
    const best = Math.max(...redacoes.map((r) => r.notaTotal));
    const average = Math.round(
      redacoes.reduce((acc, r) => acc + r.notaTotal, 0) / redacoes.length,
    );
    const compAvgs = COMPETENCIAS_ENEM.map((c) => ({
      ...c,
      avg: Math.round(redacoes.reduce((acc, r) => acc + r[c.key], 0) / redacoes.length),
    }));

    return { latest, best, average, compAvgs };
  }, [redacoes]);

  const panoramaData = useMemo(() => {
    const buckets = new Map<string, { label: string; sum: number; count: number }>();
    redacoes.forEach((item) => {
      const { key, label } = getPeriodBucket(item.dataAplicacao, item.semanaRef, periodo);
      const existing = buckets.get(key) ?? { label, sum: 0, count: 0 };
      existing.sum += item.notaTotal;
      existing.count += 1;
      buckets.set(key, existing);
    });

    const sorted = Array.from(buckets.entries()).sort(([a], [b]) => a.localeCompare(b));
    const points = sorted.map(([key, val]) => ({
      key,
      label: val.label,
      value: Math.round(val.sum / val.count),
      detail: `${val.count} redaç${val.count === 1 ? 'ão' : 'ões'}`,
    }));

    const latestBucket = sorted[sorted.length - 1]?.[1];
    const latestAvg = latestBucket ? Math.round(latestBucket.sum / latestBucket.count) : null;
    const prevBucket = sorted.length > 1 ? sorted[sorted.length - 2][1] : null;
    const prevAvg = prevBucket ? Math.round(prevBucket.sum / prevBucket.count) : null;
    const diff = latestAvg !== null && prevAvg !== null ? latestAvg - prevAvg : null;
    const periodWord =
      periodo === 'semanal' ? 'Nesta semana' : periodo === 'mensal' ? 'Neste mês' : 'Neste ano';

    let summaryText = 'Adicione sua primeira redação para acompanhar a evolução das notas.';
    if (latestBucket && latestAvg !== null) {
      summaryText = `${periodWord} (${latestBucket.label}): média de ${latestAvg} pontos em ${latestBucket.count} redaç${latestBucket.count === 1 ? 'ão' : 'ões'}`;
      if (diff !== null) {
        summaryText +=
          diff > 0
            ? ` (+${diff} pontos em relação ao período anterior).`
            : diff < 0
              ? ` (${diff} pontos em relação ao período anterior).`
              : ' (estável em relação ao período anterior).';
      } else {
        summaryText += '.';
      }
    }

    return {
      series: [
        {
          id: 'redacao-media',
          label: 'Média',
          strokeHex: '#7D6FA3',
          points,
        },
      ],
      summaryText,
    };
  }, [redacoes, periodo]);

  return (
    <section aria-label="Redação" className="mt-8 space-y-6">
      {/* Header */}
      <div className="rounded-[2.25rem] bg-white p-6 shadow-soft sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
              <Feather className="h-3.5 w-3.5 text-[#7D6FA3]" />
              Redação ENEM · Competências 1 a 5
            </p>
            <h2 className="mt-1.5 text-2xl font-normal tracking-tight text-[#292524] sm:text-[1.75rem]">
              Diário de{' '}
              <span className="font-hand text-[1.28em] text-[#7D6FA3]">Redação</span>
              {isMentora && alunoNome ? (
                <span className="ml-2 text-sm font-normal text-[#78716C]">· {alunoNome}</span>
              ) : null}
            </h2>
            <p className="mt-1 text-sm text-[#78716C]">
              A nota geral (0–1000) é calculada automaticamente pela soma das cinco competências.
            </p>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingRecord(null);
                setModalOpen(true);
              }}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#292524] px-5 text-xs font-medium text-white shadow-soft transition-transform hover:scale-[1.02]"
            >
              <Plus className="h-4 w-4" />
              Adicionar redação
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <p role="alert" className="rounded-2xl bg-[#FFE4E1]/75 px-5 py-3 text-sm text-[#7C3E3B]">
          {errorMessage}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-[2.25rem] bg-white py-16 shadow-soft">
          <Loader2 className="h-6 w-6 animate-spin text-[#FFB7B2]" />
        </div>
      ) : (
        <>
          {/* KPI Summary cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[2rem] bg-white p-6 shadow-soft">
              <p className="text-xs font-medium text-[#78716C]">Última nota</p>
              <p className="mt-2 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
                {stats.latest ? stats.latest.notaTotal : '—'}
                <span className="ml-1 text-sm text-stone-400">/1000</span>
              </p>
              <p className="mt-1 truncate text-xs text-[#78716C]">
                {stats.latest ? stats.latest.tema : 'Sem redações ainda'}
              </p>
            </div>

            <div className="rounded-[2rem] bg-[#E8EFE8] p-6 shadow-soft">
              <p className="text-xs font-medium text-[#2F4A32]">Maior nota</p>
              <p className="mt-2 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
                {stats.best !== null ? stats.best : '—'}
                <span className="ml-1 text-sm text-[#4F614F]">/1000</span>
              </p>
              <p className="mt-1 text-xs text-[#3F513F]">Seu melhor resultado até agora</p>
            </div>

            <div className="rounded-[2rem] bg-[#EFEDF4] p-6 shadow-soft">
              <p className="text-xs font-medium text-[#4E4661]">Média geral</p>
              <p className="mt-2 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
                {stats.average !== null ? stats.average : '—'}
                <span className="ml-1 text-sm text-[#574E6B]">/1000</span>
              </p>
              <p className="mt-1 text-xs text-[#574E6B]">
                {redacoes.length} redaç{redacoes.length === 1 ? 'ão' : 'ões'} registrada
                {redacoes.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {/* Average per competency (C1 to C5) */}
          <div className="rounded-[2.25rem] bg-white p-6 shadow-soft">
            <h3 className="text-sm font-medium text-[#292524]">
              Média por competência (C1 a C5)
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-5">
              {stats.compAvgs.map((comp) => {
                const pct = redacoes.length === 0 ? 0 : Math.min(100, Math.round((comp.avg / 200) * 100));
                return (
                  <div
                    key={comp.key}
                    className="rounded-2xl bg-[#FDFCF8] p-4 ring-1 ring-stone-200/60"
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-xs font-semibold text-[#292524]">{comp.short}</span>
                      <span className="text-lg font-medium tabular-nums text-[#292524]">
                        {redacoes.length === 0 ? '—' : comp.avg}
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-[#7D6FA3] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] leading-snug text-[#78716C]">{comp.hint}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* History list */}
          <div className="rounded-[2.25rem] bg-white p-5 shadow-soft sm:p-7">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[#292524]">Histórico de redações</h3>
              <span className="text-xs tabular-nums text-stone-400">
                {redacoes.length} registro{redacoes.length === 1 ? '' : 's'}
              </span>
            </div>

            {redacoes.length === 0 ? (
              <div className="mt-4 rounded-3xl bg-[#FDFCF8] px-6 py-12 text-center">
                <p className="font-hand text-3xl text-stone-400">primeira folha</p>
                <p className="mt-2 text-sm text-[#78716C]">
                  Clique em “Adicionar redação” para acompanhar suas competências de C1 a C5.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {redacoes.map((item) => {
                  const confirming = confirmDeleteId === item.id;
                  return (
                    <article
                      key={item.id}
                      className="rounded-3xl border border-stone-200/60 bg-[#FDFCF8] p-4 transition-colors hover:bg-white sm:p-5"
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                            <span className="tabular-nums">
                              {formatShortDate(item.dataAplicacao)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{item.semanaRef}</span>
                          </div>
                          <h4 className="mt-1 text-base font-medium leading-snug text-[#292524]">
                            {item.tema}
                          </h4>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          <span className="rounded-full bg-[#EFEDF4] px-3.5 py-1 text-base font-medium tabular-nums text-[#292524]">
                            {item.notaTotal}
                            <span className="ml-0.5 text-xs font-normal text-[#574E6B]">/1000</span>
                          </span>

                          {canEdit &&
                            (confirming ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteRedacao(item.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="h-7 rounded-full bg-[#FFE4E1] px-3 text-[11px] font-medium text-[#7C3E3B]"
                                >
                                  Excluir
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="h-7 rounded-full bg-stone-100 px-3 text-[11px] text-[#78716C]"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRecord(item);
                                    setModalOpen(true);
                                  }}
                                  aria-label={`Editar redação "${item.tema}"`}
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-stone-100 hover:text-[#292524]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  aria-label={`Excluir redação "${item.tema}"`}
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-[#FFE4E1]/70 hover:text-[#7C3E3B]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                        </div>
                      </div>

                      {/* Competency chips */}
                      <div className="mt-3.5 flex flex-wrap items-center gap-2">
                        {COMPETENCIAS_ENEM.map((comp) => (
                          <span
                            key={comp.key}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs shadow-soft"
                          >
                            <span className="font-medium text-[#78716C]">{comp.short}</span>
                            <span className="font-semibold tabular-nums text-[#292524]">
                              {item[comp.key]}
                            </span>
                          </span>
                        ))}
                      </div>

                      {item.feedbackMentora && (
                        <p className="mt-3 rounded-2xl bg-[#E8EFE8]/55 px-4 py-2.5 text-xs leading-relaxed text-[#2F4A32]">
                          <span className="mr-1.5 inline-flex items-center gap-1 font-medium">
                            <MessageSquare className="h-3 w-3" />
                            Mentora:
                          </span>
                          {item.feedbackMentora}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Curvilinear Panorama Geral */}
          <PanoramaEvolucaoCard
            title="Evolução da nota de redação"
            subtitle="Média por período (escala 0–1000) com curva suave"
            periodo={periodo}
            onChangePeriodo={setPeriodo}
            summaryText={panoramaData.summaryText}
            series={panoramaData.series}
            yMax={1000}
            yTicks={[0, 200, 400, 600, 800, 1000]}
            valueSuffix=" pts"
            emptyMessage="Adicione suas redações para visualizar a curva de evolução."
          />
        </>
      )}

      <RedacaoModal
        open={modalOpen}
        actorRole={actorRole}
        editingRecord={editingRecord}
        onClose={() => {
          setModalOpen(false);
          setEditingRecord(null);
        }}
        onSave={onSaveRedacao}
      />
    </section>
  );
}
