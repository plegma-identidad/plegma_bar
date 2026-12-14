import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { useCenters } from '../../context/CenterContext';
import { kitchenService, getBatchCycleMinutes } from '../../services/kitchenService';
import {
  KitchenBatch,
  KitchenBatchItem,
  KitchenItemStatus,
  ConsolidatedProductionItem,
} from '../../types';
import {
  KitchenCard,
  getEffectiveItemStatus,
  cleanKitchenOptionValue,
  parseAdditionBadge,
} from './KitchenCard';
import { ProductionConsolidatedModal } from './ProductionConsolidatedModal';
import { KitchenIndicatorsPanel, getKitchenSemaphore } from './KitchenIndicatorsPanel';
import { ConfigManagerModal } from '../ui/ConfigManagerModal';
import { OfflineSyncBanner } from '../ui/OfflineSyncBanner';
import { offlineSyncService, isLikelyNetworkError } from '../../services/offlineSyncService';
import {
  Flame,
  BarChart3,
  Settings,
  ChefHat,
  Clock,
  Play,
  Layers,
  Search,
  Maximize2,
  Minimize2,
  RefreshCw,
  Utensils,
  ShoppingBag,
  Bike,
  Sparkles,
  ArrowLeft,
  LayoutGrid,
  Rows3,
  X,
  Check,
  CheckCircle2,
  ChevronDown,
  AlertCircle,
  Ban,
  MapPin,
  User,
  Printer,
} from 'lucide-react';

interface KitchenDisplayViewProps {
  onNavigateToPos?: () => void;
}

