import React, { useState, useMemo, useRef } from 'react';
import {
  Utensils,
  Plus,
  Sliders,
  Clock,
  Search,
  Coffee,
  ShoppingBag,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  Eye,
  Edit,
  Trash2,
  Printer,
  ChevronLeft,
  ChevronRight,
  Filter,
  User,
  Tag,
  Truck,
  Check,
  MessageSquare,
  Save,
  Receipt,
  MapPin,
  Pizza,
  Flame,
} from 'lucide-react';
import { Button } from './ui/Button';
import { TextInput } from './ui/Form';
import { useApp } from '../context/AppContext';
import { centerCarouselItem } from '../lib/carouselScroll';
import { SaleOrder, SaleOrderItem, OrderStatus, Combo, RestaurantTableConfig } from '../types';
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

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 }).format(n);

// Helper to calculate elapsed time in minutes from T1
const getElapsedMinutes = (createdAt: string): number => {
  const createdDate = new Date(createdAt.replace(' ', 'T')).getTime();
  if (isNaN(createdDate)) return 5;
  const now = new Date().getTime();
  return Math.max(0, Math.floor((now - createdDate) / 60000));
};

// Semáforo Badge Component (Estilo UI PLEGMA)
const SemaforoBadge: React.FC<{ elapsedMin: number; status: OrderStatus }> = ({ elapsedMin, status }) => {
  if (status === 'Cerrado' || status === 'Facturado') {
    return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">Cerrada</span>;
  }
  if (status === 'En preparación' || status === 'En Cocina') {
    return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-600 text-white shadow-xs shrink-0 flex items-center gap-1">⏱️ En Preparación</span>;
  }
  if (status === 'Listo') {
    return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-300 shrink-0">🔵 Lista</span>;
  }
  if (status === 'Entregado') {
    return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-orange-100 text-orange-800 border border-orange-300 shrink-0">🟠 Entregada</span>;
  }
  const displayMin = elapsedMin > 999 ? `+999` : `${elapsedMin}`;
  if (elapsedMin <= 15) {
    return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">🟢 {displayMin} min</span>;
  }
  if (elapsedMin <= 20) {
    return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 font-bold shrink-0">🟡 {displayMin} min</span>;
  }
  return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shadow-xs animate-pulse shrink-0">🔴 {displayMin} min</span>;
};

interface ComandasPosViewProps {
  onNavigateToKds?: () => void;
}

