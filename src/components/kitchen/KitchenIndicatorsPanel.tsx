import React, { useMemo, useState } from 'react';
import { Center, ConfigOption, KitchenBatch, KitchenBatchItem } from '../../types';
import { getBatchCycleMinutes } from '../../services/kitchenService';
import {
  BarChart3,
  Clock,
  TrendingUp,
  AlertTriangle,
  Award,
  Building2,
  ChefHat,
  Flame,
  RefreshCw,
  CheckCircle2,
  Calendar,
} from 'lucide-react';

export type IndicatorPeriod = 'diario' | 'semanal' | 'mensual';

interface KitchenIndicatorsPanelProps {
  metricsBatches: KitchenBatch[];
  isLoading: boolean;
  accessibleCenters: Center[];
  selectedCenterId: string | 'ALL';
  canSelectAllCenters: boolean;
  onChangeCenterId: (centerId: string | 'ALL') => void;
  kitchens: ConfigOption[];
  selectedKitchen: string;
  onChangeKitchen: (kitchenName: string) => void;
  resolveItemKitchen: (item: KitchenBatchItem) => string;
  onRefresh: () => void;
}

export type SemaphoreZone = 'green' | 'yellow' | 'red' | 'neutral';

export const getKitchenSemaphore = (avgMinutes: number | null): {
  zone: SemaphoreZone;
  label: string;
  rangeLabel: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  dotClass: string;
} => {
  if (avgMinutes === null || Number.isNaN(avgMinutes)) {
    return {
      zone: 'neutral',
      label: 'Sin datos',
      rangeLabel: '—',
      textClass: 'text-slate-400',
      bgClass: 'bg-slate-800/80',
      borderClass: 'border-slate-700',
      dotClass: 'bg-slate-500',
    };
  }
  if (avgMinutes <= 15) {
    return {
      zone: 'green',
      label: 'En objetivo',
      rangeLabel: '0 a 15 min',
      textClass: 'text-emerald-400',
      bgClass: 'bg-emerald-500/15',
      borderClass: 'border-emerald-500/40',
      dotClass: 'bg-emerald-400',
    };
  }
  if (avgMinutes < 25) {
    return {
      zone: 'yellow',
      label: 'Atención',
      rangeLabel: '15 a 25 min',
      textClass: 'text-amber-400',
      bgClass: 'bg-amber-500/15',
      borderClass: 'border-amber-500/40',
      dotClass: 'bg-amber-400',
    };
  }
  return {
    zone: 'red',
    label: 'Demora crítica',
    rangeLabel: '+25 min',
    textClass: 'text-rose-400',
    bgClass: 'bg-rose-500/15',
    borderClass: 'border-rose-500/40',
    dotClass: 'bg-rose-500',
  };
};

const fmtMin = (mins: number): string => {
  if (!Number.isFinite(mins)) return '0 min';
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    return `${h}h ${m}m`;
  }
  return `${mins % 1 === 0 ? mins.toFixed(0) : mins.toFixed(1)} min`;
};

const fmtTimeShort = (iso?: string): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

interface PeriodSummary {
  period: IndicatorPeriod;
  title: string;
  subtitle: string;
  batches: Array<{ batch: KitchenBatch; minutes: number }>;
  count: number;
  avgMinutes: number | null;
  bestMinutes: number | null;
  worstMinutes: number | null;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  greenPct: number;
  yellowPct: number;
  redPct: number;
}

interface ProductParetoRow {
  key: string;
  name: string;
  category: string;
  orderCount: number;
  totalQty: number;
  avgMinutes: number;
  bestMinutes: number;
  worstMinutes: number;
  sharePct: number;
  cumulativePct: number;
}

interface OrderParetoRow {
  batch: KitchenBatch;
  minutes: number;
  dishSummary: string;
  sharePct: number;
  cumulativePct: number;
}

