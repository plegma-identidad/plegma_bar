import React, { useMemo, useState } from 'react';
import {
  X,
  Utensils,
  User,
  CheckCircle2,
  AlertCircle,
  ShoppingBag,
  Truck,
  Users,
  Edit,
  ChevronDown,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { FormField, SelectInput, TextInput } from '../ui/Form';
import { centerCarouselItem } from '../../lib/carouselScroll';
import { SaleTypeConfig, RestaurantTableConfig, Client, SaleOrder } from '../../types';

interface NewComandaModalProps {
  saleTypes?: SaleTypeConfig[];
  tables?: RestaurantTableConfig[];
  clients?: Client[];
  existingOrders?: SaleOrder[];
  onClose: () => void;
  onSelectExistingOrder?: (order: SaleOrder) => void;
  onConfirmCreate: (payload: {
    saleTypeId: string;
    saleTypeName: string;
    clientId: string;
    clientName: string;
    tableId?: string;
    tableName?: string;
    deliveryAddress?: string;
  }) => void;
}

const extractDigits = (val?: string): number | null => {
  if (!val) return null;
  const m = val.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
};

const getTableSortNumber = (table: RestaurantTableConfig): number => {
  const num = extractDigits(table.number) ?? extractDigits(table.name) ?? extractDigits(table.id);
  return num !== null ? num : Number.MAX_SAFE_INTEGER;
};

export const NewComandaModal: React.FC<NewComandaModalProps> = ({
  saleTypes = [],
  tables = [],
  clients = [],
  existingOrders = [],
  onClose,
  onSelectExistingOrder,
  onConfirmCreate,
}) => {
  const safeClients = clients || [];
  const activeSaleTypes = useMemo(
    () => (saleTypes || []).filter((st) => st && st.active),
    [saleTypes]
  );
  const activeTables = useMemo(
    () =>
      (tables || [])
        .filter((t) => t && t.active)
        .slice()
        .sort((a, b) => {
          const numA = getTableSortNumber(a);
          const numB = getTableSortNumber(b);
          if (numA !== numB) return numA - numB;
          return (a.name || a.number || '').localeCompare(b.name || b.number || '', 'es', {
            numeric: true,
            sensitivity: 'base',
          });
        }),
    [tables]
  );

  // Preseleccionar Salón por defecto si existe (flujo más frecuente del mozo)
  const defaultSaleType =
    activeSaleTypes.find((st) => st.requiresTable || st.isSalonSale) || activeSaleTypes[0];

  const [selectedSaleTypeId, setSelectedSaleTypeId] = useState<string>(defaultSaleType?.id || '');
  const selectedSaleType =
    activeSaleTypes.find((st) => st.id === selectedSaleTypeId) || activeSaleTypes[0];

  const [sectorFilter, setSectorFilter] = useState<string>('Todos');
  const [tableStatusFilter, setTableStatusFilter] = useState<'all' | 'available' | 'occupied'>('all');
  const [showSalonClientPicker, setShowSalonClientPicker] = useState<boolean>(false);
  const sectorsContainerRef = React.useRef<HTMLDivElement>(null);
  const isDraggingSectorsRef = React.useRef<boolean>(false);
  const dragStartXRef = React.useRef<number>(0);
  const dragStartScrollLeftRef = React.useRef<number>(0);
  const hasDraggedSectorsRef = React.useRef<boolean>(false);
  const [isDraggingSectors, setIsDraggingSectors] = useState<boolean>(false);

  // Comprobar si una mesa ya tiene una comanda activa en curso
  const findExistingOrderForTable = useMemo(() => {
    const openOrders = (existingOrders || []).filter((o) => {
      if (!o) return false;
      const st = String(o.status || '').trim().toLowerCase();
      if (st === 'facturado' || st === 'cancelado' || st === 'cerrado' || st === 'anulado') {
        return false;
      }
      if (o.billingDetails && (o.billingDetails.billedAt || o.billingDetails.ticketNumber)) {
        return false;
      }
      return true;
    });

    return (table: RestaurantTableConfig): SaleOrder | undefined => {
      const tableDigits =
        extractDigits(table.number) ?? extractDigits(table.name) ?? extractDigits(table.id);

      return openOrders.find((o) => {
        if (o.tableId && o.tableId === table.id) return true;
        if (
          o.tableName &&
          table.name &&
          o.tableName.toLowerCase().trim() === table.name.toLowerCase().trim()
        ) {
          return true;
        }
        const orderDigits = extractDigits(o.tableName) ?? extractDigits(o.tableId);
        if (orderDigits !== null && tableDigits !== null && orderDigits === tableDigits) {
          return true;
        }
        return false;
      });
    };
  }, [existingOrders]);

  // Primera mesa libre por defecto (o primera mesa si todas están ocupadas)
  const firstFreeTable = useMemo(
    () => activeTables.find((t) => !findExistingOrderForTable(t)) || activeTables[0],
    [activeTables, findExistingOrderForTable]
  );

  const [tableId, setTableId] = useState<string>(firstFreeTable?.id || '');
  const [clientId, setClientId] = useState<string>(safeClients[0]?.id || '');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [error, setError] = useState<string>('');

  const selectedTable = activeTables.find((t) => t.id === tableId);
  const selectedClient = safeClients.find((c) => c.id === clientId) || safeClients[0];

  const existingTableOrder =
    selectedSaleType?.requiresTable && selectedTable
      ? findExistingOrderForTable(selectedTable)
      : undefined;

  const isDelivery = Boolean(
    selectedSaleType?.name?.toLowerCase().includes('delivery') ||
      selectedSaleType?.id === 'st-002'
  );

  // Sectores disponibles para filtro rápido de mesas
  const sectors = useMemo(() => {
    const set = new Set<string>();
    activeTables.forEach((t) => {
      const label = (t.siteName || '').trim();
      if (label) set.add(label);
    });
    return set.size > 1 ? ['Todos', ...Array.from(set)] : [];
  }, [activeTables]);

  const sectorTables = useMemo(() => {
    if (sectorFilter === 'Todos') return activeTables;
    return activeTables.filter((t) => (t.siteName || '').trim() === sectorFilter);
  }, [activeTables, sectorFilter]);

  const { availableCount, occupiedCount } = useMemo(() => {
    let available = 0;
    let occupied = 0;
    sectorTables.forEach((t) => {
      if (findExistingOrderForTable(t)) occupied += 1;
      else available += 1;
    });
    return { availableCount: available, occupiedCount: occupied };
  }, [sectorTables, findExistingOrderForTable]);

  const visibleTables = useMemo(() => {
    if (tableStatusFilter === 'available') {
      return sectorTables.filter((t) => !findExistingOrderForTable(t));
    }
    if (tableStatusFilter === 'occupied') {
      return sectorTables.filter((t) => Boolean(findExistingOrderForTable(t)));
    }
    return sectorTables;
  }, [sectorTables, tableStatusFilter, findExistingOrderForTable]);

  // Auto-cargar dirección del cliente al seleccionar canal Delivery o cambiar de cliente
  React.useEffect(() => {
    if (isDelivery && selectedClient) {
      setDeliveryAddress(selectedClient.address || '');
    }
  }, [clientId, isDelivery, selectedSaleTypeId, selectedClient]);

  // Scroll horizontal con rueda del mouse y arrastre (clic sostenido) en el carrusel de sectores
  React.useEffect(() => {
    const el = sectorsContainerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };

    const handleWindowMouseMove = (e: MouseEvent) => {
      if (!isDraggingSectorsRef.current) return;
      const dx = e.clientX - dragStartXRef.current;
      if (Math.abs(dx) > 4) {
        hasDraggedSectorsRef.current = true;
      }
      if (hasDraggedSectorsRef.current) {
        e.preventDefault();
        el.scrollLeft = dragStartScrollLeftRef.current - dx;
      }
    };

    const handleWindowMouseUp = () => {
      if (!isDraggingSectorsRef.current) return;
      isDraggingSectorsRef.current = false;
      el.style.scrollBehavior = '';
      setIsDraggingSectors(false);
      // Limpiar flag tras el evento click que se dispara inmediatamente después del mouseup
      setTimeout(() => {
        hasDraggedSectorsRef.current = false;
      }, 0);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);

    return () => {
      el.removeEventListener('wheel', handleWheel);
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [sectors.length, selectedSaleType?.requiresTable]);

  const handleSectorsMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = sectorsContainerRef.current;
    if (!el || e.button !== 0) return;
    isDraggingSectorsRef.current = true;
    hasDraggedSectorsRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartScrollLeftRef.current = el.scrollLeft;
    el.style.scrollBehavior = 'auto';
    setIsDraggingSectors(true);
  };

  // Mantener selección válida de mesa dentro del sector visible
  React.useEffect(() => {
    if (visibleTables.length === 0) return;
    if (!tableId || !visibleTables.some((t) => t.id === tableId)) {
      const nextFreeInSector =
        visibleTables.find((t) => !findExistingOrderForTable(t)) || visibleTables[0];
      setTableId(nextFreeInSector.id);
    }
  }, [visibleTables, tableId, findExistingOrderForTable]);

  const formatTableLabel = (table: RestaurantTableConfig) =>
    table.name ||
    (table.number.toLowerCase().startsWith('mesa') ? table.number : `Mesa ${table.number}`);

  const createOrderForTable = (targetTable?: RestaurantTableConfig) => {
    setError('');

    if (!selectedSaleType) {
      setError('Debe seleccionar un tipo de venta.');
      return;
    }

    const effectiveTable = targetTable || selectedTable;

    if (selectedSaleType.requiresTable && !effectiveTable) {
      setError(`El canal "${selectedSaleType.name}" requiere la asignación obligatoria de una mesa.`);
      return;
    }

    if (selectedSaleType.requiresClient && (!clientId || !clientId.trim())) {
      setError(`El canal "${selectedSaleType.name}" requiere la selección obligatoria de un cliente.`);
      return;
    }

    if (isDelivery && (!deliveryAddress || !deliveryAddress.trim())) {
      setError('Para comandas de tipo Delivery, la dirección de entrega es obligatoria.');
      return;
    }

    const formattedTableName =
      selectedSaleType.requiresTable && effectiveTable
        ? effectiveTable.name ||
          `${
            effectiveTable.number.toLowerCase().startsWith('mesa')
              ? effectiveTable.number
              : `Mesa ${effectiveTable.number}`
          } (${effectiveTable.siteName || 'Salón'})`
        : selectedSaleType.requiresTable
        ? 'Mesa 01'
        : undefined;

    onConfirmCreate({
      saleTypeId: selectedSaleType.id,
      saleTypeName: selectedSaleType.name,
      clientId: selectedClient ? selectedClient.id : 'cli-001',
      clientName: selectedClient ? selectedClient.name : 'Consumidor Final',
      tableId: selectedSaleType.requiresTable ? effectiveTable?.id : undefined,
      tableName: formattedTableName,
      deliveryAddress: isDelivery ? deliveryAddress.trim() : undefined,
    });
  };

  const handleSubmit = () => {
    if (existingTableOrder && onSelectExistingOrder) {
      onSelectExistingOrder(existingTableOrder);
      return;
    }
    createOrderForTable();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl max-w-xl w-full max-h-[90dvh] overflow-hidden flex flex-col border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-slate-900 text-white flex items-center justify-between gap-2 shadow-md shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shrink-0">
              <Utensils className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 block">
                Apertura Rápida
              </span>
              <h2 className="text-base sm:text-lg font-black tracking-tight leading-tight truncate">
                Nueva Comanda
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        {/* Selector rápido de modalidad (1 solo paso) */}
        <div className="px-4 sm:px-6 pt-3.5 pb-3 bg-slate-50 border-b border-slate-200 shrink-0">
          <div
            className={`grid gap-2 ${
              activeSaleTypes.length === 4
                ? 'grid-cols-2 sm:grid-cols-4'
                : activeSaleTypes.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-3'
            }`}
          >
            {activeSaleTypes.map((st) => {
              const isSelected = selectedSaleType?.id === st.id;
              const Icon = st.isSalonSale
                ? Utensils
                : st.name.toLowerCase().includes('delivery')
                ? Truck
                : ShoppingBag;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setSelectedSaleTypeId(st.id);
                    setError('');
                  }}
                  className={`py-2.5 px-2.5 rounded-2xl border text-center flex flex-col sm:flex-row items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-amber-500 bg-amber-500 text-slate-950 font-black shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700 font-bold'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-xs leading-tight truncate max-w-full">{st.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {selectedSaleType?.requiresTable ? (
            /* GRILLA VISUAL DE MESAS (Salón) */
            <div className="space-y-3.5">
              {/* Filtro de sectores: carrusel horizontal escroleable (arrastre, rueda y dedo) sin barra de scroll */}
              {sectors.length > 0 && (
                <div
                  ref={sectorsContainerRef}
                  onMouseDown={handleSectorsMouseDown}
                  className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth touch-pan-x select-none pb-0.5 ${
                    isDraggingSectors ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                >
                  {sectors.map((sec) => {
                    const active = sectorFilter === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={(e) => {
                          if (hasDraggedSectorsRef.current) {
                            e.preventDefault();
                            return;
                          }
                          setSectorFilter(sec);
                          centerCarouselItem(e.currentTarget);
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition ${
                          isDraggingSectors ? 'cursor-grabbing' : 'cursor-pointer'
                        } ${
                          active
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {sec}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Filtros interactivos de estado (Disponibles / Ocupadas) + selector de cliente */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      setTableStatusFilter((prev) => (prev === 'available' ? 'all' : 'available'))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition cursor-pointer ${
                      tableStatusFilter === 'available'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs font-black'
                        : 'bg-emerald-50/80 text-emerald-800 border-emerald-200 hover:bg-emerald-100 font-bold'
                    }`}
                    title="Filtrar solo mesas disponibles de este sector (clic de nuevo para ver todas)"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        tableStatusFilter === 'available' ? 'bg-white' : 'bg-emerald-500'
                      }`}
                    />
                    <span>Disponibles</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                        tableStatusFilter === 'available'
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-200/70 text-emerald-900'
                      }`}
                    >
                      {availableCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setTableStatusFilter((prev) => (prev === 'occupied' ? 'all' : 'occupied'))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition cursor-pointer ${
                      tableStatusFilter === 'occupied'
                        ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs font-black'
                        : 'bg-amber-50/80 text-amber-900 border-amber-200 hover:bg-amber-100 font-bold'
                    }`}
                    title="Filtrar solo mesas ocupadas de este sector (clic de nuevo para ver todas)"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        tableStatusFilter === 'occupied' ? 'bg-slate-950' : 'bg-amber-500'
                      }`}
                    />
                    <span>Ocupadas</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                        tableStatusFilter === 'occupied'
                          ? 'bg-slate-950/15 text-slate-950'
                          : 'bg-amber-200/70 text-amber-950'
                      }`}
                    >
                      {occupiedCount}
                    </span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSalonClientPicker((v) => !v)}
                  className="inline-flex items-center gap-1 text-slate-700 hover:text-amber-700 font-extrabold cursor-pointer"
                >
                  <User className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[140px]">
                    {selectedClient?.name || 'Consumidor Final'}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showSalonClientPicker ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {/* Selector opcional de cliente para Salón */}
              {showSalonClientPicker && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <FormField label="Asociar Cliente (opcional)">
                    <SelectInput
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      options={safeClients.map((c) => ({
                        value: c.id,
                        label: c.name,
                      }))}
                    />
                  </FormField>
                </div>
              )}

              {/* Grilla táctil de mesas */}
              {visibleTables.length === 0 ? (
                <div className="p-6 text-center rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-500 space-y-2">
                  <p>
                    {tableStatusFilter === 'occupied'
                      ? 'No hay mesas ocupadas en este sector.'
                      : tableStatusFilter === 'available'
                      ? 'No hay mesas disponibles en este sector.'
                      : 'No hay mesas activas configuradas en este sector.'}
                  </p>
                  {tableStatusFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setTableStatusFilter('all')}
                      className="px-3 py-1 rounded-xl bg-slate-900 text-white text-[11px] font-extrabold hover:bg-slate-800 transition cursor-pointer"
                    >
                      Ver todas las mesas del sector
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {visibleTables.map((t) => {
                    const activeOrderForTable = findExistingOrderForTable(t);
                    const isOccupied = Boolean(activeOrderForTable);
                    const isSelected = tableId === t.id;
                    const label = formatTableLabel(t);

                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          if (isOccupied && activeOrderForTable && onSelectExistingOrder) {
                            onSelectExistingOrder(activeOrderForTable);
                            return;
                          }
                          setTableId(t.id);
                          setError('');
                        }}
                        onDoubleClick={() => {
                          if (!isOccupied) {
                            createOrderForTable(t);
                          }
                        }}
                        className={`relative p-3 rounded-2xl border-2 text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2 ${
                          isOccupied
                            ? 'bg-amber-50/90 border-amber-400 hover:bg-amber-100/80 text-amber-950'
                            : isSelected
                            ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200 text-slate-950 shadow-sm'
                            : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30 text-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="font-black text-sm leading-tight truncate">{label}</span>
                          {isOccupied ? (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[9px] font-black uppercase shrink-0">
                              #{String(activeOrderForTable!.orderNumber).padStart(4, '0')}
                            </span>
                          ) : isSelected ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 mt-1 shrink-0" />
                          )}
                        </div>

                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
                            <span className="truncate">{t.siteName || 'Salón'}</span>
                            <span className="inline-flex items-center gap-1 shrink-0">
                              <Users className="w-3 h-3" />
                              {t.capacity}
                            </span>
                          </div>

                          {isOccupied && activeOrderForTable ? (
                            <div className="pt-1 border-t border-amber-200/80 flex items-center justify-between text-[10px] font-black text-amber-800">
                              <span>
                                {activeOrderForTable.items.length}{' '}
                                {activeOrderForTable.items.length === 1 ? 'ítem' : 'ítems'}
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-amber-900">
                                <Edit className="w-3 h-3" />
                                Editar
                              </span>
                            </div>
                          ) : (
                            <div className="pt-1 border-t border-slate-100 text-[10px] font-extrabold text-emerald-700">
                              {isSelected ? '✓ Seleccionada' : 'Disponible'}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* TAKE AWAY / DELIVERY */
            <div className="space-y-4">
              <FormField label="Asociar Cliente" required={selectedSaleType?.requiresClient}>
                <SelectInput
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  options={safeClients.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                />
              </FormField>

              {isDelivery && (
                <FormField label="Dirección y Datos de Entrega (Obligatorio)" required>
                  <TextInput
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Ej: Av. San Martín 450, Piso 2 B..."
                    required
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    * Se precarga la dirección habitual del cliente. Podés editarla para este pedido sin alterar su ficha.
                  </p>
                </FormField>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={onClose} className="shrink-0">
            Cancelar
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            leftIcon={
              existingTableOrder ? (
                <Edit className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )
            }
            className="whitespace-nowrap flex-1 sm:flex-none justify-center"
          >
            {existingTableOrder
              ? `Editar Comanda #${String(existingTableOrder.orderNumber).padStart(4, '0')}`
              : selectedSaleType?.requiresTable && selectedTable
              ? `Abrir ${formatTableLabel(selectedTable)}`
              : 'Iniciar Comanda'}
          </Button>
        </div>
      </div>
    </div>
  );
};
