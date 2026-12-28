import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Utensils,
  Plus,
  Minus,
  Sliders,
  Search,
  ShoppingBag,
  DollarSign,
  Eye,
  Edit,
  Trash2,
  Printer,
  ChevronLeft,
  ChevronRight,
  User,
  Truck,
  Check,
  MessageSquare,
  Save,
  Receipt,
  Pizza,
  Flame,
  X,
  ArrowLeft,
  Send,
  Lock,
  Ban,
} from 'lucide-react';
import { Button } from './ui/Button';
import { TextInput } from './ui/Form';
import { ConfirmModal } from './ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useCenters } from '../context/CenterContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { centerCarouselItem } from '../lib/carouselScroll';
import { centerPricingService } from '../services/centerPricingService';
import { kitchenService, isManufacturingProduct } from '../services/kitchenService';
import {
  SaleOrder,
  SaleOrderItem,
  OrderStatus,
  Combo,
  RestaurantTableConfig,
  CenterProductOverride,
} from '../types';
import { SALE_PRODUCT_CATALOG, SaleProductCatalogItem } from '../data/ordersData';
import { ComandasConfigModal } from './salesConfig/ComandasConfigModal';
import { ProductConfiguratorModal } from './orders/ProductConfiguratorModal';
import { SplitBillingModal } from './orders/SplitBillingModal';
import { ComandaModal } from './orders/ComandaModal';
import { NewComandaModal } from './orders/NewComandaModal';
import { OrderItemCommentModal } from './orders/OrderItemCommentModal';
import { ComboComandaModal, DEMO_COMBO_MERIENDA_CLASICO } from './orders/ComboComandaModal';
import { SaleTicketModal } from './orders/SaleTicketModal';
import { PizzaSplitModal } from './orders/PizzaSplitModal';

const isOrderClosed = (order: SaleOrder): boolean => {
  const st = String(order?.status || '').trim().toLowerCase();
  if (st === 'facturado' || st === 'cancelado' || st === 'cerrado' || st === 'anulado') {
    return true;
  }
  if (order?.billingDetails && (order.billingDetails.billedAt || order.billingDetails.ticketNumber)) {
    return true;
  }
  return false;
};

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
  }).format(n);

// Helper to calculate elapsed time in minutes from T1
const getElapsedMinutes = (createdAt: string): number => {
  const createdDate = new Date(createdAt.replace(' ', 'T')).getTime();
  if (isNaN(createdDate)) return 5;
  const now = new Date().getTime();
  return Math.max(0, Math.floor((now - createdDate) / 60000));
};

// Semáforo Badge Component (Estilo UI PLEGMA)
const SemaforoBadge: React.FC<{ elapsedMin: number; status: OrderStatus }> = ({
  elapsedMin,
  status,
}) => {
  if (status === 'Cerrado' || status === 'Facturado') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
        Cerrada
      </span>
    );
  }
  if (status === 'En preparación' || status === 'En Cocina') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-600 text-white shadow-xs shrink-0 flex items-center gap-1">
        ⏱️ En Preparación
      </span>
    );
  }
  if (status === 'Listo') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-300 shrink-0">
        🔵 Lista
      </span>
    );
  }
  if (status === 'Entregado') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-orange-100 text-orange-800 border border-orange-300 shrink-0">
        🟠 Entregada
      </span>
    );
  }
  const displayMin = elapsedMin > 999 ? `+999` : `${elapsedMin}`;
  if (elapsedMin <= 15) {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
        🟢 {displayMin} min
      </span>
    );
  }
  if (elapsedMin <= 20) {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
        🟡 {displayMin} min
      </span>
    );
  }
  return (
    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shadow-xs animate-pulse shrink-0">
      🔴 {displayMin} min
    </span>
  );
};

interface ComandasPosViewProps {
  onNavigateToKds?: () => void;
}

type BandejaFilterType = 'Todas' | 'Listas' | 'Salón' | 'Take Away' | 'Delivery' | 'Demoradas';

