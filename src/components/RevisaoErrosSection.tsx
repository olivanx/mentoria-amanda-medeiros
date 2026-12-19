import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  EnemAreaKey,
  ErroRegistro,
  ErroSaveInput,
  NaturezasSubareaKey,
  PeriodoPanorama,
  TipoErroKey,
  UserRole,
} from '../types';
import { ENEM_AREAS, ENEM_AREA_MAP, formatShortDate } from '../utils/faixas';
import {
  NATUREZAS_SUBAREAS,
  NATUREZAS_SUBAREA_MAP,
  TIPOS_ERRO,
  TIPO_ERRO_MAP,
  getPeriodBucket,
} from '../utils/charts';
import { ErroModal } from './ErroModal';
import { PanoramaEvolucaoCard } from './PanoramaEvolucaoCard';

interface RevisaoErrosSectionProps {
  alunoNome?: string;
  actorRole: UserRole;
  erros: ErroRegistro[];
  loading: boolean;
  errorMessage?: string;
  readOnlyPreview?: boolean;
  onSaveErro: (input: ErroSaveInput, existingRecord: ErroRegistro | null) => Promise<void>;
  onToggleRevisado: (erro: ErroRegistro) => Promise<void>;
  onDeleteErro: (erroId: string) => Promise<void>;
}

type AreaFilter = 'todas' | EnemAreaKey;
type SubareaFilter = 'todas' | NaturezasSubareaKey;

