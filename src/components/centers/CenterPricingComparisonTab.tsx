import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCenters } from '../../context/CenterContext';
import { centerPricingService } from '../../services/centerPricingService';
import { CenterOverrideItemType, CenterProductOverride } from '../../types';

interface UnifiedCatalogRow {
  key: string;
  productId: string;
  itemType: CenterOverrideItemType;
  code: string;
  name: string;
  category: string;
  housePrice: number;
  houseActive: boolean;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
  }).format(n);

const PAGE_SIZE = 10;

interface CenterPricingComparisonTabProps {
  canManage: boolean;
}

export const CenterPricingComparisonTab: React.FC<CenterPricingComparisonTabProps> = ({
  canManage,
}) => {
  const { saleProducts, combos, showToast } = useApp();
  const { allCenters } = useCenters();

  const activeCenters = useMemo(() => allCenters.filter((c) => c.active), [allCenters]);

  const [overrides, setOverrides] = useState<CenterProductOverride[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'sale_product' | 'combo'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [onlyDiffsOrPaused, setOnlyDiffsOrPaused] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  // Edición inline de celda (centerId::itemType::productId)
  const [editingCellKey, setEditingCellKey] = useState<string | null>(null);
  const [editingPriceInput, setEditingPriceInput] = useState<string>('');
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);
  const [copyingCenterId, setCopyingCenterId] = useState<string | null>(null);

  const loadOverrides = async () => {
    setIsLoading(true);
    try {
      const data = await centerPricingService.getAllOverrides();
      setOverrides(data);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOverrides();
  }, []);

  // Mapa rápido por `${centerId}::${itemType}::${productId}`
  const overrideMap = useMemo(() => {
    const map = new Map<string, CenterProductOverride>();
    overrides.forEach((ov) => {
      map.set(`${ov.centerId}::${ov.itemType}::${ov.productId}`, ov);
    });
    return map;
  }, [overrides]);

  // Catálogo unificado de Casa Madre (Productos de Venta + Combos)
  const catalogRows = useMemo<UnifiedCatalogRow[]>(() => {
    const rows: UnifiedCatalogRow[] = [];

    (saleProducts || []).forEach((p) => {
      rows.push({
        key: `sale_product::${p.id}`,
        productId: p.id,
        itemType: 'sale_product',
        code: p.code || 'PRD',
        name: p.name,
        category: p.category || 'General',
        housePrice: Number(p.sellingPrice) || 0,
        houseActive: p.active !== false,
      });
    });

    (combos || []).forEach((c) => {
      rows.push({
        key: `combo::${c.id}`,
        productId: c.id,
        itemType: 'combo',
        code: c.code || 'CMB',
        name: c.name,
        category: 'Combos',
        housePrice: Number(c.sellingPrice) || 0,
        houseActive: c.active !== false,
      });
    });

    return rows.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [saleProducts, combos]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    catalogRows.forEach((r) => set.add(r.category));
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))];
  }, [catalogRows]);

  // Helper para obtener precio y disponibilidad efectivos de un producto en una concesión
  const getEffectiveForCenter = (row: UnifiedCatalogRow, centerId: string) => {
    const ov = overrideMap.get(`${centerId}::${row.itemType}::${row.productId}`);
    const isAvailable = ov ? ov.isAvailable : row.houseActive;
    const price = ov && ov.priceOverride !== null ? ov.priceOverride : row.housePrice;
    const diffAmount = price - row.housePrice;
    const diffPct = row.housePrice > 0 ? (diffAmount / row.housePrice) * 100 : 0;
    const hasPriceDiff = Math.abs(diffAmount) >= 0.01;
    const isPausedLocally = ov ? !ov.isAvailable : false;
    return { ov, isAvailable, price, diffAmount, diffPct, hasPriceDiff, isPausedLocally };
  };

  // KPIs globales de comparación
  const stats = useMemo(() => {
    let diffCells = 0;
    let pausedCells = 0;
    let productsWithDiff = 0;

    catalogRows.forEach((row) => {
      let rowHasDiff = false;
      activeCenters.forEach((c) => {
        const eff = getEffectiveForCenter(row, c.id);
        if (eff.hasPriceDiff) {
          diffCells++;
          rowHasDiff = true;
        }
        if (eff.isPausedLocally) {
          pausedCells++;
        }
      });
      if (rowHasDiff) productsWithDiff++;
    });

    return {
      totalItems: catalogRows.length,
      productsWithDiff,
      diffCells,
      pausedCells,
    };
  }, [catalogRows, activeCenters, overrideMap]);

  // Filas filtradas
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogRows.filter((row) => {
      if (typeFilter !== 'all' && row.itemType !== typeFilter) return false;
      if (categoryFilter !== 'Todas' && row.category !== categoryFilter) return false;
      if (q) {
        const matches =
          row.name.toLowerCase().includes(q) ||
          row.code.toLowerCase().includes(q) ||
          row.category.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (onlyDiffsOrPaused) {
        const hasAnyDiffOrPause = activeCenters.some((c) => {
          const eff = getEffectiveForCenter(row, c.id);
          return eff.hasPriceDiff || eff.isPausedLocally;
        });
        if (!hasAnyDiffOrPause) return false;
      }
      return true;
    });
  }, [
    catalogRows,
    typeFilter,
    categoryFilter,
    searchQuery,
    onlyDiffsOrPaused,
    activeCenters,
    overrideMap,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, typeFilter, categoryFilter, onlyDiffsOrPaused, filteredRows.length]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const paginatedRows = filteredRows.slice(startIdx, startIdx + PAGE_SIZE);

  const handleToggleAvailability = async (row: UnifiedCatalogRow, centerId: string) => {
    if (!canManage) return;
    const cellKey = `${centerId}::${row.itemType}::${row.productId}`;
    const eff = getEffectiveForCenter(row, centerId);
    setSavingCellKey(cellKey);
    try {
      const res = await centerPricingService.upsertOverride({
        centerId,
        itemType: row.itemType,
        productId: row.productId,
        isAvailable: !eff.isAvailable,
        priceOverride: eff.ov ? eff.ov.priceOverride : row.housePrice,
      });
      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo actualizar disponibilidad.', 'danger');
        return;
      }
      setOverrides((prev) => {
        const filtered = prev.filter(
          (o) =>
            !(
              o.centerId === centerId &&
              o.itemType === row.itemType &&
              o.productId === row.productId
            )
        );
        return [...filtered, res.data!];
      });
      showToast(
        !eff.isAvailable
          ? `"${row.name}" habilitado en la concesión.`
          : `"${row.name}" pausado en la concesión.`,
        'info'
      );
    } finally {
      setSavingCellKey(null);
    }
  };

  const handleStartEditPrice = (row: UnifiedCatalogRow, centerId: string) => {
    if (!canManage) return;
    const cellKey = `${centerId}::${row.itemType}::${row.productId}`;
    const eff = getEffectiveForCenter(row, centerId);
    setEditingCellKey(cellKey);
    setEditingPriceInput(String(eff.price));
  };

  const handleSavePrice = async (row: UnifiedCatalogRow, centerId: string) => {
    const cellKey = `${centerId}::${row.itemType}::${row.productId}`;
    const parsed = Number(editingPriceInput.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed < 0) {
      showToast('Ingresá un precio válido mayor o igual a 0.', 'warning');
      return;
    }

    const eff = getEffectiveForCenter(row, centerId);
    setSavingCellKey(cellKey);
    try {
      const res = await centerPricingService.upsertOverride({
        centerId,
        itemType: row.itemType,
        productId: row.productId,
        isAvailable: eff.isAvailable,
        priceOverride: parsed,
      });
      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo guardar el precio.', 'danger');
        return;
      }
      setOverrides((prev) => {
        const filtered = prev.filter(
          (o) =>
            !(
              o.centerId === centerId &&
              o.itemType === row.itemType &&
              o.productId === row.productId
            )
        );
        return [...filtered, res.data!];
      });
      setEditingCellKey(null);
      showToast(`Precio actualizado para "${row.name}".`, 'success');
    } finally {
      setSavingCellKey(null);
    }
  };

  const handleResetToHousePrice = async (row: UnifiedCatalogRow, centerId: string) => {
    if (!canManage) return;
    const cellKey = `${centerId}::${row.itemType}::${row.productId}`;
    const eff = getEffectiveForCenter(row, centerId);
    setSavingCellKey(cellKey);
    try {
      const res = await centerPricingService.upsertOverride({
        centerId,
        itemType: row.itemType,
        productId: row.productId,
        isAvailable: eff.isAvailable,
        priceOverride: row.housePrice,
      });
      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo restaurar el precio.', 'danger');
        return;
      }
      setOverrides((prev) => {
        const filtered = prev.filter(
          (o) =>
            !(
              o.centerId === centerId &&
              o.itemType === row.itemType &&
              o.productId === row.productId
            )
        );
        return [...filtered, res.data!];
      });
      showToast(`Precio restaurado a Casa Madre (${fmt(row.housePrice)}).`, 'info');
    } finally {
      setSavingCellKey(null);
    }
  };

  const handleCopyHousePricesToCenter = async (centerId: string, centerName: string) => {
    if (!canManage) return;
    if (
      !window.confirm(
        `¿Copiar TODOS los precios y disponibilidad actuales de Casa Madre hacia "${centerName}"? Esto sobrescribirá las diferencias previas de esa concesión.`
      )
    ) {
      return;
    }
    setCopyingCenterId(centerId);
    try {
      const res = await centerPricingService.copyFromHouseToCenter(
        centerId,
        saleProducts || [],
        combos || [],
        { overwriteExisting: true }
      );
      if (!res.success) {
        showToast(res.error || 'No se pudieron copiar los precios.', 'danger');
        return;
      }
      await loadOverrides();
      showToast(
        `Se copiaron ${res.count} productos/combos desde Casa Madre a "${centerName}".`,
        'success'
      );
    } finally {
      setCopyingCenterId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Código',
      'Producto / Combo',
      'Tipo',
      'Categoría',
      'Precio Casa Madre',
      ...activeCenters.flatMap((c) => [
        `${c.code} ${c.name} (Precio)`,
        `${c.code} ${c.name} (Dif. %)`,
        `${c.code} ${c.name} (Disp.)`,
      ]),
    ];

    const lines = filteredRows.map((row) => {
      const base = [
        row.code,
        row.name,
        row.itemType === 'combo' ? 'Combo' : 'Carta',
        row.category,
        row.housePrice.toFixed(2),
      ];
      const perCenter = activeCenters.flatMap((c) => {
        const eff = getEffectiveForCenter(row, c.id);
        return [
          eff.price.toFixed(2),
          `${eff.diffPct >= 0 ? '+' : ''}${eff.diffPct.toFixed(1)}%`,
          eff.isAvailable ? 'Disponible' : 'Pausado',
        ];
      });
      return [...base, ...perCenter]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(',');
    });

    const csv = '\uFEFF' + [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comparativo_precios_concesiones_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* KPIs Resumen del Comparativo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
            Catálogo Casa Madre
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.totalItems}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Productos de carta y combos</p>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">
            Con precio diferencial
          </span>
          <p className="text-2xl font-black text-amber-600 mt-1">{stats.productsWithDiff}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {stats.diffCells} precios distintos vs. Casa Madre
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-wider text-rose-700">
            Pausados localmente
          </span>
          <p className="text-2xl font-black text-rose-600 mt-1">{stats.pausedCells}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">No disponibles en alguna concesión</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
            Concesiones activas
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">{activeCenters.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Recetas 100% unificadas en Casa Madre</p>
        </div>
      </div>

      {/* Barra de Filtros y Acciones */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar producto, código o combo..."
                className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#e84b73]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#e84b73]"
            >
              <option value="all">Carta y Combos</option>
              <option value="sale_product">Solo Carta</option>
              <option value="combo">Solo Combos</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#e84b73]"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/70 text-xs font-bold text-amber-900 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyDiffsOrPaused}
                onChange={(e) => setOnlyDiffsOrPaused(e.target.checked)}
                className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
              />
              <span>Solo diferencias / pausados</span>
            </label>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadOverrides}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tabla Matriz Comparativa */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div
          tabIndex={0}
          role="region"
          aria-label="Tabla comparativa de precios y disponibilidad"
          className="w-full max-w-full overflow-auto no-scrollbar focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/60"
          style={{ maxHeight: 'min(55vh, 480px)' }}
        >
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-20">
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4 min-w-[220px] sticky left-0 bg-slate-50 z-30 border-r border-slate-200">
                  Producto / Combo
                </th>
                <th className="py-3 px-4 text-right min-w-[130px] bg-slate-100 border-r border-slate-200">
                  Casa Madre
                </th>
                {activeCenters.map((center) => (
                  <th
                    key={center.id}
                    className="py-2.5 px-3 min-w-[190px] bg-slate-50 border-r border-slate-100 last:border-r-0"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] text-[#e84b73] block">
                          {center.code}
                        </span>
                        <span className="text-slate-900 font-black truncate block normal-case text-xs">
                          {center.name}
                        </span>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          disabled={copyingCenterId === center.id}
                          onClick={() => handleCopyHousePricesToCenter(center.id, center.name)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-amber-400 hover:text-amber-700 text-slate-500 transition cursor-pointer shrink-0"
                          title={`Copiar todos los precios de Casa Madre a ${center.name}`}
                        >
                          {copyingCenterId === center.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={2 + activeCenters.length}
                    className="py-12 text-center text-slate-400"
                  >
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#e84b73]" />
                    Cargando comparativo de precios...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={2 + activeCenters.length}
                    className="py-12 text-center text-slate-400 font-semibold"
                  >
                    No hay productos que coincidan con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 px-4 sticky left-0 bg-white z-10 border-r border-slate-200">
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                            row.itemType === 'combo'
                              ? 'bg-rose-50 text-[#e84b73] border border-rose-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {row.itemType === 'combo' ? 'Combo' : row.code}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 leading-tight">{row.name}</p>
                          <p className="text-[10px] text-slate-400 font-semibold">{row.category}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-mono font-black text-slate-900 bg-slate-50/70 border-r border-slate-200 whitespace-nowrap">
                      {fmt(row.housePrice)}
                    </td>

                    {activeCenters.map((center) => {
                      const cellKey = `${center.id}::${row.itemType}::${row.productId}`;
                      const eff = getEffectiveForCenter(row, center.id);
                      const isEditing = editingCellKey === cellKey;
                      const isSaving = savingCellKey === cellKey;

                      return (
                        <td
                          key={cellKey}
                          className={`py-2.5 px-3 border-r border-slate-100 last:border-r-0 ${
                            !eff.isAvailable
                              ? 'bg-rose-50/50'
                              : eff.hasPriceDiff
                              ? 'bg-amber-50/40'
                              : ''
                          }`}
                        >
                          {isEditing ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={editingPriceInput}
                                onChange={(e) => setEditingPriceInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSavePrice(row, center.id);
                                  if (e.key === 'Escape') setEditingCellKey(null);
                                }}
                                autoFocus
                                className="w-24 px-2 py-1 rounded-lg border border-amber-400 bg-white font-mono text-xs font-bold text-slate-900 focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => handleSavePrice(row, center.id)}
                                className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                                title="Guardar"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCellKey(null)}
                                className="p-1.5 rounded-lg bg-slate-200 text-slate-600 hover:bg-slate-300 cursor-pointer"
                                title="Cancelar"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`font-mono font-black ${
                                      !eff.isAvailable
                                        ? 'line-through text-rose-400'
                                        : eff.hasPriceDiff
                                        ? 'text-amber-800'
                                        : 'text-slate-800'
                                    }`}
                                  >
                                    {fmt(eff.price)}
                                  </span>
                                  {eff.hasPriceDiff && (
                                    <span
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                                        eff.diffAmount > 0
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-rose-100 text-rose-700'
                                      }`}
                                      title={`Diferencia: ${eff.diffAmount > 0 ? '+' : ''}${fmt(eff.diffAmount)}`}
                                    >
                                      {eff.diffAmount > 0 ? (
                                        <TrendingUp className="w-2.5 h-2.5" />
                                      ) : (
                                        <TrendingDown className="w-2.5 h-2.5" />
                                      )}
                                      {eff.diffPct > 0 ? '+' : ''}
                                      {eff.diffPct.toFixed(1)}%
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`text-[10px] font-bold block ${
                                    !eff.isAvailable
                                      ? 'text-rose-600'
                                      : eff.hasPriceDiff
                                      ? 'text-amber-700'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {!eff.isAvailable
                                    ? 'Pausado en local'
                                    : eff.hasPriceDiff
                                    ? `${eff.diffAmount > 0 ? '+' : ''}${fmt(eff.diffAmount)}`
                                    : '= Casa Madre'}
                                </span>
                              </div>

                              {canManage && (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleStartEditPrice(row, center.id)}
                                    className="p-1 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-amber-100/70 transition cursor-pointer"
                                    title="Editar precio en esta concesión"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>

                                  {eff.hasPriceDiff && (
                                    <button
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() => handleResetToHousePrice(row, center.id)}
                                      className="p-1 rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-100/70 transition cursor-pointer"
                                      title="Igualar al precio de Casa Madre"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleToggleAvailability(row, center.id)}
                                    className={`p-1 rounded-lg transition cursor-pointer ${
                                      eff.isAvailable
                                        ? 'text-emerald-600 hover:bg-emerald-100/70'
                                        : 'text-rose-600 bg-rose-100/80 hover:bg-rose-200'
                                    }`}
                                    title={
                                      eff.isAvailable
                                        ? 'Pausar en esta concesión'
                                        : 'Habilitar en esta concesión'
                                    }
                                  >
                                    {eff.isAvailable ? (
                                      <Eye className="w-3.5 h-3.5" />
                                    ) : (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginado (máx 10 registros por página) */}
        {!isLoading && filteredRows.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 font-medium">
              Mostrando <strong>{startIdx + 1}</strong>–
              <strong>{Math.min(startIdx + PAGE_SIZE, filteredRows.length)}</strong> de{' '}
              <strong>{filteredRows.length}</strong> registros
              {filteredRows.length !== catalogRows.length && (
                <> (filtrados de {catalogRows.length})</>
              )}
            </span>

            <div className="inline-flex items-center gap-1.5 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>

              <span className="px-2.5 py-1 text-slate-600 font-bold">
                Página {safePage} de {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
