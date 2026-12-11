import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  DollarSign,
  Download,
  Globe,
  Loader2,
  MapPin,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  Flame,
  Percent,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useCenters } from '../../context/CenterContext';
import { useApp } from '../../context/AppContext';
import { ClockRecord } from '../../types';

interface MultiCenterMonitorViewProps {
  onEnterCenter?: (centerId: string, targetTab?: string) => void;
}

interface CenterMetrics {
  centerId: string;
  code: string;
  name: string;
  address?: string;
  isDefault: boolean;
  concessionType?: string;
  salesTotal: number;
  salesCount: number;
  openOrdersCount: number;
  avgTicket: number;
  foodCostTotal: number;
  foodCostPct: number;
  expensesTotal: number;
  expensesPending: number;
  netMargin: number;
  openShiftsCount: number;
  cashBalance: number;
  lowStockCount: number;
  purchaseOrdersCount: number;
  clockHours: number;
  openClocksCount: number;
  salesPerHour: number;
  avgKitchenMinutes: number | null;
  kitchenBatchesCount: number;
}

type DatePreset = 'today' | '7d' | 'month' | 'custom';

const toISODate = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const MultiCenterMonitorView: React.FC<MultiCenterMonitorViewProps> = ({
  onEnterCenter,
}) => {
  const {
    organization,
    accessibleCenters,
    activeCenterId,
    defaultCenterId,
    selectCenter,
  } = useCenters();
  const { allClockRecords } = useApp();

  const [activeTab, setActiveTab] = useState<'resumen' | 'marcaciones'>('resumen');
  const [datePreset, setDatePreset] = useState<DatePreset>('month');
  const [startDate, setStartDate] = useState<string>(() => {
    const now = new Date();
    return toISODate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [endDate, setEndDate] = useState<string>(() => toISODate(new Date()));

  const [isLoading, setIsLoading] = useState(true);
  const [rawSales, setRawSales] = useState<any[]>([]);
  const [rawSaleItems, setRawSaleItems] = useState<any[]>([]);
  const [rawKitchenBatches, setRawKitchenBatches] = useState<any[]>([]);
  const [rawExpenses, setRawExpenses] = useState<any[]>([]);
  const [rawShifts, setRawShifts] = useState<any[]>([]);
  const [rawLines, setRawLines] = useState<any[]>([]);
  const [rawStocks, setRawStocks] = useState<any[]>([]);
  const [rawPurchases, setRawPurchases] = useState<any[]>([]);

  const [clockSearch, setClockSearch] = useState('');
  const [clockCenterFilter, setClockCenterFilter] = useState<string>('ALL');

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset);
    const now = new Date();
    const end = toISODate(now);
    if (preset === 'today') {
      setStartDate(end);
      setEndDate(end);
    } else if (preset === '7d') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setStartDate(toISODate(start));
      setEndDate(end);
    } else if (preset === 'month') {
      setStartDate(toISODate(new Date(now.getFullYear(), now.getMonth(), 1)));
      setEndDate(end);
    }
  };

  const centerIds = useMemo(() => accessibleCenters.map((c) => c.id), [accessibleCenters]);

  const scopedCenters = useMemo(() => {
    if (activeCenterId && activeCenterId !== 'ALL') {
      return accessibleCenters.filter((c) => c.id === activeCenterId);
    }
    return accessibleCenters;
  }, [accessibleCenters, activeCenterId]);

  const loadMonitorData = async () => {
    if (centerIds.length === 0) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const startIso = `${startDate}T00:00:00`;
      const endIso = `${endDate}T23:59:59`;

      const [salesRes, kitchenRes, expensesRes, shiftsRes, linesRes, stocksRes, purchasesRes] =
        await Promise.all([
          supabase
            .from('sale_orders')
            .select('id, center_id, total_amount, status, created_at')
            .in('center_id', centerIds)
            .gte('created_at', startIso)
            .lte('created_at', endIso),
          supabase
            .from('kitchen_batches')
            .select('id, center_id, status, wait_minutes, prep_minutes, created_at')
            .in('center_id', centerIds)
            .gte('created_at', startIso)
            .lte('created_at', endIso),
          supabase
            .from('expenses')
            .select('id, center_id, amount, status, date')
            .in('center_id', centerIds)
            .gte('date', startDate)
            .lte('date', endDate),
          supabase
            .from('cash_shifts')
            .select('id, center_id, status')
            .in('center_id', centerIds),
          supabase
            .from('cash_lines')
            .select('id, center_id, shift_id, expected_amount, initial_amount, status')
            .in('center_id', centerIds),
          supabase
            .from('center_item_stocks')
            .select('center_id, item_id, current_stock, min_stock')
            .in('center_id', centerIds),
          supabase
            .from('purchase_orders')
            .select('id, center_id, status, date')
            .in('center_id', centerIds)
            .gte('date', startDate)
            .lte('date', endDate),
        ]);

      const salesData = salesRes.error ? [] : salesRes.data || [];
      setRawSales(salesData);
      setRawKitchenBatches(kitchenRes.error ? [] : kitchenRes.data || []);
      setRawExpenses(expensesRes.error ? [] : expensesRes.data || []);
      setRawShifts(shiftsRes.error ? [] : shiftsRes.data || []);
      setRawLines(linesRes.error ? [] : linesRes.data || []);
      setRawStocks(stocksRes.error ? [] : stocksRes.data || []);
      setRawPurchases(purchasesRes.error ? [] : purchasesRes.data || []);

      // Cargar ítems de ventas del período para calcular Food Cost % real
      if (salesData.length > 0) {
        const saleIds = salesData.map((s: any) => s.id);
        const { data: itemsData } = await supabase
          .from('sale_order_items')
          .select('order_id, cost_price, quantity, subtotal')
          .in('order_id', saleIds);
        setRawSaleItems(itemsData || []);
      } else {
        setRawSaleItems([]);
      }
    } catch (err) {
      console.error('Error al cargar Monitor Multi-Centro:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMonitorData();
  }, [centerIds.join(','), startDate, endDate]);

  // Filtrar marcaciones en rango (considera tanto lugar de entrada como lugar de salida)
  const clocksInRange = useMemo(() => {
    const startBound = `${startDate} 00:00:00`;
    const endBound = `${endDate} 23:59:59`;
    return allClockRecords.filter((r) => {
      if (r.state === 'Anulada') return false;
      const inDateRange = r.checkIn >= startBound && r.checkIn <= endBound;
      if (!inDateRange && r.state !== 'Abierta') return false;
      if (activeCenterId && activeCenterId !== 'ALL') {
        const inCid = r.checkInCenterId || r.centerId || defaultCenterId;
        const outCid = r.checkOutCenterId;
        if (inCid !== activeCenterId && outCid !== activeCenterId) return false;
      }
      return true;
    });
  }, [allClockRecords, startDate, endDate, activeCenterId, defaultCenterId]);

  // Métricas por concesión
  const metricsByCenter: CenterMetrics[] = useMemo(() => {
    const openShiftIds = new Set(
      rawShifts.filter((s) => s.status === 'Abierta').map((s) => s.id)
    );

    const costByOrderId = new Map<string, number>();
    rawSaleItems.forEach((it) => {
      const lineCost = Number(it.cost_price || 0) * Number(it.quantity || 1);
      costByOrderId.set(it.order_id, (costByOrderId.get(it.order_id) || 0) + lineCost);
    });

    return scopedCenters.map((center) => {
      const cSales = rawSales.filter(
        (s) => s.center_id === center.id && s.status !== 'Cancelado' && s.status !== 'Anulado'
      );
      const salesTotal = cSales.reduce((acc, s) => acc + Number(s.total_amount || 0), 0);
      const salesCount = cSales.length;
      const openOrdersCount = cSales.filter(
        (s) => s.status !== 'Facturado' && s.status !== 'Cerrado'
      ).length;
      const avgTicket = salesCount > 0 ? salesTotal / salesCount : 0;

      const foodCostTotal = cSales.reduce(
        (acc, s) => acc + (costByOrderId.get(s.id) || 0),
        0
      );
      const foodCostPct = salesTotal > 0 ? (foodCostTotal / salesTotal) * 100 : 0;

      const cExpenses = rawExpenses.filter(
        (e) => e.center_id === center.id && e.status !== 'Anulado'
      );
      const expensesTotal = cExpenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
      const expensesPending = cExpenses
        .filter((e) => e.status === 'Pendiente')
        .reduce((acc, e) => acc + Number(e.amount || 0), 0);

      const cOpenShifts = rawShifts.filter(
        (s) => s.center_id === center.id && s.status === 'Abierta'
      );
      const cashBalance = rawLines
        .filter((l) => l.center_id === center.id && openShiftIds.has(l.shift_id))
        .reduce((acc, l) => acc + Number(l.expected_amount ?? l.initial_amount ?? 0), 0);

      const lowStockCount = rawStocks.filter(
        (st) =>
          st.center_id === center.id &&
          Number(st.current_stock || 0) <= Number(st.min_stock || 0)
      ).length;

      const purchaseOrdersCount = rawPurchases.filter((p) => p.center_id === center.id).length;

      const cClocks = clocksInRange.filter(
        (r) => (r.centerId || defaultCenterId) === center.id
      );
      const clockHours = cClocks.reduce((acc, r) => acc + Number(r.hoursWorked || 0), 0);
      const openClocksCount = cClocks.filter((r) => r.state === 'Abierta').length;
      const salesPerHour = clockHours > 0 ? salesTotal / clockHours : 0;

      // Tiempo promedio de cocina KDS (espera + preparación en lotes con métricas)
      const cKitchen = rawKitchenBatches.filter((kb) => kb.center_id === center.id);
      const timedKitchen = cKitchen.filter(
        (kb) => kb.wait_minutes != null || kb.prep_minutes != null
      );
      const avgKitchenMinutes =
        timedKitchen.length > 0
          ? Number(
              (
                timedKitchen.reduce(
                  (acc, kb) =>
                    acc + Number(kb.wait_minutes || 0) + Number(kb.prep_minutes || 0),
                  0
                ) / timedKitchen.length
              ).toFixed(1)
            )
          : null;

      return {
        centerId: center.id,
        code: center.code,
        name: center.name,
        address: center.address,
        isDefault: center.isDefault,
        concessionType: center.concessionType || 'Propia',
        salesTotal,
        salesCount,
        openOrdersCount,
        avgTicket,
        foodCostTotal,
        foodCostPct: Number(foodCostPct.toFixed(1)),
        expensesTotal,
        expensesPending,
        netMargin: salesTotal - expensesTotal,
        openShiftsCount: cOpenShifts.length,
        cashBalance,
        lowStockCount,
        purchaseOrdersCount,
        clockHours: Number(clockHours.toFixed(1)),
        openClocksCount,
        salesPerHour,
        avgKitchenMinutes,
        kitchenBatchesCount: cKitchen.length,
      };
    });
  }, [
    scopedCenters,
    rawSales,
    rawSaleItems,
    rawKitchenBatches,
    rawExpenses,
    rawShifts,
    rawLines,
    rawStocks,
    rawPurchases,
    clocksInRange,
    defaultCenterId,
  ]);

  // Totales consolidados
  const totals = useMemo(() => {
    const agg = metricsByCenter.reduce(
      (acc, m) => ({
        salesTotal: acc.salesTotal + m.salesTotal,
        salesCount: acc.salesCount + m.salesCount,
        foodCostTotal: acc.foodCostTotal + m.foodCostTotal,
        expensesTotal: acc.expensesTotal + m.expensesTotal,
        expensesPending: acc.expensesPending + m.expensesPending,
        netMargin: acc.netMargin + m.netMargin,
        cashBalance: acc.cashBalance + m.cashBalance,
        openShiftsCount: acc.openShiftsCount + m.openShiftsCount,
        lowStockCount: acc.lowStockCount + m.lowStockCount,
        clockHours: Number((acc.clockHours + m.clockHours).toFixed(1)),
        openClocksCount: acc.openClocksCount + m.openClocksCount,
        kitchenSum:
          acc.kitchenSum + (m.avgKitchenMinutes != null ? m.avgKitchenMinutes : 0),
        kitchenCentersWithData:
          acc.kitchenCentersWithData + (m.avgKitchenMinutes != null ? 1 : 0),
      }),
      {
        salesTotal: 0,
        salesCount: 0,
        foodCostTotal: 0,
        expensesTotal: 0,
        expensesPending: 0,
        netMargin: 0,
        cashBalance: 0,
        openShiftsCount: 0,
        lowStockCount: 0,
        clockHours: 0,
        openClocksCount: 0,
        kitchenSum: 0,
        kitchenCentersWithData: 0,
      }
    );

    return {
      ...agg,
      foodCostPct:
        agg.salesTotal > 0 ? Number(((agg.foodCostTotal / agg.salesTotal) * 100).toFixed(1)) : 0,
      salesPerHour: agg.clockHours > 0 ? agg.salesTotal / agg.clockHours : 0,
      avgKitchenMinutes:
        agg.kitchenCentersWithData > 0
          ? Number((agg.kitchenSum / agg.kitchenCentersWithData).toFixed(1))
          : null,
    };
  }, [metricsByCenter]);

  const maxSales = useMemo(
    () => Math.max(1, ...metricsByCenter.map((m) => m.salesTotal)),
    [metricsByCenter]
  );

  // Resumen de marcaciones agrupado por Empleado × Concesión (para liquidación de sueldos)
  const employeeMultiCenterSummary = useMemo(() => {
    const defaultName =
      accessibleCenters.find((c) => c.id === defaultCenterId)?.name || 'Casa Central';

    const map = new Map<
      string,
      {
        employeeId: string;
        employeeName: string;
        dni: string;
        totalHours: number;
        totalCost: number;
        shiftsCount: number;
        byCenter: Map<string, { centerName: string; hours: number; shifts: number }>;
      }
    >();

    clocksInRange.forEach((r) => {
      const cid = r.centerId || defaultCenterId || 'default';
      if (clockCenterFilter !== 'ALL' && cid !== clockCenterFilter) return;
      if (clockSearch.trim()) {
        const q = clockSearch.toLowerCase();
        if (
          !r.employeeName.toLowerCase().includes(q) &&
          !r.dni.toLowerCase().includes(q) &&
          !(r.centerName || defaultName).toLowerCase().includes(q)
        ) {
          return;
        }
      }

      const cname =
        r.centerName ||
        accessibleCenters.find((c) => c.id === cid)?.name ||
        defaultName;

      const entry = map.get(r.employeeId) || {
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        dni: r.dni,
        totalHours: 0,
        totalCost: 0,
        shiftsCount: 0,
        byCenter: new Map(),
      };

      const h = Number(r.hoursWorked || 0);
      entry.totalHours = Number((entry.totalHours + h).toFixed(2));
      entry.totalCost = Number((entry.totalCost + Number(r.totalCost || 0)).toFixed(2));
      entry.shiftsCount += 1;

      const cPrev = entry.byCenter.get(cid) || { centerName: cname, hours: 0, shifts: 0 };
      cPrev.hours = Number((cPrev.hours + h).toFixed(2));
      cPrev.shifts += 1;
      entry.byCenter.set(cid, cPrev);

      map.set(r.employeeId, entry);
    });

    return Array.from(map.values()).sort((a, b) => b.totalHours - a.totalHours);
  }, [clocksInRange, clockCenterFilter, clockSearch, accessibleCenters, defaultCenterId]);

  const filteredClockDetail: ClockRecord[] = useMemo(() => {
    const defaultName =
      accessibleCenters.find((c) => c.id === defaultCenterId)?.name || 'Casa Central';
    return clocksInRange.filter((r) => {
      const inCid = r.checkInCenterId || r.centerId || defaultCenterId || 'default';
      const outCid = r.checkOutCenterId;
      if (clockCenterFilter !== 'ALL' && inCid !== clockCenterFilter && outCid !== clockCenterFilter) {
        return false;
      }
      if (clockSearch.trim()) {
        const q = clockSearch.toLowerCase();
        return (
          r.employeeName.toLowerCase().includes(q) ||
          r.dni.toLowerCase().includes(q) ||
          (r.checkInCenterName || r.centerName || defaultName).toLowerCase().includes(q) ||
          (r.checkOutCenterName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [clocksInRange, clockCenterFilter, clockSearch, accessibleCenters, defaultCenterId]);

  const handleExportClocksCSV = () => {
    if (filteredClockDetail.length === 0) return;
    const headers = [
      'DNI',
      'Empleado',
      'Concesion Entrada',
      'Concesion Salida',
      'Entrada',
      'Salida',
      'Horas',
      'Costo',
      'Estado',
    ];
    const rows = filteredClockDetail.map((r) => {
      const inName = r.checkInCenterName || r.centerName || 'Casa Central';
      const outName = r.checkOut ? r.checkOutCenterName || inName : 'En curso';
      return [
        r.dni,
        `"${r.employeeName}"`,
        `"${inName}"`,
        `"${outName}"`,
        r.checkIn,
        r.checkOut || '',
        r.hoursWorked || 0,
        r.totalCost || 0,
        r.state,
      ];
    });
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', `marcaciones_multicentro_${startDate}_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleJumpToCenter = (centerId: string, tab = 'kanban') => {
    selectCenter(centerId);
    if (onEnterCenter) {
      onEnterCenter(centerId, tab);
    }
  };

  const fmtMoney = (n: number) =>
    `$ ${Math.round(n).toLocaleString('es-AR')}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 border border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <Globe className="w-3.5 h-3.5" />
            <span>{organization?.tradeName || organization?.legalName || 'Razón Social Madre'}</span>
            <span className="text-slate-400">·</span>
            <span>{scopedCenters.length} {scopedCenters.length === 1 ? 'concesión' : 'concesiones'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2.5">
            <Activity className="w-6 h-6 text-[#ff7096]" />
            <span>Monitor Ejecutivo Multi-Centro</span>
          </h1>
          <p className="text-xs text-slate-300">
            Seguimiento consolidado y comparativo de ventas, egresos, cajas, stock crítico y marcaciones de personal por concesión.
          </p>
        </div>

        {/* Date Controls & Refresh */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 overflow-x-auto no-scrollbar max-w-full">
            {(
              [
                { id: 'today', label: 'Hoy' },
                { id: '7d', label: '7 días' },
                { id: 'month', label: 'Mes actual' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  datePreset === p.id
                    ? 'bg-[#e84b73] text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-slate-800 px-2.5 py-1.5 rounded-xl border border-slate-700 text-xs overflow-x-auto no-scrollbar max-w-full">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setDatePreset('custom');
                setStartDate(e.target.value);
              }}
              className="bg-transparent text-white text-[11px] font-mono outline-none"
            />
            <span className="text-slate-500">→</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setDatePreset('custom');
                setEndDate(e.target.value);
              }}
              className="bg-transparent text-white text-[11px] font-mono outline-none"
            />
          </div>

          <button
            type="button"
            onClick={loadMonitorData}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 w-fit shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveTab('resumen')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
            activeTab === 'resumen'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Comparativo de Concesiones</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('marcaciones')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
            activeTab === 'marcaciones'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Marcaciones Multi-Sucursal</span>
          {totals.openClocksCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black">
              {totals.openClocksCount}
            </span>
          )}
        </button>
      </div>

      {/* Global Consolidated KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Ventas Período</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-lg font-black text-slate-900 font-mono mt-1">{fmtMoney(totals.salesTotal)}</p>
          <p className="text-[10px] text-slate-500 mt-0.5">{totals.salesCount} comandas</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Gastos Período</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-lg font-black text-rose-700 font-mono mt-1">{fmtMoney(totals.expensesTotal)}</p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            Pendiente: {fmtMoney(totals.expensesPending)}
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Margen Operativo</span>
            <DollarSign className="w-4 h-4 text-indigo-500" />
          </div>
          <p
            className={`text-lg font-black font-mono mt-1 ${
              totals.netMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {fmtMoney(totals.netMargin)}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">Ventas − Gastos</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Cajas Abiertas</span>
            <Wallet className="w-4 h-4 text-sky-500" />
          </div>
          <p className="text-lg font-black text-slate-900 font-mono mt-1">{fmtMoney(totals.cashBalance)}</p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            {totals.openShiftsCount} {totals.openShiftsCount === 1 ? 'turno activo' : 'turnos activos'}
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-amber-200 bg-amber-50/30 shadow-2xs">
          <div className="flex items-center justify-between text-amber-700">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Stock Crítico</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-lg font-black text-amber-900 font-mono mt-1">{totals.lowStockCount}</p>
          <p className="text-[10px] text-amber-700 mt-0.5">Insumos bajo mínimo</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Food Cost %</span>
            <Percent className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-lg font-black text-slate-900 font-mono mt-1">
            {totals.foodCostPct}%
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            Costo: {fmtMoney(totals.foodCostTotal)}
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Cocina KDS</span>
            <Flame className="w-4 h-4 text-orange-500" />
          </div>
          <p className="text-lg font-black text-slate-900 font-mono mt-1">
            {totals.avgKitchenMinutes != null ? `${totals.avgKitchenMinutes} min` : '—'}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">Tiempo prom. despacho</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Horas / Venta·h</span>
            <Users className="w-4 h-4 text-violet-500" />
          </div>
          <p className="text-lg font-black text-slate-900 font-mono mt-1">{totals.clockHours} hs</p>
          <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">
            {totals.salesPerHour > 0
              ? `${fmtMoney(totals.salesPerHour)}/h · ${totals.openClocksCount} activos`
              : `${totals.openClocksCount} trabajando ahora`}
          </p>
        </div>
      </div>

      {/* TAB 1: COMPARATIVO POR CONCESIÓN */}
      {activeTab === 'resumen' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-slate-900">
                Desempeño por Concesión ({startDate} al {endDate})
              </h2>
              <p className="text-[11px] text-slate-500">
                Hacé clic en &ldquo;Operar&rdquo; para cambiar el selector a esa concesión e ingresar directamente a su operación.
              </p>
            </div>
            {isLoading && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#e84b73]" />
                <span>Consultando concesiones...</span>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Concesión</th>
                  <th className="px-4 py-3 text-right">Ventas</th>
                  <th className="px-4 py-3 text-right">Ticket / Food Cost</th>
                  <th className="px-4 py-3 text-right">Gastos / Margen</th>
                  <th className="px-4 py-3 text-right">Caja Activa</th>
                  <th className="px-4 py-3 text-center">KDS Prom.</th>
                  <th className="px-4 py-3 text-center">Stock Bajo</th>
                  <th className="px-4 py-3 text-center">Horas / Venta·h</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metricsByCenter.map((m) => {
                  const pct = Math.min(100, Math.round((m.salesTotal / maxSales) * 100));
                  return (
                    <tr key={m.centerId} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-3.5">
                        <div className="flex items-start gap-2.5">
                          <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white font-mono text-[10px] font-bold shrink-0 mt-0.5">
                            {m.code}
                          </span>
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                              <span>{m.name}</span>
                              {m.isDefault && (
                                <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[9px] font-bold">
                                  Principal
                                </span>
                              )}
                            </div>
                            {m.address && (
                              <p className="text-[10px] text-slate-400 truncate max-w-[200px]">
                                {m.address}
                              </p>
                            )}
                            {/* Mini sales bar */}
                            <div className="w-32 h-1.5 rounded-full bg-slate-100 mt-1.5 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#e84b73]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono">
                        <div className="font-black text-slate-900">{fmtMoney(m.salesTotal)}</div>
                        <div className="text-[10px] text-slate-400 font-sans">
                          {m.salesCount} tickets{m.openOrdersCount > 0 ? ` · ${m.openOrdersCount} abiertas` : ''}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono">
                        <div className="font-bold text-slate-800">{fmtMoney(m.avgTicket)}</div>
                        <div className="text-[10px] font-sans font-bold text-amber-700">
                          FC: {m.foodCostPct}%
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono">
                        <div
                          className={`font-black ${
                            m.netMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {fmtMoney(m.netMargin)}
                        </div>
                        <div className="text-[10px] text-rose-600 font-sans">
                          Gastos: {fmtMoney(m.expensesTotal)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono">
                        <div className="font-bold text-slate-800">{fmtMoney(m.cashBalance)}</div>
                        <div className="text-[10px] font-sans text-slate-400">
                          {m.openShiftsCount > 0 ? (
                            <span className="text-emerald-600 font-bold">
                              ● {m.openShiftsCount} abierta{m.openShiftsCount > 1 ? 's' : ''}
                            </span>
                          ) : (
                            'Cerrada'
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-center font-mono">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                            m.avgKitchenMinutes == null
                              ? 'bg-slate-50 text-slate-400 border-slate-200'
                              : m.avgKitchenMinutes <= 15
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : m.avgKitchenMinutes <= 25
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {m.avgKitchenMinutes != null ? `${m.avgKitchenMinutes}m` : '—'}
                        </span>
                        {m.kitchenBatchesCount > 0 && (
                          <span className="block text-[10px] font-sans text-slate-400 mt-0.5">
                            {m.kitchenBatchesCount} lotes
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                            m.lowStockCount > 0
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {m.lowStockCount > 0 ? `${m.lowStockCount} alertas` : 'OK'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-center font-mono">
                        <div className="font-bold text-slate-800">{m.clockHours} hs</div>
                        <div className="text-[10px] font-sans font-semibold text-indigo-700">
                          {m.salesPerHour > 0 ? `${fmtMoney(m.salesPerHour)}/h` : '—'}
                        </div>
                        {m.openClocksCount > 0 && (
                          <span className="text-[10px] font-sans font-bold text-emerald-600 block">
                            {m.openClocksCount} en turno
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleJumpToCenter(m.centerId, 'ventas_pedidos')}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition cursor-pointer"
                            title="Ir al POS de esta concesión"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleJumpToCenter(m.centerId, 'kanban')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-[#e84b73] text-white font-bold text-[11px] transition cursor-pointer"
                          >
                            <span>Operar</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CONTROL DE MARCACIONES MULTI-SUCURSAL */}
      {activeTab === 'marcaciones' && (
        <div className="space-y-6">
          {/* Filters */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0 sm:max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={clockSearch}
                  onChange={(e) => setClockSearch(e.target.value)}
                  placeholder="Buscar empleado, DNI o concesión..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-[#e84b73]"
                />
              </div>

              <select
                value={clockCenterFilter}
                onChange={(e) => setClockCenterFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 outline-none cursor-pointer"
              >
                <option value="ALL">Todas las concesiones</option>
                {accessibleCenters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportClocksCSV}
              disabled={filteredClockDetail.length === 0}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-40"
            >
              <Download className="w-4 h-4" />
              <span>Exportar CSV Liquidación</span>
            </button>
          </div>

          {/* Resumen Consolidado por Empleado × Concesión */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                Consolidado por Operario (para Liquidación de Sueldos)
              </h3>
              <p className="text-[11px] text-slate-500">
                Suma automáticamente todas las jornadas aunque el empleado haya rotado por distintas concesiones en la misma semana.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Operario</th>
                    <th className="px-4 py-3">Desglose por Concesión</th>
                    <th className="px-4 py-3 text-center">Jornadas</th>
                    <th className="px-4 py-3 text-right">Total Horas</th>
                    <th className="px-4 py-3 text-right">Costo Estimado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employeeMultiCenterSummary.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        No hay marcaciones registradas en el rango seleccionado ({startDate} al {endDate}).
                      </td>
                    </tr>
                  ) : (
                    employeeMultiCenterSummary.map((emp) => (
                      <tr key={emp.employeeId} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-extrabold text-slate-900">{emp.employeeName}</div>
                          <div className="text-[10px] font-mono text-slate-400">DNI: {emp.dni}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {Array.from(emp.byCenter.entries()).map(([cid, info]) => (
                              <span
                                key={cid}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700"
                              >
                                <MapPin className="w-3 h-3 text-amber-500" />
                                <span>{info.centerName}:</span>
                                <span className="font-mono font-black text-slate-900">
                                  {info.hours}h
                                </span>
                                <span className="text-slate-400">({info.shifts})</span>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center font-mono font-bold text-slate-700">
                          {emp.shiftsCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-black text-slate-900">
                          {emp.totalHours} hs
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-black text-emerald-700">
                          {fmtMoney(emp.totalCost)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detalle Cronológico de Marcaciones */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Detalle de Marcaciones ({filteredClockDetail.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Registro individual de cada ingreso/egreso con la concesión exacta donde fichó.
                </p>
              </div>
              <Receipt className="w-4 h-4 text-slate-400" />
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Empleado</th>
                    <th className="px-4 py-2.5">Lugares de Marcación</th>
                    <th className="px-4 py-2.5">Entrada</th>
                    <th className="px-4 py-2.5">Salida</th>
                    <th className="px-4 py-2.5 text-right">Horas</th>
                    <th className="px-4 py-2.5 text-center">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredClockDetail.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        Sin registros en el período.
                      </td>
                    </tr>
                  ) : (
                    filteredClockDetail.map((r) => {
                      const inName = r.checkInCenterName || r.centerName || 'Casa Central';
                      const outName = r.checkOut ? r.checkOutCenterName || inName : null;
                      const isCross = Boolean(
                        outName && outName.toLowerCase() !== inName.toLowerCase()
                      );

                      return (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5">
                            <span className="font-bold text-slate-900">{r.employeeName}</span>
                            <span className="text-[10px] text-slate-400 font-mono ml-1.5">
                              ({r.dni})
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl border text-[11px] font-bold ${
                                isCross
                                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                              }`}
                            >
                              <MapPin
                                className={`w-3 h-3 shrink-0 ${
                                  isCross ? 'text-amber-600' : 'text-amber-500'
                                }`}
                              />
                              <span>
                                Entrada: <strong>{inName}</strong> — Salida:{' '}
                                {outName ? (
                                  <strong>{outName}</strong>
                                ) : (
                                  <span className="italic font-normal text-amber-700">Pendiente</span>
                                )}
                              </span>
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-700">{r.checkIn}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-600">
                            {r.checkOut || 'En curso'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                            {r.hoursWorked != null ? `${r.hoursWorked} hs` : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                r.state === 'Abierta'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : r.state === 'Corregida'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}
                            >
                              {r.state}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