export function RevisaoErrosSection({
  alunoNome,
  actorRole,
  erros,
  loading,
  errorMessage,
  readOnlyPreview = false,
  onSaveErro,
  onToggleRevisado,
  onDeleteErro,
}: RevisaoErrosSectionProps) {
  const isMentora = actorRole === 'mentora' && !readOnlyPreview;
  const canEdit = !readOnlyPreview;

  const [areaFilter, setAreaFilter] = useState<AreaFilter>('todas');
  const [subareaFilter, setSubareaFilter] = useState<SubareaFilter>('todas');
  const [periodo, setPeriodo] = useState<PeriodoPanorama>('mensal');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ErroRegistro | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredErros = useMemo(() => {
    return erros.filter((item) => {
      if (areaFilter !== 'todas' && item.area !== areaFilter) return false;
      if (
        areaFilter === 'naturezas' &&
        subareaFilter !== 'todas' &&
        item.subareaNaturezas !== subareaFilter
      ) {
        return false;
      }
      return true;
    });
  }, [erros, areaFilter, subareaFilter]);

  // Analytics computed on current filtered slice
  const stats = useMemo(() => {
    const total = filteredErros.length;
    const revisadosCount = filteredErros.filter((e) => e.revisado).length;

    const areaCounts: Record<EnemAreaKey, number> = {
      matematica: 0,
      naturezas: 0,
      humanas: 0,
      linguagens: 0,
    };
    const tipoCounts: Record<TipoErroKey, number> = {
      desatencao: 0,
      descuido: 0,
      conteudo: 0,
      interpretacao: 0,
    };

    erros.forEach((item) => {
      areaCounts[item.area] += 1;
    });
    filteredErros.forEach((item) => {
      tipoCounts[item.tipoErro] += 1;
    });

    const topAreaEntry = (Object.entries(areaCounts) as Array<[EnemAreaKey, number]>)
      .sort((a, b) => b[1] - a[1])[0];
    const topArea = topAreaEntry && topAreaEntry[1] > 0 ? ENEM_AREA_MAP[topAreaEntry[0]] : null;

    const topTipoEntry = (Object.entries(tipoCounts) as Array<[TipoErroKey, number]>)
      .sort((a, b) => b[1] - a[1])[0];
    const topTipo = topTipoEntry && topTipoEntry[1] > 0 ? TIPO_ERRO_MAP[topTipoEntry[0]] : null;

    const distribution = TIPOS_ERRO.map((tipo) => ({
      ...tipo,
      count: tipoCounts[tipo.key],
      percent: total === 0 ? 0 : Math.round((tipoCounts[tipo.key] / total) * 100),
    }));

    return { total, revisadosCount, topArea, topAreaCount: topAreaEntry?.[1] ?? 0, topTipo, topTipoCount: topTipoEntry?.[1] ?? 0, distribution };
  }, [erros, filteredErros]);

  // Naturezas subarea breakdown when Naturezas is active
  const naturezasCounts = useMemo(() => {
    const map: Record<NaturezasSubareaKey, number> = {
      biologia: 0,
      quimica: 0,
      fisica: 0,
    };
    erros
      .filter((e) => e.area === 'naturezas')
      .forEach((e) => {
        if (e.subareaNaturezas) map[e.subareaNaturezas] += 1;
      });
    return map;
  }, [erros]);

  // Panorama Geral curvilinear series
  const panoramaData = useMemo(() => {
    const buckets = new Map<string, { label: string; total: number; revisados: number }>();
    filteredErros.forEach((item) => {
      const { key, label } = getPeriodBucket(item.dataAplicacao, item.semanaRef, periodo);
      const existing = buckets.get(key) ?? { label, total: 0, revisados: 0 };
      existing.total += 1;
      if (item.revisado) existing.revisados += 1;
      buckets.set(key, existing);
    });

    const sorted = Array.from(buckets.entries()).sort(([a], [b]) => a.localeCompare(b));
    const maxVal = Math.max(4, ...sorted.map(([, v]) => v.total));
    const yMax = Math.ceil(maxVal / 2) * 2;
    const step = Math.max(1, Math.round(yMax / 4));
    const yTicks = Array.from(new Set([0, step, step * 2, step * 3, yMax])).sort((a, b) => a - b);

    const lastBucket = sorted[sorted.length - 1]?.[1];
    const periodWord =
      periodo === 'semanal' ? 'Nesta semana' : periodo === 'mensal' ? 'Neste mês' : 'Neste ano';

    const summaryText = lastBucket
      ? `${periodWord} (${lastBucket.label}): ${lastBucket.revisados} erro${lastBucket.revisados === 1 ? '' : 's'} revisado${lastBucket.revisados === 1 ? '' : 's'} de ${lastBucket.total} registrado${lastBucket.total === 1 ? '' : 's'}. Total geral no filtro: ${stats.revisadosCount}/${stats.total} revisados.`
      : 'Ainda não há erros registrados neste filtro para gerar o panorama.';

    return {
      series: [
        {
          id: 'total-erros',
          label: 'Erros registrados',
          strokeHex: '#D97872',
          points: sorted.map(([key, val]) => ({
            key,
            label: val.label,
            value: val.total,
            detail: `${val.revisados} revisado${val.revisados === 1 ? '' : 's'}`,
          })),
        },
        {
          id: 'revisados',
          label: 'Revisados',
          strokeHex: '#5F8762',
          points: sorted.map(([key, val]) => ({
            key,
            label: val.label,
            value: val.revisados,
          })),
        },
      ],
      yMax,
      yTicks,
      summaryText,
    };
  }, [filteredErros, periodo, stats.revisadosCount, stats.total]);

  return (
    <section aria-label="Revisão de Erros" className="mt-8 space-y-6">
      {/* Header */}
      <div className="rounded-[2.25rem] bg-white p-6 shadow-soft sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
              <AlertCircle className="h-3.5 w-3.5 text-[#D97872]" />
              Análise de Erros dos Simulados
            </p>
            <h2 className="mt-1.5 text-2xl font-normal tracking-tight text-[#292524] sm:text-[1.75rem]">
              Revisão de{' '}
              <span className="font-hand text-[1.28em] text-[#D97872]">Erros</span>
              {isMentora && alunoNome ? (
                <span className="ml-2 text-sm font-normal text-[#78716C]">· {alunoNome}</span>
              ) : null}
            </h2>
            <p className="mt-1 text-sm text-[#78716C]">
              Separe por área (com Biologia, Química e Física em Naturezas) e identifique o padrão
              de erro antes da próxima prova.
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
              Registrar erro
            </button>
          )}
        </div>

        {/* Area filters */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-4">
          <button
            type="button"
            onClick={() => {
              setAreaFilter('todas');
              setSubareaFilter('todas');
            }}
            className={`h-9 rounded-full px-4 text-xs font-medium transition-all ${
              areaFilter === 'todas'
                ? 'bg-[#292524] text-white shadow-soft'
                : 'bg-[#FDFCF8] text-[#78716C] hover:bg-stone-100 hover:text-[#292524]'
            }`}
          >
            Todas ({erros.length})
          </button>
          {ENEM_AREAS.map((area) => {
            const active = areaFilter === area.key;
            const count = erros.filter((e) => e.area === area.key).length;
            return (
              <button
                key={area.key}
                type="button"
                onClick={() => {
                  setAreaFilter(area.key);
                  if (area.key !== 'naturezas') setSubareaFilter('todas');
                }}
                className={`h-9 rounded-full px-4 text-xs font-medium transition-all ${
                  active
                    ? 'bg-[#292524] text-white shadow-soft'
                    : 'bg-[#FDFCF8] text-[#78716C] hover:bg-stone-100 hover:text-[#292524]'
                }`}
              >
                {area.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Mandatory Naturezas subarea filter pills */}
        {areaFilter === 'naturezas' && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#E8EFE8]/45 p-3">
            <span className="mr-1 text-xs font-medium text-[#2F4A32]">Naturezas:</span>
            <button
              type="button"
              onClick={() => setSubareaFilter('todas')}
              className={`h-8 rounded-full px-3.5 text-xs font-medium transition-all ${
                subareaFilter === 'todas'
                  ? 'bg-[#292524] text-white'
                  : 'bg-white text-[#292524] ring-1 ring-[#C6D8C6]'
              }`}
            >
              Todas ({naturezasCounts.biologia + naturezasCounts.quimica + naturezasCounts.fisica})
            </button>
            {NATUREZAS_SUBAREAS.map((sub) => {
              const active = subareaFilter === sub.key;
              return (
                <button
                  key={sub.key}
                  type="button"
                  onClick={() => setSubareaFilter(sub.key)}
                  className={`h-8 rounded-full px-3.5 text-xs font-medium transition-all ${
                    active
                      ? 'bg-[#292524] text-white'
                      : 'bg-white text-[#292524] ring-1 ring-[#C6D8C6] hover:bg-stone-50'
                  }`}
                >
                  {sub.label} ({naturezasCounts[sub.key]})
                </button>
              );
            })}
          </div>
        )}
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
          {/* Data analysis profile cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[2rem] bg-white p-6 shadow-soft">
              <p className="text-xs font-medium text-[#78716C]">Total de erros</p>
              <p className="mt-2 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
                {stats.total}
              </p>
              <p className="mt-1 text-xs text-[#3F513F]">
                {stats.revisadosCount} revisado{stats.revisadosCount === 1 ? '' : 's'} ·{' '}
                {stats.total - stats.revisadosCount} pendente
                {stats.total - stats.revisadosCount === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-[2rem] bg-[#EFEDF4] p-6 shadow-soft">
              <p className="text-xs font-medium text-[#4E4661]">Área com mais erros</p>
              <p className="mt-2 text-2xl font-normal tracking-tight text-[#292524]">
                {stats.topArea ? stats.topArea.label : '—'}
              </p>
              <p className="mt-1 text-xs text-[#574E6B]">
                {stats.topArea
                  ? `${stats.topAreaCount} erro${stats.topAreaCount === 1 ? '' : 's'} no total`
                  : 'Sem dados ainda'}
              </p>
            </div>

            <div className="rounded-[2rem] bg-[#FFE4E1]/55 p-6 shadow-soft">
              <p className="text-xs font-medium text-[#7C3E3B]">Tipo mais frequente</p>
              <p className="mt-2 text-2xl font-normal tracking-tight text-[#292524]">
                {stats.topTipo ? stats.topTipo.shortLabel : '—'}
              </p>
              <p className="mt-1 text-xs text-[#7C3E3B]">
                {stats.topTipo
                  ? `${stats.topTipoCount} ocorrência${stats.topTipoCount === 1 ? '' : 's'} neste filtro`
                  : 'Sem dados ainda'}
              </p>
            </div>
          </div>

          {/* Percentage distribution across 4 error types */}
          <div className="rounded-[2.25rem] bg-white p-6 shadow-soft">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-[#292524]">
                Distribuição percentual dos 4 tipos de erro
              </h3>
              <span className="text-xs tabular-nums text-stone-400">
                {stats.total} registro{stats.total === 1 ? '' : 's'}
              </span>
            </div>

            {/* Segmented pastel progress bar */}
            <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-stone-100">
              {stats.distribution.map((item) =>
                item.percent > 0 ? (
                  <div
                    key={item.key}
                    className={`h-full transition-all duration-500 ${item.barClass}`}
                    style={{ width: `${item.percent}%` }}
                    title={`${item.label}: ${item.percent}%`}
                  />
                ) : null,
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {stats.distribution.map((item) => (
                <div
                  key={item.key}
                  className="rounded-2xl bg-[#FDFCF8] p-3.5 ring-1 ring-stone-200/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.hex }}
                    />
                    <span className="text-lg font-medium tabular-nums text-[#292524]">
                      {item.percent}%
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-medium text-[#292524]">{item.shortLabel}</p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-[#78716C]">
                    {item.count} erro{item.count === 1 ? '' : 's'}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Error list */}
          <div className="rounded-[2.25rem] bg-white p-5 shadow-soft sm:p-7">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[#292524]">Caderno de erros registrados</h3>
              <span className="text-xs tabular-nums text-stone-400">
                {filteredErros.length} item{filteredErros.length === 1 ? '' : 's'}
              </span>
            </div>

            {filteredErros.length === 0 ? (
              <div className="mt-4 rounded-3xl bg-[#FDFCF8] px-6 py-12 text-center">
                <p className="font-hand text-3xl text-stone-400">página em branco</p>
                <p className="mt-2 text-sm text-[#78716C]">
                  Nenhum erro registrado neste filtro ainda. Anote cada questão perdida para revisar
                  com leveza.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {filteredErros.map((item) => {
                  const areaMeta = ENEM_AREA_MAP[item.area];
                  const subMeta = item.subareaNaturezas
                    ? NATUREZAS_SUBAREA_MAP[item.subareaNaturezas]
                    : null;
                  const tipoMeta = TIPO_ERRO_MAP[item.tipoErro];
                  const confirming = confirmDeleteId === item.id;

                  return (
                    <article
                      key={item.id}
                      className={`rounded-3xl border border-stone-200/60 bg-[#FDFCF8] p-4 transition-all hover:bg-white sm:p-5 ${
                        item.revisado ? 'opacity-75' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => void onToggleRevisado(item)}
                          aria-label={
                            item.revisado
                              ? `Desmarcar "${item.assunto}" como revisado`
                              : `Marcar "${item.assunto}" como revisado`
                          }
                          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:cursor-default"
                        >
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full border transition-all ${
                              item.revisado
                                ? 'border-[#6E9B72] bg-[#6E9B72] text-white'
                                : 'border-stone-300 bg-white text-transparent hover:border-[#6E9B72]'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                          </span>
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-medium ${areaMeta.surfaceClass} ${areaMeta.accentTextClass}`}
                            >
                              {areaMeta.label}
                            </span>
                            {subMeta && (
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-medium ${subMeta.surfaceClass} ${subMeta.textClass}`}
                              >
                                {subMeta.label}
                              </span>
                            )}
                            <span
                              className={`rounded-full border px-2.5 py-0.5 font-medium ${tipoMeta.badgeClass}`}
                            >
                              {tipoMeta.shortLabel}
                            </span>
                            <span className="ml-1 tabular-nums text-[#78716C]">
                              {formatShortDate(item.dataAplicacao)} · {item.semanaRef}
                            </span>
                          </div>

                          <h4
                            className={`mt-2 text-base font-medium text-[#292524] ${
                              item.revisado ? 'line-through decoration-stone-400 text-[#78716C]' : ''
                            }`}
                          >
                            {item.assunto}
                          </h4>

                          {item.anotacao && (
                            <p className="mt-1 text-sm leading-relaxed text-[#78716C]">
                              {item.anotacao}
                            </p>
                          )}

                          {item.feedbackMentora && (
                            <p className="mt-2.5 rounded-2xl bg-[#EFEDF4]/85 px-3.5 py-2.5 text-xs leading-relaxed text-[#4E4661]">
                              <span className="mr-1.5 inline-flex items-center gap-1 font-medium text-[#292524]">
                                <MessageSquare className="h-3 w-3 text-[#7D6FA3]" />
                                Mentora:
                              </span>
                              {item.feedbackMentora}
                            </p>
                          )}
                        </div>

                        {canEdit && (
                          <div className="flex shrink-0 items-center gap-1">
                            {confirming ? (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteErro(item.id);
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
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRecord(item);
                                    setModalOpen(true);
                                  }}
                                  aria-label={`Editar "${item.assunto}"`}
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-stone-100 hover:text-[#292524]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  aria-label={`Excluir "${item.assunto}"`}
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-[#FFE4E1]/70 hover:text-[#7C3E3B]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Curvilinear Panorama Geral */}
          <PanoramaEvolucaoCard
            title="Curva de revisão de erros"
            subtitle="Erros registrados (coral) e revisados (sálvia) ao longo do tempo"
            periodo={periodo}
            onChangePeriodo={setPeriodo}
            summaryText={panoramaData.summaryText}
            series={panoramaData.series}
            yMax={panoramaData.yMax}
            yTicks={panoramaData.yTicks}
            emptyMessage="Registre seus primeiros erros para acompanhar a curva de revisão."
          />
        </>
      )}

      <ErroModal
        open={modalOpen}
        actorRole={actorRole}
        editingRecord={editingRecord}
        defaultArea={areaFilter === 'todas' ? 'matematica' : areaFilter}
        defaultSubarea={subareaFilter === 'todas' ? 'biologia' : subareaFilter}
        onClose={() => {
          setModalOpen(false);
          setEditingRecord(null);
        }}
        onSave={onSaveErro}
      />
    </section>
  );
}