export function ComandasPosView({ onNavigateToKds }: ComandasPosViewProps = {}) {
  const {
    saleOrders,
    refreshSaleOrders,
    saleTypeConfigs,
    tableConfigs,
    restaurantTables,
    clients,
    cashShifts,
    operativeCashBoxes,
    combos,
    saleProducts,
    currentUser,
    createSaleOrder,
    updateSaleOrder,
    updateSaleOrderStatus,
    generateComandaPDF,
    processOrderBilling,
    showToast,
  } = useApp();

  const isMobile = useIsMobile(768);
  const { activeCenterId } = useCenters();
  const [centerOverrides, setCenterOverrides] = useState<CenterProductOverride[]>([]);
  const [pendingKitchenOrderIds, setPendingKitchenOrderIds] = useState<Set<string>>(new Set());

  // Mantener sincronizados los lotes activos de cocina (KDS) y las comandas en tiempo real
  useEffect(() => {
    let mounted = true;

    const loadKitchenAndOrders = async (alsoRefreshOrders = false) => {
      try {
        const activeBatches = await kitchenService.getBatches({ activeOnly: true });
        if (mounted) {
          setPendingKitchenOrderIds(new Set(activeBatches.map((b) => b.orderId).filter(Boolean)));
        }
        if (alsoRefreshOrders && mounted) {
          await refreshSaleOrders();
        }
      } catch (err) {
        console.warn('No se pudo sincronizar estado KDS en Comandas:', err);
      }
    };

    loadKitchenAndOrders(true);
    const unsubscribe = kitchenService.subscribeToChanges(() => {
      loadKitchenAndOrders(true);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [activeCenterId]);

  useEffect(() => {
    let mounted = true;
    if (!activeCenterId || activeCenterId === 'ALL') {
      setCenterOverrides([]);
      return;
    }
    centerPricingService.getOverridesForCenter(activeCenterId).then((rows) => {
      if (mounted) setCenterOverrides(rows);
    });
    return () => {
      mounted = false;
    };
  }, [activeCenterId]);

  // Active View Mode: 'bandeja' or 'edicion'
  const [viewMode, setViewMode] = useState<'bandeja' | 'edicion'>('bandeja');

  // Active editing order
  const [activeOrder, setActiveOrder] = useState<SaleOrder | null>(null);

  // Modals state
  const [isNewComandaModalOpen, setIsNewComandaModalOpen] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<SaleProductCatalogItem | null>(
    null
  );
  const [selectedComboForComanda, setSelectedComboForComanda] = useState<Combo | null>(null);
  const [isPizzaSplitModalOpen, setIsPizzaSplitModalOpen] = useState(false);
  const [billingOrder, setBillingOrder] = useState<SaleOrder | null>(null);
  const [comandaOrderPreview, setComandaOrderPreview] = useState<SaleOrder | null>(null);
  const [ticketOrderPreview, setTicketOrderPreview] = useState<SaleOrder | null>(null);
  const [editingCommentItem, setEditingCommentItem] = useState<SaleOrderItem | null>(null);
  const [voidingItem, setVoidingItem] = useState<SaleOrderItem | null>(null);
  const [voidReasonInput, setVoidReasonInput] = useState<string>('');
  const [isOrderSaved, setIsOrderSaved] = useState<boolean>(true);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState<boolean>(false);
  const [lastHighlightedItemId, setLastHighlightedItemId] = useState<string | null>(null);

  // Paginación en Carta / Combos (solo PC; en móvil usamos scroll continuo)
  const [catalogPage, setCatalogPage] = useState<number>(1);
  const CATALOG_PAGE_SIZE = 12;

  // Referencias para scroll de categorías e ítems
  const categoriesContainerRef = useRef<HTMLDivElement>(null);
  const itemsListEndRef = useRef<HTMLDivElement>(null);

  const scrollCategories = (direction: 'left' | 'right') => {
    if (categoriesContainerRef.current) {
      const scrollAmount = direction === 'left' ? -220 : 220;
      categoriesContainerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Filtros separados para Bandeja y Carta (evita contaminación cruzada al volver)
  const [bandejaFilter, setBandejaFilter] = useState<BandejaFilterType>('Todas');
  const [bandejaSearchQuery, setBandejaSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todos');
  const [catalogSearchQuery, setCatalogSearchQuery] = useState('');
  const [mobileEditPane, setMobileEditPane] = useState<'comanda' | 'carta'>('carta');

  const flashAddedItem = (itemId: string, scrollIntoView = false) => {
    setLastHighlightedItemId(itemId);
    if (scrollIntoView) {
      setTimeout(() => {
        itemsListEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 40);
    }
    setTimeout(() => {
      setLastHighlightedItemId((current) => (current === itemId ? null : current));
    }, 900);
  };

  // Abrir una comanda existente en modo edición (resetea filtros de carta y estado guardado)
  const openOrderForEdit = (order: SaleOrder, initialPane: 'carta' | 'comanda' = 'carta') => {
    setActiveOrder(order);
    setIsOrderSaved(true);
    setCatalogSearchQuery('');
    setCategoryFilter('Todos');
    setCatalogPage(1);
    setMobileEditPane(initialPane);
    setViewMode('edicion');
  };

  // Volver a Bandeja con protección ante cambios sin guardar
  const handleRequestBackToBandeja = () => {
    if (!isOrderSaved && activeOrder) {
      setShowUnsavedConfirm(true);
      return;
    }
    setViewMode('bandeja');
    setActiveOrder(null);
    setCatalogSearchQuery('');
  };

  const handleConfirmDiscardAndExit = () => {
    setShowUnsavedConfirm(false);
    setIsOrderSaved(true);
    setViewMode('bandeja');
    setActiveOrder(null);
    setCatalogSearchQuery('');
  };

  // Agregar Pizza Combinada (Mitad y Mitad) a la comanda activa
  const handleConfirmPizzaSplit = (item: SaleOrderItem) => {
    if (!activeOrder) return;
    const updatedItems = [...activeOrder.items, item];
    const updatedTotal = updatedItems.reduce((acc, i) => acc + (i.isVoided ? 0 : i.subtotal), 0);
    const updatedOrder: SaleOrder = {
      ...activeOrder,
      items: updatedItems,
      totalAmount: updatedTotal,
    };
    setActiveOrder(updatedOrder);
    setIsOrderSaved(false);
    flashAddedItem(item.id, true);
    showToast(`Se agregó ${item.productName}. Presione "Guardar" para confirmar.`, 'success');
  };

  // Save comment on specific line item
  const handleSaveItemComment = (itemId: string, comment?: string) => {
    if (!activeOrder) return;
    const updatedItems = activeOrder.items.map((i) =>
      i.id === itemId ? { ...i, lineComment: comment } : i
    );
    const updatedOrder = { ...activeOrder, items: updatedItems };
    setActiveOrder(updatedOrder);
    setIsOrderSaved(false);
    setEditingCommentItem(null);
    showToast('Comentario de ítem actualizado. Presione "Guardar" para confirmar.', 'info');
  };

  // Combined catalog items (Maestro de Productos de Venta + Combos) aplicando disponibilidad y precio diferencial por concesión
  const combinedCatalog = useMemo(() => {
    const overrideMap = new Map<string, CenterProductOverride>();
    centerOverrides.forEach((ov) => {
      overrideMap.set(`${ov.itemType}::${ov.productId}`, ov);
    });

    const activeCombosAsCatalog: SaleProductCatalogItem[] = (combos || [])
      .filter((c) => {
        if (c.active === false) return false;
        const ov = overrideMap.get(`combo::${c.id}`);
        return ov ? ov.isAvailable : true;
      })
      .map((c) => {
        const ov = overrideMap.get(`combo::${c.id}`);
        const effectivePrice =
          ov && ov.priceOverride !== null ? ov.priceOverride : Number(c.sellingPrice) || 0;
        return {
          id: c.id,
          code: c.code || 'CMB',
          name: c.name,
          category: 'Combos',
          unitPrice: effectivePrice,
          costPrice: Number(c.costPrice) || 0,
          requiresSideOption: false,
          isConfigurable: true,
          imageUrl: c.imageUrl,
        };
      });

    const activeSaleProductsAsCatalog: SaleProductCatalogItem[] = (saleProducts || [])
      .filter((p) => {
        if (p.active === false) return false;
        const ov = overrideMap.get(`sale_product::${p.id}`);
        return ov ? ov.isAvailable : true;
      })
      .map((p) => {
        const ov = overrideMap.get(`sale_product::${p.id}`);
        const effectivePrice =
          ov && ov.priceOverride !== null ? ov.priceOverride : Number(p.sellingPrice) || 0;
        const activeExtraGroups = (p.extraGroups || []).filter(
          (g) => g.active !== false && (g.options || []).length > 0
        );
        return {
          id: p.id,
          code: p.code || 'PRD',
          name: p.name,
          category: p.category || 'General',
          unitPrice: effectivePrice,
          costPrice: Number(p.costPrice) || 0,
          requiresSideOption: false,
          isConfigurable: activeExtraGroups.length > 0,
          extraGroups: activeExtraGroups.length > 0 ? activeExtraGroups : undefined,
          imageUrl: p.imageUrl,
        };
      });

    const baseCatalog =
      activeSaleProductsAsCatalog.length > 0
        ? activeSaleProductsAsCatalog
        : SALE_PRODUCT_CATALOG.filter((item) => item.category !== 'Combos');

    return [...activeCombosAsCatalog, ...baseCatalog];
  }, [combos, saleProducts, centerOverrides]);

  // Unificación de mesas: combina las mesas del maestro de salón / reservas con las mesas operativas
  const availableTables = useMemo<RestaurantTableConfig[]>(() => {
    const fromReservations: RestaurantTableConfig[] = (restaurantTables || []).map((t) => ({
      id: t.id,
      number: t.code || t.name.replace(/[^0-9]/g, '') || t.name,
      name: t.name,
      capacity: t.capacity,
      siteId: t.sector,
      siteName: t.sector,
      isFree: true,
      active: t.active,
    }));

    const result = [...(tableConfigs || [])];
    fromReservations.forEach((rt) => {
      const exists = result.some(
        (e) =>
          e.id === rt.id ||
          (e.number &&
            rt.number &&
            e.number.toLowerCase().trim() === rt.number.toLowerCase().trim()) ||
          (e.name && rt.name && e.name.toLowerCase().trim() === rt.name.toLowerCase().trim())
      );
      if (!exists) {
        result.push(rt);
      }
    });

    return result;
  }, [tableConfigs, restaurantTables]);

  // Categories dinámicas para Columna Central basadas en el catálogo real
  const categories = useMemo(() => {
    const cats = new Set<string>();
    combinedCatalog.forEach((item) => {
      if (item.category && item.category !== 'Combos') {
        cats.add(item.category);
      }
    });
    const sortedCats = Array.from(cats).sort((a, b) => a.localeCompare(b));
    const hasCombos = combinedCatalog.some((item) => item.category === 'Combos');
    return ['Todos', ...(hasCombos ? ['Combos'] : []), ...sortedCats];
  }, [combinedCatalog]);

  // Active Cash Shift
  const activeShift = useMemo(
    () => cashShifts.find((s) => s.status === 'Abierta'),
    [cashShifts]
  );

  // Todas las comandas activas (excluye facturadas, canceladas, cerradas o ya con datos de cobro)
  const activeBandejaOrders = useMemo(
    () => saleOrders.filter((o) => !isOrderClosed(o)),
    [saleOrders]
  );

  // Sincronizar estado/kitchenStatus de activeOrder si KDS la actualizó en vivo
  useEffect(() => {
    if (!activeOrder) return;
    const latest = saleOrders.find((o) => o.id === activeOrder.id);
    if (!latest) return;
    if (latest.status !== activeOrder.status || latest.kitchenStatus !== activeOrder.kitchenStatus) {
      setActiveOrder((prev) =>
        prev && prev.id === latest.id
          ? { ...prev, status: latest.status, kitchenStatus: latest.kitchenStatus }
          : prev
      );
    }
  }, [saleOrders, activeOrder?.id]);

  // Verifica si la comanda está bloqueada para cobro por tener ítems sin preparar en Monitor de Cocina (KDS)
  const isOrderBlockedByKitchen = (order: SaleOrder): boolean => {
    const activeItems = (order?.items || []).filter((i) => !i.isVoided);
    if (!order || activeItems.length === 0) return false;
    if (pendingKitchenOrderIds.has(order.id)) return true;
    const hasManufacturingItems = activeItems.some((item) =>
      isManufacturingProduct(item.productId, item.productName, item.category, saleProducts)
    );
    if (!hasManufacturingItems) return false;
    const isPrepared =
      order.kitchenStatus === 'Listo' ||
      order.status === 'Listo' ||
      order.status === 'Entregado';
    return !isPrepared;
  };

  // Validar contra Monitor de Cocina (KDS) antes de abrir el modal de Cobro
  const handleRequestBilling = async (order: SaleOrder) => {
    const activeItems = (order?.items || []).filter((i) => !i.isVoided);
    if (!order || activeItems.length === 0) {
      showToast('No se puede cobrar una comanda sin artículos activos cargados.', 'danger');
      return;
    }
    if (activeOrder?.id === order.id && !isOrderSaved) {
      showToast('Guardá los cambios de la comanda antes de cobrar.', 'warning');
      return;
    }

    const check = await kitchenService.canOrderBeBilled(order, saleProducts);
    if (!check.allowed) {
      showToast(
        check.reason ||
          'No se puede cobrar: esta comanda aún no fue marcada como preparada en el Monitor de Cocina (KDS).',
        'danger'
      );
      return;
    }

    setBillingOrder(order);
  };

  // Contadores rápidos para badges de Bandeja (muy útiles para el mozo)
  const readyOrdersCount = useMemo(
    () => activeBandejaOrders.filter((o) => o.status === 'Listo').length,
    [activeBandejaOrders]
  );

  const delayedOrdersCount = useMemo(
    () =>
      activeBandejaOrders.filter(
        (o) =>
          o.status !== 'Listo' &&
          o.status !== 'Entregado' &&
          getElapsedMinutes(o.createdAt) > 20
      ).length,
    [activeBandejaOrders]
  );

  // Filtered Orders for Bandeja
  const filteredBandejaOrders = useMemo(() => {
    return activeBandejaOrders.filter((o) => {
      if (bandejaFilter === 'Listas' && o.status !== 'Listo') return false;
      if (
        bandejaFilter === 'Salón' &&
        !o.saleTypeName.toLowerCase().includes('salón') &&
        !o.saleTypeName.toLowerCase().includes('salon')
      ) {
        return false;
      }
      if (
        bandejaFilter === 'Take Away' &&
        !o.saleTypeName.toLowerCase().includes('take') &&
        !o.saleTypeName.toLowerCase().includes('retiro')
      ) {
        return false;
      }
      if (bandejaFilter === 'Delivery' && !o.saleTypeName.toLowerCase().includes('delivery')) {
        return false;
      }
      if (
        bandejaFilter === 'Demoradas' &&
        (o.status === 'Listo' || o.status === 'Entregado' || getElapsedMinutes(o.createdAt) <= 20)
      ) {
        return false;
      }
      if (bandejaSearchQuery.trim()) {
        const q = bandejaSearchQuery.toLowerCase();
        const matchesNum = String(o.orderNumber).includes(q);
        const matchesClient = o.clientName.toLowerCase().includes(q);
        const matchesTable = (o.tableName || '').toLowerCase().includes(q);
        const matchesAddress = (o.deliveryAddress || '').toLowerCase().includes(q);
        if (!matchesNum && !matchesClient && !matchesTable && !matchesAddress) return false;
      }
      return true;
    });
  }, [activeBandejaOrders, bandejaFilter, bandejaSearchQuery]);

  // Filtered catalog items for Columna Central
  const filteredCatalog = useMemo(() => {
    return combinedCatalog.filter((item) => {
      if (categoryFilter !== 'Todos' && item.category !== categoryFilter) return false;
      if (catalogSearchQuery.trim()) {
        const q = catalogSearchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.code.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [combinedCatalog, categoryFilter, catalogSearchQuery]);

  // Mapa de cantidades activas cargadas en la comanda por productId (excluye anulados)
  const productQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!activeOrder) return map;
    activeOrder.items.forEach((item) => {
      if (!item.productId || item.isVoided) return;
      map.set(item.productId, (map.get(item.productId) || 0) + item.quantity);
    });
    return map;
  }, [activeOrder]);

  // Total de unidades activas en la comanda (excluye artículos anulados)
  const totalActiveUnits = useMemo(() => {
    if (!activeOrder) return 0;
    return activeOrder.items.reduce((acc, item) => acc + (item.isVoided ? 0 : item.quantity), 0);
  }, [activeOrder]);

  const hasActiveItemsInOrder = totalActiveUnits > 0;

  // Reseteo automático de página al cambiar filtro de categoría o búsqueda
  useEffect(() => {
    setCatalogPage(1);
  }, [categoryFilter, catalogSearchQuery]);

  const totalCatalogPages = Math.ceil(filteredCatalog.length / CATALOG_PAGE_SIZE) || 1;
  const displayedCatalog = useMemo(() => {
    if (isMobile) return filteredCatalog;
    const start = (catalogPage - 1) * CATALOG_PAGE_SIZE;
    return filteredCatalog.slice(start, start + CATALOG_PAGE_SIZE);
  }, [filteredCatalog, catalogPage, isMobile]);

  // Handle Card Click: en móvil entra directo a editar; en PC abre vista previa (que ahora tiene botón Editar)
  const handleOrderCardClick = (order: SaleOrder) => {
    if (isMobile) {
      openOrderForEdit(order, 'comanda');
    } else {
      setComandaOrderPreview(order);
    }
  };

  // Guardar comanda activa explícitamente y sincronizar con KDS
  const handleSaveActiveOrder = async () => {
    if (!activeOrder) return;
    const res = await updateSaleOrder(activeOrder);
    if (res.success) {
      setIsOrderSaved(true);
      const isLocal = res.message.toLowerCase().includes('memoria local');
      showToast(
        isLocal
          ? res.message
          : `Comanda #${String(activeOrder.orderNumber).padStart(4, '0')} guardada y sincronizada con cocina.`,
        isLocal ? 'info' : 'success'
      );
    } else {
      showToast(res.message, 'danger');
    }
  };

  // Start New Comanda
  const handleConfirmNewComanda = async (payload: {
    saleTypeId: string;
    saleTypeName: string;
    clientId: string;
    clientName: string;
    tableId?: string;
    tableName?: string;
    deliveryAddress?: string;
  }) => {
    const newOrderPayload: Partial<SaleOrder> = {
      saleTypeId: payload.saleTypeId,
      saleTypeName: payload.saleTypeName,
      clientId: payload.clientId,
      clientName: payload.clientName,
      tableId: payload.tableId,
      tableName: payload.tableName,
      deliveryAddress: payload.deliveryAddress,
      generalNotes: payload.deliveryAddress ? `Entrega en: ${payload.deliveryAddress}` : undefined,
      totalAmount: 0,
      items: [],
    };

    const res = await createSaleOrder(newOrderPayload as any);
    if (res.success && res.order) {
      setIsNewComandaModalOpen(false);
      setActiveOrder(res.order);
      setIsOrderSaved(false);
      setCatalogSearchQuery('');
      setCategoryFilter('Todos');
      setCatalogPage(1);
      setMobileEditPane('carta');
      setViewMode('edicion');
      showToast(res.message, 'success');
    } else {
      showToast(res.message, 'danger');
    }
  };

  // Add Item to Active Order (agrupa productos simples idénticos sin comentarios)
  const handleSelectProductFromCatalog = async (prod: SaleProductCatalogItem) => {
    if (!activeOrder) return;

    if (
      prod.category === 'Combos' ||
      prod.id === 'prod-combo-01' ||
      (combos || []).some((c) => c.id === prod.id)
    ) {
      const existingCombo = (combos || []).find((c) => c.id === prod.id);
      if (existingCombo) {
        setSelectedComboForComanda({
          ...existingCombo,
          sellingPrice: prod.unitPrice,
        });
      } else {
        setSelectedComboForComanda({
          ...DEMO_COMBO_MERIENDA_CLASICO,
          id: prod.id,
          name: prod.name,
          sellingPrice: prod.unitPrice,
          imageUrl: prod.imageUrl || DEMO_COMBO_MERIENDA_CLASICO.imageUrl,
        });
      }
      return;
    }

    if (prod.isConfigurable || prod.requiresSideOption) {
      setSelectedCatalogItem(prod);
      return;
    }

    // Buscar si ya existe el mismo producto simple ACTIVO sin comentarios ni opciones para agrupar cantidad
    const existingSimpleIdx = activeOrder.items.findIndex(
      (i) =>
        !i.isVoided &&
        i.productId === prod.id &&
        !i.lineComment &&
        !i.sideOption &&
        (!i.selectedOptions || i.selectedOptions.length === 0)
    );

    let updatedItems: SaleOrderItem[];
    let targetItemId: string;
    let shouldScroll = false;

    if (existingSimpleIdx >= 0) {
      updatedItems = activeOrder.items.map((item, idx) => {
        if (idx !== existingSimpleIdx) return item;
        const newQty = item.quantity + 1;
        return {
          ...item,
          quantity: newQty,
          subtotal: item.unitPrice * newQty,
        };
      });
      targetItemId = activeOrder.items[existingSimpleIdx].id;
    } else {
      const newItem: SaleOrderItem = {
        id: 'item-' + Date.now() + Math.random(),
        productId: prod.id,
        productName: prod.name,
        category: prod.category,
        unitPrice: prod.unitPrice,
        costPrice: prod.costPrice,
        quantity: 1,
        subtotal: prod.unitPrice,
      };
      updatedItems = [...activeOrder.items, newItem];
      targetItemId = newItem.id;
      shouldScroll = true;
    }

    const updatedTotal = updatedItems.reduce((acc, i) => acc + (i.isVoided ? 0 : i.subtotal), 0);
    setActiveOrder({
      ...activeOrder,
      items: updatedItems,
      totalAmount: updatedTotal,
    });
    setIsOrderSaved(false);
    flashAddedItem(targetItemId, shouldScroll);
  };

  // Restar 1 unidad de un producto activo directamente desde la tarjeta de la carta
  const handleDecrementProductFromCatalog = (prodId: string) => {
    if (!activeOrder) return;

    // Priorizar el último ítem simple activo sin comentarios, o el último activo que coincida con productId
    let targetIdx = -1;
    for (let i = activeOrder.items.length - 1; i >= 0; i--) {
      const it = activeOrder.items[i];
      if (!it.isVoided && it.productId === prodId && !it.lineComment && !it.sideOption) {
        targetIdx = i;
        break;
      }
    }
    if (targetIdx < 0) {
      for (let i = activeOrder.items.length - 1; i >= 0; i--) {
        if (!activeOrder.items[i].isVoided && activeOrder.items[i].productId === prodId) {
          targetIdx = i;
          break;
        }
      }
    }
    if (targetIdx < 0) return;

    const targetItem = activeOrder.items[targetIdx];
    handleUpdateItemQuantity(targetItem.id, -1);
  };

  // Confirm item from ProductConfiguratorModal
  const handleConfirmConfiguredItem = async (newItem: SaleOrderItem) => {
    if (!activeOrder) return;
    const updatedItems = [...activeOrder.items, newItem];
    const updatedTotal = updatedItems.reduce((acc, i) => acc + (i.isVoided ? 0 : i.subtotal), 0);

    setActiveOrder({
      ...activeOrder,
      items: updatedItems,
      totalAmount: updatedTotal,
    });
    setIsOrderSaved(false);
    setSelectedCatalogItem(null);
    flashAddedItem(newItem.id, true);
    showToast(`Ítem "${newItem.productName}" agregado a la comanda`, 'info');
  };

  // Confirm item from ComboComandaModal
  const handleConfirmComboItem = async (newItem: SaleOrderItem) => {
    if (!activeOrder) return;
    const updatedItems = [...activeOrder.items, newItem];
    const updatedTotal = updatedItems.reduce((acc, i) => acc + (i.isVoided ? 0 : i.subtotal), 0);

    setActiveOrder({
      ...activeOrder,
      items: updatedItems,
      totalAmount: updatedTotal,
    });
    setIsOrderSaved(false);
    setSelectedComboForComanda(null);
    flashAddedItem(newItem.id, true);
    showToast(`Combo "${newItem.productName}" agregado a la comanda`, 'info');
  };

  // Solicitar anulación de un artículo (no se elimina para mantener el control y auditoría)
  const handleRequestVoidItem = (item: SaleOrderItem) => {
    if (item.isVoided) return;
    setVoidingItem(item);
    setVoidReasonInput('');
  };

  // Confirmar anulación de un artículo
  const handleConfirmVoidItem = () => {
    if (!activeOrder || !voidingItem) return;
    const nowTime = new Date().toLocaleTimeString('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const reason = voidReasonInput.trim() || 'Anulado desde Comandas';
    const operatorName = currentUser?.name || 'Operador';

    const updatedItems = activeOrder.items.map((it) => {
      if (it.id !== voidingItem.id) return it;
      return {
        ...it,
        isVoided: true,
        subtotal: 0,
        voidReason: reason,
        voidedAt: nowTime,
        voidedBy: operatorName,
      };
    });

    const updatedTotal = updatedItems.reduce((acc, i) => acc + (i.isVoided ? 0 : i.subtotal), 0);
    setActiveOrder({
      ...activeOrder,
      items: updatedItems,
      totalAmount: updatedTotal,
    });
    setIsOrderSaved(false);
    showToast(
      `Artículo "${voidingItem.productName}" anulado (registrado para control). Presione "Guardar" para confirmar.`,
      'warning'
    );
    setVoidingItem(null);
    setVoidReasonInput('');
  };

  // Update item quantity in active order (si llega a 0, solicita anulación en lugar de eliminar)
  const handleUpdateItemQuantity = async (itemId: string, delta: number) => {
    if (!activeOrder) return;
    const targetItem = activeOrder.items.find((i) => i.id === itemId);
    if (!targetItem || targetItem.isVoided) return;

    const newQty = targetItem.quantity + delta;
    if (newQty <= 0) {
      handleRequestVoidItem(targetItem);
      return;
    }

    const updatedItems = activeOrder.items.map((item) => {
      if (item.id === itemId) {
        return { ...item, quantity: newQty, subtotal: item.unitPrice * newQty };
      }
      return item;
    });

    const updatedTotal = updatedItems.reduce((acc, i) => acc + (i.isVoided ? 0 : i.subtotal), 0);
    setActiveOrder({ ...activeOrder, items: updatedItems, totalAmount: updatedTotal });
    setIsOrderSaved(false);
  };

  // Print / Send Comanda to Kitchen
  const handlePrintComanda = async (order: SaleOrder) => {
    const res = await generateComandaPDF(order.id);
    if (res.success) {
      setComandaOrderPreview(order);
      showToast(res.message, 'success');
    } else {
      showToast(res.message, 'danger');
    }
  };

  // Confirm billing
  const handleConfirmBilling = async (billingData: any) => {
    if (!billingOrder) return;
    const res = await processOrderBilling(billingOrder.id, {
      clientId: billingOrder.clientId,
      clientName: billingOrder.clientName,
      paymentCondition: billingData.paymentCondition,
      paymentMethod: billingData.paymentMethod,
      splitPayments: billingData.splitPayments,
      discountPercentage: 0,
      subtotalAmount: billingOrder.totalAmount,
      finalTotal: billingData.billedAmount,
      notes: billingData.notes,
      requester: billingData.requester,
      pickedUpBy: billingData.pickedUpBy,
      destination: billingData.destination,
    });

    if (res.success) {
      showToast('Comanda cobrada y cerrada exitosamente', 'success');
      setBillingOrder(null);
      if (activeOrder?.id === billingOrder.id) {
        setViewMode('bandeja');
        setActiveOrder(null);
        setIsOrderSaved(true);
      }
    } else {
      showToast(res.message, 'danger');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans antialiased text-slate-800 rounded-2xl overflow-hidden">
      {/* Top Header Banner: completo en PC; minimalista en móvil (sin Caja, Monitor ni Configuración) y oculto al editar en móvil para ganar pantalla */}
      <header
        className={`${
          viewMode === 'edicion' ? 'hidden md:flex' : 'flex'
        } bg-slate-900 text-white px-3.5 sm:px-6 py-3 md:py-4 flex-row lg:items-center justify-between gap-3 shadow-lg border-b border-slate-800`}
      >
        <div className="flex items-center justify-between gap-2.5 min-w-0 flex-1 md:flex-initial">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-md font-black shrink-0">
              <Utensils className="w-4 h-4 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="hidden md:flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                  Módulo Ventas
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">
                  v2.0 Bistrosoft
                </span>
              </div>
              <h1 className="text-base sm:text-xl font-black tracking-tight text-white truncate">
                {isMobile ? 'Comandas' : 'Función Comandas POS'}
              </h1>
            </div>
          </div>

          {/* Badges compactos en móvil: activas + listas para retirar */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            {readyOrdersCount > 0 && (
              <button
                type="button"
                onClick={() => setBandejaFilter('Listas')}
                className="px-2.5 py-1 rounded-full text-[11px] font-black bg-blue-500 text-white shadow-xs animate-pulse cursor-pointer"
              >
                🔵 {readyOrdersCount} {readyOrdersCount === 1 ? 'lista' : 'listas'}
              </button>
            )}
            <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-800 text-amber-300 border border-slate-700">
              {activeBandejaOrders.length} activas
            </span>
          </div>
        </div>

        {/* Action Controls Header (Solo PC / Tablet >= md: Caja, Monitor KDS, Configuración y Nueva Comanda) */}
        <div className="hidden md:flex items-center gap-2 min-w-0">
          {activeShift && (
            <div className="flex items-center gap-1.5 bg-slate-800/90 px-3 py-1.5 rounded-xl border border-slate-700 text-xs whitespace-nowrap shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
              <span className="font-bold text-slate-300">Caja: {activeShift.shiftNumber}</span>
            </div>
          )}

          {onNavigateToKds && (
            <Button
              variant="outline"
              size="sm"
              onClick={onNavigateToKds}
              leftIcon={<Flame className="w-4 h-4 text-amber-500 shrink-0" />}
              className="border-slate-700 bg-slate-800/80 text-amber-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Monitor Cocina KDS
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsConfigOpen(true)}
            leftIcon={<Sliders className="w-4 h-4 text-amber-400 shrink-0" />}
            className="whitespace-nowrap shrink-0"
          >
            Configuración
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsNewComandaModalOpen(true)}
            leftIcon={<Plus className="w-4 h-4" />}
            className="whitespace-nowrap shrink-0"
          >
            Nueva Comanda
          </Button>
        </div>
      </header>

      {/* Main View Switcher */}
      {viewMode === 'bandeja' ? (
        <div className="flex-1 p-3 sm:p-6 max-w-[1600px] mx-auto w-full space-y-4 sm:space-y-5 pb-28 md:pb-6">
          {/* Bandeja Controls & Header */}
          <div className="flex flex-col gap-3 bg-white p-3.5 sm:p-4 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="hidden md:flex items-center gap-2.5 min-w-0">
                <h2 className="text-sm sm:text-base font-black text-slate-900 truncate">
                  Bandeja de Comandas Activas
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap shrink-0">
                  {filteredBandejaOrders.length} Comandas
                </span>
              </div>

              {/* Buscador rápido de mesas / clientes / número */}
              <div className="relative flex-1 lg:max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={bandejaSearchQuery}
                  onChange={(e) => setBandejaSearchQuery(e.target.value)}
                  placeholder="Buscar mesa, cliente o # comanda..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-amber-400/40 focus:border-amber-400"
                />
                {bandejaSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setBandejaSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Instruction legend desktop */}
              <div className="hidden xl:flex items-center space-x-2 text-xs font-bold text-slate-500 bg-slate-50 px-3.5 py-1.5 rounded-xl border border-slate-200 shrink-0">
                <Eye className="w-3.5 h-3.5 text-slate-700" />
                <span>Clic en tarjeta: Vista previa · Botón Editar: Agregar productos</span>
              </div>
            </div>

            {/* Channel & Status Filters */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth w-full pb-0.5">
              {(
                ['Todas', 'Listas', 'Salón', 'Take Away', 'Delivery', 'Demoradas'] as BandejaFilterType[]
              ).map((filter) => {
                const active = bandejaFilter === filter;
                const badgeCount =
                  filter === 'Listas'
                    ? readyOrdersCount
                    : filter === 'Demoradas'
                    ? delayedOrdersCount
                    : 0;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={(e) => {
                      setBandejaFilter(filter);
                      centerCarouselItem(e.currentTarget);
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-slate-900 text-white shadow-xs'
                        : filter === 'Listas' && readyOrdersCount > 0
                        ? 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100'
                        : filter === 'Demoradas' && delayedOrdersCount > 0
                        ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>{filter}</span>
                    {badgeCount > 0 && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                          active
                            ? 'bg-amber-400 text-slate-950'
                            : filter === 'Listas'
                            ? 'bg-blue-600 text-white'
                            : 'bg-rose-500 text-white'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Empty state */}
          {filteredBandejaOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Utensils className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-black text-slate-800">
                  No hay comandas para mostrar
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {bandejaSearchQuery || bandejaFilter !== 'Todas'
                    ? 'Probá limpiar el buscador o cambiar el filtro activo.'
                    : 'Tocá "Nueva Comanda" para abrir una mesa o pedido.'}
                </p>
              </div>
              {(bandejaSearchQuery || bandejaFilter !== 'Todas') && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setBandejaSearchQuery('');
                    setBandejaFilter('Todas');
                  }}
                >
                  Ver todas las comandas
                </Button>
              )}
            </div>
          ) : (
            /* Cards Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
              {filteredBandejaOrders.map((order) => {
                const elapsed = getElapsedMinutes(order.createdAt);
                const isReady = order.status === 'Listo';
                const activeOrderItems = (order.items || []).filter((i) => !i.isVoided);
                const voidedItemsCount = (order.items || []).filter((i) => i.isVoided).length;
                const totalUnits = activeOrderItems.reduce((acc, i) => acc + i.quantity, 0);
                const previewItems = activeOrderItems.slice(0, 3);
                const remainingCount = Math.max(0, activeOrderItems.length - previewItems.length);

                return (
                  <div
                    key={order.id}
                    onClick={() => handleOrderCardClick(order)}
                    className={`bg-white rounded-2xl p-4 sm:p-5 border shadow-xs hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between space-y-3.5 relative overflow-hidden ${
                      isReady
                        ? 'border-blue-400 ring-2 ring-blue-100'
                        : 'border-slate-200 hover:border-amber-400'
                    }`}
                  >
                    {/* Card Header: Mesa/Cliente en primer plano + Semáforo */}
                    <div className="flex items-start justify-between border-b border-slate-100 pb-2.5 gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-black text-base sm:text-lg text-slate-900 truncate">
                            {order.tableName || order.clientName}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-black text-xs text-slate-500 font-mono">
                            #{String(order.orderNumber).padStart(4, '0')}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200 truncate">
                            {order.saleTypeName}
                          </span>
                          {order.id.startsWith('offline-') && (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                              Local · Pendiente
                            </span>
                          )}
                          {order.tableName &&
                            order.clientName &&
                            order.clientName !== 'Consumidor Final' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 truncate">
                                <User className="w-3 h-3 shrink-0" />
                                {order.clientName}
                              </span>
                            )}
                        </div>
                      </div>

                      <SemaforoBadge elapsedMin={elapsed} status={order.status} />
                    </div>

                    {/* Body Info + Vista previa de ítems */}
                    <div className="space-y-2">
                      {order.deliveryAddress && (
                        <div className="flex items-center space-x-1.5 text-xs text-indigo-700 font-bold bg-indigo-50 px-2.5 py-1 rounded-xl border border-indigo-100">
                          <Truck className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                          <span className="truncate" title={order.deliveryAddress}>
                            {order.deliveryAddress}
                          </span>
                        </div>
                      )}

                      {previewItems.length > 0 || voidedItemsCount > 0 ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap gap-1">
                            {previewItems.map((it) => (
                              <span
                                key={it.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] font-bold text-slate-700 max-w-full"
                              >
                                <span className="font-black text-amber-700">{it.quantity}x</span>
                                <span className="truncate max-w-[160px]">{it.productName}</span>
                              </span>
                            ))}
                            {remainingCount > 0 && (
                              <span className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-black text-amber-800">
                                +{remainingCount} más
                              </span>
                            )}
                            {voidedItemsCount > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-[10px] font-black text-rose-700">
                                <Ban className="w-3 h-3" />
                                {voidedItemsCount} {voidedItemsCount === 1 ? 'anulado' : 'anulados'}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 font-bold italic">
                          Sin productos cargados — tocá para agregar
                        </p>
                      )}
                    </div>

                    {/* Botón Entregar (solo cuando Monitor de Cocina ya la marcó como Lista) */}
                    {isReady && (
                      <div onClick={(e) => e.stopPropagation()} className="pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            updateSaleOrderStatus(order.id, 'Entregado');
                            showToast(
                              `Comanda #${order.orderNumber} entregada al cliente 🟠`,
                              'success'
                            );
                          }}
                          className="w-full py-2 px-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                          title="Marcar como entregada al comensal"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Entregar al cliente</span>
                        </button>
                      </div>
                    )}

                    {/* Botones de Acción (Editar, Cocina, Ticket, Cobrar — sin permitir cambiar a Lista desde aquí) */}
                    {(() => {
                      const blockedByKitchen = isOrderBlockedByKitchen(order);
                      return (
                        <div
                          className={`grid grid-cols-2 sm:grid-cols-4 gap-1.5 ${isReady ? 'pt-1.5' : 'pt-2.5 border-t border-slate-100'}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openOrderForEdit(order, 'carta')}
                            className="py-2.5 sm:py-2 px-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center space-x-1 shadow-2xs transition-all cursor-pointer"
                            title="Editar comanda y agregar productos"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>{isMobile ? 'Agregar' : 'Editar'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePrintComanda(order)}
                            className="py-2.5 sm:py-2 px-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-extrabold flex items-center justify-center space-x-1 transition-all cursor-pointer"
                            title="Enviar / Imprimir comanda de cocina"
                          >
                            <Printer className="w-3.5 h-3.5 text-slate-600" />
                            <span>Cocina</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setTicketOrderPreview(order)}
                            disabled={activeOrderItems.length === 0}
                            className="py-2.5 sm:py-2 px-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200/70 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl text-xs font-extrabold flex items-center justify-center space-x-1 transition-all cursor-pointer"
                            title="Imprimir ticket para el cliente"
                          >
                            <Receipt className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Ticket</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRequestBilling(order)}
                            className={`py-2.5 sm:py-2 px-1.5 rounded-xl text-xs font-black flex items-center justify-center space-x-1 transition-all cursor-pointer ${
                              blockedByKitchen
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-500 border border-slate-200'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/70'
                            }`}
                            title={
                              blockedByKitchen
                                ? 'Esperando que cocina marque la comanda como preparada en el Monitor KDS'
                                : 'Cobrar comanda'
                            }
                          >
                            {blockedByKitchen ? (
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                            ) : (
                              <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                            <span>Cobrar</span>
                          </button>
                        </div>
                      );
                    })()}

                    {/* Card Footer Price */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100/70">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Total ({totalUnits} {totalUnits === 1 ? 'unid.' : 'unid.'})
                      </span>
                      <span className="text-base sm:text-lg font-black text-slate-900">
                        {fmt(order.totalAmount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Botón Flotante (FAB) Nueva Comanda para Móvil (al alcance del pulgar) */}
          <button
            type="button"
            onClick={() => setIsNewComandaModalOpen(true)}
            className="md:hidden fixed bottom-[72px] right-4 z-30 inline-flex items-center gap-2 px-4 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-black text-sm shadow-2xl ring-2 ring-amber-300/60 transition cursor-pointer"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
            <span>Nueva Comanda</span>
          </button>
        </div>
      ) : (
        /* Modo Edición: Experiencia táctil rápida en móvil + 2 columnas claras en PC */
        <div className="flex-1 flex flex-col md:flex-row md:overflow-hidden md:h-[calc(100vh-120px)] md:min-h-[540px]">
          {/* Mobile Sticky Top Header + Pane Switcher (Compacto para mozo) */}
          <div className="md:hidden bg-slate-900 text-white sticky top-0 z-20 shadow-md">
            <div className="px-3 py-2.5 flex items-center justify-between gap-2 border-b border-slate-800">
              <button
                type="button"
                onClick={handleRequestBackToBandeja}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 text-amber-400 text-xs font-black active:scale-95 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Bandeja</span>
              </button>

              <div className="min-w-0 text-center flex-1">
                <p className="text-xs font-black text-white truncate">
                  {activeOrder?.tableName || activeOrder?.clientName}
                </p>
                <p className="text-[10px] font-bold text-slate-400 truncate">
                  #{activeOrder ? String(activeOrder.orderNumber).padStart(4, '0') : ''} ·{' '}
                  {activeOrder?.saleTypeName}
                </p>
              </div>

              <button
                type="button"
                onClick={() => activeOrder && handleRequestBilling(activeOrder)}
                disabled={!activeOrder || !hasActiveItemsInOrder}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border disabled:opacity-40 text-xs font-black cursor-pointer shrink-0 ${
                  activeOrder && isOrderBlockedByKitchen(activeOrder)
                    ? 'bg-slate-800 border-slate-700 text-slate-400'
                    : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                }`}
              >
                {activeOrder && isOrderBlockedByKitchen(activeOrder) ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <DollarSign className="w-3.5 h-3.5" />
                )}
                <span>Cobrar</span>
              </button>
            </div>

            <div className="p-2 bg-white border-b border-slate-200 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileEditPane('carta')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-black transition cursor-pointer ${
                  mobileEditPane === 'carta'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                + Carta de Productos
              </button>
              <button
                type="button"
                onClick={() => setMobileEditPane('comanda')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  mobileEditPane === 'comanda'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <span>Comanda ({totalActiveUnits})</span>
                {!isOrderSaved && (
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                )}
              </button>
            </div>
          </div>

          {/* COLUMNA 1 (Izquierda): COMANDA ACTUAL */}
          <div
            className={`${
              mobileEditPane === 'comanda' ? 'flex' : 'hidden md:flex'
            } w-full md:w-96 bg-white border-r border-slate-200 flex-col md:h-full shadow-md z-10`}
          >
            {/* Header Columna 1 (Desktop) */}
            <div className="hidden md:flex p-4 border-b border-slate-200 bg-slate-50 items-center justify-between">
              <div className="min-w-0">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRequestBackToBandeja}
                  className="px-0 py-0 text-amber-600 hover:text-amber-700 font-extrabold mb-1"
                >
                  ← Volver a Bandeja
                </Button>
                <h3 className="font-black text-slate-900 text-sm flex items-center gap-1.5 flex-wrap">
                  <span>
                    Comanda #{activeOrder ? String(activeOrder.orderNumber).padStart(4, '0') : ''}
                  </span>
                  {activeOrder?.tableName && (
                    <span className="text-xs font-bold text-slate-600">
                      ({activeOrder.tableName})
                    </span>
                  )}
                </h3>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-amber-100 text-amber-900 border border-amber-200">
                  {activeOrder?.saleTypeName}
                </span>
                {activeOrder?.kitchenStatus === 'En preparación' && (
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-blue-100 text-blue-800 border border-blue-200">
                    ⏱️ En Preparación
                  </span>
                )}
              </div>
            </div>

            {/* Comentario General de Comanda */}
            <div className="p-3 bg-amber-50/70 border-b border-amber-200 space-y-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-amber-900 flex items-center justify-between">
                <span className="flex items-center">
                  <MessageSquare className="w-3.5 h-3.5 mr-1 text-amber-600" />
                  Comentario General de Comanda
                </span>
                <span className="text-[10px] font-medium text-amber-700">(Cocina / Mozo)</span>
              </label>
              <TextInput
                value={activeOrder?.generalNotes || ''}
                onChange={(e) => {
                  if (!activeOrder) return;
                  setActiveOrder({ ...activeOrder, generalNotes: e.target.value });
                  setIsOrderSaved(false);
                }}
                placeholder="Ej: Mesas pegadas, sin cubiertos, marchado urgente..."
                className="bg-white border-amber-200 text-xs text-slate-800 focus:ring-amber-500"
              />
            </div>

            {/* Line Items List */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-2.5">
              {activeOrder?.items.length === 0 ? (
                <div className="text-center py-10 text-slate-400 space-y-2">
                  <ShoppingBag className="w-10 h-10 mx-auto stroke-1 text-slate-300" />
                  <p className="text-xs font-bold text-slate-600">Comanda vacía</p>
                  <p className="text-[11px]">
                    {isMobile
                      ? 'Tocá "Carta de Productos" para cargar artículos.'
                      : 'Hacé clic en "+ Agregar" sobre los productos de la carta a la derecha.'}
                  </p>
                  {isMobile && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setMobileEditPane('carta')}
                      leftIcon={<Plus className="w-4 h-4" />}
                    >
                      Ir a la Carta
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  {activeOrder?.items.map((item) => {
                    const isHighlighted = lastHighlightedItemId === item.id;

                    if (item.isVoided) {
                      return (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl border border-rose-200 bg-rose-50/60 space-y-1.5 opacity-85"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                                  <Ban className="w-2.5 h-2.5" />
                                  Anulado
                                </span>
                                <p className="font-black text-xs text-rose-800 line-through truncate">
                                  {item.quantity}x {item.productName}
                                </p>
                              </div>
                              <p className="text-[10px] text-rose-700 font-semibold mt-1">
                                {item.voidReason || 'Anulado'}
                                {item.voidedBy ? ` · ${item.voidedBy}` : ''}
                                {item.voidedAt ? ` · ${item.voidedAt}` : ''}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="block text-[10px] text-rose-400 line-through font-bold">
                                {fmt(item.unitPrice * item.quantity)}
                              </span>
                              <span className="block text-xs font-black text-rose-700">$0</span>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={item.id}
                        className={`p-3 rounded-xl border space-y-2 shadow-2xs transition-all cursor-pointer group ${
                          isHighlighted
                            ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-200'
                            : 'border-slate-200 bg-slate-50/70 hover:border-amber-400'
                        }`}
                        onClick={() => setEditingCommentItem(item)}
                        title="Haz clic para agregar o modificar comentario en este artículo"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-1.5">
                              <p className="font-black text-xs text-slate-900 group-hover:text-amber-700 transition-colors">
                                {item.productName}
                              </p>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingCommentItem(item);
                                }}
                                className="p-0.5 text-slate-400 hover:text-amber-600 transition-colors cursor-pointer"
                                title="Editar comentario de ítem"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {item.selectedOptions && item.selectedOptions.length > 0 && (
                              <div className="text-[11px] text-slate-500 font-medium space-y-0.5 mt-0.5">
                                {item.selectedOptions.map((opt, idx) => (
                                  <p key={idx}>
                                    • {opt.groupName}:{' '}
                                    <span className="font-bold text-slate-700">
                                      {opt.optionName}
                                    </span>
                                  </p>
                                ))}
                              </div>
                            )}
                            {item.lineComment ? (
                              <p className="text-[11px] text-amber-800 font-extrabold italic mt-1 bg-amber-100/80 px-2 py-0.5 rounded-md inline-block border border-amber-200">
                                💬 "{item.lineComment}"
                              </p>
                            ) : (
                              <p className="text-[10px] text-slate-400 font-medium mt-1 italic group-hover:text-amber-600">
                                + Tocá para agregar nota de cocina...
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRequestVoidItem(item);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 transition-colors ml-1 cursor-pointer shrink-0"
                            title="Anular artículo (queda registrado para control, no se elimina)"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Anular</span>
                          </button>
                        </div>

                        <div
                          className="flex items-center justify-between pt-1.5 border-t border-slate-200/60"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center space-x-2 bg-white rounded-xl border border-slate-200 p-0.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateItemQuantity(item.id, -1)}
                              className="w-7 h-7 sm:w-6 sm:h-6 flex items-center justify-center font-black text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                              title={item.quantity === 1 ? 'Anular artículo' : 'Restar 1 unidad'}
                            >
                              -
                            </button>
                            <span className="w-6 text-center text-xs font-black">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateItemQuantity(item.id, 1)}
                              className="w-7 h-7 sm:w-6 sm:h-6 flex items-center justify-center font-black text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                          <span className="font-black text-xs text-slate-900">
                            {fmt(item.subtotal)}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {/* Botón rápido para volver a agregar más productos en móvil */}
                  <button
                    type="button"
                    onClick={() => setMobileEditPane('carta')}
                    className="md:hidden w-full py-2.5 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/60 text-amber-900 font-black text-xs flex items-center justify-center gap-1.5 active:scale-[0.99] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Seguir agregando productos</span>
                  </button>

                  <div ref={itemsListEndRef} />
                </>
              )}
            </div>

            {/* Total and Action Buttons Footer */}
            <div className="p-4 pb-20 md:pb-4 border-t border-slate-200 bg-slate-900 text-white space-y-3 shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase font-extrabold text-slate-400 block">
                    Total Comanda ({totalActiveUnits})
                  </span>
                  {!isOrderSaved ? (
                    <span className="text-[10px] text-amber-400 font-extrabold flex items-center gap-1 animate-pulse">
                      ● Cambios pendientes de guardar
                    </span>
                  ) : (
                    <span className="text-[10px] text-emerald-400 font-extrabold flex items-center gap-1">
                      ✓ Comanda confirmada y en cocina
                    </span>
                  )}
                </div>
                <span className="text-2xl font-black text-amber-400">
                  {fmt(activeOrder?.totalAmount || 0)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant={activeOrder && isOrderBlockedByKitchen(activeOrder) ? 'outline' : 'primary'}
                  size="sm"
                  onClick={() => activeOrder && handleRequestBilling(activeOrder)}
                  disabled={!activeOrder || !hasActiveItemsInOrder}
                  leftIcon={
                    activeOrder && isOrderBlockedByKitchen(activeOrder) ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <DollarSign className="w-4 h-4" />
                    )
                  }
                  className={
                    activeOrder && isOrderBlockedByKitchen(activeOrder)
                      ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      : undefined
                  }
                  title={
                    activeOrder && isOrderBlockedByKitchen(activeOrder)
                      ? 'Esperando preparación en Monitor de Cocina (KDS)'
                      : 'Cobrar comanda'
                  }
                >
                  Cobrar
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSaveActiveOrder}
                  disabled={!activeOrder}
                  leftIcon={!isOrderSaved ? <Send className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  className={`${
                    !isOrderSaved
                      ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-black shadow-md ring-2 ring-amber-400 animate-pulse'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white font-bold'
                  }`}
                >
                  {!isOrderSaved ? (isMobile ? 'Guardar y Enviar' : 'Guardar') : 'Guardado ✓'}
                </Button>
              </div>

              {/* Imprimir Comanda e Imprimir Ticket (siempre visibles en PC y móvil) */}
              {activeOrder && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handlePrintComanda(activeOrder)}
                    disabled={!hasActiveItemsInOrder}
                    leftIcon={<Printer className="w-3.5 h-3.5" />}
                    className="text-xs bg-amber-500 hover:bg-amber-600 text-slate-950 font-black py-2 transition-all shadow-md flex items-center justify-center"
                    title="Imprimir comanda para cocina/barra"
                  >
                    Imprimir Comanda
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTicketOrderPreview(activeOrder)}
                    disabled={!hasActiveItemsInOrder}
                    leftIcon={<Receipt className="w-3.5 h-3.5" />}
                    className="text-xs text-slate-100 hover:text-white border-slate-600 bg-slate-800 hover:bg-slate-700 py-2 flex items-center justify-center font-bold"
                    title="Imprimir ticket de venta para el cliente"
                  >
                    Imprimir Ticket
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* COLUMNA 2 (Derecha/Centro): CARTA VISUAL POR CATEGORÍAS */}
          <div
            className={`${
              mobileEditPane === 'carta' ? 'flex' : 'hidden md:flex'
            } flex-1 bg-slate-100 flex-col md:h-full md:overflow-hidden min-w-0`}
          >
            {/* Filter Pills & Search Header */}
            <div className="p-3 sm:p-4 bg-white border-b border-slate-200 space-y-2.5 sm:space-y-3">
              {/* Ayuda contextual clara en PC */}
              <div className="hidden md:flex items-center justify-between text-xs">
                <span className="font-black text-slate-800 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-amber-600" />
                  Carta de Productos — hacé clic en cualquier producto para sumarlo a la comanda
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  {filteredCatalog.length} disponibles
                </span>
              </div>

              <div className="relative flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollCategories('left')}
                  className="hidden sm:inline-flex p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition shadow-xs shrink-0 cursor-pointer"
                  title="Categorías anteriores"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div
                  ref={categoriesContainerRef}
                  onWheel={(e) => {
                    if (categoriesContainerRef.current && e.deltaY !== 0) {
                      categoriesContainerRef.current.scrollLeft += e.deltaY;
                    }
                  }}
                  className="flex items-center space-x-1.5 sm:space-x-2 overflow-x-auto no-scrollbar pb-0.5 scroll-smooth flex-1"
                >
                  {categories.map((cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={(e) => {
                          setCategoryFilter(cat);
                          centerCarouselItem(e.currentTarget);
                        }}
                        className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-slate-950 shadow-sm'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => scrollCategories('right')}
                  className="hidden sm:inline-flex p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition shadow-xs shrink-0 cursor-pointer"
                  title="Más categorías"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Search Bar de Carta (independiente de Bandeja) */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={catalogSearchQuery}
                  onChange={(e) => setCatalogSearchQuery(e.target.value)}
                  placeholder="Buscar producto por nombre, código o categoría..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-amber-400/40 focus:border-amber-400"
                />
                {catalogSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setCatalogSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Limpiar búsqueda de carta"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Product Cards Grid: scroll continuo en móvil + paginado en PC */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 pb-36 md:pb-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3 content-start">
              {/* Tarjeta de Acceso Rápido a Pizza Combinada cuando se filtra por Pizzas */}
              {categoryFilter.toLowerCase().includes('pizza') &&
                (isMobile || catalogPage === 1) && (
                  <div
                    onClick={() => setIsPizzaSplitModalOpen(true)}
                    className="bg-gradient-to-br from-rose-50 to-orange-50 border-2 border-dashed border-rose-300 rounded-2xl p-3 sm:p-3.5 shadow-xs hover:shadow-md hover:border-rose-500 cursor-pointer transition-all flex flex-col justify-between space-y-2 group"
                  >
                    <div className="space-y-2">
                      <div className="w-full h-20 sm:h-24 rounded-xl overflow-hidden bg-rose-100/60 flex flex-col items-center justify-center text-rose-600 gap-1 border border-rose-200">
                        <Pizza className="w-7 h-7 sm:w-8 sm:h-8 group-hover:scale-110 transition duration-300" />
                        <span className="text-[10px] font-black uppercase tracking-wider text-rose-700">
                          Mitad y Mitad
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-black text-rose-600 uppercase tracking-wider">
                          Personalizada
                        </span>
                        <h4 className="font-extrabold text-xs text-slate-900 group-hover:text-rose-700 transition-colors leading-tight">
                          🍕 Pizza Combinada
                        </h4>
                        <p className="text-[11px] text-slate-500 line-clamp-2">
                          Elegí 2 mitades. Cada variedad se cobra al 50%.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-rose-200">
                      <span className="text-[11px] font-black text-rose-600">50% + 50%</span>
                      <span className="text-[10px] font-black bg-rose-600 text-white px-2.5 py-1 rounded-full shadow-2xs">
                        + Armar
                      </span>
                    </div>
                  </div>
                )}

              {displayedCatalog.length === 0 ? (
                <div className="col-span-full py-12 text-center text-slate-500 space-y-2">
                  <p className="text-sm font-black text-slate-700">
                    No se encontraron productos
                  </p>
                  <p className="text-xs">
                    Probá buscar con otro nombre o seleccionar la categoría "Todos".
                  </p>
                  {(catalogSearchQuery || categoryFilter !== 'Todos') && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCatalogSearchQuery('');
                        setCategoryFilter('Todos');
                      }}
                    >
                      Limpiar filtros
                    </Button>
                  )}
                </div>
              ) : (
                displayedCatalog.map((prod) => {
                  const qtyInOrder = productQtyMap.get(prod.id) || 0;
                  const isComboOrConfig =
                    prod.category === 'Combos' ||
                    prod.isConfigurable ||
                    prod.requiresSideOption;

                  return (
                    <div
                      key={prod.id}
                      onClick={() => handleSelectProductFromCatalog(prod)}
                      className={`relative bg-white rounded-2xl p-3 sm:p-3.5 border shadow-xs hover:shadow-md cursor-pointer active:scale-[0.98] transition-all flex flex-col justify-between space-y-2 group ${
                        qtyInOrder > 0
                          ? 'border-amber-400 ring-2 ring-amber-200/80 bg-amber-50/20'
                          : 'border-slate-200 hover:border-amber-400'
                      }`}
                    >
                      {/* Badge de cantidad actual en la comanda */}
                      {qtyInOrder > 0 && (
                        <span className="absolute -top-2 -right-2 z-10 min-w-6 h-6 px-1.5 rounded-full bg-amber-500 text-slate-950 font-black text-[11px] flex items-center justify-center shadow-md border-2 border-white">
                          {qtyInOrder}x
                        </span>
                      )}

                      <div className="space-y-1.5 sm:space-y-2">
                        {prod.imageUrl && (
                          <div className="w-full h-20 sm:h-24 rounded-xl overflow-hidden bg-slate-100 border border-slate-100 relative">
                            <img
                              src={prod.imageUrl}
                              alt={prod.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </div>
                        )}
                        <div className="space-y-0.5">
                          <span className="text-[10px] font-black text-amber-600 uppercase tracking-wider block truncate">
                            {prod.category}
                          </span>
                          <h4 className="font-extrabold text-xs text-slate-900 group-hover:text-amber-700 transition-colors leading-tight line-clamp-2">
                            {prod.name}
                          </h4>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                        <span className="font-black text-xs sm:text-sm text-slate-900">
                          {fmt(prod.unitPrice)}
                        </span>

                        {!isComboOrConfig && qtyInOrder > 0 ? (
                          <div
                            className="flex items-center gap-1 bg-slate-900 text-white rounded-xl p-0.5 shadow-2xs"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleDecrementProductFromCatalog(prod.id)}
                              className="w-6 h-6 rounded-lg hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                              title="Restar 1"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="min-w-4 text-center text-[11px] font-black text-amber-400">
                              {qtyInOrder}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSelectProductFromCatalog(prod)}
                              className="w-6 h-6 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 flex items-center justify-center cursor-pointer"
                              title="Sumar 1"
                            >
                              <Plus className="w-3 h-3 stroke-[2.5]" />
                            </button>
                          </div>
                        ) : prod.category === 'Combos' ? (
                          <span className="text-[10px] font-black bg-[#E91E63]/10 text-[#E91E63] px-2 py-0.5 rounded-full border border-[#E91E63]/20 whitespace-nowrap">
                            + Combo
                          </span>
                        ) : prod.isConfigurable ? (
                          <span className="text-[10px] font-black bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200 whitespace-nowrap">
                            + Elegir
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-black bg-amber-500 group-hover:bg-amber-600 text-slate-950 px-2 py-1 rounded-xl shadow-2xs whitespace-nowrap transition-colors">
                            <Plus className="w-3 h-3 stroke-[2.5]" />
                            <span>Agregar</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Paginación solo en PC (en móvil es scroll continuo) */}
            {!isMobile && totalCatalogPages > 1 && (
              <div className="p-3 bg-white border-t border-slate-200 flex items-center justify-between shrink-0 shadow-xs">
                <span className="text-xs font-bold text-slate-500">
                  Mostrando {(catalogPage - 1) * CATALOG_PAGE_SIZE + 1} -{' '}
                  {Math.min(catalogPage * CATALOG_PAGE_SIZE, filteredCatalog.length)} de{' '}
                  {filteredCatalog.length} artículos
                </span>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={catalogPage === 1}
                    onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                    leftIcon={<ChevronLeft className="w-4 h-4" />}
                  >
                    Anterior
                  </Button>
                  <span className="text-xs font-black px-2.5 py-1 bg-amber-50 rounded-xl text-amber-900 border border-amber-200">
                    Página {catalogPage} de {totalCatalogPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={catalogPage >= totalCatalogPages}
                    onClick={() => setCatalogPage((p) => Math.min(totalCatalogPages, p + 1))}
                  >
                    Siguiente →
                  </Button>
                </div>
              </div>
            )}

            {/* Barra Inferior Fija de Resumen y Guardado Rápido en Móvil (visible mientras el mozo toca productos en la Carta) */}
            {activeOrder && (
              <div className="md:hidden fixed bottom-[62px] left-2.5 right-2.5 z-30 bg-slate-900 text-white rounded-2xl p-2.5 shadow-2xl border border-slate-700/90 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileEditPane('comanda')}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer flex-1"
                >
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
                    {totalActiveUnits}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-black text-amber-400">
                        {fmt(activeOrder.totalAmount)}
                      </span>
                      {!isOrderSaved && (
                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                      )}
                    </div>
                    <span className="text-[10px] font-bold text-slate-300 block truncate">
                      {!isOrderSaved ? 'Cambios sin guardar · Ver detalle' : 'Ver detalle de comanda'}
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isOrderSaved && activeOrder.items.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSaveActiveOrder}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-black text-xs inline-flex items-center gap-1 shadow-md cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Guardar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMobileEditPane('comanda')}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-xs cursor-pointer border border-slate-700"
                  >
                    Ver
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODALS */}

      {/* Modal 1: Apertura Rápida con Grilla Visual de Mesas */}
      {isNewComandaModalOpen && (
        <NewComandaModal
          saleTypes={saleTypeConfigs}
          tables={availableTables}
          clients={clients}
          existingOrders={saleOrders}
          onClose={() => setIsNewComandaModalOpen(false)}
          onSelectExistingOrder={(order) => {
            setIsNewComandaModalOpen(false);
            openOrderForEdit(order, 'carta');
            showToast(
              `Editando Comanda #${String(order.orderNumber).padStart(4, '0')} (${order.tableName || order.clientName})`,
              'info'
            );
          }}
          onConfirmCreate={handleConfirmNewComanda}
        />
      )}

      {/* Modal 2: Configuración de Maestros (Drawer ⚙️) */}
      {isConfigOpen && <ComandasConfigModal onClose={() => setIsConfigOpen(false)} />}

      {/* Modal 3: Configurador de Producto Estándar / Extras & Acompañamientos */}
      {selectedCatalogItem && (
        <ProductConfiguratorModal
          product={selectedCatalogItem}
          optionGroups={selectedCatalogItem.extraGroups}
          onClose={() => setSelectedCatalogItem(null)}
          onConfirmItem={handleConfirmConfiguredItem}
        />
      )}

      {/* Modal 3.1: Visualización y Configuración de Combo en Comanda */}
      {selectedComboForComanda && (
        <ComboComandaModal
          combo={selectedComboForComanda}
          isOpen={!!selectedComboForComanda}
          onClose={() => setSelectedComboForComanda(null)}
          onConfirmCombo={handleConfirmComboItem}
        />
      )}

      {/* Modal 3.2: Pizza Combinada en Mitades (50% por variedad) */}
      {isPizzaSplitModalOpen && activeOrder && (
        <PizzaSplitModal
          isOpen={isPizzaSplitModalOpen}
          onClose={() => setIsPizzaSplitModalOpen(false)}
          onConfirm={handleConfirmPizzaSplit}
          saleProducts={saleProducts || []}
        />
      )}

      {/* Modal 4: Cobro Dividido */}
      {billingOrder && (
        <SplitBillingModal
          order={billingOrder}
          clients={clients}
          operativeCashBoxes={operativeCashBoxes}
          onClose={() => setBillingOrder(null)}
          onConfirmBilling={handleConfirmBilling}
        />
      )}

      {/* Modal 5: Visor de Comanda de Cocina / Impresión A4 (con acceso directo a Editar e Imprimir Ticket) */}
      {comandaOrderPreview && (
        <ComandaModal
          order={comandaOrderPreview}
          onClose={() => setComandaOrderPreview(null)}
          onConfirmSendComanda={() => handlePrintComanda(comandaOrderPreview)}
          onEditOrder={(order) => openOrderForEdit(order, 'carta')}
          onPrintTicket={(order) => {
            setComandaOrderPreview(null);
            setTicketOrderPreview(order);
          }}
        />
      )}

      {/* Modal 6: Edición de Comentario por Ítem Cargado */}
      {editingCommentItem && (
        <OrderItemCommentModal
          item={editingCommentItem}
          onClose={() => setEditingCommentItem(null)}
          onSaveComment={handleSaveItemComment}
        />
      )}

      {/* Modal 7: Ticket de Venta / Pre-cuenta para Cliente */}
      {ticketOrderPreview && (
        <SaleTicketModal
          order={ticketOrderPreview}
          onClose={() => setTicketOrderPreview(null)}
        />
      )}

      {/* Modal 8: Anular Artículo (no elimina para mantener el control) */}
      {voidingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
          onClick={() => {
            setVoidingItem(null);
            setVoidReasonInput('');
          }}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center shrink-0">
                  <Ban className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-400 block">
                    Control de Comandas
                  </span>
                  <h3 className="text-base font-black tracking-tight truncate">Anular Artículo</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVoidingItem(null);
                  setVoidReasonInput('');
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs">
                <p className="font-black text-rose-900">
                  {voidingItem.quantity}x {voidingItem.productName} — {fmt(voidingItem.subtotal)}
                </p>
                <p className="text-[11px] text-rose-700 mt-1">
                  El artículo quedará marcado como <strong>ANULADO ($0)</strong> en la comanda para no perder el control (no se elimina del historial).
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-extrabold text-slate-700 block">
                  Motivo de anulación (opcional):
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {['Error de carga', 'Cliente cambió de opinión', 'Sin stock', 'Demora'].map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setVoidReasonInput(preset)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                          voidReasonInput === preset
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-rose-50 hover:text-rose-800'
                        }`}
                      >
                        {preset}
                      </button>
                    )
                  )}
                </div>
                <TextInput
                  value={voidReasonInput}
                  onChange={(e) => setVoidReasonInput(e.target.value)}
                  placeholder="Escribí el motivo de anulación..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setVoidingItem(null);
                    setVoidReasonInput('');
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  leftIcon={<Ban className="w-4 h-4" />}
                  onClick={handleConfirmVoidItem}
                >
                  Confirmar Anulación
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 9: Confirmación al salir con cambios sin guardar */}
      <ConfirmModal
        isOpen={showUnsavedConfirm}
        type="warning"
        title="Cambios sin guardar"
        message="Agregaste o modificaste ítems en esta comanda sin guardar. Si volvés a la bandeja ahora, esos cambios se perderán."
        confirmText="Salir sin guardar"
        cancelText="Seguir editando"
        onConfirm={handleConfirmDiscardAndExit}
        onCancel={() => setShowUnsavedConfirm(false)}
      />
    </div>
  );
}
