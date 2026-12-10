import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { centerCarouselItem } from '../lib/carouselScroll';
import { Provider, DayOfWeek, ProcessState, Order } from '../types';
import { DEFAULT_RUBROS } from '../data/initialData';
import { storageService } from '../services/storageService';
import {
  Calendar,
  GripVertical,
  AlertTriangle,
  ClipboardList,
  CheckCircle2,
  PackageCheck,
  DollarSign,
  Truck,
  ArrowRight,
  SlidersHorizontal,
  Clock,
  X,
  HelpCircle,
  Plus,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Camera,
  ImagePlus,
  Edit2,
  Upload,
  Trash2,
} from 'lucide-react';
import { ModuleHelpModal } from './ui/ModuleHelpModal';

interface KanbanBoardProps {
  onSelectProvider: (provider: Provider) => void;
  onStartStockCount: (provider: Provider) => void;
  onStartOrderReview: (provider: Provider) => void;
  onEditOrder?: (provider: Provider, order: Order) => void;
  onReceiveGoods: (provider: Provider) => void;
  onRecordPayment: (provider: Provider) => void;
  onNewProvider?: () => void;
  onOpenSettings?: () => void;
}

const DAYS: DayOfWeek[] = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

// Spanish current day helper
const getCurrentDayName = (): DayOfWeek => {
  const dayIndex = new Date().getDay(); // 0 is Sun, 1 is Mon...
  const map: DayOfWeek[] = ['Sábado', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  return map[dayIndex] || 'Lunes';
};

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  onSelectProvider,
  onStartStockCount,
  onStartOrderReview,
  onEditOrder,
  onReceiveGoods,
  onRecordPayment,
  onOpenSettings,
}) => {
  const {
    providers,
    orders,
    getProviderState,
    getProviderActiveOrder,
    moveProviderToPosition,
    updateProviderDays,
    addOrUpdateProvider,
    showToast,
    userRole,
    receptionHours,
    branding,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [selectedRubro, setSelectedRubro] = useState<string>('todos');
  const [selectedDayMobile, setSelectedDayMobile] = useState<DayOfWeek>(getCurrentDayName());

  // Scroll horizontal del calendario semanal (con flechas laterales y sin barras de scroll)
  const boardScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateBoardScrollState = useCallback(() => {
    const el = boardScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateBoardScrollState();
    const el = boardScrollRef.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && el
        ? new ResizeObserver(() => updateBoardScrollState())
        : null;
    if (el && resizeObserver) resizeObserver.observe(el);
    window.addEventListener('resize', updateBoardScrollState);
    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', updateBoardScrollState);
    };
  }, [updateBoardScrollState, providers.length, searchQuery, selectedRubro]);

  // Ocultar barras de scroll del documento mientras el Tablero Semanal está activo
  useEffect(() => {
    document.documentElement.classList.add('no-scrollbar');
    document.body.classList.add('no-scrollbar');
    return () => {
      document.documentElement.classList.remove('no-scrollbar');
      document.body.classList.remove('no-scrollbar');
    };
  }, []);

  const handleScrollBoard = (direction: 'left' | 'right') => {
    const el = boardScrollRef.current;
    if (!el) return;
    const step = 300;
    el.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth',
    });
  };

  // Photo modal state
  const [photoModalProvider, setPhotoModalProvider] = useState<Provider | null>(null);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);

  const handleOpenPhotoModal = (provider: Provider) => {
    setPhotoModalProvider(provider);
    setPhotoUrlInput(provider.logoUrl || '');
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !photoModalProvider) return;
    if (!file.type.startsWith('image/')) {
      showToast('Por favor seleccione un archivo de imagen válido.', 'danger');
      return;
    }
    setIsUploadingPhoto(true);
    try {
      const uploaded = await storageService.uploadProviderPhoto(
        photoModalProvider.code || photoModalProvider.id,
        file
      );
      if (uploaded?.url) {
        setPhotoUrlInput(uploaded.url);
      } else {
        showToast('No se pudo procesar la imagen seleccionada.', 'danger');
      }
    } finally {
      setIsUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSaveProviderPhoto = async (customUrl?: string) => {
    if (!photoModalProvider || isSavingPhoto) return;
    const finalUrl = customUrl !== undefined ? customUrl : photoUrlInput.trim();
    setIsSavingPhoto(true);
    try {
      const updated = await addOrUpdateProvider({
        ...photoModalProvider,
        logoUrl: finalUrl || undefined,
      });
      if (updated) {
        showToast(
          finalUrl
            ? `Foto de tarjeta actualizada para ${photoModalProvider.name}.`
            : `Foto quitada de la tarjeta de ${photoModalProvider.name}.`,
          'success'
        );
        setPhotoModalProvider(null);
      } else {
        showToast('No se pudo guardar la foto del proveedor.', 'danger');
      }
    } finally {
      setIsSavingPhoto(false);
    }
  };

  // Drag and drop state
  const [draggedCard, setDraggedCard] = useState<{ providerId: string; sourceDay: DayOfWeek } | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [addProviderDay, setAddProviderDay] = useState<DayOfWeek | null>(null);
  const [providerToAdd, setProviderToAdd] = useState<string>('');

  const currentDay = getCurrentDayName();

  // Extract unique rubros for filter matching DEFAULT_RUBROS catalog
  const rubros = Array.from(
    new Set([...DEFAULT_RUBROS, ...(providers || []).filter(Boolean).map((p) => p?.rubro).filter(Boolean)])
  ) as string[];

  // Helper for status badge colors & text
  const getStatusBadge = (state: ProcessState) => {
    switch (state) {
      case 'Pendiente de conteo':
        return {
          bg: 'bg-indigo-50 text-indigo-900 border-indigo-200/80',
          dot: 'bg-indigo-600',
          label: 'Pendiente de Conteo',
          action: 'Realizar Conteo',
          btnBg: 'bg-slate-900 hover:bg-slate-800 text-white',
          icon: ClipboardList,
          color: 'text-indigo-600',
        };
      case 'Conteo finalizado':
        return {
          bg: 'bg-blue-100 text-blue-900 border-blue-200',
          dot: 'bg-blue-500',
          label: 'Conteo Finalizado',
          action: 'Revisar Pedido',
          btnBg: 'bg-blue-600 hover:bg-blue-700 text-white',
          icon: CheckCircle2,
          color: 'text-blue-600',
        };
      case 'Pedido confirmado':
        return {
          bg: 'bg-purple-100 text-purple-900 border-purple-200',
          dot: 'bg-purple-500',
          label: 'Pedido Confirmado',
          action: 'Confirmar Pedido',
          btnBg: 'bg-purple-600 hover:bg-purple-700 text-white',
          icon: Truck,
          color: 'text-purple-600',
        };
      case 'Pendiente de entrega':
        return {
          bg: 'bg-indigo-100 text-indigo-900 border-indigo-200',
          dot: 'bg-indigo-500',
          label: 'Pendiente de Entrega',
          action: 'Registrar Ingreso',
          btnBg: 'bg-indigo-600 hover:bg-indigo-700 text-white',
          icon: Truck,
          color: 'text-indigo-600',
        };
      case 'Entregado / Ingresado':
        return {
          bg: 'bg-teal-100 text-teal-900 border-teal-200',
          dot: 'bg-teal-500',
          label: 'Ingresado en Stock',
          action: 'Registrar Pago',
          btnBg: 'bg-teal-600 hover:bg-teal-700 text-white',
          icon: PackageCheck,
          color: 'text-teal-600',
        };
      case 'Pendiente de pago':
        return {
          bg: 'bg-rose-100 text-rose-900 border-rose-200',
          dot: 'bg-rose-500',
          label: 'Pendiente de Pago',
          action: 'Registrar Pago',
          btnBg: 'bg-rose-600 hover:bg-rose-700 text-white',
          icon: DollarSign,
          color: 'text-rose-600',
        };
      case 'Pagado':
      case 'Finalizado':
        return {
          bg: 'bg-emerald-100 text-emerald-900 border-emerald-200',
          dot: 'bg-emerald-500',
          label: 'Finalizado / Pagado',
          action: 'Ver Ficha',
          btnBg: 'bg-slate-800 hover:bg-slate-900 text-white',
          icon: CheckCircle2,
          color: 'text-emerald-600',
        };
      default:
        return {
          bg: 'bg-slate-100 text-slate-900 border-slate-200',
          dot: 'bg-slate-500',
          label: state,
          action: 'Ver Ficha',
          btnBg: 'bg-slate-800 hover:bg-slate-900 text-white',
          icon: ArrowRight,
          color: 'text-slate-600',
        };
    }
  };

  const getProviderPriorityForDay = (provider: Provider, day: DayOfWeek) => {
    if (provider.dayPriorities && provider.dayPriorities[day] !== undefined) {
      return provider.dayPriorities[day]!;
    }
    return provider.priority || 999;
  };

  // Filter providers function
  const filterProvidersForDay = (day: DayOfWeek) => {
    return (providers || [])
      .filter((p) => p && p.active && p.orderDays && p.orderDays.includes(day))
      .filter((p) => {
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const matchName = (p.name || '').toLowerCase().includes(q) || (p.commercialName || '').toLowerCase().includes(q);
          const matchRubro = (p.rubro || '').toLowerCase().includes(q);
          if (!matchName && !matchRubro) return false;
        }
        if (selectedRubro !== 'todos' && p.rubro !== selectedRubro) return false;
        return true;
      })
      .sort((a, b) => getProviderPriorityForDay(a, day) - getProviderPriorityForDay(b, day));
  };

  return (
    <div className="space-y-6">
      {/* Top Controls & Banner */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-6 h-6 text-indigo-600" style={{ color: branding?.primaryHex || undefined }} />
            <span>Tablero Semanal de Proveedores</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Planificación diaria de controles, conteos de stock y pedidos. Día de hoy: {' '}
            <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200" style={{ color: branding?.primaryHex || undefined }}>
              {currentDay}
            </span>
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          {/* Action: Guía de uso */}
          <button
            onClick={() => setIsHelpOpen(true)}
            className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-slate-600 font-semibold text-xs hover:bg-slate-50 transition w-full sm:w-auto"
            title="Ver guía de uso de este módulo"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Guía de Uso</span>
          </button>

          {/* Search Input */}
          <div className="relative w-full sm:w-56">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar proveedor o rubro..."
              className="w-full pl-3 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {/* Rubro Selector */}
          <div className="flex items-center justify-between gap-1.5 bg-slate-50 px-2.5 py-1.5 border border-slate-300 rounded-xl text-xs w-full sm:w-auto">
            <div className="flex items-center gap-1.5 w-full">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={selectedRubro}
                onChange={(e) => setSelectedRubro(e.target.value)}
                className="bg-transparent font-medium text-slate-700 focus:outline-none cursor-pointer w-full"
              >
                <option value="todos">Todos los rubros</option>
                {rubros.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Horarios de Recepción Button */}
          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:border-slate-400 shadow-xs transition w-full sm:w-auto"
              title="Configurar horarios de recepción de proveedores"
            >
              <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Horarios Recepción</span>
              <span className="font-mono text-[10px] text-slate-500 font-normal">
                ({receptionHours.morningStart}-{receptionHours.morningEnd})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Day Switcher Tabs (Carrusel con centrado automático) */}
      <div className="flex lg:hidden overflow-x-auto gap-2 pb-2 no-scrollbar scroll-smooth w-full touch-pan-x min-w-0 flex-nowrap">
        {DAYS.map((day) => {
          const isToday = day === currentDay;
          const count = filterProvidersForDay(day).length;
          return (
            <button
              key={day}
              type="button"
              onClick={(e) => {
                setSelectedDayMobile(day);
                centerCarouselItem(e.currentTarget);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition border shrink-0 ${
                selectedDayMobile === day
                  ? 'bg-slate-900 text-white border-slate-900 shadow-md'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span>{day}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
                  selectedDayMobile === day
                    ? 'bg-indigo-600 text-white'
                    : isToday
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Kanban Board Horizontal Carousel con flechas laterales y scroll interno por día */}
      <div className="relative group/board">
        {/* Flecha Izquierda (Desktop) */}
        {canScrollLeft && (
          <>
            <div className="hidden lg:block pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-slate-100/90 via-slate-100/40 to-transparent z-10 rounded-l-2xl" />
            <button
              type="button"
              onClick={() => handleScrollBoard('left')}
              className="hidden lg:flex items-center justify-center absolute left-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-900/90 hover:bg-slate-900 text-white shadow-xl border border-white/20 backdrop-blur-xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
              title="Desplazar días hacia la izquierda"
              aria-label="Desplazar días hacia la izquierda"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Flecha Derecha (Desktop) */}
        {canScrollRight && (
          <>
            <div className="hidden lg:block pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-slate-100/90 via-slate-100/40 to-transparent z-10 rounded-r-2xl" />
            <button
              type="button"
              onClick={() => handleScrollBoard('right')}
              className="hidden lg:flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-900/90 hover:bg-slate-900 text-white shadow-xl border border-white/20 backdrop-blur-xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
              title="Desplazar días hacia la derecha"
              aria-label="Desplazar días hacia la derecha"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        <div
          ref={boardScrollRef}
          onScroll={updateBoardScrollState}
          className="w-full lg:overflow-x-auto no-scrollbar scroll-smooth overscroll-x-contain"
        >
          <div className="flex flex-col lg:flex-row lg:flex-nowrap gap-4 items-stretch">
        {DAYS.map((day) => {
          const isToday = day === currentDay;
          const dayProviders = filterProvidersForDay(day);

          // On mobile, show only the selected day column; on desktop show all 6 columns
          const isMobileHidden = selectedDayMobile !== day;

          return (
            <div
              key={day}
              style={{
                backgroundColor: branding?.kanbanColumnBgHex || undefined,
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(e) => {
                e.preventDefault();
                const pId = e.dataTransfer.getData('providerId') || draggedCard?.providerId;
                const srcDay = (e.dataTransfer.getData('sourceDay') as DayOfWeek) || draggedCard?.sourceDay;
                if (pId && srcDay) {
                  moveProviderToPosition(pId, srcDay, day);
                }
                setDraggedCard(null);
                setDragOverTarget(null);
              }}
              className={`flex flex-col bg-slate-100/90 rounded-2xl p-3 border transition-colors w-full lg:w-[272px] xl:w-[285px] lg:shrink-0 h-[calc(100vh-300px)] sm:h-[calc(100vh-285px)] lg:h-[calc(100vh-250px)] min-h-[420px] overflow-hidden ${
                isToday
                  ? 'border-orange-400 bg-orange-50/20 ring-2 ring-orange-400/20'
                  : 'border-slate-200'
              } ${isMobileHidden ? 'hidden lg:flex' : 'flex'}`}
            >
              {/* Column Header (Fijo arriba mientras scrollean solo las tarjetas del día) */}
              <div
                style={{
                  backgroundColor: branding?.kanbanHeaderBgHex || undefined,
                }}
                className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200/80 p-1.5 rounded-xl transition-colors shrink-0"
              >
                <div className="flex items-center gap-2">
                  <h3
                    className={`font-extrabold text-sm ${
                      isToday ? 'text-orange-700' : 'text-slate-800'
                    }`}
                  >
                    {day}
                  </h3>
                  {isToday && (
                    <span className="bg-indigo-600 text-white text-[9px] font-black uppercase px-1.5 py-0.5 rounded tracking-wider shadow-xs" style={{ backgroundColor: branding?.primaryHex || undefined }}>
                      HOY
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {(userRole === 'admin' || userRole === 'compras') && (
                    <button
                      onClick={() => setAddProviderDay(day)}
                      className="w-5 h-5 flex items-center justify-center rounded-md bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition"
                      title={`Agregar proveedor al día ${day}`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  )}
                  <span className="text-xs font-bold text-slate-500 bg-slate-200/80 px-2 py-0.5 rounded-full">
                    {dayProviders.length}
                  </span>
                </div>
              </div>

              {/* Provider Cards Container (Scroll interno aislado por día, sin barra visible) */}
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain space-y-3 pb-1">
                {dayProviders.length === 0 ? (
                  <div className="p-4 text-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400">
                    Sin pedidos previstos para el {day.toLowerCase()}
                  </div>
                ) : (
                  dayProviders.map((provider, index) => {
                    const state = getProviderState(provider.id);
                    const activeOrder = getProviderActiveOrder(provider.id);
                    const badgeInfo = getStatusBadge(state);
                    const BadgeIcon = badgeInfo.icon;

                    const providerOrders = orders.filter((o) => o.providerId === provider.id);
                    const pendingDebt = providerOrders.reduce((sum, o) => sum + (o.remainingDebt || 0), 0);
                    const hasAlert = pendingDebt > 0 || state === 'Pendiente de pago';

                    const isBeingDragged = draggedCard?.providerId === provider.id;
                    const isTarget = dragOverTarget === `${day}-${provider.id}`;

                    return (
                      <div
                        key={`${provider.id}-${day}`}
                        draggable={userRole === 'admin' || userRole === 'compras'}
                        style={{
                          backgroundColor: branding?.kanbanCardBgHex || undefined,
                          borderColor: branding?.kanbanCardBorderHex || undefined,
                        }}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('providerId', provider.id);
                          e.dataTransfer.setData('sourceDay', day);
                          setDraggedCard({ providerId: provider.id, sourceDay: day });
                        }}
                        onDragEnd={() => {
                          setDraggedCard(null);
                          setDragOverTarget(null);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          setDragOverTarget(`${day}-${provider.id}`);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const pId = e.dataTransfer.getData('providerId') || draggedCard?.providerId;
                          const srcDay = (e.dataTransfer.getData('sourceDay') as DayOfWeek) || draggedCard?.sourceDay;
                          if (pId && srcDay) {
                            moveProviderToPosition(pId, srcDay, day, provider.id);
                          }
                          setDraggedCard(null);
                          setDragOverTarget(null);
                        }}
                        className={`bg-white rounded-2xl shadow-xs border transition-all cursor-pointer relative group flex flex-col justify-between overflow-hidden ${
                          isTarget ? 'border-orange-500 ring-2 ring-orange-400/40 scale-[1.01]' : 'border-slate-200/90 hover:shadow-md hover:border-slate-300'
                        } ${isBeingDragged ? 'opacity-40 border-dashed border-orange-400' : 'opacity-100'}`}
                        onClick={() => onSelectProvider(provider)}
                      >
                        {/* Barra Superior Uniforme: Posición + Alerta | Controles (sin superposiciones) */}
                        <div
                          className="px-2.5 py-1.5 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className="w-5 h-5 rounded-full bg-slate-900 text-white font-extrabold text-[10px] inline-flex items-center justify-center shrink-0 leading-none shadow-2xs"
                              title={`Posición ${index + 1}`}
                            >
                              {index + 1}
                            </span>

                            {hasAlert && (
                              <span
                                className="w-5 h-5 text-rose-600 bg-rose-50 rounded-md border border-rose-200 shrink-0 inline-flex items-center justify-center"
                                title={`Alerta: Deuda pendiente $${pendingDebt.toLocaleString('es-AR')}`}
                              >
                                <AlertTriangle className="w-3 h-3 text-rose-500" />
                              </span>
                            )}
                          </div>

                          {(userRole === 'admin' || userRole === 'compras') && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenPhotoModal(provider);
                                }}
                                className={`w-6 h-6 flex items-center justify-center rounded-md transition shrink-0 cursor-pointer ${
                                  provider.logoUrl
                                    ? 'text-indigo-600 bg-indigo-50/80 hover:bg-indigo-100'
                                    : 'text-slate-500 hover:text-indigo-600 hover:bg-indigo-50'
                                }`}
                                title={provider.logoUrl ? 'Cambiar o quitar foto de tarjeta' : 'Agregar foto a la tarjeta'}
                              >
                                {provider.logoUrl ? (
                                  <Camera className="w-3.5 h-3.5" />
                                ) : (
                                  <ImagePlus className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const prevProvider = dayProviders[index - 1];
                                  if (prevProvider) {
                                    moveProviderToPosition(provider.id, day, day, prevProvider.id);
                                  }
                                }}
                                className="w-6 h-6 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition disabled:opacity-25 shrink-0 cursor-pointer"
                                title="Subir posición"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={index === dayProviders.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nextProvider = dayProviders[index + 1];
                                  if (nextProvider) {
                                    moveProviderToPosition(nextProvider.id, day, day, provider.id);
                                  }
                                }}
                                className="w-6 h-6 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition disabled:opacity-25 shrink-0 cursor-pointer"
                                title="Bajar posición"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                              <div className="w-px h-3.5 bg-slate-200 mx-0.5" />
                              <button
                                type="button"
                                className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0 cursor-pointer"
                                title="Quitar de este día"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const newOrderDays = (provider.orderDays || []).filter((d) => d !== day);
                                  updateProviderDays(provider.id, newOrderDays, provider.deliveryDays || []);
                                }}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              <div
                                className="w-5 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-grab active:cursor-grabbing transition shrink-0"
                                title="Mantén presionado para arrastrar"
                              >
                                <GripVertical className="w-3.5 h-3.5" />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Portada Visual Limpia (si el proveedor tiene foto asignada) */}
                        {provider.logoUrl && (
                          <div className="w-full h-36 bg-slate-100 overflow-hidden border-b border-slate-100 shrink-0">
                            <img
                              src={provider.logoUrl}
                              alt={provider.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}

                        <div className="p-3 flex flex-col justify-between flex-1 gap-2.5">
                          <div className="space-y-2.5">
                            {/* Identidad del Proveedor (Nombre Completo + Contacto + Rubro) */}
                            <div className="space-y-1.5">
                              <div className="flex items-start gap-2.5">
                                {!provider.logoUrl && (
                                  <div
                                    style={{
                                      backgroundColor: branding?.buttonBgHex || undefined,
                                    }}
                                    className="w-9 h-9 rounded-xl bg-slate-900 text-white font-extrabold text-xs flex items-center justify-center shadow-xs shrink-0 border border-slate-700/20"
                                  >
                                    {(provider.name || 'P').charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <h4 className="font-extrabold text-[13px] text-slate-900 leading-snug break-words whitespace-normal">
                                    {provider.name}
                                  </h4>
                                  <p className="text-[11px] text-slate-500 break-words leading-tight mt-0.5">
                                    {[provider.contactName, provider.phone].filter(Boolean).join(' • ') || 'Proveedor Registrado'}
                                  </p>
                                </div>
                              </div>

                              {/* Rubro Badge con espacio completo */}
                              <div>
                                <span
                                  className="inline-flex items-center text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 max-w-full truncate"
                                  title={provider.rubro || 'General'}
                                >
                                  {provider.rubro || 'General'}
                                </span>
                              </div>
                            </div>

                            {/* Schedule Info (Día Pedido & Entrega Esperada) */}
                            <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-[10px] text-slate-600">
                              <div className="min-w-0">
                                <span className="text-slate-400 block">Día Pedido</span>
                                <strong className="text-slate-800 font-bold block truncate">{day}</strong>
                              </div>
                              <div className="min-w-0 text-right">
                                <span className="text-slate-400 block">Entrega</span>
                                <strong
                                  className="text-slate-800 font-bold block truncate"
                                  title={(provider.deliveryDays || []).join(', ') || 'Sin definir'}
                                >
                                  {(provider.deliveryDays || []).length > 0
                                    ? `${(provider.deliveryDays || []).slice(0, 2).join(', ')}${(provider.deliveryDays || []).length > 2 ? '...' : ''}`
                                    : '—'}
                                </strong>
                              </div>
                            </div>

                            {/* Importe Estimado o Pendiente (sin recortar el N° de pedido) */}
                            {(activeOrder || pendingDebt > 0) && (
                              <div className="bg-slate-50 px-2.5 py-2 rounded-xl border border-slate-200 flex flex-col gap-0.5">
                                <span className="text-[10px] font-mono font-semibold text-slate-500 break-all">
                                  {activeOrder ? `#${activeOrder.orderNumber}` : 'Saldo Pendiente'}
                                </span>
                                <strong className={`font-mono font-black text-xs ${pendingDebt > 0 && !activeOrder ? 'text-rose-600' : 'text-slate-900'}`}>
                                  $ {(activeOrder ? (activeOrder.finalReceivedTotal || activeOrder.estimatedTotal) : pendingDebt).toLocaleString('es-AR')}
                                </strong>
                              </div>
                            )}

                            {/* Estado del Proceso */}
                            <div>
                              <span
                                className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1.5 rounded-xl border ${badgeInfo.bg} w-full justify-center`}
                                title={badgeInfo.label}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${badgeInfo.dot}`} />
                                <span className="truncate">{badgeInfo.label}</span>
                              </span>
                            </div>
                          </div>

                          {/* Próxima Acción Recomendada (Botón Acción Directa + Modificar Pedido Confirmado) */}
                          <div className="pt-2 border-t border-slate-100 space-y-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (state === 'Pendiente de conteo') {
                                  onStartStockCount(provider);
                                } else if (state === 'Conteo finalizado') {
                                  onStartOrderReview(provider);
                                } else if (state === 'Pedido confirmado' || state === 'Pendiente de entrega') {
                                  onReceiveGoods(provider);
                                } else if (state === 'Entregado / Ingresado' || state === 'Pendiente de pago') {
                                  onRecordPayment(provider);
                                } else {
                                  onSelectProvider(provider);
                                }
                              }}
                              className={`w-full flex items-center justify-center gap-1.5 ${badgeInfo.btnBg || 'bg-slate-900 hover:bg-orange-600 text-white'} text-xs font-bold py-2 px-2.5 rounded-xl transition-all shadow-xs cursor-pointer`}
                              title={badgeInfo.action}
                            >
                              <BadgeIcon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{badgeInfo.action}</span>
                            </button>

                            {onEditOrder &&
                              activeOrder &&
                              (activeOrder.status === 'Pedido confirmado' || activeOrder.status === 'Pendiente de entrega') && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onEditOrder(provider, activeOrder);
                                  }}
                                  className="w-full flex items-center justify-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold py-2 px-2.5 rounded-xl transition-all cursor-pointer"
                                  title={`Modificar pedido #${activeOrder.orderNumber}`}
                                >
                                  <Edit2 className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">Modificar Pedido</span>
                                </button>
                              )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
          </div>
        </div>
      </div>

      {/* Add Provider to Day Modal Overlay */}
      {addProviderDay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              Agregar Proveedor a {addProviderDay}
            </h3>
            
            <div className="mb-4">
              <label className="block text-sm font-bold text-slate-700 mb-1">
                Seleccionar Proveedor
              </label>
              <select
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={providerToAdd}
                onChange={(e) => setProviderToAdd(e.target.value)}
              >
                <option value="">-- Seleccionar --</option>
                {(providers || [])
                  .filter(p => p && p.active && !(p.orderDays || []).includes(addProviderDay!))
                  .map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))
                }
              </select>
            </div>

            <div className="flex items-center gap-3 justify-end">
              <button
                onClick={() => {
                  setAddProviderDay(null);
                  setProviderToAdd('');
                }}
                className="px-4 py-2 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                Cancelar
              </button>
              <button
                disabled={!providerToAdd}
                onClick={() => {
                  const p = providers.find(p => p.id === providerToAdd);
                  if (p) {
                    const newOrderDays = Array.from(new Set([...(p.orderDays || []), addProviderDay]));
                    updateProviderDays(p.id, newOrderDays, p.deliveryDays || []);
                  }
                  setAddProviderDay(null);
                  setProviderToAdd('');
                }}
                className="px-4 py-2 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition"
                style={{ backgroundColor: branding?.primaryHex || undefined }}
              >
                Agregar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Agregar / Cambiar Foto de Tarjeta del Proveedor */}
      {photoModalProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Camera className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-900">Foto Visual de Tarjeta</h3>
                  <p className="text-[11px] text-slate-500 truncate">{photoModalProvider.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModalProvider(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Vista Previa de Tarjeta */}
            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
              {photoUrlInput ? (
                <img
                  src={photoUrlInput}
                  alt={photoModalProvider.name}
                  className="w-full h-44 object-cover"
                />
              ) : (
                <div className="h-40 flex flex-col items-center justify-center text-slate-400 gap-2 p-4 text-center">
                  <ImagePlus className="w-8 h-8 text-slate-300" />
                  <p className="text-xs font-semibold text-slate-500">
                    Sin foto cargada
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Subí una imagen para identificar rápido al proveedor en el tablero semanal
                  </p>
                </div>
              )}
              <div className="px-3 py-2 bg-white border-t border-slate-100">
                <p className="font-extrabold text-xs text-slate-900 break-words">
                  {photoModalProvider.name}
                </p>
              </div>
            </div>

            {/* Subir archivo */}
            <div className="space-y-3">
              <label className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{isUploadingPhoto ? 'Subiendo imagen...' : 'Subir Foto desde Dispositivo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={isUploadingPhoto}
                  onChange={handlePhotoFileChange}
                  className="hidden"
                />
              </label>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  O pegar URL de imagen (opcional):
                </label>
                <input
                  type="url"
                  value={photoUrlInput}
                  onChange={(e) => setPhotoUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              {photoModalProvider.logoUrl ? (
                <button
                  type="button"
                  disabled={isSavingPhoto || isUploadingPhoto}
                  onClick={() => handleSaveProviderPhoto('')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Quitar Foto</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPhotoModalProvider(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isSavingPhoto || isUploadingPhoto}
                  onClick={() => handleSaveProviderPhoto()}
                  className="px-5 py-2 text-xs font-extrabold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50 rounded-xl shadow-xs transition cursor-pointer"
                >
                  {isSavingPhoto ? 'Guardando...' : 'Guardar Foto'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isHelpOpen && (
        <ModuleHelpModal
          module="kanban"
          onClose={() => setIsHelpOpen(false)}
        />
      )}
    </div>
  );
};