export const KitchenDisplayView: React.FC<KitchenDisplayViewProps> = ({ onNavigateToPos }) => {
  const { currentUser, saleProducts, kitchens, setKitchens, showToast } = useApp();
  const { activeCenterId, accessibleCenters, canUseConsolidatedView } = useCenters();

  const [batches, setBatches] = useState<KitchenBatch[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [isProcessingCardId, setIsProcessingCardId] = useState<string | null>(null);

  // Monitor por Cocina (Maestro de Cocinas) + persistencia local por pantalla/tablet
  const [selectedKitchen, setSelectedKitchen] = useState<string>(() => {
    try {
      return localStorage.getItem('plegma_kds_selected_kitchen') || 'TODAS';
    } catch {
      return 'TODAS';
    }
  });
  const [isKitchenMasterOpen, setIsKitchenMasterOpen] = useState<boolean>(false);

  const handleSelectKitchen = useCallback((kitchenName: string) => {
    setSelectedKitchen(kitchenName);
    setSelectedCardIds([]);
    try {
      localStorage.setItem('plegma_kds_selected_kitchen', kitchenName);
    } catch {
      // ignorar si storage no disponible
    }
  }, []);

  const activeKitchenOptions = useMemo(
    () => (kitchens || []).filter((k) => k.active !== false),
    [kitchens]
  );

  // Resuelve a qué cocina del Maestro de Cocinas pertenece un ítem del KDS según Maestro de Carta
  const resolveItemKitchen = useCallback(
    (item: KitchenBatchItem): string => {
      const byId = item.productId
        ? (saleProducts || []).find((p) => p.id === item.productId)
        : undefined;
      if (byId?.kitchenName) return byId.kitchenName.trim();

      const normName = (item.productName || '').trim().replace(/\s+/g, ' ').toLowerCase();
      const byName = (saleProducts || []).find(
        (p) => p.name && p.name.trim().replace(/\s+/g, ' ').toLowerCase() === normName
      );
      if (byName?.kitchenName) return byName.kitchenName.trim();

      return '';
    },
    [saleProducts]
  );

  // Panel de Indicadores KDS (Diario / Semanal / Mensual + Paretos con filtro por cocina)
  const [showIndicators, setShowIndicators] = useState<boolean>(false);
  const [metricsBatches, setMetricsBatches] = useState<KitchenBatch[]>([]);
  const [isLoadingMetrics, setIsLoadingMetrics] = useState<boolean>(false);
  const [metricsCenterId, setMetricsCenterId] = useState<string | 'ALL'>(() =>
    activeCenterId ? activeCenterId : 'ALL'
  );

  useEffect(() => {
    if (activeCenterId) {
      setMetricsCenterId(activeCenterId);
    } else if (accessibleCenters.length > 0) {
      setMetricsCenterId(canUseConsolidatedView ? 'ALL' : accessibleCenters[0].id);
    }
  }, [activeCenterId, accessibleCenters, canUseConsolidatedView]);

  const loadMetricsBatches = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoadingMetrics(true);
      try {
        const now = new Date();
        const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
        const data = await kitchenService.getMetricsBatches({
          sinceIso: since.toISOString(),
          centerId: metricsCenterId,
        });
        setMetricsBatches(data);
      } catch (err) {
        console.error('Error al cargar indicadores KDS:', err);
      } finally {
        if (!silent) setIsLoadingMetrics(false);
      }
    },
    [metricsCenterId]
  );

  const todaySemaphoreBadge = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayList = metricsBatches.filter((b) => {
      const ts = new Date(b.finishedAt || b.createdAt).getTime();
      if (Number.isNaN(ts) || ts < startOfToday) return false;
      if (selectedKitchen !== 'TODAS') {
        return (b.items || []).some(
          (it) =>
            it.itemStatus !== 'Cancelado' &&
            resolveItemKitchen(it).toLowerCase() === selectedKitchen.toLowerCase()
        );
      }
      return true;
    });
    if (todayList.length === 0) {
      return { avg: null as number | null, sem: getKitchenSemaphore(null) };
    }
    const avg = Number(
      (
        todayList.reduce((acc, b) => acc + getBatchCycleMinutes(b), 0) / todayList.length
      ).toFixed(1)
    );
    return { avg, sem: getKitchenSemaphore(avg) };
  }, [metricsBatches, selectedKitchen, resolveItemKitchen]);

  // Filtros y modo de visualización
  const [channelFilter, setChannelFilter] = useState<'TODOS' | 'SALON' | 'TAKEAWAY' | 'DELIVERY'>('TODOS');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | 'Pendiente' | 'En preparación'>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'compacta' | 'detallada'>('compacta');

  // Panel lateral Consolidado + resaltado interactivo de mesas/pedidos
  const [isConsolidatedSidebarOpen, setIsConsolidatedSidebarOpen] = useState<boolean>(false);
  const [highlightedConsolidatedKey, setHighlightedConsolidatedKey] = useState<string | null>(null);

  // Modal de consolidado (al iniciar lote múltiple o imprimir) y Modal de detalle ampliado
  const [isConsolidatedModalOpen, setIsConsolidatedModalOpen] = useState<boolean>(false);
  const [consolidatedModalItems, setConsolidatedModalItems] = useState<ConsolidatedProductionItem[]>([]);
  const [lastSelectedBatchCount, setLastSelectedBatchCount] = useState<number>(0);
  const [detailCardId, setDetailCardId] = useState<string | null>(null);

  // Indicador de cola fuera de pantalla
  const [hasMoreBelow, setHasMoreBelow] = useState<boolean>(false);

  // Pantalla completa pura + resolución dinámica del monitor
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const containerRef = useRef<HTMLDivElement>(null);
  const mainScrollRef = useRef<HTMLDivElement>(null);

  // Carga de lotes activos de cocina (con respaldo en memoria local Offline-First)
  const loadBatches = useCallback(
    async (silent = false) => {
      const status = offlineSyncService.getStatus(activeCenterId || undefined);
      const isOfflineNow =
        (typeof navigator !== 'undefined' && navigator.onLine === false) || !status.isOnline;

      if (isOfflineNow || status.pendingCount > 0) {
        const snap = offlineSyncService.getSnapshot(activeCenterId || undefined);
        if (snap?.kitchenBatches) {
          const sortedLocal = [...snap.kitchenBatches].sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
          setBatches(sortedLocal);
        }
        if (!silent) setIsLoading(false);
        if (isOfflineNow) return;
      }

      if (!silent) setIsLoading(true);
      try {
        const data = await kitchenService.getBatches({ activeOnly: true });
        const sorted = [...data].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
        setBatches(sorted);
        offlineSyncService.saveSnapshotPatch(
          { kitchenBatches: sorted },
          activeCenterId || undefined
        );
      } catch (err) {
        console.error('Error al cargar lotes de cocina:', err);
        if (isLikelyNetworkError(err)) {
          offlineSyncService.markOffline();
          const snap = offlineSyncService.getSnapshot(activeCenterId || undefined);
          if (snap?.kitchenBatches) {
            setBatches(snap.kitchenBatches);
          }
        } else if (!silent) {
          showToast('Error al actualizar pedidos de cocina.', 'danger');
        }
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [activeCenterId, showToast]
  );

  // Montaje: hidratación local inmediata + carga inicial + suscripción a Supabase y cambios offline/otra pestaña
  useEffect(() => {
    const initialSnap = offlineSyncService.getSnapshot(activeCenterId || undefined);
    if (initialSnap?.kitchenBatches?.length) {
      setBatches(initialSnap.kitchenBatches);
    }

    loadBatches();
    loadMetricsBatches(true);

    const unsubscribe = kitchenService.subscribeToChanges(() => {
      loadBatches(true);
      loadMetricsBatches(true);
    });

    const unsubscribeOffline = offlineSyncService.subscribeData((ev) => {
      if (activeCenterId && ev.centerId !== activeCenterId) return;
      if (ev.type === 'SYNC_COMPLETED') {
        loadBatches(true);
        loadMetricsBatches(true);
      } else if (ev.type === 'SNAPSHOT_UPDATED') {
        const st = offlineSyncService.getStatus(activeCenterId || undefined);
        if (!st.isOnline || st.pendingCount > 0) {
          const snap = offlineSyncService.getSnapshot(activeCenterId || undefined);
          if (snap?.kitchenBatches) {
            setBatches(snap.kitchenBatches);
          }
        }
      }
    });

    return () => {
      unsubscribe();
      unsubscribeOffline();
    };
  }, [activeCenterId, loadBatches, loadMetricsBatches]);

  // Recargar métricas al cambiar el filtro de cocina
  useEffect(() => {
    loadMetricsBatches();
  }, [loadMetricsBatches]);

  // Resolución de pantalla
  useEffect(() => {
    const handleResize = () => {
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Pantalla completa
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (detailCardId) {
          setDetailCardId(null);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        }
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen, detailCardId]);

  const enterFullscreen = () => {
    setIsFullscreen(true);
    const targetEl = containerRef.current;
    if (targetEl && !document.fullscreenElement && targetEl.requestFullscreen) {
      targetEl.requestFullscreen().catch(() => {});
    }
  };

  const exitFullscreen = () => {
    setIsFullscreen(false);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const toggleFullscreen = () => {
    if (isFullscreen) exitFullscreen();
    else enterFullscreen();
  };

  // UNIFICACIÓN POR MESA (Salón) O POR PEDIDO (Take Away / Delivery)
  // Garantiza 1 sola tarjeta por mesa/pedido incluso si existían lotes agregados previos en BD
  const unifiedBatches = useMemo<KitchenBatch[]>(() => {
    const groups = new Map<string, KitchenBatch[]>();

    batches.forEach((b) => {
      const isSalon =
        b.saleTypeName.toLowerCase().includes('salón') ||
        b.saleTypeName.toLowerCase().includes('salon');
      const normTable = (b.tableName || '').trim().toLowerCase();
      const groupKey = isSalon && normTable ? `salon::${normTable}` : `order::${b.orderId || b.id}`;

      const list = groups.get(groupKey) || [];
      list.push(b);
      groups.set(groupKey, list);
    });

    const merged: KitchenBatch[] = [];

    groups.forEach((groupList) => {
      const sortedGroup = [...groupList].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

      if (sortedGroup.length === 1) {
        merged.push({
          ...sortedGroup[0],
          mergedBatchIds: [sortedGroup[0].id],
          orderNumbers: [sortedGroup[0].orderNumber],
        });
        return;
      }

      const primary = sortedGroup[0];
      const hasInPrep = sortedGroup.some((b) => b.status === 'En preparación');
      const firstStarted = sortedGroup.find((b) => b.startedAt);
      const combinedItems: KitchenBatchItem[] = [];
      const orderNumbersSet = new Set<number>();

      sortedGroup.forEach((sub, subIdx) => {
        orderNumbersSet.add(sub.orderNumber);
        const subTime = (() => {
          try {
            const d = new Date(sub.createdAt);
            return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          } catch {
            return '';
          }
        })();

        sub.items.forEach((it) => {
          const resolvedStatus: KitchenItemStatus =
            it.itemStatus === 'Activo' || it.itemStatus === 'Modificado'
              ? sub.status === 'En preparación'
                ? 'En preparación'
                : 'Pendiente'
              : it.itemStatus;

          const resolvedAlert =
            it.alertMessage ||
            (subIdx > 0 && resolvedStatus !== 'Cancelado' ? `AGREGADO|${subTime}` : undefined);

          combinedItems.push({
            ...it,
            itemStatus: resolvedStatus,
            alertMessage: resolvedAlert,
          });
        });
      });

      const uniqueNotes = Array.from(
        new Set(sortedGroup.map((b) => (b.generalNotes || '').trim()).filter(Boolean))
      ).join(' · ');

      merged.push({
        ...primary,
        status: hasInPrep ? 'En preparación' : 'Pendiente',
        startedAt: firstStarted?.startedAt || primary.startedAt,
        generalNotes: uniqueNotes || undefined,
        items: combinedItems,
        mergedBatchIds: sortedGroup.map((b) => b.id),
        orderNumbers: Array.from(orderNumbersSet),
      });
    });

    return merged.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [batches]);

  // Conteo de pedidos activos por cocina (para los badges de la barra de Monitores por Cocina)
  const orderCountByKitchen = useMemo(() => {
    const counts = new Map<string, number>();
    activeKitchenOptions.forEach((k) => counts.set(k.name.toLowerCase(), 0));
    unifiedBatches.forEach((b) => {
      const kitchensInBatch = new Set<string>();
      b.items.forEach((it) => {
        const eff = getEffectiveItemStatus(it, b.status);
        if (eff === 'Cancelado' || eff === 'Listo') return;
        const kName = resolveItemKitchen(it).toLowerCase();
        if (kName) kitchensInBatch.add(kName);
      });
      kitchensInBatch.forEach((kKey) => {
        counts.set(kKey, (counts.get(kKey) || 0) + 1);
      });
    });
    return counts;
  }, [unifiedBatches, activeKitchenOptions, resolveItemKitchen]);

  // Tarjetas filtradas por Monitor de Cocina seleccionado (solo pedidos con productos de esa cocina, mostrando solo sus ítems)
  const kitchenScopedBatches = useMemo<KitchenBatch[]>(() => {
    if (selectedKitchen === 'TODAS') return unifiedBatches;
    const targetLower = selectedKitchen.toLowerCase();
    return unifiedBatches
      .map((b) => {
        const matchingItems = b.items.filter(
          (it) => resolveItemKitchen(it).toLowerCase() === targetLower
        );
        if (matchingItems.length === 0) return null;
        const hasPendingForThisKitchen = matchingItems.some((it) => {
          const eff = getEffectiveItemStatus(it, b.status);
          return eff !== 'Cancelado' && eff !== 'Listo';
        });
        if (!hasPendingForThisKitchen) return null;
        return {
          ...b,
          items: matchingItems,
        };
      })
      .filter(Boolean) as KitchenBatch[];
  }, [unifiedBatches, selectedKitchen, resolveItemKitchen]);

  // Filtrado manteniendo orden cronológico estricto
  const filteredBatches = useMemo(() => {
    return kitchenScopedBatches.filter((b) => {
      if (statusFilter === 'Pendiente') {
        const hasPendingItems = b.items.some(
          (it) => getEffectiveItemStatus(it, b.status) === 'Pendiente'
        );
        if (b.status !== 'Pendiente' && !hasPendingItems) return false;
      } else if (statusFilter === 'En preparación') {
        if (b.status !== 'En preparación') return false;
      }

      if (channelFilter === 'SALON') {
        const s = b.saleTypeName.toLowerCase();
        if (!s.includes('salón') && !s.includes('salon')) return false;
      } else if (channelFilter === 'TAKEAWAY') {
        const s = b.saleTypeName.toLowerCase();
        if (!s.includes('take') && !s.includes('retiro')) return false;
      } else if (channelFilter === 'DELIVERY') {
        const s = b.saleTypeName.toLowerCase();
        if (!s.includes('delivery')) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchNum =
          String(b.orderNumber).includes(q) ||
          (b.orderNumbers || []).some((n) => String(n).includes(q));
        const matchTable = b.tableName?.toLowerCase().includes(q);
        const matchClient = b.clientName?.toLowerCase().includes(q);
        const matchItem = b.items.some((i) => i.productName.toLowerCase().includes(q));
        if (!matchNum && !matchTable && !matchClient && !matchItem) return false;
      }

      return true;
    });
  }, [kitchenScopedBatches, channelFilter, statusFilter, searchQuery]);

  // Consolidado calculado sobre las tarjetas filtradas activas
  const sidebarConsolidatedItems = useMemo(
    () => kitchenService.getConsolidatedProduction(filteredBatches),
    [filteredBatches]
  );

  // Limpiar resaltado si el ítem consolidado ya no existe
  useEffect(() => {
    if (
      highlightedConsolidatedKey &&
      !sidebarConsolidatedItems.some((c) => c.key === highlightedConsolidatedKey)
    ) {
      setHighlightedConsolidatedKey(null);
    }
  }, [sidebarConsolidatedItems, highlightedConsolidatedKey]);

  const highlightedBatchIdSet = useMemo(() => {
    if (!highlightedConsolidatedKey) return null;
    const found = sidebarConsolidatedItems.find((c) => c.key === highlightedConsolidatedKey);
    return found ? new Set(found.batchIds) : null;
  }, [highlightedConsolidatedKey, sidebarConsolidatedItems]);

  // Tarjeta abierta en el modal de detalle ampliado (siempre sincronizada con datos actuales y cocina filtrada)
  const detailBatch = useMemo(
    () => (detailCardId ? kitchenScopedBatches.find((b) => b.id === detailCardId) || null : null),
    [detailCardId, kitchenScopedBatches]
  );

  // Detectar si hay más comandas fuera de la pantalla (debajo del scroll visible)
  const checkScrollOverflow = useCallback(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
    setHasMoreBelow(remaining > 36);
  }, []);

  useEffect(() => {
    checkScrollOverflow();
    const timer = setTimeout(checkScrollOverflow, 120);
    return () => clearTimeout(timer);
  }, [filteredBatches, viewMode, isConsolidatedSidebarOpen, viewportSize, checkScrollOverflow]);

  const handleScrollDownQueue = () => {
    const el = mainScrollRef.current;
    if (!el) return;
    el.scrollBy({ top: Math.max(280, el.clientHeight * 0.7), behavior: 'smooth' });
  };

  // Selección múltiple
  const handleToggleSelect = (cardId: string) => {
    setSelectedCardIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  // Iniciar preparación (inicia el lote o los ítems pendientes agregados)
  const handleStartCard = async (card: KitchenBatch) => {
    setIsProcessingCardId(card.id);
    try {
      const targetIds = card.mergedBatchIds && card.mergedBatchIds.length > 0 ? card.mergedBatchIds : [card.id];
      const nowIso = new Date().toISOString();
      const isOfflineMode =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
        targetIds.some((id) => id.startsWith('offline-'));

      let remoteSuccess = false;
      let remoteMsg = '';
      if (!isOfflineMode) {
        try {
          const res = await kitchenService.startMultipleBatches(
            targetIds,
            currentUser?.id,
            currentUser?.name || 'Cocinero'
          );
          remoteSuccess = res.success;
          remoteMsg = res.message;
        } catch (err) {
          if (isLikelyNetworkError(err)) offlineSyncService.markOffline();
        }
      }

      if (!remoteSuccess && (isOfflineMode || !offlineSyncService.getStatus(activeCenterId || undefined).isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false))) {
        const applyStart = (list: KitchenBatch[]) =>
          list.map((b) =>
            targetIds.includes(b.id)
              ? {
                  ...b,
                  status: 'En preparación' as const,
                  startedAt: b.startedAt || nowIso,
                  items: b.items.map((it) =>
                    it.itemStatus === 'Pendiente' ? { ...it, itemStatus: 'En preparación' as const } : it
                  ),
                }
              : b
          );
        setBatches(applyStart);
        offlineSyncService.applyLocalKitchenBatchUpdate(
          applyStart,
          { orderId: card.orderId, status: 'En preparación' },
          activeCenterId || undefined
        );
        offlineSyncService.enqueue(
          'KDS_START_BATCHES',
          {
            batchIds: targetIds,
            orderId: card.orderId,
            orderNumber: card.orderNumber,
            userId: currentUser?.id,
            userName: currentUser?.name || 'Cocinero',
            startedAt: nowIso,
          },
          activeCenterId || undefined
        );
        showToast(
          `Sin conexión: preparación iniciada en memoria local (${card.tableName || `#${card.orderNumber}`}).`,
          'info'
        );
        return;
      }

      if (remoteSuccess) {
        showToast(
          card.status === 'En preparación'
            ? `Agregados puestos en preparación (${card.tableName || `#${card.orderNumber}`}).`
            : `Preparación iniciada (${card.tableName || `#${card.orderNumber}`}).`,
          'success'
        );
        await loadBatches(true);
      } else {
        showToast(remoteMsg || 'No se pudo iniciar la preparación.', 'danger');
      }
    } finally {
      setIsProcessingCardId(null);
    }
  };

  // Iniciar múltiples tarjetas seleccionadas
  const handleStartMultipleCards = async () => {
    if (selectedCardIds.length === 0) return;

    setIsLoading(true);
    try {
      const targetCards = unifiedBatches.filter((b) => selectedCardIds.includes(b.id));
      const allBatchIds = targetCards.flatMap((c) =>
        c.mergedBatchIds && c.mergedBatchIds.length > 0 ? c.mergedBatchIds : [c.id]
      );
      const nowIso = new Date().toISOString();
      const isOfflineMode =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
        allBatchIds.some((id) => id.startsWith('offline-'));

      let remoteSuccess = false;
      let remoteMsg = '';
      if (!isOfflineMode) {
        try {
          const res = await kitchenService.startMultipleBatches(
            allBatchIds,
            currentUser?.id,
            currentUser?.name || 'Cocinero'
          );
          remoteSuccess = res.success;
          remoteMsg = res.message;
        } catch (err) {
          if (isLikelyNetworkError(err)) offlineSyncService.markOffline();
        }
      }

      if (!remoteSuccess && (isOfflineMode || !offlineSyncService.getStatus(activeCenterId || undefined).isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false))) {
        const applyStart = (list: KitchenBatch[]) =>
          list.map((b) =>
            allBatchIds.includes(b.id)
              ? {
                  ...b,
                  status: 'En preparación' as const,
                  startedAt: b.startedAt || nowIso,
                  items: b.items.map((it) =>
                    it.itemStatus === 'Pendiente' ? { ...it, itemStatus: 'En preparación' as const } : it
                  ),
                }
              : b
          );
        setBatches(applyStart);
        offlineSyncService.applyLocalKitchenBatchUpdate(applyStart, undefined, activeCenterId || undefined);
        targetCards.forEach((c) => {
          const ids = c.mergedBatchIds && c.mergedBatchIds.length > 0 ? c.mergedBatchIds : [c.id];
          offlineSyncService.enqueue(
            'KDS_START_BATCHES',
            {
              batchIds: ids,
              orderId: c.orderId,
              orderNumber: c.orderNumber,
              userId: currentUser?.id,
              userName: currentUser?.name || 'Cocinero',
              startedAt: nowIso,
            },
            activeCenterId || undefined
          );
        });
        const consolidated = kitchenService.getConsolidatedProduction(targetCards);
        setConsolidatedModalItems(consolidated);
        setLastSelectedBatchCount(targetCards.length);
        setIsConsolidatedModalOpen(true);
        setSelectedCardIds([]);
        showToast(
          `Sin conexión: ${targetCards.length} comanda(s) iniciadas en memoria local.`,
          'info'
        );
        return;
      }

      if (remoteSuccess) {
        showToast(remoteMsg, 'success');
        const consolidated = kitchenService.getConsolidatedProduction(targetCards);
        setConsolidatedModalItems(consolidated);
        setLastSelectedBatchCount(targetCards.length);
        setIsConsolidatedModalOpen(true);

        setSelectedCardIds([]);
        await loadBatches(true);
      } else {
        showToast(remoteMsg || 'No se pudieron iniciar las tarjetas seleccionadas.', 'danger');
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Finalizar tarjeta completa (si está filtrada por una cocina y el pedido tiene ítems en otras cocinas, marca solo los de esta cocina)
  const handleFinishCard = async (card: KitchenBatch) => {
    setIsProcessingCardId(card.id);
    try {
      const targetIds = card.mergedBatchIds && card.mergedBatchIds.length > 0 ? card.mergedBatchIds : [card.id];
      const nowIso = new Date().toISOString();
      const isOfflineMode =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
        targetIds.some((id) => id.startsWith('offline-'));

      if (selectedKitchen !== 'TODAS') {
        const fullUnified = unifiedBatches.find((b) => b.id === card.id);
        const visibleItemIds = new Set(card.items.map((it) => it.id));
        const hasOtherKitchenPending = Boolean(
          fullUnified?.items.some((it) => {
            if (visibleItemIds.has(it.id)) return false;
            const eff = getEffectiveItemStatus(it, fullUnified.status);
            return eff !== 'Cancelado' && eff !== 'Listo';
          })
        );

        if (hasOtherKitchenPending) {
          const itemsToFinish = card.items.filter((it) => {
            const eff = getEffectiveItemStatus(it, card.status);
            return eff !== 'Cancelado' && eff !== 'Listo';
          });
          if (isOfflineMode) {
            const itemIdsSet = new Set(itemsToFinish.map((it) => it.id));
            const applyItemsReady = (list: KitchenBatch[]) =>
              list.map((b) => ({
                ...b,
                items: b.items.map((it) =>
                  itemIdsSet.has(it.id) ? { ...it, itemStatus: 'Listo' as const } : it
                ),
              }));
            setBatches(applyItemsReady);
            offlineSyncService.applyLocalKitchenBatchUpdate(applyItemsReady, undefined, activeCenterId || undefined);
            itemsToFinish.forEach((it) => {
              offlineSyncService.enqueue(
                'KDS_UPDATE_ITEM',
                {
                  itemId: it.id,
                  orderId: card.orderId,
                  productId: it.productId,
                  productName: it.productName,
                  status: 'Listo',
                },
                activeCenterId || undefined
              );
            });
            showToast(
              `Sin conexión: ítems de ${selectedKitchen} (${card.tableName || `#${card.orderNumber}`}) marcados Listos en memoria local.`,
              'info'
            );
            if (detailCardId === card.id) setDetailCardId(null);
            return;
          }

          for (const it of itemsToFinish) {
            await kitchenService.updateItemStatus(it.id, 'Listo');
          }
          showToast(
            `Ítems de ${selectedKitchen} (${card.tableName || `#${card.orderNumber}`}) marcados como Listos ✓.`,
            'success'
          );
          if (detailCardId === card.id) setDetailCardId(null);
          await loadBatches(true);
          return;
        }
      }

      let remoteSuccess = false;
      let remoteMsg = '';
      if (!isOfflineMode) {
        try {
          const res = await kitchenService.finishMultipleBatches(
            targetIds,
            currentUser?.id,
            currentUser?.name || 'Cocinero'
          );
          remoteSuccess = res.success;
          remoteMsg = res.message;
        } catch (err) {
          if (isLikelyNetworkError(err)) offlineSyncService.markOffline();
        }
      }

      if (!remoteSuccess && (isOfflineMode || !offlineSyncService.getStatus(activeCenterId || undefined).isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false))) {
        const applyFinish = (list: KitchenBatch[]) =>
          list.filter((b) => !targetIds.includes(b.id));
        setBatches(applyFinish);
        offlineSyncService.applyLocalKitchenBatchUpdate(
          applyFinish,
          { orderId: card.orderId, status: 'Listo' },
          activeCenterId || undefined
        );
        offlineSyncService.enqueue(
          'KDS_FINISH_BATCHES',
          {
            batchIds: targetIds,
            orderId: card.orderId,
            orderNumber: card.orderNumber,
            userId: currentUser?.id,
            userName: currentUser?.name || 'Cocinero',
            finishedAt: nowIso,
          },
          activeCenterId || undefined
        );
        showToast(
          `Sin conexión: ${card.tableName || `Pedido #${card.orderNumber}`} marcada Lista en memoria local.`,
          'info'
        );
        if (detailCardId === card.id) setDetailCardId(null);
        return;
      }

      if (remoteSuccess) {
        showToast(
          `${card.tableName || `Pedido #${card.orderNumber}`} marcada como Lista 🔵.`,
          'success'
        );
        if (detailCardId === card.id) setDetailCardId(null);
        await loadBatches(true);
        await loadMetricsBatches(true);
      } else {
        showToast(remoteMsg || 'No se pudo marcar como Lista.', 'danger');
      }
    } finally {
      setIsProcessingCardId(null);
    }
  };

  // Descartar tarjeta completa
  const handleDeleteCard = async (card: KitchenBatch) => {
    try {
      const targetIds = card.mergedBatchIds && card.mergedBatchIds.length > 0 ? card.mergedBatchIds : [card.id];
      const isOfflineMode =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
        targetIds.some((id) => id.startsWith('offline-'));

      if (isOfflineMode) {
        const applyDel = (list: KitchenBatch[]) => list.filter((b) => !targetIds.includes(b.id));
        setBatches(applyDel);
        offlineSyncService.applyLocalKitchenBatchUpdate(applyDel, undefined, activeCenterId || undefined);
        offlineSyncService.enqueue(
          'KDS_DELETE_BATCHES',
          { batchIds: targetIds, orderId: card.orderId },
          activeCenterId || undefined
        );
        showToast('Pedido de cocina descartado en memoria local.', 'info');
        if (detailCardId === card.id) setDetailCardId(null);
        return;
      }

      const ok = await kitchenService.deleteMultipleBatches(targetIds);
      if (ok) {
        showToast('Pedido de cocina descartado.', 'info');
        if (detailCardId === card.id) setDetailCardId(null);
        const applyDel = (list: KitchenBatch[]) => list.filter((b) => !targetIds.includes(b.id));
        setBatches(applyDel);
        offlineSyncService.applyLocalKitchenBatchUpdate(applyDel, undefined, activeCenterId || undefined);
      } else {
        showToast('Error al descartar pedido de cocina.', 'danger');
      }
    } catch (err) {
      console.error(err);
      showToast('Error al descartar pedido.', 'danger');
    }
  };

  // Check individual de plato dentro de una tarjeta (Listo <-> En preparación/Pendiente)
  const handleToggleItemStatus = async (item: KitchenBatchItem, card: KitchenBatch) => {
    if (item.itemStatus === 'Cancelado') return;
    const currentStatus = getEffectiveItemStatus(item, card.status);
    const nextStatus: KitchenItemStatus =
      currentStatus === 'Listo'
        ? card.status === 'En preparación'
          ? 'En preparación'
          : 'Pendiente'
        : 'Listo';

    // Actualización optimista inmediata en pantalla y memoria local
    const applyToggle = (prev: KitchenBatch[]) =>
      prev.map((b) => ({
        ...b,
        items: b.items.map((it) => (it.id === item.id ? { ...it, itemStatus: nextStatus } : it)),
      }));
    setBatches(applyToggle);
    offlineSyncService.applyLocalKitchenBatchUpdate(applyToggle, undefined, activeCenterId || undefined);

    const isOfflineMode =
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
      item.id.startsWith('offline-');

    if (isOfflineMode) {
      offlineSyncService.enqueue(
        'KDS_UPDATE_ITEM',
        {
          itemId: item.id,
          orderId: card.orderId,
          productId: item.productId,
          productName: item.productName,
          status: nextStatus,
        },
        activeCenterId || undefined
      );
      return;
    }

    const ok = await kitchenService.updateItemStatus(item.id, nextStatus);
    if (!ok) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        offlineSyncService.markOffline();
        offlineSyncService.enqueue(
          'KDS_UPDATE_ITEM',
          {
            itemId: item.id,
            orderId: card.orderId,
            productId: item.productId,
            productName: item.productName,
            status: nextStatus,
          },
          activeCenterId || undefined
        );
        return;
      }
      showToast('No se pudo actualizar el estado del plato.', 'danger');
      await loadBatches(true);
    }
  };

  // Contadores KPI sobre tarjetas del monitor de cocina activo
  const pendingCount = kitchenScopedBatches.filter(
    (b) =>
      b.status === 'Pendiente' ||
      b.items.some((it) => getEffectiveItemStatus(it, b.status) === 'Pendiente')
  ).length;
  const inPrepCount = kitchenScopedBatches.filter((b) => b.status === 'En preparación').length;
  const totalConsolidatedDishes = sidebarConsolidatedItems.reduce(
    (acc, i) => acc + i.totalQuantity,
    0
  );

  // Grilla adaptable a resolución + modo compacta/detallada + panel lateral Consolidado
  const adaptiveLayout = useMemo(() => {
    const count = filteredBatches.length;
    const rawWidth = isFullscreen ? viewportSize.width : Math.min(viewportSize.width, 1280);
    const sidebarReserve = isConsolidatedSidebarOpen && viewportSize.width >= 1024 ? 320 : 0;
    const effectiveWidth = Math.max(320, rawWidth - sidebarReserve);

    let maxColsByWidth = 1;
    if (viewMode === 'compacta') {
      if (effectiveWidth >= 1900) maxColsByWidth = 6;
      else if (effectiveWidth >= 1500) maxColsByWidth = 5;
      else if (effectiveWidth >= 1150) maxColsByWidth = 4;
      else if (effectiveWidth >= 820) maxColsByWidth = 3;
      else if (effectiveWidth >= 540) maxColsByWidth = 2;
    } else {
      if (effectiveWidth >= 1900) maxColsByWidth = 5;
      else if (effectiveWidth >= 1480) maxColsByWidth = 4;
      else if (effectiveWidth >= 1024) maxColsByWidth = 3;
      else if (effectiveWidth >= 640) maxColsByWidth = 2;
    }

    const cols = count === 0 ? 1 : Math.min(count, maxColsByWidth);

    return {
      cols,
      gridGapClass: viewMode === 'compacta' ? 'gap-3' : 'gap-4',
      maxItemsHeightClass: isFullscreen ? 'max-h-[55vh]' : 'max-h-[420px]',
      singleHero: count === 1 && effectiveWidth >= 768,
    };
  }, [filteredBatches.length, viewportSize.width, isFullscreen, viewMode, isConsolidatedSidebarOpen]);

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[100] w-screen h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none overflow-hidden'
          : 'min-h-[calc(100vh-140px)] bg-slate-950 text-slate-100 flex flex-col font-sans select-none rounded-2xl overflow-hidden shadow-xl'
      }
    >
      {/* 1. BARRA SUPERIOR PRINCIPAL (KDS HEADER) */}
      <header
        className={`bg-slate-900 border-b-2 border-slate-800 ${
          isFullscreen ? 'px-4 sm:px-6 py-2.5' : 'px-4 sm:px-6 py-3'
        } flex flex-wrap items-center justify-between gap-3 shadow-xl relative z-10 shrink-0`}
      >
        {/* Identidad y Volver */}
        <div className="flex items-center gap-3">
          {isFullscreen ? (
            <button
              type="button"
              onClick={exitFullscreen}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black transition cursor-pointer flex items-center gap-1.5 text-xs shadow-md shrink-0"
              title="Salir de pantalla completa y volver"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver</span>
            </button>
          ) : (
            onNavigateToPos && (
              <button
                type="button"
                onClick={onNavigateToPos}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 transition cursor-pointer flex items-center gap-1.5 text-xs font-bold shrink-0"
                title="Volver a Comandas POS"
              >
                <ArrowLeft className="w-4 h-4 text-amber-400" />
                <span>Comandas POS</span>
              </button>
            )
          )}

          <div
            className={`${
              isFullscreen ? 'w-9 h-9 rounded-xl' : 'w-10 h-10 rounded-2xl'
            } bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-lg shrink-0`}
          >
            <Flame className={isFullscreen ? 'w-5 h-5 fill-current' : 'w-5 h-5 fill-current'} />
          </div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 block leading-none">
              PLEGMA Resto Bar
            </span>
            <h1 className="text-lg sm:text-xl font-black text-white tracking-tight leading-tight flex items-center gap-2 flex-wrap">
              <span>Monitor de Cocina (KDS)</span>
              {selectedKitchen !== 'TODAS' && (
                <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-black">
                  {selectedKitchen}
                </span>
              )}
            </h1>
          </div>
        </div>

        {/* KPIs, Selector de Densidad y Consolidado */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full lg:w-auto pb-0.5 lg:pb-0">
          {/* Pendientes */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'Pendiente' ? 'TODOS' : 'Pendiente')}
            className={`px-3 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'Pendiente'
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                : 'bg-slate-800/80 text-amber-400 border-slate-700 hover:bg-slate-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Pendientes</span>
            <span className="px-1.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono font-black text-xs">
              {pendingCount}
            </span>
          </button>

          {/* En Preparación */}
          <button
            type="button"
            onClick={() =>
              setStatusFilter(statusFilter === 'En preparación' ? 'TODOS' : 'En preparación')
            }
            className={`px-3 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'En preparación'
                ? 'bg-blue-600 text-white border-blue-400 shadow-md'
                : 'bg-slate-800/80 text-blue-400 border-slate-700 hover:bg-slate-800'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>En Prep.</span>
            <span className="px-1.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono font-black text-xs">
              {inPrepCount}
            </span>
          </button>

          {/* Selector de Vista: Compacta | Detallada */}
          <div className="flex items-center bg-slate-950/90 p-0.5 rounded-xl border border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('compacta')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                viewMode === 'compacta'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Vista compacta para alta demanda"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Compacta</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('detallada')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                viewMode === 'detallada'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Vista detallada con desglose completo"
            >
              <Rows3 className="w-3.5 h-3.5" />
              <span>Detallada</span>
            </button>
          </div>

          {/* Botón Toggle Panel Consolidado (sin leyenda "en vivo") */}
          <button
            type="button"
            onClick={() => {
              if (viewportSize.width < 1024) {
                setConsolidatedModalItems(sidebarConsolidatedItems);
                setLastSelectedBatchCount(0);
                setIsConsolidatedModalOpen(true);
              } else {
                setIsConsolidatedSidebarOpen((v) => !v);
              }
            }}
            className={`px-3 py-1.5 rounded-xl font-extrabold text-xs border flex items-center gap-1.5 transition shadow-sm cursor-pointer whitespace-nowrap shrink-0 ${
              isConsolidatedSidebarOpen
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-700'
            }`}
            title="Mostrar u ocultar panel lateral de Consolidado"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Consolidado</span>
            {totalConsolidatedDishes > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-lg font-mono font-black text-[11px] ${
                  isConsolidatedSidebarOpen
                    ? 'bg-slate-950 text-amber-400'
                    : 'bg-slate-900 text-white'
                }`}
              >
                {totalConsolidatedDishes}
              </span>
            )}
          </button>

          {/* Botón Toggle Panel de Indicadores KDS (Diario / Semanal / Mensual + Paretos) */}
          <button
            type="button"
            onClick={() => setShowIndicators((v) => !v)}
            className={`px-3 py-1.5 rounded-xl font-extrabold text-xs border flex items-center gap-1.5 transition shadow-sm cursor-pointer whitespace-nowrap shrink-0 ${
              showIndicators
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
            }`}
            title="Ver indicadores diarios, semanales, mensuales y Paretos de cocina"
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            <span>{showIndicators ? 'Ver Monitor' : 'Indicadores'}</span>
            {!showIndicators && (
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg font-mono font-black text-[10px] border ${todaySemaphoreBadge.sem.bgClass} ${todaySemaphoreBadge.sem.borderClass} ${todaySemaphoreBadge.sem.textClass}`}
                title={`Promedio hoy: ${todaySemaphoreBadge.avg !== null ? `${todaySemaphoreBadge.avg} min` : 'Sin datos'}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${todaySemaphoreBadge.sem.dotClass}`} />
                {todaySemaphoreBadge.avg !== null ? `${Math.round(todaySemaphoreBadge.avg)}m` : 'Hoy'}
              </span>
            )}
          </button>

          {/* Refrescar */}
          <button
            type="button"
            onClick={() => {
              loadBatches();
              loadMetricsBatches();
            }}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition cursor-pointer shrink-0"
            title="Refrescar monitor"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
          </button>

          {/* Pantalla Completa */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition cursor-pointer shrink-0"
            title={isFullscreen ? 'Salir de Pantalla Completa' : 'Pantalla Completa KDS'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* BANNER OFFLINE / SINCRONIZACIÓN DE LOTE KDS */}
      <OfflineSyncBanner dark className="mx-3 sm:mx-5 mt-2.5 shrink-0" />

      {/* VISTA DE INDICADORES Y PARETOS KDS O COLA EN VIVO */}
      {showIndicators ? (
        <KitchenIndicatorsPanel
          metricsBatches={metricsBatches}
          isLoading={isLoadingMetrics}
          accessibleCenters={accessibleCenters}
          selectedCenterId={metricsCenterId}
          canSelectAllCenters={canUseConsolidatedView || accessibleCenters.length > 1}
          onChangeCenterId={setMetricsCenterId}
          kitchens={kitchens}
          selectedKitchen={selectedKitchen}
          onChangeKitchen={handleSelectKitchen}
          resolveItemKitchen={resolveItemKitchen}
          onRefresh={() => loadMetricsBatches()}
        />
      ) : (
        <>
          {/* 1.5 BARRA DE SELECTOR DE MONITOR POR COCINA (Maestro de Cocinas) */}
          <div className="bg-slate-900/90 border-b border-slate-800 px-4 sm:px-6 py-2 flex items-center justify-between gap-2.5 text-xs shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-amber-400 pr-1.5 whitespace-nowrap shrink-0">
                <ChefHat className="w-3.5 h-3.5" />
                Monitor:
              </span>

              <button
                type="button"
                onClick={() => handleSelectKitchen('TODAS')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border ${
                  selectedKitchen === 'TODAS'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                    : 'bg-slate-950/80 text-slate-300 border-slate-800 hover:text-white hover:border-slate-700'
                }`}
              >
                <span>Todas las Cocinas</span>
                <span
                  className={`px-1.5 py-0.2 rounded-md font-mono text-[10px] font-black ${
                    selectedKitchen === 'TODAS'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {unifiedBatches.length}
                </span>
              </button>

              {activeKitchenOptions.map((k) => {
                const isSelectedK = selectedKitchen.toLowerCase() === k.name.toLowerCase();
                const kCount = orderCountByKitchen.get(k.name.toLowerCase()) || 0;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => handleSelectKitchen(k.name)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border ${
                      isSelectedK
                        ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                        : 'bg-slate-950/80 text-slate-300 border-slate-800 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    <Flame className={`w-3.5 h-3.5 ${isSelectedK ? 'text-slate-950' : 'text-amber-400'}`} />
                    <span>{k.name}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-md font-mono text-[10px] font-black ${
                        isSelectedK
                          ? 'bg-slate-950/20 text-slate-950'
                          : kCount > 0
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {kCount}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsKitchenMasterOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              title="Gestionar Maestro de Cocinas"
            >
              <Settings className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Cocinas</span>
            </button>
          </div>

          {/* 2. BARRA DE ACCIÓN FLOTANTE SI HAY SELECCIÓN MÚLTIPLE */}
          {selectedCardIds.length > 0 && (
        <div className="bg-amber-500 text-slate-950 px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xl sticky top-0 z-30 font-black">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-xl bg-slate-950 text-amber-400 flex items-center justify-center font-black text-sm">
              {selectedCardIds.length}
            </span>
            <span className="text-xs sm:text-sm">
              {selectedCardIds.length === 1
                ? '1 tarjeta seleccionada para iniciar'
                : `${selectedCardIds.length} tarjetas seleccionadas para iniciar juntas`}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedCardIds([])}
              className="px-3 py-1.5 rounded-xl bg-amber-600/50 hover:bg-amber-600 text-slate-950 text-xs font-bold transition cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={handleStartMultipleCards}
              className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-900 text-amber-400 text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-lg transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Iniciar Preparación & Ver Consolidado</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. BARRA DE FILTROS RÁPIDOS POR CANAL Y BUSCADOR */}
      <div className="bg-slate-900/60 border-b border-slate-800/80 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
        <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-800 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setChannelFilter('TODOS')}
            className={`px-3 py-1 rounded-lg font-extrabold transition cursor-pointer whitespace-nowrap ${
              channelFilter === 'TODOS'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Todos ({kitchenScopedBatches.length})
          </button>

          <button
            type="button"
            onClick={() => setChannelFilter('SALON')}
            className={`px-3 py-1 rounded-lg font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              channelFilter === 'SALON'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" />
            <span>Salón</span>
          </button>

          <button
            type="button"
            onClick={() => setChannelFilter('TAKEAWAY')}
            className={`px-3 py-1 rounded-lg font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              channelFilter === 'TAKEAWAY'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Take Away</span>
          </button>

          <button
            type="button"
            onClick={() => setChannelFilter('DELIVERY')}
            className={`px-3 py-1 rounded-lg font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              channelFilter === 'DELIVERY'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Bike className="w-3.5 h-3.5" />
            <span>Delivery</span>
          </button>
        </div>

        {/* Buscador táctil */}
        <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
          {highlightedConsolidatedKey && (
            <button
              type="button"
              onClick={() => setHighlightedConsolidatedKey(null)}
              className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 font-black text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Filtro Consolidado activo</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="relative min-w-[200px] sm:min-w-[260px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar mesa, #, cliente o plato..."
              className="w-full pl-9 pr-8 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4. CUERPO PRINCIPAL: GRILLA DE TARJETAS + PANEL LATERAL CONSOLIDADO */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <main
          ref={mainScrollRef}
          onScroll={checkScrollOverflow}
          className={`${
            isFullscreen ? 'p-3 sm:p-4' : 'p-3.5 sm:p-5'
          } flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain relative`}
        >
          {isLoading && unifiedBatches.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 text-slate-500">
              <RefreshCw className="w-10 h-10 animate-spin text-amber-500 mb-3" />
              <p className="font-extrabold text-sm">Cargando pedidos en cocina...</p>
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="text-center py-24 text-slate-500">
              <Flame className="w-16 h-16 mx-auto mb-4 text-slate-700 opacity-40" />
              <h2 className="text-lg font-black text-slate-400">Cocina al Día</h2>
              <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
                No hay comandas activas pendientes de elaboración con los filtros actuales.
              </p>
            </div>
          ) : (
            <div
              style={{
                gridTemplateColumns: `repeat(${adaptiveLayout.cols}, minmax(0, 1fr))`,
              }}
              className={`grid ${adaptiveLayout.gridGapClass} items-stretch pb-14 ${
                adaptiveLayout.singleHero ? 'max-w-xl mx-auto' : 'w-full'
              }`}
            >
              {filteredBatches.map((card) => {
                const isHighlighted = highlightedBatchIdSet
                  ? highlightedBatchIdSet.has(card.id)
                  : false;
                const isDimmed = Boolean(highlightedBatchIdSet && !isHighlighted);

                return (
                  <KitchenCard
                    key={card.id}
                    batch={card}
                    viewMode={viewMode}
                    isSelected={selectedCardIds.includes(card.id)}
                    isHighlighted={isHighlighted}
                    isDimmed={isDimmed}
                    onToggleSelect={handleToggleSelect}
                    onStart={handleStartCard}
                    onFinish={handleFinishCard}
                    onDelete={handleDeleteCard}
                    onToggleItemStatus={handleToggleItemStatus}
                    onOpenDetail={(b) => setDetailCardId(b.id)}
                    isProcessing={isProcessingCardId === card.id}
                    maxItemsHeightClass={adaptiveLayout.maxItemsHeightClass}
                  />
                );
              })}
            </div>
          )}

          {/* Indicador flotante cuando hay más comandas abajo fuera de pantalla */}
          {hasMoreBelow && (
            <div className="sticky bottom-3 left-0 right-0 flex justify-center pointer-events-none z-20">
              <button
                type="button"
                onClick={handleScrollDownQueue}
                className="pointer-events-auto px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-2xl border-2 border-slate-950 flex items-center gap-1.5 cursor-pointer animate-bounce"
              >
                <ChevronDown className="w-4 h-4 stroke-[2.5]" />
                <span>Más comandas abajo</span>
              </button>
            </div>
          )}
        </main>

        {/* PANEL LATERAL DERECHO: CONSOLIDADO (desplegable en PC/TV, sin leyenda "en vivo") */}
        {isConsolidatedSidebarOpen && (
          <aside className="hidden lg:flex w-80 xl:w-[340px] shrink-0 bg-slate-900 border-l-2 border-slate-800 flex-col overflow-hidden">
            <div className="px-4 py-3 bg-slate-800/90 border-b border-slate-700 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-white leading-tight truncate">
                    Consolidado
                  </h2>
                  <p className="text-[10px] text-slate-400 font-semibold">
                    {totalConsolidatedDishes} platos pendientes · tocá para resaltar
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setConsolidatedModalItems(sidebarConsolidatedItems);
                    setLastSelectedBatchCount(0);
                    setIsConsolidatedModalOpen(true);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-slate-700 transition cursor-pointer"
                  title="Abrir resumen para imprimir"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsConsolidatedSidebarOpen(false);
                    setHighlightedConsolidatedKey(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition cursor-pointer"
                  title="Cerrar panel Consolidado"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-2">
              {sidebarConsolidatedItems.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs font-bold">
                  No hay platos pendientes de elaboración.
                </div>
              ) : (
                sidebarConsolidatedItems.map((item) => {
                  const isActiveHighlight = highlightedConsolidatedKey === item.key;
                  const cleanComment = item.lineComment
                    ? cleanKitchenOptionValue(item.lineComment)
                    : '';

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setHighlightedConsolidatedKey((prev) =>
                          prev === item.key ? null : item.key
                        )
                      }
                      className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                        isActiveHighlight
                          ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400/50'
                          : 'bg-slate-800/80 border-slate-700/80 hover:border-slate-500'
                      }`}
                    >
                      <span className="min-w-8 h-8 px-1.5 rounded-lg bg-amber-500 text-slate-950 font-black text-sm flex items-center justify-center shrink-0">
                        {item.totalQuantity}×
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-black text-white leading-tight break-words">
                          {item.productName}
                        </p>
                        {cleanComment ? (
                          <p className="text-[10px] text-amber-200/90 leading-tight line-clamp-2">
                            {cleanComment}
                          </p>
                        ) : (
                          item.selectedOptions &&
                          item.selectedOptions.length > 0 && (
                            <p className="text-[10px] text-slate-300 leading-tight line-clamp-2">
                              {item.selectedOptions
                                .map((o) => cleanKitchenOptionValue(o.optionName))
                                .join(' · ')}
                            </p>
                          )
                        )}
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {item.orderNumbers.map((num) => (
                            <span
                              key={num}
                              className="font-mono text-[10px] font-black text-amber-400 bg-slate-900 px-1.5 py-0.2 rounded border border-slate-700"
                            >
                              #{num}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}
      </div>
        </>
      )}

      {/* 6. MODAL MAESTRO DE COCINAS */}
      {isKitchenMasterOpen && (
        <ConfigManagerModal
          title="Maestro de Cocinas (Monitor KDS)"
          options={kitchens}
          onClose={() => setIsKitchenMasterOpen(false)}
          onUpdate={(newOpts) => setKitchens(newOpts)}
        />
      )}

      {/* 5. MODAL DE DETALLE AMPLIADO DE UNA MESA / PEDIDO */}
      {detailBatch && (
        <div
          className="fixed inset-0 z-[110] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-fadeIn"
          onClick={() => setDetailCardId(null)}
        >
          <div
            className="bg-slate-900 border-2 border-slate-700 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl text-white overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal Detalle */}
            <div className="px-5 py-4 bg-slate-800 border-b border-slate-700 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-black text-white truncate">
                    {detailBatch.tableName || `${detailBatch.saleTypeName} #${detailBatch.orderNumber}`}
                  </h2>
                  <span className="font-mono text-xs font-black px-2 py-0.5 rounded-lg bg-slate-950 text-amber-400 border border-slate-700">
                    {(detailBatch.orderNumbers && detailBatch.orderNumbers.length > 1
                      ? detailBatch.orderNumbers
                      : [detailBatch.orderNumber]
                    )
                      .map((n) => `#${n}`)
                      .join(' · ')}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                  {detailBatch.clientName && (
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5" />
                      {detailBatch.clientName}
                    </span>
                  )}
                  {detailBatch.deliveryAddress && (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <MapPin className="w-3.5 h-3.5" />
                      {detailBatch.deliveryAddress}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailCardId(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-700 transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Listado Completo con Check por Ítem */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
              <p className="text-[11px] font-bold text-slate-400">
                Tocá cualquier plato para tildarlo como listo / emplatado:
              </p>
              {detailBatch.items.map((item, idx) => {
                const effStatus = getEffectiveItemStatus(item, detailBatch.status);
                const isCancelled = effStatus === 'Cancelado';
                const isItemReady = effStatus === 'Listo';
                const isItemPending = effStatus === 'Pendiente';
                const additionLabel = parseAdditionBadge(item.alertMessage);

                if (isCancelled) {
                  return (
                    <div
                      key={item.id || idx}
                      className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-800/80 text-rose-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="line-through font-bold">
                        {item.quantity}× {item.productName}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-700 text-white text-[10px] font-black uppercase">
                        <Ban className="w-3 h-3" />
                        No preparar
                      </span>
                    </div>
                  );
                }

                const hasBreakdown = Boolean(
                  item.lineComment &&
                    (item.lineComment.includes(' | ') || item.lineComment.includes(':'))
                );
                const breakdownParts =
                  hasBreakdown && item.lineComment
                    ? item.lineComment.split(' | ').filter(Boolean)
                    : [];

                return (
                  <div
                    key={item.id || idx}
                    onClick={() => handleToggleItemStatus(item, detailBatch)}
                    className={`p-3 rounded-2xl border transition cursor-pointer flex items-start gap-3 ${
                      isItemReady
                        ? 'bg-emerald-950/35 border-emerald-700/70 opacity-70'
                        : isItemPending && detailBatch.status === 'En preparación'
                        ? 'bg-amber-950/35 border-amber-500'
                        : 'bg-slate-800/85 border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                        isItemReady
                          ? 'bg-emerald-500 text-slate-950'
                          : isItemPending
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-blue-500 text-white'
                      }`}
                    >
                      {isItemReady ? <Check className="w-5 h-5 stroke-[3]" /> : `${item.quantity}×`}
                    </span>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-black text-base ${
                            isItemReady ? 'line-through text-emerald-200' : 'text-white'
                          }`}
                        >
                          {item.productName}
                        </span>
                        {!isItemReady && isItemPending && detailBatch.status === 'En preparación' && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-black uppercase">
                            Pendiente
                          </span>
                        )}
                        {!isItemReady && additionLabel && (
                          <span className="px-2 py-0.5 rounded-md bg-orange-500/20 text-orange-300 border border-orange-500/40 text-[10px] font-extrabold">
                            {additionLabel}
                          </span>
                        )}
                      </div>

                      {hasBreakdown && breakdownParts.length > 0 ? (
                        <div className="bg-slate-950/60 border border-slate-700/70 rounded-xl p-2.5 space-y-1 text-xs">
                          {breakdownParts.map((part, pIdx) => {
                            const colonIdx = part.indexOf(':');
                            const hasColon = colonIdx > -1;
                            const label = hasColon ? part.slice(0, colonIdx).trim() : '';
                            const val = cleanKitchenOptionValue(
                              hasColon ? part.slice(colonIdx + 1) : part
                            );
                            return (
                              <div key={pIdx} className="flex items-start gap-1.5 text-slate-200">
                                <span className="text-amber-400 font-black">•</span>
                                <span>
                                  {label && (
                                    <strong className="text-slate-400 uppercase text-[11px] mr-1">
                                      {label}:
                                    </strong>
                                  )}
                                  <span>{val}</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        item.selectedOptions &&
                        item.selectedOptions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {item.selectedOptions.map((opt, oIdx) => (
                              <span
                                key={oIdx}
                                className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-slate-700 text-amber-200 border border-slate-600"
                              >
                                {cleanKitchenOptionValue(opt.optionName)}
                              </span>
                            ))}
                          </div>
                        )
                      )}

                      {!hasBreakdown && item.lineComment && (
                        <div className="px-2.5 py-1 rounded-lg bg-amber-950/80 border border-amber-400 text-amber-200 text-xs font-black inline-flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                          <span className="uppercase">{item.lineComment}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {detailBatch.generalNotes && (
                <div className="p-3 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-amber-200 text-xs">
                  <span className="font-black uppercase text-[10px] text-amber-400 block mb-0.5">
                    Nota general de comanda:
                  </span>
                  <p className="italic">{detailBatch.generalNotes}</p>
                </div>
              )}
            </div>

            {/* Footer Modal Detalle */}
            <div className="px-5 py-3.5 bg-slate-800 border-t border-slate-700 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDetailCardId(null)}
                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold text-xs cursor-pointer"
              >
                Cerrar
              </button>

              <div className="flex items-center gap-2">
                {(detailBatch.status === 'Pendiente' ||
                  detailBatch.items.some(
                    (it) => getEffectiveItemStatus(it, detailBatch.status) === 'Pendiente'
                  )) && (
                  <button
                    type="button"
                    disabled={isProcessingCardId === detailBatch.id}
                    onClick={() => handleStartCard(detailBatch)}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {detailBatch.status === 'En preparación'
                        ? 'Iniciar agregados'
                        : 'Iniciar Preparación'}
                    </span>
                  </button>
                )}

                {detailBatch.status === 'En preparación' && (
                  <button
                    type="button"
                    disabled={isProcessingCardId === detailBatch.id}
                    onClick={() => handleFinishCard(detailBatch)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Marcar como Lista 🔵</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL DE RESUMEN CONSOLIDADO DE PRODUCCIÓN (Impresión / Móvil / Inicio múltiple) */}
      {isConsolidatedModalOpen && (
        <ProductionConsolidatedModal
          items={consolidatedModalItems}
          selectedBatchCount={lastSelectedBatchCount}
          onClose={() => setIsConsolidatedModalOpen(false)}
        />
      )}
    </div>
  );
};
