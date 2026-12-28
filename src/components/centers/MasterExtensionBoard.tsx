import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Layers,
  Loader2,
  Package,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCenters } from '../../context/CenterContext';
import { isCasaCentralCenter } from '../../lib/centerScope';
import {
  AllMasterExtensionsSnapshot,
  centerMastersService,
} from '../../services/centerMastersService';
import { centerRecipeSubstitutionsService } from '../../services/centerRecipeSubstitutionsService';
import { RecipeSubstitutionsPanel } from './RecipeSubstitutionsPanel';
import { SearchableSelect } from '../ui/SearchableSelect';
import {
  CenterItemExtension,
  CenterOverrideItemType,
  CenterProductOverride,
  CenterProductionExtension,
  CenterProviderExtension,
  MasterEntityType,
} from '../../types';

const PAGE_SIZE = 10;

const fmtCurrency = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
  }).format(n);

interface MasterExtensionBoardProps {
  canManage: boolean;
}

interface UnifiedBoardRow {
  rowKey: string;
  entityId: string;
  catalogItemType?: CenterOverrideItemType;
  code: string;
  name: string;
  category: string;
  subtitle?: string;
  basePrice?: number;
  baseMinStock?: number;
  baseMaxStock?: number;
  baseUnit?: string;
  baseLocation?: string;
  baseActive: boolean;
  metaBadge?: string;
}