const buildProductPareto = (
  entries: Array<{ batch: KitchenBatch; minutes: number }>,
  categoryFilter: string,
  selectedKitchen: string,
  resolveItemKitchen: (item: KitchenBatchItem) => string,
  sortMode: 'best' | 'delayed'
): ProductParetoRow[] => {
  const map = new Map<
    string,
    {
      name: string;
      category: string;
      orderIds: Set<string>;
      totalQty: number;
      minutesList: number[];
    }
  >();

  entries.forEach(({ batch, minutes }) => {
    const validItems = (batch.items || []).filter((it) => {
      if (it.itemStatus === 'Cancelado') return false;
      if (selectedKitchen !== 'TODAS') {
        if (resolveItemKitchen(it).toLowerCase() !== selectedKitchen.toLowerCase()) {
          return false;
        }
      }
      if (categoryFilter !== 'TODAS') {
        return (it.category || 'General').trim().toLowerCase() === categoryFilter.toLowerCase();
      }
      return true;
    });

    validItems.forEach((it) => {
      const cleanName = (it.productName || 'Plato').trim();
      const key = cleanName.toLowerCase();
      const existing = map.get(key) || {
        name: cleanName,
        category: (it.category || 'General').trim(),
        orderIds: new Set<string>(),
        totalQty: 0,
        minutesList: [],
      };
      if (!existing.orderIds.has(batch.id)) {
        existing.orderIds.add(batch.id);
        existing.minutesList.push(minutes);
      }
      existing.totalQty += Number(it.quantity) || 1;
      map.set(key, existing);
    });
  });

  const rows = Array.from(map.entries()).map(([key, v]) => {
    const orderCount = v.orderIds.size;
    const avg =
      v.minutesList.length > 0
        ? v.minutesList.reduce((acc, m) => acc + m, 0) / v.minutesList.length
        : 0;
    const best = v.minutesList.length > 0 ? Math.min(...v.minutesList) : 0;
    const worst = v.minutesList.length > 0 ? Math.max(...v.minutesList) : 0;
    return {
      key,
      name: v.name,
      category: v.category,
      orderCount,
      totalQty: v.totalQty,
      avgMinutes: Number(avg.toFixed(1)),
      bestMinutes: Number(best.toFixed(1)),
      worstMinutes: Number(worst.toFixed(1)),
      sharePct: 0,
      cumulativePct: 0,
    };
  });

  // Pareto 80/20: orden descendente por frecuencia de pedidos; empate por mejor tiempo (o mayor demora)
  rows.sort((a, b) => {
    if (b.orderCount !== a.orderCount) return b.orderCount - a.orderCount;
    return sortMode === 'best' ? a.avgMinutes - b.avgMinutes : b.avgMinutes - a.avgMinutes;
  });

  const totalOccurrences = rows.reduce((acc, r) => acc + r.orderCount, 0);
  let running = 0;
  return rows.slice(0, 10).map((r) => {
    const share = totalOccurrences > 0 ? (r.orderCount / totalOccurrences) * 100 : 0;
    running += share;
    return {
      ...r,
      sharePct: Number(share.toFixed(1)),
      cumulativePct: Math.min(100, Number(running.toFixed(1))),
    };
  });
};

const buildOrderPareto = (
  entries: Array<{ batch: KitchenBatch; minutes: number }>,
  sortMode: 'best' | 'delayed'
): OrderParetoRow[] => {
  const sorted = [...entries].sort((a, b) =>
    sortMode === 'best' ? a.minutes - b.minutes : b.minutes - a.minutes
  );
  const top = sorted.slice(0, 12);
  const totalBase =
    sortMode === 'delayed'
      ? sorted.reduce((acc, e) => acc + Math.max(1, e.minutes), 0)
      : sorted.length;

  let running = 0;
  return top.map((e) => {
    const weight = sortMode === 'delayed' ? Math.max(1, e.minutes) : 1;
    const share = totalBase > 0 ? (weight / totalBase) * 100 : 0;
    running += share;
    const dishes = (e.batch.items || [])
      .filter((i) => i.itemStatus !== 'Cancelado')
      .map((i) => `${i.quantity}x ${i.productName}`)
      .slice(0, 3)
      .join(', ');
    const extraCount = Math.max(
      0,
      (e.batch.items || []).filter((i) => i.itemStatus !== 'Cancelado').length - 3
    );

    return {
      batch: e.batch,
      minutes: e.minutes,
      dishSummary: extraCount > 0 ? `${dishes} (+${extraCount})` : dishes || 'Sin ítems',
      sharePct: Number(share.toFixed(1)),
      cumulativePct: Math.min(100, Number(running.toFixed(1))),
    };
  });
};

