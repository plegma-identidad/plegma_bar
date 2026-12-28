import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCenters } from '../../context/CenterContext';
import { isCasaCentralCenter } from '../../lib/centerScope';
import { centerMastersService } from '../../services/centerMastersService';
import { centerRecipeSubstitutionsService } from '../../services/centerRecipeSubstitutionsService';
import {
  CenterRecipeSubstitution,
  RecipeSubstitutionAction,
  RecipeSubstitutionTargetType,
} from '../../types';
import { SearchableSelect } from '../ui/SearchableSelect';

const PAGE_SIZE = 10;

interface RecipeSubstitutionsPanelProps {
  canManage: boolean;
  onExtensionsChanged?: () => Promise<void>;
}

export const RecipeSubstitutionsPanel: React.FC<RecipeSubstitutionsPanelProps> = ({
  canManage,
  onExtensionsChanged,
}) => {
  const {
    allItems,
    allProductionProducts,
    allSaleProducts,
    recipeSubstitutions,
    recipeSubstitutionsMissingTable,
    refreshRecipeSubstitutions,
    refreshMasterExtensions,
    showToast,
    logAudit,
  } = useApp();
  const { allCenters } = useCenters();

  const activeCenters = useMemo(() => allCenters.filter((c) => c.active), [allCenters]);
  const activeConcessions = useMemo(
    () => activeCenters.filter((c) => !isCasaCentralCenter(c)),
    [activeCenters]
  );

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [centerFilter, setCenterFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Modal Crear / Editar Reemplazo
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [formCenterId, setFormCenterId] = useState('');
  const [formTargetType, setFormTargetType] = useState<RecipeSubstitutionTargetType>('all');
  const [formTargetId, setFormTargetId] = useState('');
  const [formOriginalItemId, setFormOriginalItemId] = useState('');
  const [formAction, setFormAction] = useState<RecipeSubstitutionAction>('replace');
  const [formReplacementItemId, setFormReplacementItemId] = useState('');
  const [formReplacementQty, setFormReplacementQty] = useState('');
  const [formReplacementUnit, setFormReplacementUnit] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [autoExtendReplacement, setAutoExtendReplacement] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const itemById = useMemo(() => new Map(allItems.map((i) => [i.id, i])), [allItems]);
  const centerById = useMemo(() => new Map(allCenters.map((c) => [c.id, c])), [allCenters]);
  const saleById = useMemo(
    () => new Map(allSaleProducts.map((s) => [s.id, s])),
    [allSaleProducts]
  );
  const prodById = useMemo(
    () => new Map(allProductionProducts.map((p) => [p.id, p])),
    [allProductionProducts]
  );

  const itemOptions = useMemo(
    () =>
      [...allItems]
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
        .map((it) => ({
          value: it.id,
          label: it.name,
          sublabel: `${it.code} · ${it.category} · $${(Number(it.currentPrice) || 0).toLocaleString('es-AR')}/${it.storageUnit}`,
        })),
    [allItems]
  );

  const saleProductOptions = useMemo(
    () =>
      [...allSaleProducts]
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
        .map((sp) => ({
          value: sp.id,
          label: sp.name,
          sublabel: `${sp.code} · ${sp.category}`,
        })),
    [allSaleProducts]
  );

  const productionOptions = useMemo(
    () =>
      [...allProductionProducts]
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
        .map((pr) => ({
          value: pr.id,
          label: pr.name,
          sublabel: `${pr.code} · ${pr.category}`,
        })),
    [allProductionProducts]
  );

  const filteredSubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipeSubstitutions.filter((sub) => {
      if (centerFilter !== 'all' && sub.centerId !== centerFilter) return false;
      if (!q) return true;
      const centerName = centerById.get(sub.centerId)?.name || '';
      const origName = itemById.get(sub.originalItemId)?.name || '';
      const replName = sub.replacementItemId ? itemById.get(sub.replacementItemId)?.name || '' : '';
      const targetName =
        sub.targetType === 'sale_product' && sub.targetId
          ? saleById.get(sub.targetId)?.name || ''
          : sub.targetType === 'production' && sub.targetId
          ? prodById.get(sub.targetId)?.name || ''
          : 'todas las recetas';
      return (
        centerName.toLowerCase().includes(q) ||
        origName.toLowerCase().includes(q) ||
        replName.toLowerCase().includes(q) ||
        targetName.toLowerCase().includes(q) ||
        (sub.notes || '').toLowerCase().includes(q)
      );
    });
  }, [recipeSubstitutions, centerFilter, searchQuery, centerById, itemById, saleById, prodById]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, centerFilter, filteredSubs.length]);

  const totalPages = Math.max(1, Math.ceil(filteredSubs.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const paginatedSubs = filteredSubs.slice(startIdx, startIdx + PAGE_SIZE);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshRecipeSubstitutions();
    } finally {
      setIsRefreshing(false);
    }
  };

  const openModal = (existing?: CenterRecipeSubstitution) => {
    setEditingId(existing?.id);
    setFormCenterId(
      existing?.centerId || activeConcessions[0]?.id || activeCenters[0]?.id || ''
    );
    setFormTargetType(existing?.targetType || 'all');
    setFormTargetId(existing?.targetId || '');
    setFormOriginalItemId(existing?.originalItemId || '');
    setFormAction(existing?.action || 'replace');
    setFormReplacementItemId(existing?.replacementItemId || '');
    setFormReplacementQty(
      existing?.replacementQuantity != null ? String(existing.replacementQuantity) : ''
    );
    setFormReplacementUnit(existing?.replacementUnit || '');
    setFormNotes(existing?.notes || '');
    setAutoExtendReplacement(true);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || isSaving) return;

    if (!formCenterId) {
      showToast('Seleccioná una concesión.', 'warning');
      return;
    }
    if (!formOriginalItemId) {
      showToast('Seleccioná el insumo original a sustituir o excluir.', 'warning');
      return;
    }
    if (formTargetType !== 'all' && !formTargetId) {
      showToast('Seleccioná la receta específica.', 'warning');
      return;
    }
    if (formAction === 'replace' && !formReplacementItemId) {
      showToast('Seleccioná el insumo reemplazante.', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      const res = await centerRecipeSubstitutionsService.save({
        id: editingId,
        centerId: formCenterId,
        targetType: formTargetType,
        targetId: formTargetType === 'all' ? null : formTargetId,
        originalItemId: formOriginalItemId,
        action: formAction,
        replacementItemId: formAction === 'replace' ? formReplacementItemId : null,
        replacementQuantity:
          formAction === 'replace' && formReplacementQty.trim()
            ? Number(formReplacementQty)
            : null,
        replacementUnit:
          formAction === 'replace' && formReplacementUnit.trim()
            ? formReplacementUnit.trim()
            : null,
        notes: formNotes,
        active: true,
      });

      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo guardar el reemplazo local.', 'danger');
        return;
      }

      // Extender automáticamente el insumo reemplazante a la concesión si corresponde
      if (formAction === 'replace' && formReplacementItemId && autoExtendReplacement) {
        const replItem = itemById.get(formReplacementItemId);
        if (replItem) {
          await centerMastersService.upsertItemExtension({
            centerId: formCenterId,
            itemId: replItem.id,
            isExtended: true,
            minStock: replItem.minStock || 0,
            maxStock: replItem.maxStock || 0,
            location: replItem.location || '',
          });
        }
      }

      const centerLabel = centerById.get(formCenterId)?.name || 'Concesión';
      const origLabel = itemById.get(formOriginalItemId)?.name || 'Insumo';
      const replLabel =
        formAction === 'replace'
          ? itemById.get(formReplacementItemId)?.name || 'Reemplazo'
          : 'Excluido';

      logAudit(
        'Reemplazo Local de Receta',
        'maestro',
        res.data.id,
        `${centerLabel}: ${origLabel} → ${replLabel}`
      );

      await Promise.all([
        refreshRecipeSubstitutions(),
        refreshMasterExtensions(),
        onExtensionsChanged ? onExtensionsChanged() : Promise.resolve(),
      ]);

      setModalOpen(false);
      showToast(
        formAction === 'replace'
          ? `Reemplazo guardado para ${centerLabel}: "${origLabel}" → "${replLabel}".`
          : `Exclusión guardada para ${centerLabel}: "${origLabel}".`,
        'success'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (sub: CenterRecipeSubstitution) => {
    if (!canManage) return;
    const origName = itemById.get(sub.originalItemId)?.name || 'insumo';
    const centerName = centerById.get(sub.centerId)?.name || 'concesión';
    if (!window.confirm(`¿Eliminar el reemplazo local de "${origName}" en ${centerName}?`)) {
      return;
    }

    setDeletingId(sub.id);
    try {
      const res = await centerRecipeSubstitutionsService.delete(sub.id);
      if (!res.success) {
        showToast(res.error || 'No se pudo eliminar el reemplazo.', 'danger');
        return;
      }
      await refreshRecipeSubstitutions();
      showToast('Reemplazo local eliminado. La sucursal vuelve a usar la receta base.', 'info');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {recipeSubstitutionsMissingTable && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-950">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-extrabold">
              Falta ejecutar la migración SQL de Reemplazos Locales en Supabase
            </p>
            <p className="text-amber-900">
              Ejecutá <code className="font-mono font-bold">supabase/migrations_recipe_substitutions.sql</code> en el
              SQL Editor de Supabase para habilitar sustituciones y exclusiones de insumos por concesión.
            </p>
          </div>
        </div>
      )}

      {/* Barra de filtros + botón Nuevo Reemplazo */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar insumo, reemplazo, receta o sucursal..."
              className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs focus:outline-none focus:border-[#e84b73]"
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
            value={centerFilter}
            onChange={(e) => setCenterFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#e84b73]"
          >
            <option value="all">Todas las concesiones</option>
            {activeCenters.map((c) => (
              <option key={c.id} value={c.id}>
                {isCasaCentralCenter(c) ? 'Casa Central' : c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => openModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo Reemplazo Local</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabla Scrolleable sin barra visible (máx 10 por página) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div
          tabIndex={0}
          role="region"
          aria-label="Listado de reemplazos locales de insumos en recetas"
          className="w-full max-w-full overflow-auto no-scrollbar focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/60"
          style={{ maxHeight: 'min(55vh, 480px)' }}
        >
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">Concesión</th>
                <th className="py-3 px-4">Alcance en Recetas</th>
                <th className="py-3 px-4">Insumo Base → Reemplazo Local</th>
                <th className="py-3 px-4">Cant. / Unidad</th>
                <th className="py-3 px-4">Notas</th>
                {canManage && <th className="py-3 px-4 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginatedSubs.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 6 : 5}
                    className="py-12 text-center text-slate-400 space-y-1"
                  >
                    <Repeat className="w-7 h-7 mx-auto text-slate-300 mb-1" />
                    <p className="font-semibold text-slate-600">
                      No hay reemplazos locales configurados.
                    </p>
                    <p className="text-[11px]">
                      Todas las sucursales utilizan los insumos exactos de las recetas de Casa Central.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedSubs.map((sub) => {
                  const center = centerById.get(sub.centerId);
                  const origItem = itemById.get(sub.originalItemId);
                  const replItem = sub.replacementItemId
                    ? itemById.get(sub.replacementItemId)
                    : undefined;

                  const scopeLabel =
                    sub.targetType === 'all'
                      ? 'Todas las recetas de la sucursal'
                      : sub.targetType === 'sale_product'
                      ? `Carta: ${saleById.get(sub.targetId || '')?.name || 'Producto'}`
                      : `Producción: ${prodById.get(sub.targetId || '')?.name || 'Semielaborado'}`;

                  return (
                    <tr key={sub.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-mono text-[10px] font-bold text-[#e84b73] block">
                          {center?.code || 'CON'}
                        </span>
                        <span className="font-bold text-slate-900">
                          {center
                            ? isCasaCentralCenter(center)
                              ? 'Casa Central'
                              : center.name
                            : 'Centro'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            sub.targetType === 'all'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : sub.targetType === 'sale_product'
                              ? 'bg-rose-50 text-[#e84b73] border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {scopeLabel}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 line-through font-semibold">
                            {origItem?.name || sub.originalItemId}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {sub.action === 'exclude' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-extrabold">
                              <Ban className="w-3 h-3" />
                              <span>Excluido en esta sucursal</span>
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-extrabold">
                              {replItem?.name || 'Insumo reemplazante'}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600">
                        {sub.action === 'exclude'
                          ? '—'
                          : sub.replacementQuantity != null
                          ? `${sub.replacementQuantity} ${sub.replacementUnit || replItem?.storageUnit || ''}`
                          : `Misma cant. (${sub.replacementUnit || replItem?.storageUnit || 'receta'})`}
                      </td>

                      <td className="py-3 px-4 text-slate-500 max-w-[200px] truncate">
                        {sub.notes || '—'}
                      </td>

                      {canManage && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openModal(sub)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                              title="Editar reemplazo"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === sub.id}
                              onClick={() => handleDelete(sub)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 transition cursor-pointer"
                              title="Eliminar reemplazo"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredSubs.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 font-medium">
              Mostrando <strong>{startIdx + 1}</strong>–
              <strong>{Math.min(startIdx + PAGE_SIZE, filteredSubs.length)}</strong> de{' '}
              <strong>{filteredSubs.length}</strong> reemplazos
            </span>

            <div className="inline-flex items-center gap-1.5 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Crear / Editar Reemplazo Local */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-[#e84b73] flex items-center justify-center border border-rose-100">
                  <Repeat className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    {editingId ? 'Editar Reemplazo Local' : 'Nuevo Reemplazo Local de Insumo'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Sustituí o excluí un insumo en una sucursal sin alterar la receta de Casa Central.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 flex-1 min-h-0 overflow-y-auto no-scrollbar text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                    1. Concesión / Centro *
                  </label>
                  <select
                    value={formCenterId}
                    onChange={(e) => setFormCenterId(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-800 focus:outline-none focus:border-[#e84b73]"
                  >
                    <option value="">Seleccionar centro...</option>
                    {activeCenters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isCasaCentralCenter(c) ? 'Casa Central' : c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                    2. Alcance en Recetas *
                  </label>
                  <select
                    value={formTargetType}
                    onChange={(e) => {
                      setFormTargetType(e.target.value as RecipeSubstitutionTargetType);
                      setFormTargetId('');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-800 focus:outline-none focus:border-[#e84b73]"
                  >
                    <option value="all">Todas las recetas de esta sucursal</option>
                    <option value="sale_product">Solo un Producto de Carta</option>
                    <option value="production">Solo una Producción</option>
                  </select>
                </div>
              </div>

              {formTargetType === 'sale_product' && (
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                    Producto de Carta *
                  </label>
                  <SearchableSelect
                    options={saleProductOptions}
                    value={formTargetId}
                    onChange={setFormTargetId}
                    placeholder="Buscar producto de carta..."
                    searchPlaceholder="Escribir nombre o código..."
                  />
                </div>
              )}

              {formTargetType === 'production' && (
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                    Producción / Semielaborado *
                  </label>
                  <SearchableSelect
                    options={productionOptions}
                    value={formTargetId}
                    onChange={setFormTargetId}
                    placeholder="Buscar producción..."
                    searchPlaceholder="Escribir nombre o código..."
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                  3. Insumo Original (en receta base) *
                </label>
                <SearchableSelect
                  options={itemOptions}
                  value={formOriginalItemId}
                  onChange={setFormOriginalItemId}
                  placeholder="Seleccionar insumo original..."
                  searchPlaceholder="Buscar por nombre, código o categoría..."
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                  4. Acción en esta concesión
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormAction('replace')}
                    className={`p-2.5 rounded-xl border text-left font-bold transition cursor-pointer ${
                      formAction === 'replace'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    Reemplazar por otro insumo
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormAction('exclude')}
                    className={`p-2.5 rounded-xl border text-left font-bold transition cursor-pointer ${
                      formAction === 'exclude'
                        ? 'bg-rose-50 border-rose-400 text-rose-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    Excluir de la receta local
                  </button>
                </div>
              </div>

              {formAction === 'replace' && (
                <>
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                      5. Insumo Reemplazante *
                    </label>
                    <SearchableSelect
                      options={itemOptions.filter((o) => o.value !== formOriginalItemId)}
                      value={formReplacementItemId}
                      onChange={setFormReplacementItemId}
                      placeholder="Seleccionar insumo reemplazante..."
                      searchPlaceholder="Buscar insumo local o de catálogo..."
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Cantidad distinta (opcional)
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={formReplacementQty}
                        onChange={(e) => setFormReplacementQty(e.target.value)}
                        placeholder="Vacío = misma cantidad"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#e84b73]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Unidad (opcional)
                      </label>
                      <input
                        type="text"
                        value={formReplacementUnit}
                        onChange={(e) => setFormReplacementUnit(e.target.value)}
                        placeholder="Vacío = unidad del insumo"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#e84b73]"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoExtendReplacement}
                      onChange={(e) => setAutoExtendReplacement(e.target.checked)}
                      className="mt-0.5 rounded border-emerald-400 text-[#e84b73]"
                    />
                    <span className="text-[11px] font-semibold">
                      Extender automáticamente el insumo reemplazante a esta concesión si todavía no
                      está habilitado.
                    </span>
                  </label>
                </>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Observaciones / Motivo (opcional)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ej.: Proveedor regional de La Calera"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#e84b73]"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-2 shrink-0 bg-slate-50/60">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Guardar Reemplazo</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