export const MasterExtensionBoard: React.FC<MasterExtensionBoardProps> = ({ canManage }) => {
  const {
    allItems: items,
    allProviders: providers,
    allProductionProducts: productionProducts,
    allSaleProducts: saleProducts,
    allCombos: combos,
    recipeSubstitutions,
    showToast,
    logAudit,
    refreshMasterExtensions,
    refreshRecipeSubstitutions,
  } = useApp();
  const { allCenters } = useCenters();

  // Separar Casa Central de las Concesiones reales (sin duplicar columnas)
  const casaCentralCenter = useMemo(
    () => allCenters.find((c) => isCasaCentralCenter(c)) || null,
    [allCenters]
  );
  const activeConcessions = useMemo(
    () => allCenters.filter((c) => c.active && !isCasaCentralCenter(c)),
    [allCenters]
  );

  // Pestaña activa de maestro
  const [activeMaster, setActiveMaster] = useState<MasterEntityType>('catalog');

  // Snapshot de extensiones en Supabase
  const [snapshot, setSnapshot] = useState<AllMasterExtensionsSnapshot>({
    itemExtensions: [],
    providerExtensions: [],
    productionExtensions: [],
    productOverrides: [],
    missingTables: [],
  });
  const [isLoading, setIsLoading] = useState(true);

  // Filtros y paginado
  const [searchQuery, setSearchQuery] = useState('');
  const [catalogTypeFilter, setCatalogTypeFilter] = useState<'all' | 'sale_product' | 'combo'>(
    'all'
  );
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [extensionFilter, setExtensionFilter] = useState<
    'all' | 'pending' | 'diffs_or_paused'
  >('all');
  const [currentPage, setCurrentPage] = useState(1);

  // Selección múltiple para extensión masiva
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [bulkTargetCenterIds, setBulkTargetCenterIds] = useState<string[]>([]);
  const [bulkIncludeDeps, setBulkIncludeDeps] = useState(true);
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Edición inline de celda (precio en Carta/Combos o mín/máx en Insumos)
  const [editingCellKey, setEditingCellKey] = useState<string | null>(null);
  const [editingPriceInput, setEditingPriceInput] = useState('');
  const [editingMinInput, setEditingMinInput] = useState('');
  const [editingMaxInput, setEditingMaxInput] = useState('');
  const [editingLocationInput, setEditingLocationInput] = useState('');
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);

  // Ficha rápida de lectura (al hacer clic sobre el nombre en la columna izquierda)
  const [detailRow, setDetailRow] = useState<UnifiedBoardRow | null>(null);

  // Confirmación con impacto en recetas al retirar un Insumo o Producción
  const [retireImpactModal, setRetireImpactModal] = useState<{
    row: UnifiedBoardRow;
    centerId: string;
    centerName: string;
    affectedProductions: string[];
    affectedSaleProducts: string[];
    affectedCombos: string[];
  } | null>(null);
  const [retireReplacementMode, setRetireReplacementMode] = useState<'none' | 'replace' | 'exclude'>('none');
  const [retireReplacementItemId, setRetireReplacementItemId] = useState('');
  const [isApplyingRetire, setIsApplyingRetire] = useState(false);

  // Asistente "Extender / Clonar entre Centros"
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardSource, setWizardSource] = useState<string | 'HOUSE'>('HOUSE');
  const [wizardTargets, setWizardTargets] = useState<string[]>([]);
  const [wizardIncludeItems, setWizardIncludeItems] = useState(true);
  const [wizardIncludeProviders, setWizardIncludeProviders] = useState(true);
  const [wizardIncludeProductions, setWizardIncludeProductions] = useState(true);
  const [wizardIncludeCatalog, setWizardIncludeCatalog] = useState(true);
  const [wizardIncludeDeps, setWizardIncludeDeps] = useState(true);
  const [wizardPolicy, setWizardPolicy] = useState<'missing_only' | 'overwrite'>('missing_only');
  const [isWizardRunning, setIsWizardRunning] = useState(false);

  const loadSnapshot = async () => {
    setIsLoading(true);
    try {
      const data = await centerMastersService.getAllExtensions();
      setSnapshot(data);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
  }, []);

  // Preseleccionar concesiones destino por defecto para barra masiva
  useEffect(() => {
    if (activeConcessions.length > 0 && bulkTargetCenterIds.length === 0) {
      setBulkTargetCenterIds(activeConcessions.map((c) => c.id));
    }
  }, [activeConcessions]);

  // Al cambiar de maestro, resetear filtros y selección
  useEffect(() => {
    setSearchQuery('');
    setCategoryFilter('Todas');
    setExtensionFilter('all');
    setSelectedRowKeys([]);
    setEditingCellKey(null);
    setCurrentPage(1);
  }, [activeMaster]);

  // Mapas rápidos O(1)
  const itemExtMap = useMemo(() => {
    const map = new Map<string, CenterItemExtension>();
    snapshot.itemExtensions.forEach((e) => map.set(`${e.centerId}::${e.itemId}`, e));
    return map;
  }, [snapshot.itemExtensions]);

  const provExtMap = useMemo(() => {
    const map = new Map<string, CenterProviderExtension>();
    snapshot.providerExtensions.forEach((e) => map.set(`${e.centerId}::${e.providerId}`, e));
    return map;
  }, [snapshot.providerExtensions]);

  const prodExtMap = useMemo(() => {
    const map = new Map<string, CenterProductionExtension>();
    snapshot.productionExtensions.forEach((e) => map.set(`${e.centerId}::${e.productionId}`, e));
    return map;
  }, [snapshot.productionExtensions]);

  const overrideMap = useMemo(() => {
    const map = new Map<string, CenterProductOverride>();
    snapshot.productOverrides.forEach((o) =>
      map.set(`${o.centerId}::${o.itemType}::${o.productId}`, o)
    );
    return map;
  }, [snapshot.productOverrides]);

  // Determinar si ya hay filas cargadas en las tablas de extensión para cada tipo
  const hasExplicitItemExtRows = snapshot.itemExtensions.length > 0;
  const hasExplicitProvExtRows = snapshot.providerExtensions.length > 0;
  const hasExplicitProdExtRows = snapshot.productionExtensions.length > 0;
  const hasExplicitCatalogExtRows = snapshot.productOverrides.length > 0;

  // Helpers de estado por celda
  const getItemCellState = (row: UnifiedBoardRow, centerId: string) => {
    const ext = itemExtMap.get(`${centerId}::${row.entityId}`);
    // Si la tabla todavía no tiene backfill (0 registros), mostrar extendido por compatibilidad
    const isExtended = ext ? ext.isExtended : !hasExplicitItemExtRows;
    return {
      ext,
      isExtended,
      currentStock: ext ? ext.currentStock : 0,
      minStock: ext ? ext.minStock : row.baseMinStock ?? 0,
      maxStock: ext?.maxStock != null ? ext.maxStock : row.baseMaxStock ?? 0,
      location: ext?.location || row.baseLocation || '',
      hasLocalOverride: Boolean(
        ext &&
          (ext.minStock !== (row.baseMinStock ?? 0) ||
            (ext.maxStock != null && ext.maxStock !== (row.baseMaxStock ?? 0)) ||
            (ext.location && ext.location !== (row.baseLocation || '')))
      ),
    };
  };

  const getProviderCellState = (row: UnifiedBoardRow, centerId: string) => {
    const ext = provExtMap.get(`${centerId}::${row.entityId}`);
    const isExtended = ext ? ext.isExtended : !hasExplicitProvExtRows;
    return { ext, isExtended };
  };

  const getProductionCellState = (row: UnifiedBoardRow, centerId: string) => {
    const ext = prodExtMap.get(`${centerId}::${row.entityId}`);
    const isExtended = ext ? ext.isExtended : !hasExplicitProdExtRows;
    return { ext, isExtended };
  };

  const getCatalogCellState = (row: UnifiedBoardRow, centerId: string) => {
    const itemType = row.catalogItemType || 'sale_product';
    const ov = overrideMap.get(`${centerId}::${itemType}::${row.entityId}`);
    const isExtended = ov ? ov.isExtended !== false : !hasExplicitCatalogExtRows;
    const isAvailable = ov ? ov.isAvailable : row.baseActive;
    const housePrice = row.basePrice ?? 0;
    const price = ov && ov.priceOverride != null ? ov.priceOverride : housePrice;
    const diffAmount = price - housePrice;
    const diffPct = housePrice > 0 ? (diffAmount / housePrice) * 100 : 0;
    return {
      ov,
      isExtended,
      isAvailable,
      price,
      diffAmount,
      diffPct,
      hasPriceDiff: isExtended && Math.abs(diffAmount) >= 0.01,
      isPausedLocally: isExtended && !isAvailable,
    };
  };

  const isRowExtendedInCenter = (row: UnifiedBoardRow, centerId: string): boolean => {
    if (activeMaster === 'items') return getItemCellState(row, centerId).isExtended;
    if (activeMaster === 'providers') return getProviderCellState(row, centerId).isExtended;
    if (activeMaster === 'productions') return getProductionCellState(row, centerId).isExtended;
    return getCatalogCellState(row, centerId).isExtended;
  };

  // Filas del universo según maestro seleccionado
  const universeRows = useMemo<UnifiedBoardRow[]>(() => {
    if (activeMaster === 'items') {
      return [...(items || [])]
        .map((it) => ({
          rowKey: `item::${it.id}`,
          entityId: it.id,
          code: it.code || 'INS',
          name: it.name,
          category: it.category || 'Sin categoría',
          subtitle: it.brand || undefined,
          basePrice: Number(it.currentPrice) || 0,
          baseMinStock: Number(it.minStock) || 0,
          baseMaxStock: Number(it.maxStock) || 0,
          baseUnit: it.storageUnit || 'un',
          baseLocation: it.location || '',
          baseActive: it.active !== false,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }

    if (activeMaster === 'providers') {
      return [...(providers || [])]
        .map((p) => ({
          rowKey: `provider::${p.id}`,
          entityId: p.id,
          code: p.code || 'PRV',
          name: p.name,
          category: p.rubro || 'Sin rubro',
          subtitle: p.commercialName && p.commercialName !== p.name ? p.commercialName : p.phone,
          baseActive: p.active !== false,
          metaBadge: p.purchaseFrequency || undefined,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }

    if (activeMaster === 'productions') {
      return [...(productionProducts || [])]
        .map((pr) => ({
          rowKey: `production::${pr.id}`,
          entityId: pr.id,
          code: pr.code || 'PRD',
          name: pr.name,
          category: pr.category || 'Producciones',
          subtitle: `${pr.recipe?.length || 0} insumos en receta`,
          basePrice: Number(pr.costPrice || pr.unitCost) || 0,
          baseUnit: pr.unit || 'un',
          baseActive: pr.active !== false,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }

    // Carta & Combos
    const rows: UnifiedBoardRow[] = [];
    (saleProducts || []).forEach((sp) => {
      rows.push({
        rowKey: `sale_product::${sp.id}`,
        entityId: sp.id,
        catalogItemType: 'sale_product',
        code: sp.code || 'CRT',
        name: sp.name,
        category: sp.category || 'General',
        subtitle: sp.productType === 'Reventa' || sp.productType === 'REVENTA' ? 'Reventa' : 'Fabricación',
        basePrice: Number(sp.sellingPrice) || 0,
        baseActive: sp.active !== false,
      });
    });
    (combos || []).forEach((cb) => {
      rows.push({
        rowKey: `combo::${cb.id}`,
        entityId: cb.id,
        catalogItemType: 'combo',
        code: cb.code || 'CMB',
        name: cb.name,
        category: cb.category || 'Combos',
        subtitle: `${cb.sections?.length || 0} secciones`,
        basePrice: Number(cb.sellingPrice) || 0,
        baseActive: cb.active !== false,
        metaBadge: 'Combo',
      });
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [activeMaster, items, providers, productionProducts, saleProducts, combos]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    universeRows.forEach((r) => set.add(r.category));
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))];
  }, [universeRows]);

  // KPIs del maestro activo
  const kpis = useMemo(() => {
    let extendedLinks = 0;
    let rowsWithMissing = 0;
    let specialCount = 0; // precios diferenciales/pausados en Carta o overrides locales en Insumos

    universeRows.forEach((row) => {
      let missingInSome = false;
      activeConcessions.forEach((c) => {
        if (activeMaster === 'catalog') {
          const st = getCatalogCellState(row, c.id);
          if (st.isExtended) {
            extendedLinks++;
            if (st.hasPriceDiff || st.isPausedLocally) specialCount++;
          } else {
            missingInSome = true;
          }
        } else if (activeMaster === 'items') {
          const st = getItemCellState(row, c.id);
          if (st.isExtended) {
            extendedLinks++;
            if (st.hasLocalOverride) specialCount++;
          } else {
            missingInSome = true;
          }
        } else {
          if (isRowExtendedInCenter(row, c.id)) {
            extendedLinks++;
          } else {
            missingInSome = true;
          }
        }
      });
      if (missingInSome) rowsWithMissing++;
    });

    return {
      totalUniverse: universeRows.length,
      extendedLinks,
      totalPossibleLinks: universeRows.length * activeConcessions.length,
      rowsWithMissing,
      specialCount,
    };
  }, [universeRows, activeConcessions, activeMaster, snapshot]);

  // Filas filtradas
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return universeRows.filter((row) => {
      if (activeMaster === 'catalog' && catalogTypeFilter !== 'all') {
        if (row.catalogItemType !== catalogTypeFilter) return false;
      }
      if (categoryFilter !== 'Todas' && row.category !== categoryFilter) return false;
      if (q) {
        const match =
          row.name.toLowerCase().includes(q) ||
          row.code.toLowerCase().includes(q) ||
          row.category.toLowerCase().includes(q) ||
          (row.subtitle || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      if (extensionFilter === 'pending') {
        const missing = activeConcessions.some((c) => !isRowExtendedInCenter(row, c.id));
        if (!missing) return false;
      } else if (extensionFilter === 'diffs_or_paused' && activeMaster === 'catalog') {
        const hasDiff = activeConcessions.some((c) => {
          const st = getCatalogCellState(row, c.id);
          return st.hasPriceDiff || st.isPausedLocally;
        });
        if (!hasDiff) return false;
      }
      return true;
    });
  }, [
    universeRows,
    activeMaster,
    catalogTypeFilter,
    categoryFilter,
    searchQuery,
    extensionFilter,
    activeConcessions,
    snapshot,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, catalogTypeFilter, categoryFilter, extensionFilter, filteredRows.length]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const paginatedRows = filteredRows.slice(startIdx, startIdx + PAGE_SIZE);

  // Detectar recetas afectadas al retirar un Insumo o Producción de un centro
  const findAffectedRecipes = (row: UnifiedBoardRow) => {
    const affectedProductions: string[] = [];
    const affectedSaleProducts: string[] = [];
    const affectedCombos: string[] = [];

    if (activeMaster === 'items') {
      const impactedProdIds = new Set<string>();
      (productionProducts || []).forEach((pr) => {
        if ((pr.recipe || []).some((rc) => rc.itemId === row.entityId)) {
          affectedProductions.push(pr.name);
          impactedProdIds.add(pr.id);
        }
      });

      (saleProducts || []).forEach((sp) => {
        const comps = sp.recipeComponents || sp.recipe || [];
        const usesItemDirectly =
          sp.linkedItemId === row.entityId ||
          comps.some((rc) => rc.componentId === row.entityId);
        const usesImpactedProd = comps.some((rc) => impactedProdIds.has(rc.componentId));
        if (usesItemDirectly || usesImpactedProd) {
          affectedSaleProducts.push(sp.name);
        }
      });

      (combos || []).forEach((cb) => {
        const uses = (cb.sections || []).some((sec) =>
          (sec.items || []).some(
            (si) => si.componentId === row.entityId || impactedProdIds.has(si.componentId)
          )
        );
        if (uses) affectedCombos.push(cb.name);
      });
    } else if (activeMaster === 'productions') {
      (saleProducts || []).forEach((sp) => {
        const comps = sp.recipeComponents || sp.recipe || [];
        if (comps.some((rc) => rc.componentId === row.entityId)) {
          affectedSaleProducts.push(sp.name);
        }
      });
      (combos || []).forEach((cb) => {
        const uses = (cb.sections || []).some((sec) =>
          (sec.items || []).some((si) => si.componentId === row.entityId)
        );
        if (uses) affectedCombos.push(cb.name);
      });
    }

    return { affectedProductions, affectedSaleProducts, affectedCombos };
  };

  // Handlers de toggle / edición por celda
  const handleToggleExtension = async (
    row: UnifiedBoardRow,
    centerId: string,
    centerName: string,
    nextExtended: boolean,
    skipImpactCheck = false
  ) => {
    if (!canManage) return;

    if (!nextExtended && !skipImpactCheck && (activeMaster === 'items' || activeMaster === 'productions')) {
      const impact = findAffectedRecipes(row);
      const totalImpacted =
        impact.affectedProductions.length +
        impact.affectedSaleProducts.length +
        impact.affectedCombos.length;
      if (totalImpacted > 0) {
        setRetireReplacementMode('none');
        setRetireReplacementItemId('');
        setRetireImpactModal({
          row,
          centerId,
          centerName,
          ...impact,
        });
        return;
      }
    }

    const cellKey = `${centerId}::${row.rowKey}`;
    setSavingCellKey(cellKey);
    try {
      if (activeMaster === 'items') {
        const current = getItemCellState(row, centerId);
        const res = await centerMastersService.upsertItemExtension({
          centerId,
          itemId: row.entityId,
          isExtended: nextExtended,
          currentStock: current.currentStock,
          minStock: current.minStock,
          maxStock: current.maxStock,
          location: current.location,
        });
        if (res.error || !res.data) {
          showToast(res.error || 'No se pudo actualizar la extensión del insumo.', 'danger');
          return;
        }
        setSnapshot((prev) => ({
          ...prev,
          itemExtensions: [
            ...prev.itemExtensions.filter(
              (e) => !(e.centerId === centerId && e.itemId === row.entityId)
            ),
            res.data!,
          ],
        }));
      } else if (activeMaster === 'providers') {
        const res = await centerMastersService.upsertProviderExtension({
          centerId,
          providerId: row.entityId,
          isExtended: nextExtended,
        });
        if (res.error || !res.data) {
          showToast(res.error || 'No se pudo actualizar la extensión del proveedor.', 'danger');
          return;
        }
        setSnapshot((prev) => ({
          ...prev,
          providerExtensions: [
            ...prev.providerExtensions.filter(
              (e) => !(e.centerId === centerId && e.providerId === row.entityId)
            ),
            res.data!,
          ],
        }));
      } else if (activeMaster === 'productions') {
        const res = await centerMastersService.upsertProductionExtension({
          centerId,
          productionId: row.entityId,
          isExtended: nextExtended,
        });
        if (res.error || !res.data) {
          showToast(res.error || 'No se pudo actualizar la extensión de la producción.', 'danger');
          return;
        }
        setSnapshot((prev) => ({
          ...prev,
          productionExtensions: [
            ...prev.productionExtensions.filter(
              (e) => !(e.centerId === centerId && e.productionId === row.entityId)
            ),
            res.data!,
          ],
        }));
      } else {
        const itemType = row.catalogItemType || 'sale_product';
        const current = getCatalogCellState(row, centerId);
        const res = await centerMastersService.upsertProductExtension({
          centerId,
          itemType,
          productId: row.entityId,
          isExtended: nextExtended,
          isAvailable: nextExtended ? current.isAvailable : false,
          priceOverride: current.ov ? current.ov.priceOverride : row.basePrice ?? 0,
        });
        if (res.error || !res.data) {
          showToast(res.error || 'No se pudo actualizar la extensión en Carta/Combos.', 'danger');
          return;
        }
        setSnapshot((prev) => ({
          ...prev,
          productOverrides: [
            ...prev.productOverrides.filter(
              (o) =>
                !(
                  o.centerId === centerId &&
                  o.itemType === itemType &&
                  o.productId === row.entityId
                )
            ),
            res.data!,
          ],
        }));
      }

      await refreshMasterExtensions();
      showToast(
        nextExtended
          ? `"${row.name}" extendido a ${centerName}.`
          : `"${row.name}" retirado de ${centerName}.`,
        'info'
      );
    } finally {
      setSavingCellKey(null);
    }
  };

  const handleToggleCatalogPause = async (
    row: UnifiedBoardRow,
    centerId: string,
    centerName: string
  ) => {
    if (!canManage) return;
    const itemType = row.catalogItemType || 'sale_product';
    const current = getCatalogCellState(row, centerId);
    const cellKey = `${centerId}::${row.rowKey}`;
    setSavingCellKey(cellKey);
    try {
      const nextAvail = !current.isAvailable;
      const res = await centerMastersService.upsertProductExtension({
        centerId,
        itemType,
        productId: row.entityId,
        isExtended: true,
        isAvailable: nextAvail,
        priceOverride: current.ov ? current.ov.priceOverride : row.basePrice ?? 0,
      });
      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo cambiar el estado de venta.', 'danger');
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        productOverrides: [
          ...prev.productOverrides.filter(
            (o) =>
              !(
                o.centerId === centerId &&
                o.itemType === itemType &&
                o.productId === row.entityId
              )
          ),
          res.data!,
        ],
      }));
      await refreshMasterExtensions();
      showToast(
        nextAvail
          ? `"${row.name}" reactivado para venta en ${centerName}.`
          : `"${row.name}" pausado temporalmente en ${centerName}.`,
        'info'
      );
    } finally {
      setSavingCellKey(null);
    }
  };

  const handleSaveCatalogPrice = async (row: UnifiedBoardRow, centerId: string) => {
    if (!canManage) return;
    const parsed = Number(editingPriceInput);
    if (Number.isNaN(parsed) || parsed < 0) {
      showToast('Ingresá un precio válido (mayor o igual a 0).', 'warning');
      return;
    }
    const itemType = row.catalogItemType || 'sale_product';
    const current = getCatalogCellState(row, centerId);
    const cellKey = `${centerId}::${row.rowKey}`;
    setSavingCellKey(cellKey);
    try {
      const res = await centerMastersService.upsertProductExtension({
        centerId,
        itemType,
        productId: row.entityId,
        isExtended: true,
        isAvailable: current.isAvailable,
        priceOverride: parsed,
      });
      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo actualizar el precio local.', 'danger');
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        productOverrides: [
          ...prev.productOverrides.filter(
            (o) =>
              !(
                o.centerId === centerId &&
                o.itemType === itemType &&
                o.productId === row.entityId
              )
          ),
          res.data!,
        ],
      }));
      setEditingCellKey(null);
      await refreshMasterExtensions();
      showToast(`Precio local de "${row.name}" actualizado a ${fmtCurrency(parsed)}.`, 'success');
    } finally {
      setSavingCellKey(null);
    }
  };

  const handleResetCatalogPrice = async (row: UnifiedBoardRow, centerId: string) => {
    if (!canManage) return;
    const itemType = row.catalogItemType || 'sale_product';
    const current = getCatalogCellState(row, centerId);
    const cellKey = `${centerId}::${row.rowKey}`;
    setSavingCellKey(cellKey);
    try {
      const res = await centerMastersService.upsertProductExtension({
        centerId,
        itemType,
        productId: row.entityId,
        isExtended: true,
        isAvailable: current.isAvailable,
        priceOverride: row.basePrice ?? 0,
      });
      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo igualar al precio de Casa Central.', 'danger');
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        productOverrides: [
          ...prev.productOverrides.filter(
            (o) =>
              !(
                o.centerId === centerId &&
                o.itemType === itemType &&
                o.productId === row.entityId
              )
          ),
          res.data!,
        ],
      }));
      await refreshMasterExtensions();
      showToast(`"${row.name}" igualado al precio base.`, 'success');
    } finally {
      setSavingCellKey(null);
    }
  };

  const handleSaveItemLocalParams = async (row: UnifiedBoardRow, centerId: string) => {
    if (!canManage) return;
    const minVal = Number(editingMinInput);
    const maxVal = Number(editingMaxInput);
    if (Number.isNaN(minVal) || minVal < 0 || Number.isNaN(maxVal) || maxVal < 0) {
      showToast('Ingresá valores válidos de stock mínimo y máximo.', 'warning');
      return;
    }
    const current = getItemCellState(row, centerId);
    const cellKey = `${centerId}::${row.rowKey}`;
    setSavingCellKey(cellKey);
    try {
      const res = await centerMastersService.upsertItemExtension({
        centerId,
        itemId: row.entityId,
        isExtended: true,
        currentStock: current.currentStock,
        minStock: minVal,
        maxStock: maxVal,
        location: editingLocationInput.trim(),
      });
      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo actualizar los parámetros del insumo.', 'danger');
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        itemExtensions: [
          ...prev.itemExtensions.filter(
            (e) => !(e.centerId === centerId && e.itemId === row.entityId)
          ),
          res.data!,
        ],
      }));
      setEditingCellKey(null);
      await refreshMasterExtensions();
      showToast(`Parámetros locales de "${row.name}" actualizados.`, 'success');
    } finally {
      setSavingCellKey(null);
    }
  };

  // Selección múltiple
  const selectedSet = useMemo(() => new Set(selectedRowKeys), [selectedRowKeys]);
  const allPageSelected =
    paginatedRows.length > 0 && paginatedRows.every((r) => selectedSet.has(r.rowKey));

  const toggleSelectRow = (rowKey: string) => {
    setSelectedRowKeys((prev) =>
      prev.includes(rowKey) ? prev.filter((k) => k !== rowKey) : [...prev, rowKey]
    );
  };

  const toggleSelectPage = () => {
    if (allPageSelected) {
      const pageSet = new Set(paginatedRows.map((r) => r.rowKey));
      setSelectedRowKeys((prev) => prev.filter((k) => !pageSet.has(k)));
    } else {
      setSelectedRowKeys((prev) =>
        Array.from(new Set([...prev, ...paginatedRows.map((r) => r.rowKey)]))
      );
    }
  };

  // Extensión masiva de filas seleccionadas
  const handleBulkExtendSelected = async () => {
    if (!canManage || selectedRowKeys.length === 0 || bulkTargetCenterIds.length === 0) return;

    const selectedRows = universeRows.filter((r) => selectedSet.has(r.rowKey));
    const selectedIds = {
      items: activeMaster === 'items' ? selectedRows.map((r) => r.entityId) : undefined,
      providers: activeMaster === 'providers' ? selectedRows.map((r) => r.entityId) : undefined,
      productions:
        activeMaster === 'productions' ? selectedRows.map((r) => r.entityId) : undefined,
      saleProducts:
        activeMaster === 'catalog'
          ? selectedRows
              .filter((r) => r.catalogItemType === 'sale_product')
              .map((r) => r.entityId)
          : undefined,
      combos:
        activeMaster === 'catalog'
          ? selectedRows.filter((r) => r.catalogItemType === 'combo').map((r) => r.entityId)
          : undefined,
    };

    setIsBulkRunning(true);
    try {
      const res = await centerMastersService.cloneOrExtendMasters({
        sourceCenterId: 'HOUSE',
        targetCenterIds: bulkTargetCenterIds,
        includeItems: activeMaster === 'items',
        includeProviders: activeMaster === 'providers',
        includeProductions: activeMaster === 'productions',
        includeCatalog: activeMaster === 'catalog',
        includeDependencies:
          bulkIncludeDeps && (activeMaster === 'catalog' || activeMaster === 'productions'),
        policy: 'missing_only',
        selectedIds,
        universe: {
          items,
          providers,
          productions: productionProducts,
          saleProducts,
          combos,
        },
        snapshot,
      });

      if (!res.success) {
        showToast(res.errors[0] || 'Error durante la extensión masiva.', 'danger');
        return;
      }

      const totalUpdated =
        res.counts.items + res.counts.providers + res.counts.productions + res.counts.catalog;
      logAudit(
        'Extensión Masiva de Maestros',
        'maestro',
        activeMaster,
        `${selectedRows.length} registros (${activeMaster}) extendidos a ${bulkTargetCenterIds.length} centro(s) · ${totalUpdated} asignaciones creadas`
      );
      setSelectedRowKeys([]);
      await Promise.all([loadSnapshot(), refreshMasterExtensions()]);
      showToast(
        totalUpdated > 0
          ? `Extensión completada: ${totalUpdated} asignaciones aplicadas.`
          : 'Los registros seleccionados ya estaban extendidos en los centros elegidos.',
        'success'
      );
    } finally {
      setIsBulkRunning(false);
    }
  };

  // Abrir asistente de clonación preconfigurado
  const openCloneWizard = (prefillTargetId?: string) => {
    setWizardSource('HOUSE');
    setWizardTargets(
      prefillTargetId
        ? [prefillTargetId]
        : activeConcessions.map((c) => c.id)
    );
    setWizardIncludeItems(true);
    setWizardIncludeProviders(true);
    setWizardIncludeProductions(true);
    setWizardIncludeCatalog(true);
    setWizardIncludeDeps(true);
    setWizardPolicy('missing_only');
    setWizardOpen(true);
  };

  const handleRunWizard = async () => {
    if (!canManage || wizardTargets.length === 0) {
      showToast('Seleccioná al menos un centro destino.', 'warning');
      return;
    }
    if (
      !wizardIncludeItems &&
      !wizardIncludeProviders &&
      !wizardIncludeProductions &&
      !wizardIncludeCatalog
    ) {
      showToast('Elegí al menos un maestro para extender.', 'warning');
      return;
    }

    setIsWizardRunning(true);
    try {
      const res = await centerMastersService.cloneOrExtendMasters({
        sourceCenterId: wizardSource,
        targetCenterIds: wizardTargets,
        includeItems: wizardIncludeItems,
        includeProviders: wizardIncludeProviders,
        includeProductions: wizardIncludeProductions,
        includeCatalog: wizardIncludeCatalog,
        includeDependencies: wizardIncludeDeps,
        policy: wizardPolicy,
        universe: {
          items,
          providers,
          productions: productionProducts,
          saleProducts,
          combos,
        },
        snapshot,
      });

      if (!res.success) {
        showToast(res.errors[0] || 'Hubo errores al extender los maestros.', 'danger');
        return;
      }

      const sourceLabel =
        wizardSource === 'HOUSE'
          ? 'Casa Central'
          : allCenters.find((c) => c.id === wizardSource)?.name || 'Sucursal origen';
      const targetNames = wizardTargets
        .map((id) => allCenters.find((c) => c.id === id)?.name || id)
        .join(', ');

      const summaryParts: string[] = [];
      if (res.counts.items > 0) summaryParts.push(`${res.counts.items} insumos`);
      if (res.counts.providers > 0) summaryParts.push(`${res.counts.providers} proveedores`);
      if (res.counts.productions > 0) summaryParts.push(`${res.counts.productions} producciones`);
      if (res.counts.catalog > 0) summaryParts.push(`${res.counts.catalog} carta/combos`);

      logAudit(
        'Clonación de Maestros entre Centros',
        'maestro',
        wizardSource,
        `${sourceLabel} → ${targetNames} (${wizardPolicy}): ${summaryParts.join(', ') || 'sin cambios'}`
      );

      setWizardOpen(false);
      await Promise.all([loadSnapshot(), refreshMasterExtensions()]);
      showToast(
        summaryParts.length > 0
          ? `Extensión aplicada (${sourceLabel} → ${targetNames}): ${summaryParts.join(', ')}.`
          : 'Todos los destinos ya contaban con los maestros seleccionados.',
        'success'
      );
    } finally {
      setIsWizardRunning(false);
    }
  };

  // Exportar CSV del maestro actual
  const handleExportCsv = () => {
    const headers = [
      'Código',
      'Nombre',
      'Categoría / Rubro',
      'Base / Referencia',
      ...(casaCentralCenter ? ['Casa Central'] : []),
      ...activeConcessions.map((c) => `${c.code} - ${c.name}`),
    ];

    const csvRows = filteredRows.map((row) => {
      const baseText =
        activeMaster === 'catalog'
          ? String(row.basePrice ?? 0)
          : activeMaster === 'items'
          ? `${row.baseMinStock ?? 0}/${row.baseMaxStock ?? 0} ${row.baseUnit || ''}`
          : activeMaster === 'productions'
          ? String(row.basePrice ?? 0)
          : row.category;

      const centerCells = activeConcessions.map((c) => {
        if (activeMaster === 'catalog') {
          const st = getCatalogCellState(row, c.id);
          if (!st.isExtended) return 'NO EXTENDIDO';
          return st.isAvailable ? `${st.price} (Activo)` : `${st.price} (Pausado)`;
        }
        if (activeMaster === 'items') {
          const st = getItemCellState(row, c.id);
          if (!st.isExtended) return 'NO EXTENDIDO';
          return `Extendido (Stock: ${st.currentStock} | Mín/Máx: ${st.minStock}/${st.maxStock})`;
        }
        return isRowExtendedInCenter(row, c.id) ? 'Extendido' : 'NO EXTENDIDO';
      });

      const houseCell = casaCentralCenter
        ? [isRowExtendedInCenter(row, casaCentralCenter.id) ? 'Aplica' : 'No aplica']
        : [];

      return [row.code, row.name, row.category, baseText, ...houseCell, ...centerCells];
    });

    const csv = [headers, ...csvRows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `extension-maestros-${activeMaster}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const masterTabs: Array<{
    key: MasterEntityType;
    label: string;
    count: number;
    icon: React.ReactNode;
  }> = [
    {
      key: 'catalog',
      label: 'Carta & Combos',
      count: (saleProducts?.length || 0) + (combos?.length || 0),
      icon: <Tag className="w-3.5 h-3.5" />,
    },
    {
      key: 'items',
      label: 'Insumos',
      count: items?.length || 0,
      icon: <Package className="w-3.5 h-3.5" />,
    },
    {
      key: 'providers',
      label: 'Proveedores',
      count: providers?.length || 0,
      icon: <Store className="w-3.5 h-3.5" />,
    },
    {
      key: 'productions',
      label: 'Producciones',
      count: productionProducts?.length || 0,
      icon: <ChefHat className="w-3.5 h-3.5" />,
    },
    {
      key: 'substitutions',
      label: 'Reemplazos de Receta',
      count: recipeSubstitutions?.length || 0,
      icon: <Repeat className="w-3.5 h-3.5" />,
    },
  ];

  // Centros disponibles para el asistente (Casa Central + Concesiones activas)
  const wizardTargetPool = useMemo(() => {
    const list = [...activeConcessions];
    if (casaCentralCenter && wizardSource !== 'HOUSE' && wizardSource !== casaCentralCenter.id) {
      list.unshift(casaCentralCenter);
    }
    return list.filter((c) => c.id !== wizardSource);
  }, [activeConcessions, casaCentralCenter, wizardSource]);

  return (
    <div className="space-y-4">
      {/* Aviso si falta ejecutar la migración SQL de extensión */}
      {snapshot.missingTables.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-950">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-extrabold">
              Migración pendiente en Supabase para extensión completa de maestros
            </p>
            <p className="text-amber-900">
              Faltan las tablas <code className="font-mono font-bold">{snapshot.missingTables.join(', ')}</code>.
              Ejecutá <code className="font-mono font-bold">supabase/migrations_extension_maestros.sql</code> en el
              SQL Editor de Supabase para habilitar la extensión de Insumos, Proveedores, Producciones y Carta/Combos por concesión.
            </p>
          </div>
        </div>
      )}

      {/* KPIs del Maestro Seleccionado (solo vistas matriciales) */}
      {activeMaster !== 'substitutions' && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Universo Maestro
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{kpis.totalUniverse}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {masterTabs.find((t) => t.key === activeMaster)?.label} registrados
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Asignaciones Extendidas
          </p>
          <p className="text-2xl font-black text-emerald-700 mt-1">{kpis.extendedLinks}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            de {kpis.totalPossibleLinks} posibles en concesiones
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            {activeMaster === 'catalog'
              ? 'Diferencias / Pausados'
              : activeMaster === 'items'
              ? 'Con Ajuste Local'
              : 'Pendientes de Extender'}
          </p>
          <p className="text-2xl font-black text-amber-700 mt-1">
            {activeMaster === 'catalog' || activeMaster === 'items'
              ? kpis.specialCount
              : kpis.rowsWithMissing}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {activeMaster === 'catalog'
              ? 'Precios distintos o pausados en local'
              : activeMaster === 'items'
              ? 'Con mín/máx o depósito propios'
              : 'Faltan extender en alguna concesión'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Concesiones Activas
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{activeConcessions.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Sin duplicar Casa Central
          </p>
        </div>
      </div>
      )}

      {/* Selector de Maestro + Filtros y Acciones */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        {/* Fila 1: Pestañas de Maestros (siempre 100% visibles sin recortarse) */}
        <div className="flex flex-wrap items-center gap-2">
          {masterTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveMaster(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition whitespace-nowrap cursor-pointer shrink-0 border ${
                activeMaster === tab.key
                  ? 'bg-[#e84b73] text-white border-[#e84b73] shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                  activeMaster === tab.key
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-slate-500 border border-slate-200'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Fila 2: Filtros a la izquierda + Acciones de extensión a la derecha (solo vistas matriciales) */}
        {activeMaster !== 'substitutions' && (
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[210px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por código, nombre o rubro..."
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

              {activeMaster === 'catalog' && (
                <select
                  value={catalogTypeFilter}
                  onChange={(e) => setCatalogTypeFilter(e.target.value as any)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#e84b73]"
                >
                  <option value="all">Carta y Combos</option>
                  <option value="sale_product">Solo Carta</option>
                  <option value="combo">Solo Combos</option>
                </select>
              )}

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

              <select
                value={extensionFilter}
                onChange={(e) => setExtensionFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#e84b73]"
              >
                <option value="all">Todos los estados</option>
                <option value="pending">Sin extender en alguna concesión</option>
                {activeMaster === 'catalog' && (
                  <option value="diffs_or_paused">Solo precios diferenciales / pausados</option>
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canManage && (
                <button
                  type="button"
                  onClick={() => openCloneWizard()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-amber-400" />
                  <span>Extender / Clonar entre Centros</span>
                </button>
              )}

              <button
                type="button"
                onClick={loadSnapshot}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>
        )}

        {/* Barra de acción masiva cuando hay checkboxes seleccionados */}
        {canManage && selectedRowKeys.length > 0 && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-[#e84b73] text-white font-extrabold">
                {selectedRowKeys.length} seleccionados
              </span>
              <span className="text-slate-700 font-semibold">Extender a:</span>
              {activeConcessions.map((c) => {
                const checked = bulkTargetCenterIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                      checked
                        ? 'bg-white border-[#e84b73] text-slate-900'
                        : 'bg-white/60 border-slate-200 text-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setBulkTargetCenterIds((prev) =>
                          e.target.checked
                            ? [...prev, c.id]
                            : prev.filter((id) => id !== c.id)
                        )
                      }
                      className="rounded border-slate-300 text-[#e84b73]"
                    />
                    <span>{c.name}</span>
                  </label>
                );
              })}

              {(activeMaster === 'catalog' || activeMaster === 'productions') && (
                <label className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bulkIncludeDeps}
                    onChange={(e) => setBulkIncludeDeps(e.target.checked)}
                    className="rounded border-slate-300 text-[#e84b73]"
                  />
                  <span>Incluir insumos/receta</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedRowKeys([])}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isBulkRunning || bulkTargetCenterIds.length === 0}
                onClick={handleBulkExtendSelected}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {isBulkRunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Layers className="w-3.5 h-3.5" />
                )}
                <span>Extender Seleccionados</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Contenido principal: Panel de Reemplazos Locales o Matriz de Extensión */}
      {activeMaster === 'substitutions' ? (
        <RecipeSubstitutionsPanel
          canManage={canManage}
          onExtensionsChanged={loadSnapshot}
        />
      ) : (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div
          tabIndex={0}
          role="region"
          aria-label="Matriz de extensión de maestros por concesión"
          className="w-full max-w-full overflow-auto no-scrollbar focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/60"
          style={{ maxHeight: 'min(55vh, 480px)' }}
        >
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-20">
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                {canManage && (
                  <th className="py-3 px-3 w-10 sticky left-0 bg-slate-50 z-30 border-r border-slate-100 text-center">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectPage}
                      aria-label="Seleccionar todos en esta página"
                      className="rounded border-slate-300 text-[#e84b73] cursor-pointer"
                    />
                  </th>
                )}
                <th
                  className={`py-3 px-4 min-w-[230px] sticky ${
                    canManage ? 'left-10' : 'left-0'
                  } bg-slate-50 z-30 border-r border-slate-200`}
                >
                  Universo Maestro
                </th>
                <th className="py-3 px-4 min-w-[165px] bg-slate-100 border-r border-slate-200">
                  Casa Central / Base
                </th>
                {activeConcessions.map((center) => (
                  <th
                    key={center.id}
                    className="py-2.5 px-3 min-w-[215px] bg-slate-50 border-r border-slate-100 last:border-r-0"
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
                          onClick={() => openCloneWizard(center.id)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-amber-400 hover:text-amber-700 text-slate-500 transition cursor-pointer shrink-0"
                          title={`Extender o clonar maestros hacia ${center.name}`}
                        >
                          <Copy className="w-3.5 h-3.5" />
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
                    colSpan={(canManage ? 3 : 2) + activeConcessions.length}
                    className="py-12 text-center text-slate-400"
                  >
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#e84b73]" />
                    Cargando matriz de extensión de maestros...
                  </td>
                </tr>
              ) : activeConcessions.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 3 : 2}
                    className="py-12 text-center text-slate-400 font-semibold"
                  >
                    Creá al menos una concesión activa en la pestaña "Concesiones & Datos Fiscales"
                    para gestionar extensiones.
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={(canManage ? 3 : 2) + activeConcessions.length}
                    className="py-12 text-center text-slate-400 font-semibold"
                  >
                    No hay registros que coincidan con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => {
                  const isSelected = selectedSet.has(row.rowKey);
                  const houseExtended = casaCentralCenter
                    ? isRowExtendedInCenter(row, casaCentralCenter.id)
                    : true;
                  const houseCellKey = casaCentralCenter
                    ? `${casaCentralCenter.id}::${row.rowKey}`
                    : '';

                  return (
                    <tr
                      key={row.rowKey}
                      className={`transition ${
                        isSelected ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {canManage && (
                        <td className="py-3 px-3 w-10 sticky left-0 bg-white z-10 border-r border-slate-100 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectRow(row.rowKey)}
                            aria-label={`Seleccionar ${row.name}`}
                            className="rounded border-slate-300 text-[#e84b73] cursor-pointer"
                          />
                        </td>
                      )}

                      {/* Columna Universo Maestro */}
                      <td
                        className={`py-3 px-4 sticky ${
                          canManage ? 'left-10' : 'left-0'
                        } bg-white z-10 border-r border-slate-200`}
                      >
                        <button
                          type="button"
                          onClick={() => setDetailRow(row)}
                          className="text-left group flex items-start gap-2 w-full cursor-pointer"
                          title="Ver detalle del registro maestro"
                        >
                          <span
                            className={`mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                              row.metaBadge === 'Combo'
                                ? 'bg-rose-50 text-[#e84b73] border border-rose-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {row.metaBadge === 'Combo' ? 'Combo' : row.code}
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 group-hover:text-[#e84b73] leading-tight transition">
                              {row.name}
                            </p>
                            <p className="text-[10px] text-slate-400 font-semibold truncate">
                              {row.category}
                              {row.subtitle ? ` · ${row.subtitle}` : ''}
                            </p>
                          </div>
                        </button>
                      </td>

                      {/* Columna Base / Casa Central */}
                      <td className="py-3 px-4 bg-slate-50/70 border-r border-slate-200 whitespace-nowrap">
                        <div className="space-y-1">
                          {activeMaster === 'catalog' && (
                            <p className="font-mono font-black text-slate-900">
                              {fmtCurrency(row.basePrice ?? 0)}
                            </p>
                          )}
                          {activeMaster === 'items' && (
                            <div>
                              <p className="font-mono font-black text-slate-900">
                                {fmtCurrency(row.basePrice ?? 0)}{' '}
                                <span className="text-[10px] font-normal text-slate-400">
                                  / {row.baseUnit}
                                </span>
                              </p>
                              <p className="text-[10px] text-slate-500">
                                Mín/Máx: {row.baseMinStock ?? 0} / {row.baseMaxStock ?? 0}
                              </p>
                            </div>
                          )}
                          {activeMaster === 'providers' && (
                            <p className="text-[11px] font-bold text-slate-700">{row.category}</p>
                          )}
                          {activeMaster === 'productions' && (
                            <p className="font-mono font-bold text-slate-800">
                              Costo: {fmtCurrency(row.basePrice ?? 0)}
                            </p>
                          )}

                          {casaCentralCenter && (
                            <button
                              type="button"
                              disabled={!canManage || savingCellKey === houseCellKey}
                              onClick={() =>
                                handleToggleExtension(
                                  row,
                                  casaCentralCenter.id,
                                  'Casa Central',
                                  !houseExtended
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border transition ${
                                houseExtended
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                                  : 'bg-white text-slate-500 border-dashed border-slate-300 hover:border-emerald-400 hover:text-emerald-700'
                              } ${canManage ? 'cursor-pointer' : 'cursor-default'}`}
                              title={
                                houseExtended
                                  ? 'Aplica en Casa Central (clic para quitar de Casa Central)'
                                  : 'No aplica en Casa Central (clic para habilitar en Casa Central)'
                              }
                            >
                              {savingCellKey === houseCellKey ? (
                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                              ) : houseExtended ? (
                                <Check className="w-2.5 h-2.5" />
                              ) : (
                                <Plus className="w-2.5 h-2.5" />
                              )}
                              <span>{houseExtended ? 'En Casa Central' : 'Solo Sucursal'}</span>
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Columnas de Concesiones reales */}
                      {activeConcessions.map((center) => {
                        const cellKey = `${center.id}::${row.rowKey}`;
                        const isSaving = savingCellKey === cellKey;
                        const isEditing = editingCellKey === cellKey;

                        // 1. CARTA & COMBOS
                        if (activeMaster === 'catalog') {
                          const st = getCatalogCellState(row, center.id);
                          return (
                            <td
                              key={cellKey}
                              className={`py-2.5 px-3 border-r border-slate-100 last:border-r-0 ${
                                !st.isExtended
                                  ? 'bg-slate-50/40'
                                  : !st.isAvailable
                                  ? 'bg-rose-50/50'
                                  : st.hasPriceDiff
                                  ? 'bg-amber-50/40'
                                  : ''
                              }`}
                            >
                              {!st.isExtended ? (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-slate-400 italic">
                                    No extendido
                                  </span>
                                  {canManage && (
                                    <button
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() =>
                                        handleToggleExtension(row, center.id, center.name, true)
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-slate-300 bg-white hover:border-[#e84b73] hover:text-[#e84b73] text-[11px] font-extrabold text-slate-600 transition cursor-pointer"
                                    >
                                      {isSaving ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Plus className="w-3 h-3" />
                                      )}
                                      <span>Extender</span>
                                    </button>
                                  )}
                                </div>
                              ) : isEditing ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={editingPriceInput}
                                    onChange={(e) => setEditingPriceInput(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleSaveCatalogPrice(row, center.id);
                                      if (e.key === 'Escape') setEditingCellKey(null);
                                    }}
                                    autoFocus
                                    className="w-24 px-2 py-1 rounded-lg border border-amber-400 bg-white font-mono text-xs font-bold text-slate-900 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleSaveCatalogPrice(row, center.id)}
                                    className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                                    title="Guardar precio"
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
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <div className="flex items-center gap-1 min-w-0">
                                      <span
                                        className={`font-mono font-black ${
                                          !st.isAvailable
                                            ? 'line-through text-rose-400'
                                            : st.hasPriceDiff
                                            ? 'text-amber-800'
                                            : 'text-slate-800'
                                        }`}
                                      >
                                        {fmtCurrency(st.price)}
                                      </span>
                                      {st.hasPriceDiff && (
                                        <span
                                          className={`inline-flex items-center gap-0.5 px-1 rounded text-[9px] font-black ${
                                            st.diffAmount > 0
                                              ? 'bg-emerald-100 text-emerald-800'
                                              : 'bg-rose-100 text-rose-700'
                                          }`}
                                        >
                                          {st.diffAmount > 0 ? (
                                            <TrendingUp className="w-2.5 h-2.5" />
                                          ) : (
                                            <TrendingDown className="w-2.5 h-2.5" />
                                          )}
                                          {st.diffPct > 0 ? '+' : ''}
                                          {st.diffPct.toFixed(0)}%
                                        </span>
                                      )}
                                    </div>

                                    {canManage && (
                                      <div className="flex items-center gap-0.5 shrink-0">
                                        <button
                                          type="button"
                                          disabled={isSaving}
                                          onClick={() => {
                                            setEditingCellKey(cellKey);
                                            setEditingPriceInput(String(st.price));
                                          }}
                                          className="p-1 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-amber-100/70 transition cursor-pointer"
                                          title="Editar precio local"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        {st.hasPriceDiff && (
                                          <button
                                            type="button"
                                            disabled={isSaving}
                                            onClick={() => handleResetCatalogPrice(row, center.id)}
                                            className="p-1 rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-100/70 transition cursor-pointer"
                                            title="Igualar a Casa Central"
                                          >
                                            <RotateCcw className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          disabled={isSaving}
                                          onClick={() =>
                                            handleToggleCatalogPause(row, center.id, center.name)
                                          }
                                          className={`p-1 rounded-lg transition cursor-pointer ${
                                            st.isAvailable
                                              ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-100/70'
                                              : 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100'
                                          }`}
                                          title={
                                            st.isAvailable
                                              ? 'Pausar venta temporalmente en esta concesión'
                                              : 'Reactivar venta en esta concesión'
                                          }
                                        >
                                          {st.isAvailable ? (
                                            <PauseCircle className="w-3.5 h-3.5" />
                                          ) : (
                                            <PlayCircle className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-between gap-1">
                                    <span
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                        st.isAvailable
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-rose-50 text-rose-700 border-rose-200'
                                      }`}
                                    >
                                      <CheckCircle2 className="w-2.5 h-2.5" />
                                      <span>{st.isAvailable ? 'Extendido · Activo' : 'Pausado'}</span>
                                    </span>

                                    {canManage && (
                                      <button
                                        type="button"
                                        disabled={isSaving}
                                        onClick={() =>
                                          handleToggleExtension(row, center.id, center.name, false)
                                        }
                                        className="text-[10px] font-bold text-slate-400 hover:text-rose-600 transition cursor-pointer"
                                        title={`Retirar de ${center.name}`}
                                      >
                                        Retirar
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </td>
                          );
                        }

                        // 2. INSUMOS
                        if (activeMaster === 'items') {
                          const st = getItemCellState(row, center.id);
                          return (
                            <td
                              key={cellKey}
                              className={`py-2.5 px-3 border-r border-slate-100 last:border-r-0 ${
                                !st.isExtended
                                  ? 'bg-slate-50/40'
                                  : st.hasLocalOverride
                                  ? 'bg-amber-50/30'
                                  : ''
                              }`}
                            >
                              {!st.isExtended ? (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-slate-400 italic">
                                    No extendido
                                  </span>
                                  {canManage && (
                                    <button
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() =>
                                        handleToggleExtension(row, center.id, center.name, true)
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-slate-300 bg-white hover:border-[#e84b73] hover:text-[#e84b73] text-[11px] font-extrabold text-slate-600 transition cursor-pointer"
                                    >
                                      {isSaving ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Plus className="w-3 h-3" />
                                      )}
                                      <span>Extender</span>
                                    </button>
                                  )}
                                </div>
                              ) : isEditing ? (
                                <div className="space-y-1.5">
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min="0"
                                      value={editingMinInput}
                                      onChange={(e) => setEditingMinInput(e.target.value)}
                                      placeholder="Mín"
                                      className="w-16 px-2 py-1 rounded-lg border border-amber-400 bg-white font-mono text-[11px] font-bold focus:outline-none"
                                    />
                                    <span className="text-slate-400">/</span>
                                    <input
                                      type="number"
                                      min="0"
                                      value={editingMaxInput}
                                      onChange={(e) => setEditingMaxInput(e.target.value)}
                                      placeholder="Máx"
                                      className="w-16 px-2 py-1 rounded-lg border border-amber-400 bg-white font-mono text-[11px] font-bold focus:outline-none"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      value={editingLocationInput}
                                      onChange={(e) => setEditingLocationInput(e.target.value)}
                                      placeholder="Ubicación depósito..."
                                      className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() => handleSaveItemLocalParams(row, center.id)}
                                      className="p-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                                      title="Guardar"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingCellKey(null)}
                                      className="p-1 rounded-lg bg-slate-200 text-slate-600 hover:bg-slate-300 cursor-pointer"
                                      title="Cancelar"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
                                      <CheckCircle2 className="w-2.5 h-2.5" />
                                      <span>Extendido</span>
                                    </span>
                                    {canManage && (
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={isSaving}
                                          onClick={() => {
                                            setEditingCellKey(cellKey);
                                            setEditingMinInput(String(st.minStock));
                                            setEditingMaxInput(String(st.maxStock));
                                            setEditingLocationInput(st.location || '');
                                          }}
                                          className="p-1 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-amber-100/70 transition cursor-pointer"
                                          title="Editar mín/máx y ubicación local"
                                        >
                                          <Pencil className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isSaving}
                                          onClick={() =>
                                            handleToggleExtension(row, center.id, center.name, false)
                                          }
                                          className="text-[10px] font-bold text-slate-400 hover:text-rose-600 transition cursor-pointer"
                                          title={`Retirar de ${center.name}`}
                                        >
                                          Retirar
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-slate-500 font-mono">
                                    Stock: <strong className="text-slate-700">{st.currentStock}</strong> ·
                                    Mín/Máx: {st.minStock}/{st.maxStock}
                                  </p>
                                  {st.location && (
                                    <p className="text-[10px] text-slate-400 truncate max-w-[180px]">
                                      {st.location}
                                    </p>
                                  )}
                                </div>
                              )}
                            </td>
                          );
                        }

                        // 3. PROVEEDORES y PRODUCCIONES
                        const extended = isRowExtendedInCenter(row, center.id);
                        return (
                          <td
                            key={cellKey}
                            className={`py-2.5 px-3 border-r border-slate-100 last:border-r-0 ${
                              !extended ? 'bg-slate-50/40' : ''
                            }`}
                          >
                            {extended ? (
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Extendido</span>
                                </span>
                                {canManage && (
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() =>
                                      handleToggleExtension(row, center.id, center.name, false)
                                    }
                                    className="text-[10px] font-bold text-slate-400 hover:text-rose-600 transition cursor-pointer"
                                  >
                                    {isSaving ? '...' : 'Retirar'}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] text-slate-400 italic">
                                  No extendido
                                </span>
                                {canManage && (
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() =>
                                      handleToggleExtension(row, center.id, center.name, true)
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-slate-300 bg-white hover:border-[#e84b73] hover:text-[#e84b73] text-[11px] font-extrabold text-slate-600 transition cursor-pointer"
                                  >
                                    {isSaving ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Plus className="w-3 h-3" />
                                    )}
                                    <span>Extender</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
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
              {filteredRows.length !== universeRows.length && (
                <> (filtrados de {universeRows.length})</>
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
      )}

      {/* Modal Ficha de Lectura Rápida */}
      {detailRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold text-[#e84b73] uppercase">
                  {detailRow.code} · {detailRow.category}
                </span>
                <h3 className="text-base font-extrabold text-slate-900 mt-0.5">{detailRow.name}</h3>
                {detailRow.subtitle && (
                  <p className="text-xs text-slate-500">{detailRow.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                Estado de Extensión por Centro
              </p>
              <div className="space-y-1.5 max-h-60 overflow-y-auto no-scrollbar">
                {[...(casaCentralCenter ? [casaCentralCenter] : []), ...activeConcessions].map(
                  (c) => {
                    const ext = isRowExtendedInCenter(detailRow, c.id);
                    return (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-bold text-slate-900 block">
                            {isCasaCentralCenter(c) ? 'Casa Central' : c.name}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{c.code}</span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            ext
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-white text-slate-400 border-slate-200'
                          }`}
                        >
                          {ext ? 'Extendido' : 'No extendido'}
                        </span>
                      </div>
                    );
                  }
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Advertencia de Impacto en Recetas al Retirar Insumo / Producción */}
      {retireImpactModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-amber-200 shadow-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-extrabold text-slate-900">
                  Este {activeMaster === 'items' ? 'insumo' : 'semielaborado'} forma parte de recetas activas
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Al retirar <strong>{retireImpactModal.row.name}</strong> de{' '}
                  <strong>{retireImpactModal.centerName}</strong>, dejará de estar habilitado y no
                  descontará stock en esa sucursal para los siguientes productos:
                </p>
              </div>
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto no-scrollbar text-xs">
              {retireImpactModal.affectedProductions.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="font-extrabold text-slate-700 text-[11px] uppercase mb-1">
                    Producciones ({retireImpactModal.affectedProductions.length})
                  </p>
                  <p className="text-slate-600">
                    {retireImpactModal.affectedProductions.join(', ')}
                  </p>
                </div>
              )}

              {retireImpactModal.affectedSaleProducts.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                  <p className="font-extrabold text-amber-900 text-[11px] uppercase mb-1">
                    Productos de Carta ({retireImpactModal.affectedSaleProducts.length})
                  </p>
                  <p className="text-amber-950">
                    {retireImpactModal.affectedSaleProducts.join(', ')}
                  </p>
                </div>
              )}

              {retireImpactModal.affectedCombos.length > 0 && (
                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
                  <p className="font-extrabold text-rose-900 text-[11px] uppercase mb-1">
                    Combos ({retireImpactModal.affectedCombos.length})
                  </p>
                  <p className="text-rose-950">{retireImpactModal.affectedCombos.join(', ')}</p>
                </div>
              )}
            </div>

            {activeMaster === 'items' && (
              <div className="space-y-2.5 p-3 rounded-xl bg-indigo-50/50 border border-indigo-200 text-xs">
                <p className="font-extrabold text-slate-900">
                  ¿Cómo querés resolver las recetas de {retireImpactModal.centerName}?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRetireReplacementMode('none')}
                    className={`p-2 rounded-lg border text-left text-[11px] font-bold transition cursor-pointer ${
                      retireReplacementMode === 'none'
                        ? 'bg-white border-slate-900 text-slate-900'
                        : 'bg-white/60 border-slate-200 text-slate-600'
                    }`}
                  >
                    Solo retirar
                  </button>
                  <button
                    type="button"
                    onClick={() => setRetireReplacementMode('replace')}
                    className={`p-2 rounded-lg border text-left text-[11px] font-bold transition cursor-pointer ${
                      retireReplacementMode === 'replace'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                        : 'bg-white/60 border-slate-200 text-slate-600'
                    }`}
                  >
                    Reemplazar por otro insumo
                  </button>
                  <button
                    type="button"
                    onClick={() => setRetireReplacementMode('exclude')}
                    className={`p-2 rounded-lg border text-left text-[11px] font-bold transition cursor-pointer ${
                      retireReplacementMode === 'exclude'
                        ? 'bg-rose-50 border-rose-500 text-rose-900'
                        : 'bg-white/60 border-slate-200 text-slate-600'
                    }`}
                  >
                    Excluir en recetas locales
                  </button>
                </div>

                {retireReplacementMode === 'replace' && (
                  <div className="pt-1 space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Insumo reemplazante para {retireImpactModal.centerName}:
                    </label>
                    <SearchableSelect
                      options={[...items]
                        .filter((it) => it.id !== retireImpactModal.row.entityId)
                        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
                        .map((it) => ({
                          value: it.id,
                          label: it.name,
                          sublabel: `${it.code} · ${it.category} · $${(Number(it.currentPrice) || 0).toLocaleString('es-AR')}/${it.storageUnit}`,
                        }))}
                      value={retireReplacementItemId}
                      onChange={setRetireReplacementItemId}
                      placeholder="Buscar insumo reemplazante..."
                      searchPlaceholder="Nombre, código o categoría..."
                    />
                    <p className="text-[10px] text-slate-500">
                      Se aplicará en todas las recetas de <strong>{retireImpactModal.centerName}</strong> sin alterar Casa Central ni otras sucursales, y se extenderá automáticamente el nuevo insumo a esta concesión.
                    </p>
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <strong>Nota:</strong> Las recetas base de Casa Central nunca se alteran. Siempre podés
              revisar o cambiar los reemplazos locales en la pestaña <strong>Reemplazos de Receta</strong>.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRetireImpactModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={
                  isApplyingRetire ||
                  (retireReplacementMode === 'replace' && !retireReplacementItemId)
                }
                onClick={async () => {
                  const target = retireImpactModal;
                  setIsApplyingRetire(true);
                  try {
                    if (activeMaster === 'items' && retireReplacementMode !== 'none') {
                      const subRes = await centerRecipeSubstitutionsService.save({
                        centerId: target.centerId,
                        targetType: 'all',
                        targetId: null,
                        originalItemId: target.row.entityId,
                        action: retireReplacementMode === 'replace' ? 'replace' : 'exclude',
                        replacementItemId:
                          retireReplacementMode === 'replace' ? retireReplacementItemId : null,
                        notes: `Creado al retirar ${target.row.name} en ${target.centerName}`,
                      });
                      if (subRes.error) {
                        showToast(subRes.error, 'danger');
                        return;
                      }
                      if (retireReplacementMode === 'replace' && retireReplacementItemId) {
                        const replItem = items.find((i) => i.id === retireReplacementItemId);
                        if (replItem) {
                          await centerMastersService.upsertItemExtension({
                            centerId: target.centerId,
                            itemId: replItem.id,
                            isExtended: true,
                            minStock: replItem.minStock || 0,
                            maxStock: replItem.maxStock || 0,
                            location: replItem.location || '',
                          });
                        }
                      }
                      await refreshRecipeSubstitutions();
                    }

                    setRetireImpactModal(null);
                    await handleToggleExtension(
                      target.row,
                      target.centerId,
                      target.centerName,
                      false,
                      true
                    );
                    await loadSnapshot();
                  } finally {
                    setIsApplyingRetire(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {isApplyingRetire && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {retireReplacementMode === 'replace'
                    ? 'Retirar y Aplicar Reemplazo'
                    : retireReplacementMode === 'exclude'
                    ? 'Retirar y Excluir de Recetas'
                    : `Sí, retirar de ${retireImpactModal.centerName}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Asistente Modal: Extender / Clonar entre Centros */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-[#e84b73] flex items-center justify-center border border-rose-100">
                  <ArrowRightLeft className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    Extender / Clonar Maestros entre Centros
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Replicá desde Casa Central o desde una sucursal hacia una o varias concesiones.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWizardOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 flex-1 min-h-0 overflow-y-auto no-scrollbar text-xs">
              {/* Paso 1: Origen */}
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                  1. Origen de los datos
                </label>
                <select
                  value={wizardSource}
                  onChange={(e) => {
                    const nextSource = e.target.value;
                    setWizardSource(nextSource);
                    setWizardTargets((prev) => prev.filter((id) => id !== nextSource));
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-800 focus:outline-none focus:border-[#e84b73]"
                >
                  <option value="HOUSE">Casa Central / Universo Maestro completo</option>
                  {activeConcessions.map((c) => (
                    <option key={c.id} value={c.id}>
                      Sucursal origen: {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* Paso 2: Destinos */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    2. Concesiones / Centros Destino
                  </label>
                  <button
                    type="button"
                    onClick={() => setWizardTargets(wizardTargetPool.map((c) => c.id))}
                    className="text-[11px] font-bold text-[#e84b73] hover:underline cursor-pointer"
                  >
                    Seleccionar todos
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {wizardTargetPool.map((c) => {
                    const checked = wizardTargets.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`p-2.5 rounded-xl border flex items-center gap-2.5 cursor-pointer transition ${
                          checked
                            ? 'bg-rose-50/70 border-[#e84b73] text-slate-900'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setWizardTargets((prev) =>
                              e.target.checked
                                ? [...prev, c.id]
                                : prev.filter((id) => id !== c.id)
                            )
                          }
                          className="rounded border-slate-300 text-[#e84b73]"
                        />
                        <div className="min-w-0">
                          <span className="font-bold block truncate">
                            {isCasaCentralCenter(c) ? 'Casa Central' : c.name}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{c.code}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Paso 3: Maestros a incluir */}
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                  3. Maestros a extender
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardIncludeItems}
                      onChange={(e) => setWizardIncludeItems(e.target.checked)}
                      className="rounded border-slate-300 text-[#e84b73]"
                    />
                    <Package className="w-3.5 h-3.5 text-orange-500" />
                    <span className="font-bold text-slate-800">Insumos ({items.length})</span>
                  </label>

                  <label className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardIncludeProviders}
                      onChange={(e) => setWizardIncludeProviders(e.target.checked)}
                      className="rounded border-slate-300 text-[#e84b73]"
                    />
                    <Store className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="font-bold text-slate-800">
                      Proveedores ({providers.length})
                    </span>
                  </label>

                  <label className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardIncludeProductions}
                      onChange={(e) => setWizardIncludeProductions(e.target.checked)}
                      className="rounded border-slate-300 text-[#e84b73]"
                    />
                    <ChefHat className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="font-bold text-slate-800">
                      Producciones ({productionProducts.length})
                    </span>
                  </label>

                  <label className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardIncludeCatalog}
                      onChange={(e) => setWizardIncludeCatalog(e.target.checked)}
                      className="rounded border-slate-300 text-[#e84b73]"
                    />
                    <Tag className="w-3.5 h-3.5 text-[#e84b73]" />
                    <span className="font-bold text-slate-800">
                      Carta & Combos ({saleProducts.length + combos.length})
                    </span>
                  </label>
                </div>

                <label className="mt-2.5 flex items-start gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wizardIncludeDeps}
                    onChange={(e) => setWizardIncludeDeps(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400 text-[#e84b73]"
                  />
                  <span className="text-[11px] font-semibold">
                    Extender automáticamente las <strong>Producciones e Insumos</strong> referenciados
                    en las recetas de los productos de Carta/Combos seleccionados.
                  </span>
                </label>
              </div>

              {/* Paso 4: Política ante registros existentes */}
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                  4. Qué hacer con registros ya extendidos en destino
                </label>
                <div className="space-y-2">
                  <label
                    className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer ${
                      wizardPolicy === 'missing_only'
                        ? 'bg-emerald-50/60 border-emerald-400'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <input
                      type="radio"
                      name="wizardPolicy"
                      checked={wizardPolicy === 'missing_only'}
                      onChange={() => setWizardPolicy('missing_only')}
                      className="mt-0.5 text-[#e84b73]"
                    />
                    <div>
                      <span className="font-extrabold text-slate-900 block">
                        Solo agregar faltantes (Recomendado)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Extiende lo nuevo sin pisar precios diferenciales, mínimos/máximos ni pausas ya configuradas en destino.
                      </span>
                    </div>
                  </label>

                  <label
                    className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer ${
                      wizardPolicy === 'overwrite'
                        ? 'bg-amber-50/60 border-amber-400'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <input
                      type="radio"
                      name="wizardPolicy"
                      checked={wizardPolicy === 'overwrite'}
                      onChange={() => setWizardPolicy('overwrite')}
                      className="mt-0.5 text-[#e84b73]"
                    />
                    <div>
                      <span className="font-extrabold text-slate-900 block">
                        Sincronizar y sobrescribir parámetros
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Iguala precios, estados y mínimos/máximos al origen (el stock físico real del destino nunca se sobrescribe).
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-2 shrink-0 bg-slate-50/60">
              <button
                type="button"
                onClick={() => setWizardOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isWizardRunning || wizardTargets.length === 0}
                onClick={handleRunWizard}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {isWizardRunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ejecutar Extensión</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