export const KitchenIndicatorsPanel: React.FC<KitchenIndicatorsPanelProps> = ({
  metricsBatches,
  isLoading,
  accessibleCenters,
  selectedCenterId,
  canSelectAllCenters,
  onChangeCenterId,
  kitchens,
  selectedKitchen,
  onChangeKitchen,
  resolveItemKitchen,
  onRefresh,
}) => {
  const [activePeriod, setActivePeriod] = useState<IndicatorPeriod>('diario');
  const [categoryFilter, setCategoryFilter] = useState<string>('TODAS');
  const [paretoGranularity, setParetoGranularity] = useState<'producto' | 'pedido'>('producto');

  const activeKitchenList = useMemo(
    () => (kitchens || []).filter((k) => k.active !== false),
    [kitchens]
  );

  // Categorías / estaciones disponibles dentro de los pedidos finalizados
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    metricsBatches.forEach((b) => {
      (b.items || []).forEach((it) => {
        if (it.itemStatus !== 'Cancelado' && it.category && it.category.trim()) {
          set.add(it.category.trim());
        }
      });
    });
    return ['TODAS', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))];
  }, [metricsBatches]);

  // Filtrado por sucursal/concesión, cocina asignada (Maestro de Cocinas) y categoría
  const kitchenFilteredBatches = useMemo(() => {
    return metricsBatches
      .filter((b) => {
        if (selectedCenterId && selectedCenterId !== 'ALL' && b.centerId) {
          if (b.centerId !== selectedCenterId) return false;
        }
        if (selectedKitchen !== 'TODAS') {
          const hasKitchenItem = (b.items || []).some(
            (it) =>
              it.itemStatus !== 'Cancelado' &&
              resolveItemKitchen(it).toLowerCase() === selectedKitchen.toLowerCase()
          );
          if (!hasKitchenItem) return false;
        }
        if (categoryFilter !== 'TODAS') {
          const hasCat = (b.items || []).some(
            (it) =>
              it.itemStatus !== 'Cancelado' &&
              (it.category || 'General').trim().toLowerCase() === categoryFilter.toLowerCase()
          );
          if (!hasCat) return false;
        }
        return true;
      })
      .map((batch) => ({
        batch,
        minutes: getBatchCycleMinutes(batch),
      }));
  }, [metricsBatches, selectedCenterId, selectedKitchen, categoryFilter, resolveItemKitchen]);

  // Resúmenes para Diario (hoy), Semanal (7 días) y Mensual (30 días)
  const periodSummaries = useMemo<Record<IndicatorPeriod, PeriodSummary>>(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = startOfToday - 29 * 24 * 60 * 60 * 1000;

    const computeSummary = (
      period: IndicatorPeriod,
      title: string,
      subtitle: string,
      sinceMs: number
    ): PeriodSummary => {
      const list = kitchenFilteredBatches.filter(({ batch }) => {
        const refDate = batch.finishedAt || batch.createdAt;
        const ts = new Date(refDate).getTime();
        return !Number.isNaN(ts) && ts >= sinceMs;
      });

      const count = list.length;
      const greenCount = list.filter((e) => e.minutes <= 15).length;
      const yellowCount = list.filter((e) => e.minutes > 15 && e.minutes < 25).length;
      const redCount = list.filter((e) => e.minutes >= 25).length;

      const avgMinutes =
        count > 0
          ? Number((list.reduce((acc, e) => acc + e.minutes, 0) / count).toFixed(1))
          : null;
      const bestMinutes = count > 0 ? Math.min(...list.map((e) => e.minutes)) : null;
      const worstMinutes = count > 0 ? Math.max(...list.map((e) => e.minutes)) : null;

      return {
        period,
        title,
        subtitle,
        batches: list,
        count,
        avgMinutes,
        bestMinutes,
        worstMinutes,
        greenCount,
        yellowCount,
        redCount,
        greenPct: count > 0 ? Math.round((greenCount / count) * 100) : 0,
        yellowPct: count > 0 ? Math.round((yellowCount / count) * 100) : 0,
        redPct: count > 0 ? Math.round((redCount / count) * 100) : 0,
      };
    };

    return {
      diario: computeSummary('diario', 'Diario', 'Hoy', startOfToday),
      semanal: computeSummary('semanal', 'Semanal', 'Últimos 7 días', startOfWeek),
      mensual: computeSummary('mensual', 'Mensual', 'Últimos 30 días', startOfMonth),
    };
  }, [kitchenFilteredBatches]);

  const currentSummary = periodSummaries[activePeriod];
  const currentSemaphore = getKitchenSemaphore(currentSummary.avgMinutes);

  // Pedidos con mejores tiempos (en objetivo 0-15 min; si no hay ninguno en 0-15, toma los más rápidos <25 min)
  const bestTimeEntries = useMemo(() => {
    const greenOnly = currentSummary.batches.filter((e) => e.minutes <= 15);
    if (greenOnly.length > 0) return greenOnly;
    return currentSummary.batches.filter((e) => e.minutes < 25);
  }, [currentSummary]);

  const usingFallbackBest =
    currentSummary.greenCount === 0 && bestTimeEntries.length > 0;

  // Pedidos con demora +25 min (>= 25 min)
  const delayedEntries = useMemo(
    () => currentSummary.batches.filter((e) => e.minutes >= 25),
    [currentSummary]
  );

  // Paretos calculados
  const bestProductPareto = useMemo(
    () =>
      buildProductPareto(
        bestTimeEntries,
        categoryFilter,
        selectedKitchen,
        resolveItemKitchen,
        'best'
      ),
    [bestTimeEntries, categoryFilter, selectedKitchen, resolveItemKitchen]
  );
  const delayedProductPareto = useMemo(
    () =>
      buildProductPareto(
        delayedEntries,
        categoryFilter,
        selectedKitchen,
        resolveItemKitchen,
        'delayed'
      ),
    [delayedEntries, categoryFilter, selectedKitchen, resolveItemKitchen]
  );
  const bestOrderPareto = useMemo(
    () => buildOrderPareto(bestTimeEntries, 'best'),
    [bestTimeEntries]
  );
  const delayedOrderPareto = useMemo(
    () => buildOrderPareto(delayedEntries, 'delayed'),
    [delayedEntries]
  );

  // Posición del marcador en la barra visual (escala 0 a 40 min: 0-15 = 37.5%, 15-25 = 25%, 25-40+ = 37.5%)
  const gaugeMarkerPct = useMemo(() => {
    if (currentSummary.avgMinutes === null) return 0;
    const clamped = Math.max(0, Math.min(40, currentSummary.avgMinutes));
    return (clamped / 40) * 100;
  }, [currentSummary.avgMinutes]);

  const selectedCenterLabel = useMemo(() => {
    if (selectedCenterId === 'ALL') return 'Todas las Cocinas';
    const found = accessibleCenters.find((c) => c.id === selectedCenterId);
    return found ? found.name : 'Cocina Actual';
  }, [selectedCenterId, accessibleCenters]);

  return (
    <div className="flex-1 overflow-y-auto no-scrollbar p-4 sm:p-6 space-y-5 bg-slate-950 text-slate-100">
      {/* 1. BARRA DE FILTROS POR COCINA, ESTACIÓN Y GRANULARIDAD */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black text-white tracking-tight truncate">
              Indicadores de Desempeño de Cocina
            </h2>
            <p className="text-[11px] text-slate-400 font-medium truncate">
              {selectedCenterLabel}
              {selectedKitchen !== 'TODAS' ? ` · Cocina: ${selectedKitchen}` : ' · Todas las cocinas'}
              {categoryFilter !== 'TODAS' ? ` · Categoría: ${categoryFilter}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filtro por Cocina (Maestro de Cocinas) */}
          <div className="flex items-center gap-1.5 bg-slate-950 border border-amber-500/40 rounded-xl px-2.5 py-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-[10px] font-black uppercase text-amber-300 hidden sm:inline">
              Cocina:
            </span>
            <select
              value={selectedKitchen}
              onChange={(e) => onChangeKitchen(e.target.value)}
              className="bg-transparent text-xs font-extrabold text-white focus:outline-none cursor-pointer pr-1"
            >
              <option value="TODAS" className="bg-slate-900 text-white">
                Todas las cocinas
              </option>
              {activeKitchenList.map((k) => (
                <option key={k.id} value={k.name} className="bg-slate-900 text-white">
                  {k.name}
                </option>
              ))}
            </select>
          </div>

          {/* Filtro por Sucursal / Concesión */}
          {accessibleCenters.length > 1 && (
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <select
                value={selectedCenterId}
                onChange={(e) => onChangeCenterId(e.target.value)}
                className="bg-transparent text-xs font-extrabold text-white focus:outline-none cursor-pointer pr-1"
              >
                {canSelectAllCenters && (
                  <option value="ALL" className="bg-slate-900 text-white">
                    Todas las concesiones
                  </option>
                )}
                {accessibleCenters.map((c) => (
                  <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Filtro por Categoría */}
          {availableCategories.length > 1 && (
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5">
              <ChefHat className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-transparent text-xs font-extrabold text-white focus:outline-none cursor-pointer pr-1"
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat} className="bg-slate-900 text-white">
                    {cat === 'TODAS' ? 'Todas las categorías' : cat}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Refrescar métricas */}
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
            title="Actualizar indicadores"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* 2. SELECTORES DE PERÍODO: DIARIO · SEMANAL · MENSUAL (CON SEMÁFORO A LA VISTA) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {(['diario', 'semanal', 'mensual'] as IndicatorPeriod[]).map((pKey) => {
          const sum = periodSummaries[pKey];
          const sem = getKitchenSemaphore(sum.avgMinutes);
          const isSelected = activePeriod === pKey;

          return (
            <button
              key={pKey}
              type="button"
              onClick={() => setActivePeriod(pKey)}
              className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                isSelected
                  ? 'bg-slate-900 border-amber-400 shadow-lg shadow-amber-500/10'
                  : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar
                    className={`w-4 h-4 ${isSelected ? 'text-amber-400' : 'text-slate-400'}`}
                  />
                  <div>
                    <span className="text-xs font-black uppercase tracking-wider text-white block leading-none">
                      {sum.title}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">{sum.subtitle}</span>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black border ${sem.bgClass} ${sem.borderClass} ${sem.textClass}`}
                >
                  <span className={`w-2 h-2 rounded-full ${sem.dotClass}`} />
                  {sem.label}
                </span>
              </div>

              <div className="flex items-end justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Tiempo Promedio
                  </span>
                  <span className={`text-2xl font-black font-mono tracking-tight ${sem.textClass}`}>
                    {sum.avgMinutes !== null ? fmtMin(sum.avgMinutes) : '—'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-xs font-extrabold text-slate-200 block">
                    {sum.count} {sum.count === 1 ? 'pedido' : 'pedidos'}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-400">
                    {sum.greenPct}% en objetivo
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 3. TARJETA HERO: TIEMPO PROMEDIO VS OBJETIVO (SEMÁFORO 0-15 / 15-25 / +25) */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Clock className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-black text-white uppercase tracking-wider">
                Tiempo Promedio vs Objetivo — {currentSummary.title} ({currentSummary.subtitle})
              </h3>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Escala operativa: <span className="text-emerald-400 font-bold">0 a 15 min Verde</span> ·{' '}
              <span className="text-amber-400 font-bold">15 a 25 min Amarillo</span> ·{' '}
              <span className="text-rose-400 font-bold">+25 min Rojo</span>
            </p>
          </div>

          <div
            className={`px-3.5 py-2 rounded-xl border flex items-center gap-2.5 shrink-0 ${currentSemaphore.bgClass} ${currentSemaphore.borderClass}`}
          >
            <span className={`w-3 h-3 rounded-full ${currentSemaphore.dotClass}`} />
            <div>
              <span className={`text-lg font-black font-mono leading-none block ${currentSemaphore.textClass}`}>
                {currentSummary.avgMinutes !== null ? fmtMin(currentSummary.avgMinutes) : 'Sin datos'}
              </span>
              <span className="text-[10px] font-extrabold text-slate-300">
                {currentSemaphore.label} ({currentSemaphore.rangeLabel})
              </span>
            </div>
          </div>
        </div>

        {/* Barra visual de semáforo con marcador del promedio actual */}
        <div className="space-y-1.5 pt-2">
          <div className="relative h-4 rounded-full overflow-hidden flex border border-slate-700 bg-slate-950">
            <div className="w-[37.5%] bg-emerald-500/80 h-full" title="0 a 15 min (Verde)" />
            <div className="w-[25%] bg-amber-400/85 h-full border-x border-slate-950/60" title="15 a 25 min (Amarillo)" />
            <div className="w-[37.5%] bg-rose-500/85 h-full" title="+25 min (Rojo)" />
            {currentSummary.avgMinutes !== null && (
              <div
                className="absolute top-0 bottom-0 w-1 bg-white shadow-[0_0_10px_rgba(255,255,255,0.95)] transition-all duration-500"
                style={{ left: `calc(${gaugeMarkerPct}% - 2px)` }}
                title={`Promedio actual: ${fmtMin(currentSummary.avgMinutes)}`}
              />
            )}
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono font-bold text-slate-400">
            <span>0 min</span>
            <span className="text-emerald-400">15 min (Objetivo)</span>
            <span className="text-amber-400">25 min (Límite)</span>
            <span className="text-rose-400">40+ min</span>
          </div>
        </div>

        {/* Distribución en los 3 tramos + Mejor / Peor */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
            <span className="text-[10px] font-black uppercase text-emerald-400 block">
              🟢 0 a 15 min
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-lg font-black text-white font-mono">
                {currentSummary.greenCount}
              </span>
              <span className="text-xs font-extrabold text-emerald-300">
                {currentSummary.greenPct}%
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
            <span className="text-[10px] font-black uppercase text-amber-400 block">
              🟡 15 a 25 min
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-lg font-black text-white font-mono">
                {currentSummary.yellowCount}
              </span>
              <span className="text-xs font-extrabold text-amber-300">
                {currentSummary.yellowPct}%
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30">
            <span className="text-[10px] font-black uppercase text-rose-400 block">
              🔴 +25 min
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-lg font-black text-white font-mono">
                {currentSummary.redCount}
              </span>
              <span className="text-xs font-extrabold text-rose-300">
                {currentSummary.redPct}%
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <span className="text-[10px] font-black uppercase text-slate-400 block">
              Mejor Tiempo
            </span>
            <span className="text-lg font-black text-emerald-400 font-mono mt-1 block">
              {currentSummary.bestMinutes !== null ? fmtMin(currentSummary.bestMinutes) : '—'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-black uppercase text-slate-400 block">
              Mayor Demora
            </span>
            <span className="text-lg font-black text-rose-400 font-mono mt-1 block">
              {currentSummary.worstMinutes !== null ? fmtMin(currentSummary.worstMinutes) : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* 4. SELECTOR DE GRANULARIDAD DE PARETOS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-amber-400" />
          <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
            Análisis Pareto 80/20 — {currentSummary.title} ({currentSummary.subtitle})
          </h3>
        </div>
        <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setParetoGranularity('producto')}
            className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
              paretoGranularity === 'producto'
                ? 'bg-amber-500 text-slate-950 shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Por Producto (80/20)
          </button>
          <button
            type="button"
            onClick={() => setParetoGranularity('pedido')}
            className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
              paretoGranularity === 'pedido'
                ? 'bg-amber-500 text-slate-950 shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Por Pedido (#Comanda)
          </button>
        </div>
      </div>

      {/* 5. PARETOS EN PARALELO: MEJORES TIEMPOS VS DEMORA +25 MIN */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* PARETO 1: MEJORES TIEMPOS */}
        <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-white">
                  Pareto de Pedidos — Mejores Tiempos
                </h4>
                <p className="text-[11px] text-slate-400">
                  {usingFallbackBest
                    ? 'Pedidos más rápidos del período (< 25 min)'
                    : 'Pedidos despachados en objetivo (0 a 15 min)'}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-black font-mono shrink-0">
              {bestTimeEntries.length} ped.
            </span>
          </div>

          {paretoGranularity === 'producto' ? (
            bestProductPareto.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-xs font-semibold">
                No hay pedidos finalizados en objetivo para este período y filtro.
              </div>
            ) : (
              <div className="space-y-2.5">
                {bestProductPareto.map((row, idx) => (
                  <div
                    key={row.key}
                    className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/90 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-300 font-mono font-black text-[11px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-white truncate" title={row.name}>
                            {row.name}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {row.category} · {row.orderCount}{' '}
                            {row.orderCount === 1 ? 'pedido' : 'pedidos'} ({row.totalQty} u.)
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-mono font-black text-xs inline-block">
                          {fmtMin(row.avgMinutes)}
                        </span>
                        <span className="block text-[10px] font-mono font-bold text-slate-400 mt-0.5">
                          {row.sharePct}% · Acum {row.cumulativePct}%
                        </span>
                      </div>
                    </div>

                    {/* Barra Pareto + marca de acumulado 80% */}
                    <div className="relative h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${Math.max(4, row.sharePct)}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-amber-300/90"
                        style={{ left: `${row.cumulativePct}%` }}
                        title={`Acumulado Pareto: ${row.cumulativePct}%`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : bestOrderPareto.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs font-semibold">
              No hay pedidos finalizados en objetivo para este período y filtro.
            </div>
          ) : (
            <div className="space-y-2">
              {bestOrderPareto.map((row, idx) => (
                <div
                  key={row.batch.id}
                  className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/90 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-300 font-mono font-black text-[11px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black font-mono text-white">
                          #{String(row.batch.orderNumber).padStart(4, '0')}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {row.batch.tableName || row.batch.saleTypeName}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {fmtTimeShort(row.batch.finishedAt || row.batch.createdAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5" title={row.dishSummary}>
                        {row.dishSummary}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-mono font-black text-xs inline-block">
                      {fmtMin(row.minutes)}
                    </span>
                    <span className="block text-[10px] font-mono text-slate-500 mt-0.5">
                      Acum {row.cumulativePct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* PARETO 2: PEDIDOS CON DEMORA +25 MIN */}
        <div className="bg-slate-900 border border-rose-500/30 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-white">
                  Pareto de Pedidos con Demora (+25 min)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Principales causas y pedidos que superaron los 25 minutos
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-black font-mono shrink-0">
              {delayedEntries.length} ped.
            </span>
          </div>

          {delayedEntries.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <p className="text-xs font-extrabold text-emerald-300">
                ¡Sin pedidos con demora +25 min en este período!
              </p>
              <p className="text-[11px] text-slate-400">
                Todos los pedidos finalizados se mantuvieron por debajo de los 25 minutos.
              </p>
            </div>
          ) : paretoGranularity === 'producto' ? (
            <div className="space-y-2.5">
              {delayedProductPareto.map((row, idx) => (
                <div
                  key={row.key}
                  className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/90 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-rose-500/20 text-rose-300 font-mono font-black text-[11px] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-white truncate" title={row.name}>
                          {row.name}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {row.category} · {row.orderCount}{' '}
                          {row.orderCount === 1 ? 'pedido +25m' : 'pedidos +25m'} ({row.totalQty} u.)
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 font-mono font-black text-xs inline-block">
                        {fmtMin(row.avgMinutes)}
                      </span>
                      <span className="block text-[10px] font-mono font-bold text-slate-400 mt-0.5">
                        {row.sharePct}% · Acum {row.cumulativePct}%
                      </span>
                    </div>
                  </div>

                  {/* Barra Pareto + marca de acumulado 80% */}
                  <div className="relative h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-rose-500 transition-all duration-500"
                      style={{ width: `${Math.max(4, row.sharePct)}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-amber-300/90"
                      style={{ left: `${row.cumulativePct}%` }}
                      title={`Acumulado Pareto: ${row.cumulativePct}%`}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {delayedOrderPareto.map((row, idx) => (
                <div
                  key={row.batch.id}
                  className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/90 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-rose-500/20 text-rose-300 font-mono font-black text-[11px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black font-mono text-white">
                          #{String(row.batch.orderNumber).padStart(4, '0')}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {row.batch.tableName || row.batch.saleTypeName}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {fmtTimeShort(row.batch.finishedAt || row.batch.createdAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5" title={row.dishSummary}>
                        {row.dishSummary}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/30 text-rose-300 font-mono font-black text-xs inline-block">
                      {fmtMin(row.minutes)}
                    </span>
                    <span className="block text-[10px] font-mono text-slate-500 mt-0.5">
                      {row.sharePct}% · Acum {row.cumulativePct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
