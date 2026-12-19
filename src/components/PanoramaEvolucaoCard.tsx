import { useId, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { PeriodoPanorama } from '../types';
import {
  PERIODO_OPTIONS,
  buildMonotoneAreaPath,
  buildMonotoneSplinePath,
} from '../utils/charts';

export interface PanoramaSeriesPoint {
  key: string;
  label: string;
  value: number;
  detail?: string;
}

export interface PanoramaSeries {
  id: string;
  label: string;
  strokeHex: string;
  dotHex?: string;
  points: PanoramaSeriesPoint[];
}

interface PanoramaEvolucaoCardProps {
  title: string;
  subtitle?: string;
  periodo: PeriodoPanorama;
  onChangePeriodo: (periodo: PeriodoPanorama) => void;
  summaryText: string;
  series: PanoramaSeries[];
  yMax: number;
  yTicks: number[];
  valueSuffix?: string;
  emptyMessage?: string;
}

const CHART_W = 680;
const CHART_H = 228;
const PAD_L = 46;
const PAD_R = 24;
const PAD_T = 18;
const PAD_B = 38;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

export function PanoramaEvolucaoCard({
  title,
  subtitle,
  periodo,
  onChangePeriodo,
  summaryText,
  series,
  yMax,
  yTicks,
  valueSuffix = '',
  emptyMessage = 'Adicione registros para visualizar a curva de evolução neste período.',
}: PanoramaEvolucaoCardProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const safeYMax = Math.max(1, yMax);
  const yForValue = (val: number) =>
    PAD_T + PLOT_H - (Math.max(0, Math.min(safeYMax, val)) / safeYMax) * PLOT_H;
  const baselineY = yForValue(0);

  const allLabels = useMemo(() => {
    const map = new Map<string, string>();
    series.forEach((s) => {
      s.points.forEach((pt) => {
        if (!map.has(pt.key)) map.set(pt.key, pt.label);
      });
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, label], idx) => ({ key, label, idx }));
  }, [series]);

  const count = allLabels.length;
  const xForIdx = (idx: number) =>
    count <= 1 ? PAD_L + PLOT_W / 2 : PAD_L + (idx / (count - 1)) * PLOT_W;

  const keyToIdx = useMemo(() => {
    const map = new Map<string, number>();
    allLabels.forEach((l) => map.set(l.key, l.idx));
    return map;
  }, [allLabels]);

  const activeIdx =
    selectedIdx !== null && selectedIdx < count ? selectedIdx : count > 0 ? count - 1 : null;

  const computedSeries = useMemo(() => {
    return series.map((s) => {
      const mapped = s.points
        .map((pt) => {
          const idx = keyToIdx.get(pt.key);
          if (idx === undefined) return null;
          return {
            ...pt,
            idx,
            x: xForIdx(idx),
            y: yForValue(pt.value),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => a.idx - b.idx);

      return {
        ...s,
        mapped,
        linePath: buildMonotoneSplinePath(mapped),
        areaPath: series.length === 1 ? buildMonotoneAreaPath(mapped, baselineY) : '',
      };
    });
  }, [series, keyToIdx, count, safeYMax]);

  return (
    <section
      aria-label={title}
      className="rounded-[2.25rem] bg-white p-5 shadow-soft sm:p-7"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
            <Sparkles className="h-3.5 w-3.5 text-[#D97872]" />
            Panorama Geral
          </p>
          <h3 className="mt-1 text-xl font-normal tracking-tight text-[#292524]">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-[#78716C]">{subtitle}</p>}
        </div>

        {/* Pill period selector: Semanal | Mensal | Anual */}
        <div
          role="group"
          aria-label="Selecionar período do panorama"
          className="inline-flex shrink-0 items-center gap-1 self-start rounded-full bg-[#FDFCF8] p-1 ring-1 ring-stone-200/80 sm:self-auto"
        >
          {PERIODO_OPTIONS.map((opt) => {
            const active = periodo === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChangePeriodo(opt.id);
                  setSelectedIdx(null);
                }}
                className={`h-8 rounded-full px-4 text-xs font-medium transition-all ${
                  active
                    ? 'bg-[#292524] text-white shadow-soft'
                    : 'text-[#78716C] hover:text-[#292524]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Automatic narrative summary */}
      <p className="mt-4 rounded-2xl bg-[#E8EFE8]/50 px-4 py-3 text-sm leading-relaxed text-[#2F4A32]">
        {summaryText}
      </p>

      {/* Smooth curvilinear SVG chart */}
      <div className="mt-5 rounded-3xl bg-[#FDFCF8] p-4 sm:p-5">
        {count === 0 ? (
          <div className="py-10 text-center">
            <p className="font-hand text-3xl text-stone-400">curva em espera</p>
            <p className="mt-2 text-xs text-[#78716C]">{emptyMessage}</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                className="h-auto w-full min-w-[480px]"
                role="img"
                aria-label={title}
              >
                <defs>
                  {computedSeries.map((s) => (
                    <linearGradient
                      key={`grad-${s.id}`}
                      id={`grad-${uid}-${s.id}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={s.strokeHex} stopOpacity="0.24" />
                      <stop offset="100%" stopColor={s.strokeHex} stopOpacity="0.02" />
                    </linearGradient>
                  ))}
                </defs>

                {/* Horizontal soft grid lines */}
                {yTicks.map((tick) => {
                  const y = yForValue(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={PAD_L}
                        x2={CHART_W - PAD_R}
                        y1={y}
                        y2={y}
                        stroke={tick === 0 ? 'rgba(41, 37, 36, 0.22)' : 'rgba(41, 37, 36, 0.11)'}
                        strokeDasharray={tick === 0 ? undefined : '4 4'}
                        strokeWidth="1"
                      />
                      <text
                        x={PAD_L - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        fontSize="10"
                        fontWeight="500"
                        fill="#57534E"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Area fills & smooth spline curves */}
                {computedSeries.map((s) => (
                  <g key={s.id}>
                    {s.areaPath && (
                      <path d={s.areaPath} fill={`url(#grad-${uid}-${s.id})`} />
                    )}
                    {s.mapped.length > 1 && (
                      <path
                        d={s.linePath}
                        fill="none"
                        stroke={s.strokeHex}
                        strokeWidth={computedSeries.length === 1 ? 3 : 2.3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    {s.mapped.map((pt) => {
                      const highlighted = activeIdx === pt.idx;
                      return (
                        <g
                          key={`${s.id}-${pt.key}`}
                          className="cursor-pointer"
                          onClick={() => setSelectedIdx(pt.idx)}
                        >
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={highlighted ? 10 : 6}
                            fill={s.strokeHex}
                            fillOpacity={highlighted ? 0.2 : 0}
                          />
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={highlighted ? 5 : 3.8}
                            fill={s.dotHex ?? s.strokeHex}
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                        </g>
                      );
                    })}
                  </g>
                ))}

                {/* X-axis labels */}
                {allLabels.map((lbl) => (
                  <text
                    key={lbl.key}
                    x={xForIdx(lbl.idx)}
                    y={CHART_H - 12}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill={activeIdx === lbl.idx ? '#292524' : '#78716C'}
                    fontWeight={activeIdx === lbl.idx ? 600 : 400}
                  >
                    {lbl.label}
                  </text>
                ))}
              </svg>
            </div>

            {activeIdx !== null && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-200/60 pt-3 text-xs">
                <span className="font-medium text-[#292524]">
                  {allLabels[activeIdx]?.label}:
                </span>
                {computedSeries.map((s) => {
                  const pt = s.mapped.find((item) => item.idx === activeIdx);
                  if (!pt) return null;
                  return (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 shadow-soft"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: s.strokeHex }}
                      />
                      {computedSeries.length > 1 && (
                        <span className="text-[#78716C]">{s.label}</span>
                      )}
                      <span className="font-medium tabular-nums text-[#292524]">
                        {pt.value}
                        {valueSuffix}
                      </span>
                      {pt.detail && <span className="text-[#78716C]">· {pt.detail}</span>}
                    </span>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