export function ComandasPosView({ onNavigateToKds }: ComandasPosViewProps = {}) {
  const {
    saleOrders,
    saleTypeConfigs,
    tableConfigs,
    restaurantTables,
    clients,
    cashShifts,
    operativeCashBoxes,
    combos,
    saleProducts,
    createSaleOrder,
    updateSaleOrder,
    updateSaleOrderStatus,
    generateComandaPDF,
    processOrderBilling,
    showToast,
  } = useApp();

  // Active View Mode: 'bandeja' (Pantalla 1) or 'edicion' (Pantalla 3 Columnas)
  const [viewMode, setViewMode] = useState<'bandeja' | 'edicion'>('bandeja');

  // Active editing order
  const [activeOrder, setActiveOrder] = useState<SaleOrder | null>(null);

  // Modals state
  const [isNewComandaModalOpen, setIsNewComandaModalOpen] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<SaleProductCatalogItem | null>(null);
  const [selectedComboForComanda, setSelectedComboForComanda] = useState<Combo | null>(null);
  const [isPizzaSplitModalOpen, setIsPizzaSplitModalOpen] = useState(false);
  const [billingOrder, setBillingOrder] = useState<SaleOrder | null>(null);
  const [comandaOrderPreview, setComandaOrderPreview] = useState<SaleOrder | null>(null);
  const [ticketOrderPreview, setTicketOrderPreview] = useState<SaleOrder | null>(null);
  const [editingCommentItem, setEditingCommentItem] = useState<SaleOrderItem | null>(null);
  const [isOrderSaved, setIsOrderSaved] = useState<boolean>(true);

  // Agregar Pizza Combinada (Mitad y Mitad) a la comanda activa
  const handleConfirmPizzaSplit = (item: SaleOrderItem) => {
    if (!activeOrder) return;
    const updatedItems = [...activeOrder.items, item];
    const updatedTotal = updatedItems.reduce((acc, i) => acc + i.subtotal, 0);
    const updatedOrder: SaleOrder = {
      ...activeOrder,
      items: updatedItems,
      totalAmount: updatedTotal,
    };
    setActiveOrder(updatedOrder);
    setIsOrderSaved(false);
    showToast(`Se agregó ${item.productName} a la comanda. Presione "Guardar" para confirmar.`, 'success');
  };

  // Paginación en Carta / Combos
  const [catalogPage, setCatalogPage] = useState<number>(1);
  const CATALOG_PAGE_SIZE = 12;

  // Referencia y scroll para botones de categorías
  const categoriesContainerRef = useRef<HTMLDivElement>(null);
  const scrollCategories = (direction: 'left' | 'right') => {
    if (categoriesContainerRef.current) {
      const scrollAmount = direction === 'left' ? -220 : 220;
      categoriesContainerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Save comment on specific line item
  const handleSaveItemComment = (itemId: string, comment?: string) => {
    if (!activeOrder) return;
    const updatedItems = activeOrder.items.map((i) => (i.id === itemId ? { ...i, lineComment: comment } : i));
    const updatedOrder = { ...activeOrder, items: updatedItems };
    setActiveOrder(updatedOrder);
    setIsOrderSaved(false);
    setEditingCommentItem(null);
    showToast('Comentario de ítem modificado. Presione "Guardar" para confirmar.', 'info');
  };

  // Filters for Bandeja
  const [bandejaFilter, setBandejaFilter] = useState<'Todas' | 'Salón' | 'Take Away' | 'Delivery' | 'Demoradas'>('Todas');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileEditPane, setMobileEditPane] = useState<'comanda' | 'carta'>('carta');

  // 1-Click vs 2-Click state tracking
  const [clickTimer, setClickTimer] = useState<NodeJS.Timeout | null>(null);

  // Combined catalog items (Maestro de Productos de Venta + Combos)
  const combinedCatalog = useMemo(() => {
    // 1. Mapear Combos activos desde Ventas > Combos
    const activeCombosAsCatalog: SaleProductCatalogItem[] = (combos || [])
      .filter((c) => c.active !== false)
      .map((c) => ({
        id: c.id,
        code: c.code || 'CMB',
        name: c.name,
        category: 'Combos',
        unitPrice: Number(c.sellingPrice) || 0,
        costPrice: Number(c.costPrice) || 0,
        requiresSideOption: false,
        isConfigurable: true,
        imageUrl: c.imageUrl,
      }));

    // 2. Mapear Productos de Venta activos desde Ventas > Productos de Venta / Carta
    const activeSaleProductsAsCatalog: SaleProductCatalogItem[] = (saleProducts || [])
      .filter((p) => p.active !== false)
      .map((p) => ({
        id: p.id,
        code: p.code || 'PRD',
        name: p.name,
        category: p.category || 'General',
        unitPrice: Number(p.sellingPrice) || 0,
        costPrice: Number(p.costPrice) || 0,
        requiresSideOption: false,
        isConfigurable: false,
        imageUrl: p.imageUrl,
      }));

    // Fallback si la base de datos no tuviera productos de venta cargados aún
    const baseCatalog =
      activeSaleProductsAsCatalog.length > 0
        ? activeSaleProductsAsCatalog
        : SALE_PRODUCT_CATALOG.filter((item) => item.category !== 'Combos');

    return [...activeCombosAsCatalog, ...baseCatalog];
  }, [combos, saleProducts]);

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
          (e.number && rt.number && e.number.toLowerCase().trim() === rt.number.toLowerCase().trim()) ||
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
  const activeShift = useMemo(() => cashShifts.find((s) => s.status === 'Abierta'), [cashShifts]);

  // Filtered Orders for Bandeja
  const filteredBandejaOrders = useMemo(() => {
    return saleOrders.filter((o) => {
      if (o.status === 'Facturado' || o.status === 'Cancelado') return false;
      if (bandejaFilter === 'Salón' && !o.saleTypeName.toLowerCase().includes('salón') && !o.saleTypeName.toLowerCase().includes('salon')) return false;
      if (bandejaFilter === 'Take Away' && !o.saleTypeName.toLowerCase().includes('take') && !o.saleTypeName.toLowerCase().includes('retiro')) return false;
      if (bandejaFilter === 'Delivery' && !o.saleTypeName.toLowerCase().includes('delivery')) return false;
      if (bandejaFilter === 'Demoradas' && getElapsedMinutes(o.createdAt) <= 20) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesNum = String(o.orderNumber).includes(q);
        const matchesClient = o.clientName.toLowerCase().includes(q);
        const matchesTable = (o.tableName || '').toLowerCase().includes(q);
        const matchesAddress = (o.deliveryAddress || '').toLowerCase().includes(q);
        if (!matchesNum && !matchesClient && !matchesTable && !matchesAddress) return false;
      }
      return true;
    });
  }, [saleOrders, bandejaFilter, searchQuery]);

  // Filtered catalog items for Columna Central
  const filteredCatalog = useMemo(() => {
    return combinedCatalog.filter((item) => {
      if (categoryFilter !== 'Todos' && item.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return item.name.toLowerCase().includes(q) || item.code.toLowerCase().includes(q);
      }
      return true;
    });
  }, [combinedCatalog, categoryFilter, searchQuery]);

  // Reseteo automático de página al cambiar filtro de categoría o búsqueda
  React.useEffect(() => {
    setCatalogPage(1);
  }, [categoryFilter, searchQuery]);

  const totalCatalogPages = Math.ceil(filteredCatalog.length / CATALOG_PAGE_SIZE) || 1;
  const paginatedCatalog = useMemo(() => {
    const start = (catalogPage - 1) * CATALOG_PAGE_SIZE;
    return filteredCatalog.slice(start, start + CATALOG_PAGE_SIZE);
  }, [filteredCatalog, catalogPage]);

  // Handle Card Click (Click en tarjeta = Consulta preview)
  const handleOrderCardClick = (order: SaleOrder) => {
    setComandaOrderPreview(order);
  };

  // Guardar comanda activa explícitamente (Requerimiento 2)
  const handleSaveActiveOrder = async () => {
    if (!activeOrder) return;
    const res = await updateSaleOrder(activeOrder);
    if (res.success) {
      setIsOrderSaved(true);
      showToast(`Comanda #${String(activeOrder.orderNumber).padStart(4, '0')} guardada correctamente.`, 'success');
    } else {
      showToast(res.message, 'danger');
    }
  };

  // Start New Comanda (Guided 2-step modal trigger)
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
      setIsOrderSaved(false); // Requiere agregar items y presionar Guardar para habilitar Imprimir
      setViewMode('edicion');
      showToast(res.message, 'success');
    } else {
      showToast(res.message, 'danger');
    }
  };

  // Add Item to Active Order
  const handleSelectProductFromCatalog = async (prod: SaleProductCatalogItem) => {
    if (!activeOrder) return;

    // Check if item is a Combo (Category 'Combos', or matching id in combos, or prod-combo-01)
    if (prod.category === 'Combos' || prod.id === 'prod-combo-01' || (combos || []).some((c) => c.id === prod.id)) {
      const existingCombo = (combos || []).find((c) => c.id === prod.id);
      if (existingCombo) {
        setSelectedComboForComanda(existingCombo);
      } else {
        // Fallback al combo modelo idéntico al requerimiento de la imagen 8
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
    } else {
      // Add simple item directly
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

      const updatedItems = [...activeOrder.items, newItem];
      const updatedTotal = updatedItems.reduce((acc, i) => acc + i.subtotal, 0);

      const updatedOrder: SaleOrder = {
        ...activeOrder,
        items: updatedItems,
        totalAmount: updatedTotal,
      };

      setActiveOrder(updatedOrder);
      setIsOrderSaved(false);
    }
  };

  // Confirm item from ProductConfiguratorModal
  const handleConfirmConfiguredItem = async (newItem: SaleOrderItem) => {
    if (!activeOrder) return;
    const updatedItems = [...activeOrder.items, newItem];
    const updatedTotal = updatedItems.reduce((acc, i) => acc + i.subtotal, 0);

    const updatedOrder: SaleOrder = {
      ...activeOrder,
      items: updatedItems,
      totalAmount: updatedTotal,
    };

    setActiveOrder(updatedOrder);
    setIsOrderSaved(false);
    setSelectedCatalogItem(null);
    showToast(`Ítem "${newItem.productName}" agregado a la comanda`, 'info');
  };

  // Confirm item from ComboComandaModal (Imagen 8)
  const handleConfirmComboItem = async (newItem: SaleOrderItem) => {
    if (!activeOrder) return;
    const updatedItems = [...activeOrder.items, newItem];
    const updatedTotal = updatedItems.reduce((acc, i) => acc + i.subtotal, 0);

    const updatedOrder: SaleOrder = {
      ...activeOrder,
      items: updatedItems,
      totalAmount: updatedTotal,
    };

    setActiveOrder(updatedOrder);
    setIsOrderSaved(false);
    setSelectedComboForComanda(null);
    showToast(`Combo "${newItem.productName}" agregado a la comanda`, 'info');
  };

  // Update item quantity in active order
  const handleUpdateItemQuantity = async (itemId: string, delta: number) => {
    if (!activeOrder) return;
    const updatedItems = activeOrder.items
      .map((item) => {
        if (item.id === itemId) {
          const newQty = item.quantity + delta;
          if (newQty <= 0) return null;
          const unitP = item.unitPrice;
          return { ...item, quantity: newQty, subtotal: unitP * newQty };
        }
        return item;
      })
      .filter(Boolean) as SaleOrderItem[];

    const updatedTotal = updatedItems.reduce((acc, i) => acc + i.subtotal, 0);
    const updatedOrder = { ...activeOrder, items: updatedItems, totalAmount: updatedTotal };

    setActiveOrder(updatedOrder);
    setIsOrderSaved(false);
  };

  // Remove line item
  const handleRemoveItem = async (itemId: string) => {
    if (!activeOrder) return;
    const updatedItems = activeOrder.items.filter((i) => i.id !== itemId);
    const updatedTotal = updatedItems.reduce((acc, i) => acc + i.subtotal, 0);
    const updatedOrder = { ...activeOrder, items: updatedItems, totalAmount: updatedTotal };

    setActiveOrder(updatedOrder);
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
      }
    } else {
      showToast(res.message, 'danger');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans antialiased text-slate-800 rounded-2xl overflow-hidden">
      {/* Top Header Banner estilo PLEGMA (100% responsive sin desbordes) */}
      <header className="bg-slate-900 text-white px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 shadow-lg border-b border-slate-800">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-md font-black shrink-0">
              <Utensils className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">Módulo Ventas</span>
                <span className="text-slate-600">•</span>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">v2.0 Bistrosoft</span>
              </div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-white truncate">
                Función Comandas POS
              </h1>
            </div>
          </div>
        </div>

        {/* Action Controls Header: Botón Nueva Comanda destacado + carrusel ordenado de opciones */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto min-w-0">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsNewComandaModalOpen(true)}
            leftIcon={<Plus className="w-4 h-4" />}
            className="w-full sm:w-auto justify-center whitespace-nowrap shrink-0 sm:order-last"
          >
            Nueva Comanda
          </Button>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full sm:w-auto pb-0.5 sm:pb-0">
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
          </div>
        </div>
      </header>

      {/* Main View Switcher */}
      {viewMode === 'bandeja' ? (
        <div className="flex-1 p-3 sm:p-6 max-w-[1600px] mx-auto w-full space-y-5">
          {/* Bandeja Controls & Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex items-center justify-between sm:justify-start gap-2.5 min-w-0">
              <h2 className="text-sm sm:text-base font-black text-slate-900 truncate">
                Bandeja de Comandas Activas
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap shrink-0">
                {filteredBandejaOrders.length} Comandas
              </span>
            </div>

            {/* Channel Filters — Carrusel limpio con centrado automático */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth w-full md:w-auto pb-0.5">
              {(['Todas', 'Salón', 'Take Away', 'Delivery', 'Demoradas'] as const).map((filter) => {
                const active = bandejaFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={(e) => {
                      setBandejaFilter(filter);
                      centerCarouselItem(e.currentTarget);
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {filter}
                  </button>
                );
              })}
            </div>

            {/* Instruction legend */}
            <div className="hidden lg:flex items-center space-x-4 text-xs font-bold text-slate-500 bg-slate-50 px-3.5 py-1.5 rounded-xl border border-slate-200">
              <span className="flex items-center"><Eye className="w-3.5 h-3.5 mr-1 text-slate-700" /> Clic en tarjeta: Consulta vista previa</span>
            </div>
          </div>

          {/* Cards Grid con distribución amplia */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-5">
            {filteredBandejaOrders.map((order) => {
              const elapsed = getElapsedMinutes(order.createdAt);
              return (
                <div
                  key={order.id}
                  onClick={() => handleOrderCardClick(order)}
                  className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between space-y-4 hover:border-amber-400 relative overflow-hidden"
                >
                  {/* Card Header Limpio */}
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 gap-2">
                    <div className="flex items-center space-x-2 min-w-0">
                      <span className="font-black text-lg text-slate-900 shrink-0">#{String(order.orderNumber).padStart(4, '0')}</span>
                      <span className="px-2 py-0.5 rounded-lg text-xs font-extrabold bg-slate-100 text-slate-700 border border-slate-200 truncate">
                        {order.saleTypeName}
                      </span>
                    </div>

                    <SemaforoBadge elapsedMin={elapsed} status={order.status} />
                  </div>

                  {/* Body Info */}
                  <div className="space-y-1.5 py-1">
                    <div className="flex items-center space-x-2 text-sm font-black text-slate-900">
                      <User className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="truncate">{order.tableName || order.clientName}</span>
                    </div>
                    {order.deliveryAddress && (
                      <div className="flex items-center space-x-1.5 text-xs text-indigo-700 font-bold bg-indigo-50 px-2.5 py-1 rounded-xl border border-indigo-100">
                        <Truck className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                        <span className="truncate" title={order.deliveryAddress}>{order.deliveryAddress}</span>
                      </div>
                    )}
                    <p className="text-xs text-slate-500 font-bold">
                      📦 {order.items.length} {order.items.length === 1 ? 'ítem cargado' : 'ítems cargados'}
                    </p>
                  </div>

                  {/* Botones de Acción de la Tarjeta (2x2 en móvil, 4 cols en desktop) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-3 border-t border-slate-100" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => {
                        setActiveOrder(order);
                        setViewMode('edicion');
                      }}
                      className="py-2 px-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center space-x-1 shadow-2xs transition-all"
                      title="Abrir toma de pedido en 3 columnas"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      onClick={() => handlePrintComanda(order)}
                      className="py-2 px-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-extrabold flex items-center justify-center space-x-1 transition-all"
                      title="Imprimir comanda de cocina"
                    >
                      <Printer className="w-3.5 h-3.5 text-slate-600" />
                      <span>Cocina</span>
                    </button>

                    {order.status === 'Listo' ? (
                      <button
                        onClick={() => {
                          updateSaleOrderStatus(order.id, 'Entregado');
                          showToast(`Comanda #${order.orderNumber} entregada al cliente 🟠`, 'success');
                        }}
                        className="py-2 px-1 bg-orange-50 hover:bg-orange-100 text-orange-800 rounded-xl text-xs font-black flex items-center justify-center space-x-1 transition-all"
                        title="Marcar como entregada al comensal"
                      >
                        <Check className="w-3.5 h-3.5 text-orange-600" />
                        <span>Entregar</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          updateSaleOrderStatus(order.id, 'Listo');
                          showToast(`Comanda #${order.orderNumber} marcada como Lista 🔵`, 'success');
                        }}
                        className="py-2 px-1 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-xl text-xs font-extrabold flex items-center justify-center space-x-1 transition-all"
                        title="Marcar comanda como lista"
                      >
                        <Check className="w-3.5 h-3.5 text-blue-600" />
                        <span>Lista</span>
                      </button>
                    )}

                    <button
                      onClick={() => setBillingOrder(order)}
                      className="py-2 px-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-black flex items-center justify-center space-x-1 transition-all"
                      title="Cobrar comanda"
                    >
                      <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Cobrar</span>
                    </button>
                  </div>

                  {/* Card Footer Price */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100/70">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Comanda</span>
                    <span className="text-lg font-black text-slate-900">{fmt(order.totalAmount)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Modo Edición: Switcher táctil en móvil + 2/3 columnas en desktop */
        <div className="flex-1 flex flex-col md:flex-row md:overflow-hidden md:h-[calc(100vh-73px)]">
          {/* Mobile Pane Switcher (Comanda vs Carta de Productos) */}
          <div className="md:hidden p-2.5 bg-white border-b border-slate-200 flex items-center gap-2 sticky top-0 z-20">
            <button
              type="button"
              onClick={() => setMobileEditPane('carta')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-black transition cursor-pointer ${
                mobileEditPane === 'carta'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              + Agregar Productos
            </button>
            <button
              type="button"
              onClick={() => setMobileEditPane('comanda')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-black transition cursor-pointer ${
                mobileEditPane === 'comanda'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              Ver Comanda ({activeOrder?.items.length || 0})
            </button>
          </div>

          {/* COLUMNA 1 (Izquierda): COMANDA ACTUAL */}
          <div
            className={`${
              mobileEditPane === 'comanda' ? 'flex' : 'hidden md:flex'
            } w-full md:w-96 bg-white border-r border-slate-200 flex-col md:h-full shadow-md z-10`}
          >
            {/* Header Columna 1 */}
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setViewMode('bandeja')}
                  className="px-0 py-0 text-amber-600 hover:text-amber-700 font-extrabold mb-1"
                >
                  ← Volver a Bandeja
                </Button>
                <h3 className="font-black text-slate-900 text-sm flex items-center gap-1.5">
                  <span>Comanda #{activeOrder ? String(activeOrder.orderNumber).padStart(4, '0') : ''}</span>
                  {activeOrder?.tableName && (
                    <span className="text-xs font-bold text-slate-600">({activeOrder.tableName})</span>
                  )}
                </h3>
              </div>
              <div className="flex flex-col items-end gap-1">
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

            {/* Campo Comentario General de Comanda (Ubicado ARRIBA de donde va poniendo el detalle de artículos) */}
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
                  const updatedOrder = { ...activeOrder, generalNotes: e.target.value };
                  setActiveOrder(updatedOrder);
                  setIsOrderSaved(false);
                }}
                placeholder="Ej: Mesas pegadas, sin cubiertos, marchado urgente..."
                className="bg-white border-amber-200 text-xs text-slate-800 focus:ring-amber-500"
              />
            </div>

            {/* Line Items List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {activeOrder?.items.length === 0 ? (
                <div className="text-center py-12 text-slate-400 space-y-2">
                  <ShoppingBag className="w-10 h-10 mx-auto stroke-1 text-slate-300" />
                  <p className="text-xs font-bold text-slate-600">Comanda vacía</p>
                  <p className="text-[11px]">Selecciona productos de la carta central para agregar.</p>
                </div>
              ) : (
                activeOrder?.items.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 shadow-2xs hover:border-amber-400 transition-all cursor-pointer group"
                    onClick={() => setEditingCommentItem(item)}
                    title="Haz clic para agregar o modificar comentario en este artículo"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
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
                            className="p-0.5 text-slate-400 hover:text-amber-600 transition-colors"
                            title="Editar comentario de ítem"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {item.selectedOptions && item.selectedOptions.length > 0 && (
                          <div className="text-[11px] text-slate-500 font-medium space-y-0.5 mt-0.5">
                            {item.selectedOptions.map((opt, idx) => (
                              <p key={idx}>• {opt.groupName}: <span className="font-bold text-slate-700">{opt.optionName}</span></p>
                            ))}
                          </div>
                        )}
                        {item.lineComment ? (
                          <p className="text-[11px] text-amber-700 font-extrabold italic mt-1 bg-amber-100/80 px-2 py-0.5 rounded-md inline-block border border-amber-200">
                            💬 "{item.lineComment}"
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-400 font-medium mt-1 italic group-hover:text-amber-600">
                            + Agregar comentario a este artículo...
                          </p>
                        )}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveItem(item.id);
                        }}
                        className="text-slate-400 hover:text-rose-600 p-1 transition-colors ml-2"
                        title="Quitar artículo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/60" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center space-x-2 bg-white rounded-lg border border-slate-200 p-0.5">
                        <button
                          onClick={() => handleUpdateItemQuantity(item.id, -1)}
                          className="w-6 h-6 flex items-center justify-center font-black text-slate-700 hover:bg-slate-100 rounded-md"
                        >
                          -
                        </button>
                        <span className="w-5 text-center text-xs font-black">{item.quantity}</span>
                        <button
                          onClick={() => handleUpdateItemQuantity(item.id, 1)}
                          className="w-6 h-6 flex items-center justify-center font-black text-slate-700 hover:bg-slate-100 rounded-md"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-black text-xs text-slate-900">{fmt(item.subtotal)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Total and Action Buttons Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-900 text-white space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase font-extrabold text-slate-400 block">Total Comanda</span>
                  {!isOrderSaved && (
                    <span className="text-[10px] text-amber-400 font-extrabold flex items-center gap-1 animate-pulse">
                      ● Cambios pendientes de guardar
                    </span>
                  )}
                  {isOrderSaved && (
                    <span className="text-[10px] text-emerald-400 font-extrabold flex items-center gap-1">
                      ✓ Comanda confirmada y guardada
                    </span>
                  )}
                </div>
                <span className="text-2xl font-black text-amber-400">{fmt(activeOrder?.totalAmount || 0)}</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => activeOrder && setBillingOrder(activeOrder)}
                  disabled={!activeOrder || activeOrder.items.length === 0}
                  leftIcon={<DollarSign className="w-4 h-4" />}
                >
                  Cobrar
                </Button>

                {/* Botón Guardar Comanda: Requerido antes de habilitar la impresión */}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSaveActiveOrder}
                  disabled={!activeOrder}
                  leftIcon={<Save className="w-4 h-4" />}
                  className={`${
                    !isOrderSaved
                      ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-black shadow-md ring-2 ring-amber-400 animate-pulse'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white font-bold'
                  }`}
                >
                  {!isOrderSaved ? 'Guardar' : 'Guardado ✓'}
                </Button>
              </div>

              {/* Botón Imprimir Comanda y Ticket Cliente: SOLO APARECEN CUANDO ESTÁ GUARDADA COMO MÉTODO DE CONFIRMACIÓN */}
              {isOrderSaved && activeOrder && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 animate-fade-in">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handlePrintComanda(activeOrder)}
                    disabled={activeOrder.items.length === 0}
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
                    disabled={activeOrder.items.length === 0}
                    leftIcon={<Receipt className="w-3.5 h-3.5" />}
                    className="text-xs text-slate-200 hover:text-white border-slate-700 hover:bg-slate-800 py-2 flex items-center justify-center"
                    title="Imprimir ticket de venta para el cliente"
                  >
                    Ticket Cliente
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* COLUMNA 2 (Centro): CARTA VISUAL POR CATEGORÍAS */}
          <div
            className={`${
              mobileEditPane === 'carta' ? 'flex' : 'hidden md:flex'
            } flex-1 bg-slate-100 flex-col md:h-full md:overflow-hidden min-w-0`}
          >
            {/* Filter Pills Header */}
            <div className="p-4 bg-white border-b border-slate-200 space-y-3">
              <div className="relative flex items-center gap-1">
                {/* Botón flecha izquierda */}
                <button
                  type="button"
                  onClick={() => scrollCategories('left')}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition shadow-xs shrink-0 cursor-pointer"
                  title="Categorías anteriores"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {/* Contenedor de categorías con scroll horizontal y soporte de rueda de mouse */}
                <div
                  ref={categoriesContainerRef}
                  onWheel={(e) => {
                    if (categoriesContainerRef.current && e.deltaY !== 0) {
                      categoriesContainerRef.current.scrollLeft += e.deltaY;
                    }
                  }}
                  className="flex items-center space-x-2 overflow-x-auto no-scrollbar pb-1 scroll-smooth flex-1"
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
                        className={`px-4 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all shrink-0 cursor-pointer ${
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

                {/* Botón flecha derecha */}
                <button
                  type="button"
                  onClick={() => scrollCategories('right')}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition shadow-xs shrink-0 cursor-pointer"
                  title="Más categorías"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Search Bar */}
              <TextInput
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar producto por nombre o código en la carta..."
              />
            </div>

            {/* Product Cards Grid con Paginación */}
            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {/* Tarjeta de Acceso Rápido a Pizza Combinada cuando se filtra por Pizzas */}
              {categoryFilter.toLowerCase().includes('pizza') && catalogPage === 1 && (
                <div
                  onClick={() => setIsPizzaSplitModalOpen(true)}
                  className="bg-gradient-to-br from-rose-50 to-orange-50 border-2 border-dashed border-rose-300 rounded-2xl p-3.5 shadow-xs hover:shadow-md hover:border-rose-500 cursor-pointer transition-all flex flex-col justify-between space-y-2.5 group"
                >
                  <div className="space-y-2">
                    <div className="w-full h-24 rounded-xl overflow-hidden bg-rose-100/60 flex flex-col items-center justify-center text-rose-600 gap-1 border border-rose-200">
                      <Pizza className="w-8 h-8 group-hover:scale-110 transition duration-300" />
                      <span className="text-[10px] font-black uppercase tracking-wider text-rose-700">Mitad y Mitad</span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-black text-rose-600 uppercase tracking-wider">
                        Personalizada
                      </span>
                      <h4 className="font-extrabold text-xs text-slate-900 group-hover:text-rose-700 transition-colors leading-tight">
                        🍕 Pizza Combinada
                      </h4>
                      <p className="text-[11px] text-slate-500 line-clamp-2">
                        Elige 2 mitades. Cada variedad se cobra al 50%.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-rose-200">
                    <span className="text-[11px] font-black text-rose-600">50% + 50%</span>
                    <span className="text-[10px] font-black bg-rose-600 text-white px-2.5 py-0.5 rounded-full shadow-2xs">
                      Armar
                    </span>
                  </div>
                </div>
              )}

              {paginatedCatalog.map((prod) => (
                <div
                  key={prod.id}
                  onClick={() => handleSelectProductFromCatalog(prod)}
                  className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs hover:shadow-md hover:border-amber-400 cursor-pointer transition-all flex flex-col justify-between space-y-2.5 group"
                >
                  <div className="space-y-2">
                    {prod.imageUrl && (
                      <div className="w-full h-24 rounded-xl overflow-hidden bg-slate-100 border border-slate-100 relative">
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    )}
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-black text-amber-600 uppercase tracking-wider">
                        {prod.category}
                      </span>
                      <h4 className="font-extrabold text-xs text-slate-900 group-hover:text-amber-700 transition-colors leading-tight">
                        {prod.name}
                      </h4>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="font-black text-sm text-slate-900">{fmt(prod.unitPrice)}</span>
                    {prod.category === 'Combos' ? (
                      <span className="text-[10px] font-black bg-[#E91E63]/10 text-[#E91E63] px-2 py-0.5 rounded-full border border-[#E91E63]/20">
                        Combo
                      </span>
                    ) : prod.isConfigurable ? (
                      <span className="text-[10px] font-black bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200">
                        Configurable
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {/* Paginación Táctil (Requerimiento 6) */}
            {totalCatalogPages > 1 && (
              <div className="p-3 bg-white border-t border-slate-200 flex items-center justify-between shrink-0 shadow-xs">
                <span className="text-xs font-bold text-slate-500">
                  Mostrando {(catalogPage - 1) * CATALOG_PAGE_SIZE + 1} - {Math.min(catalogPage * CATALOG_PAGE_SIZE, filteredCatalog.length)} de {filteredCatalog.length} artículos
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
          </div>
        </div>
      )}

      {/* MODALS */}

      {/* Modal 1: Apertura Guiada en 2 Pasos */}
      {isNewComandaModalOpen && (
        <NewComandaModal
          saleTypes={saleTypeConfigs}
          tables={availableTables}
          clients={clients}
          existingOrders={saleOrders}
          onClose={() => setIsNewComandaModalOpen(false)}
          onSelectExistingOrder={(order) => {
            setIsNewComandaModalOpen(false);
            setActiveOrder(order);
            setViewMode('edicion');
          }}
          onConfirmCreate={handleConfirmNewComanda}
        />
      )}

      {/* Modal 2: Configuración de Maestros (Drawer ⚙️) */}
      {isConfigOpen && <ComandasConfigModal onClose={() => setIsConfigOpen(false)} />}

      {/* Modal 3: Configurador de Producto Estándar */}
      {selectedCatalogItem && (
        <ProductConfiguratorModal
          product={selectedCatalogItem}
          onClose={() => setSelectedCatalogItem(null)}
          onConfirmItem={handleConfirmConfiguredItem}
        />
      )}

      {/* Modal 3.1: Visualización y Configuración de Combo en Comanda (Fiel a Imagen 8) */}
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

      {/* Modal 5: Visor de Comanda de Cocina / Impresión A4 */}
      {comandaOrderPreview && (
        <ComandaModal
          order={comandaOrderPreview}
          onClose={() => setComandaOrderPreview(null)}
          onConfirmSendComanda={() => handlePrintComanda(comandaOrderPreview)}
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

      {/* Modal 7: Ticket de Venta / Pre-cuenta para Cliente (Requerimiento 2) */}
      {ticketOrderPreview && (
        <SaleTicketModal
          order={ticketOrderPreview}
          onClose={() => setTicketOrderPreview(null)}
        />
      )}
    </div>
  );
}
