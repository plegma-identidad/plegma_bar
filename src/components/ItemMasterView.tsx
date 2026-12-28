import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useCenters } from '../context/CenterContext';
import { Item, Provider } from '../types';
import { providersService } from '../services/providersService';
import { itemsService } from '../services/itemsService';
import { centerMastersService } from '../services/centerMastersService';
import {
  MasterReplicationPicker,
  ReplicationSelection,
  resolveReplicationCenterIds,
} from './centers/MasterReplicationPicker';
import { ModuleHelpModal } from './ui/ModuleHelpModal';
import { SelectInput } from './ui/Form';
import { SearchableSelect } from './ui/SearchableSelect';
import { ConfigManagerModal } from './ui/ConfigManagerModal';
import { ConfirmModal } from './ui/ConfirmModal';
import { StandardDataTable, Column } from './ui/DataTable';
import {
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  AlertTriangle,
  Edit2,
  CheckCircle2,
  Building2,
  TrendingUp,
  X,
  Settings,
  Trash2,
  HelpCircle,
  MapPin,
  Star,
  Calendar,
} from 'lucide-react';

interface FormProviderEntry {
  providerId: string;
  isPrimarySupplier: boolean;
  lastPurchasePrice?: number;
  supplierProductCode?: string;
}

export const ItemMasterView: React.FC = () => {
  const { 
    items, allItems, providers, allProviders, providerItems, addOrUpdateItem, addOrUpdateProvider, deleteItem, userRole,
    itemCategories, setItemCategories,
    itemSubcategories, setItemSubcategories,
    itemUnits, setItemUnits,
    priceHistory,
    refreshMasterExtensions,
  } = useApp();
  const { activeCenter, activeCenterId, defaultCenterId, allCenters } = useCenters();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [createdDateFrom, setCreatedDateFrom] = useState('');
  const [createdDateTo, setCreatedDateTo] = useState('');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [selectedItemDetail, setSelectedItemDetail] = useState<Item | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // New/Edit Item Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [formName, setFormName] = useState('');
  const [itemToDelete, setItemToDelete] = useState<Item | null>(null);
  const [formCategory, setFormCategory] = useState(itemCategories.find(c => c.active)?.name || 'Almacén');
  const [formSubcategory, setFormSubcategory] = useState(itemSubcategories.find(c => c.active)?.name || '');
  const [formBrand, setFormBrand] = useState('');
  const [formStorageUnit, setFormStorageUnit] = useState(itemUnits.find(c => c.active)?.name || 'kg');
  const [formPurchaseUnit, setFormPurchaseUnit] = useState(itemUnits.find(c => c.active)?.name || 'kg');
  const [formPackQty, setFormPackQty] = useState('20');
  const [formMinStock, setFormMinStock] = useState('20');
  const [formMaxStock, setFormMaxStock] = useState('100');
  const [formPrice, setFormPrice] = useState('1500');
  const [formLocation, setFormLocation] = useState('Depósito Seco');
  const [formProviders, setFormProviders] = useState<FormProviderEntry[]>([]);
  const [itemReplication, setItemReplication] = useState<ReplicationSelection>({
    mode: 'current',
    customCenterIds: [],
  });
  const [isSavingItem, setIsSavingItem] = useState(false);
  
  const [configModalType, setConfigModalType] = useState<'category' | 'subcategory' | 'unit' | null>(null);
  const [successModalInfo, setSuccessModalInfo] = useState<{ title: string; message: string } | null>(null);

  // Modal rápido para crear nuevo proveedor desde el insumo
  const [isNewProviderModalOpen, setIsNewProviderModalOpen] = useState(false);
  const [newProvName, setNewProvName] = useState('');
  const [newProvCommercialName, setNewProvCommercialName] = useState('');
  const [newProvRubro, setNewProvRubro] = useState('Almacén');
  const [newProvPhone, setNewProvPhone] = useState('');
  const [newProvWhatsapp, setNewProvWhatsapp] = useState('');
  const [newProvCuit, setNewProvCuit] = useState('');
  const [provReplication, setProvReplication] = useState<ReplicationSelection>({
    mode: 'current',
    customCenterIds: [],
  });
  const [isSavingProvider, setIsSavingProvider] = useState(false);


  const handleSaveDetailedProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProvName.trim()) return;
    setIsSavingProvider(true);
    try {
      const newProv: Provider = {
        id: 'prov-' + Date.now(),
        code: providersService.generateNextCode(allProviders),
        name: newProvName.trim(),
        commercialName: newProvCommercialName.trim() || newProvName.trim(),
        rubro: newProvRubro || formCategory || 'Almacén',
        phone: newProvPhone.trim() || undefined,
        whatsapp: newProvWhatsapp.trim() || undefined,
        cuit: newProvCuit.trim() || undefined,
        active: true,
      };
      const saved = await addOrUpdateProvider(newProv);
      if (saved) {
        const targetCenterIds = resolveReplicationCenterIds(
          provReplication,
          activeCenterId,
          defaultCenterId,
          allCenters
        );
        await centerMastersService.applyInitialExtension({
          entityType: 'providers',
          entityId: saved.id,
          allCenterIds: allCenters.filter((c) => c.active).map((c) => c.id),
          targetCenterIds,
        });
        await refreshMasterExtensions();
        setFormProviders((prev) => {
          if (prev.some((fp) => fp.providerId === saved.id)) return prev;
          return [
            ...prev,
            {
              providerId: saved.id,
              isPrimarySupplier: prev.length === 0,
            },
          ];
        });
      }
      setIsNewProviderModalOpen(false);
    } finally {
      setIsSavingProvider(false);
    }
  };

  const handleAddProviderToForm = (providerId: string) => {
    if (!providerId) return;
    setFormProviders((prev) => {
      if (prev.some((fp) => fp.providerId === providerId)) return prev;
      return [
        ...prev,
        {
          providerId,
          isPrimarySupplier: prev.length === 0,
        },
      ];
    });
  };

  const handleSetPrimaryProvider = (providerId: string) => {
    setFormProviders((prev) =>
      prev.map((fp) => ({
        ...fp,
        isPrimarySupplier: fp.providerId === providerId,
      }))
    );
  };

  const handleRemoveProviderFromForm = (providerId: string) => {
    setFormProviders((prev) => {
      const remaining = prev.filter((fp) => fp.providerId !== providerId);
      if (remaining.length > 0 && !remaining.some((fp) => fp.isPrimarySupplier)) {
        return remaining.map((fp, idx) => ({
          ...fp,
          isPrimarySupplier: idx === 0,
        }));
      }
      return remaining;
    });
  };

  const availableProviderOptions = providers
    .filter((p) => p.active !== false && !formProviders.some((fp) => fp.providerId === p.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    .map((p) => ({
      value: p.id,
      label: p.name,
      sublabel: [
        p.commercialName && p.commercialName !== p.name ? p.commercialName : '',
        p.rubro,
        p.code,
      ]
        .filter(Boolean)
        .join(' · '),
    }));

  const handleOpenNewItemModal = () => {
    setEditingItem(null);
    setSaveError(null);
    setFormName('');
    setFormCategory(itemCategories.find(c => c.active)?.name || 'Almacén');
    setFormSubcategory(itemSubcategories.find(c => c.active)?.name || '');
    setFormBrand('');
    setFormStorageUnit(itemUnits.find(c => c.active)?.name || 'kg');
    setFormPurchaseUnit(itemUnits.find(c => c.active)?.name || 'kg');
    setFormPackQty('1');
    setFormMinStock('');
    setFormMaxStock('');
    setFormPrice('');
    setFormLocation('');
    setFormProviders([]);
    setItemReplication({ mode: 'current', customCenterIds: [] });
    setIsModalOpen(true);
  };

  const handleEditItem = (item: Item) => {
    setEditingItem(item);
    setSaveError(null);
    setFormName(item.name);
    setFormCategory(item.category);
    setFormSubcategory(item.subcategory);
    setFormBrand(item.brand);
    setFormStorageUnit(item.storageUnit);
    setFormPurchaseUnit(item.purchaseUnit);
    setFormPackQty(item.packQuantity.toString());
    setFormMinStock(item.minStock.toString());
    setFormMaxStock(item.maxStock.toString());
    setFormPrice(item.currentPrice.toString());
    setFormLocation(item.location);

    // Cargar todos los proveedores activos del insumo, ordenando el principal primero
    const activeRels = providerItems
      .filter((pi) => pi.itemId === item.id && pi.active)
      .sort((a, b) => Number(Boolean(b.isPrimarySupplier)) - Number(Boolean(a.isPrimarySupplier)));

    let primaryAssigned = false;
    const normalizedFormProviders: FormProviderEntry[] = activeRels.map((rel, idx) => {
      const isPrimary = !primaryAssigned && (Boolean(rel.isPrimarySupplier) || idx === 0);
      if (isPrimary) primaryAssigned = true;
      return {
        providerId: rel.providerId,
        isPrimarySupplier: isPrimary,
        lastPurchasePrice: rel.lastPurchasePrice,
        supplierProductCode: rel.supplierProductCode,
      };
    });

    setFormProviders(normalizedFormProviders);

    setSelectedItemDetail(null); // close detail modal
    setIsModalOpen(true); // open edit form
  };

  const toLocalDateKey = (iso?: string): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const formatCreatedAt = (iso?: string): { date: string; time: string } | null => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return {
      date: d.toLocaleDateString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
      time: d.toLocaleTimeString('es-AR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
  };

  const categories = Array.from(new Set(items.map((i) => i.category)));

  const filteredItems = items.filter((item) => {
    if (selectedCategory !== 'todas' && item.category !== selectedCategory) return false;
    if (showLowStockOnly && item.currentStock >= item.minStock) return false;
    if (createdDateFrom || createdDateTo) {
      const itemDateKey = toLocalDateKey(item.createdAt);
      if (!itemDateKey) return false;
      if (createdDateFrom && itemDateKey < createdDateFrom) return false;
      if (createdDateTo && itemDateKey > createdDateTo) return false;
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = item.name.toLowerCase().includes(q) || item.brand.toLowerCase().includes(q);
      const matchCode = item.code.toLowerCase().includes(q);
      const formattedDate = formatCreatedAt(item.createdAt)?.date || '';
      const dateKey = toLocalDateKey(item.createdAt);
      const matchDate = formattedDate.includes(q) || dateKey.includes(q);
      if (!matchName && !matchCode && !matchDate) return false;
    }
    return true;
  });

  const itemColumns: Column<Item>[] = [
    {
      key: 'code',
      header: 'Código',
      sortable: true,
      render: (item) => <span className="font-mono font-bold text-slate-500">{item.code}</span>,
    },
    {
      key: 'name',
      header: 'Insumo / Marca',
      sortable: true,
      render: (item) => (
        <div>
          <span className="font-bold text-slate-900 block">{item.name}</span>
          <span className="text-[10px] text-slate-400">{item.brand}</span>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Categoría',
      sortable: true,
      render: (item) => <span className="text-slate-600">{item.category}</span>,
    },
    {
      key: 'location',
      header: 'Ubicación Depósito',
      sortable: true,
      render: (item) => <span className="text-slate-600">{item.location}</span>,
    },
    {
      key: 'currentStock',
      header: 'Stock Actual',
      sortable: true,
      align: 'center',
      render: (item) => {
        const isLow = item.currentStock < item.minStock;
        const isOut = item.currentStock === 0;
        return (
          <span
            className={`font-black px-2.5 py-0.5 rounded-full text-xs ${
              isOut
                ? 'bg-rose-100 text-rose-800'
                : isLow
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {item.currentStock} {item.storageUnit}
          </span>
        );
      },
    },
    {
      key: 'minStock',
      header: 'Mín / Máx',
      align: 'center',
      render: (item) => (
        <span className="text-slate-500">
          {item.minStock} / {item.maxStock} {item.storageUnit}
        </span>
      ),
    },
    {
      key: 'currentPrice',
      header: 'Precio Vigente',
      sortable: true,
      align: 'right',
      render: (item) => (
        <span className="font-black text-slate-900">
          $ {item.currentPrice.toLocaleString('es-AR')} / {item.storageUnit}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Fecha Creación',
      sortable: true,
      align: 'center',
      render: (item) => {
        const formatted = formatCreatedAt(item.createdAt);
        if (!formatted) {
          return <span className="text-slate-400">—</span>;
        }
        return (
          <div className="leading-tight whitespace-nowrap">
            <span className="font-mono font-semibold text-slate-700 block">{formatted.date}</span>
            <span className="font-mono text-[10px] text-slate-400">{formatted.time}</span>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Detalle',
      align: 'center',
      render: (item) => (
        <button
          type="button"
          onClick={() => setSelectedItemDetail(item)}
          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg transition cursor-pointer"
        >
          Ver Ficha
        </button>
      ),
    },
  ];

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || isSavingItem) return;

    setSaveError(null);

    const parsedPackQty = Number(formPackQty);
    const parsedMinStock = Number(formMinStock);
    const parsedMaxStock = Number(formMaxStock);
    const parsedPrice = Number(formPrice);

    const newItem: Item = {
      id: editingItem ? editingItem.id : 'item-' + Date.now(),
      code: editingItem ? editingItem.code : itemsService.generateNextCode(allItems),
      name: formName.trim(),
      description: formName.trim(),
      category: formCategory || itemCategories.find((c) => c.active)?.name || 'Almacén',
      subcategory: formSubcategory,
      brand: formBrand.trim() || 'Genérica',
      storageUnit: formStorageUnit || itemUnits.find((u) => u.active)?.name || 'un',
      purchaseUnit: formPurchaseUnit || itemUnits.find((u) => u.active)?.name || 'un',
      packQuantity: Number.isFinite(parsedPackQty) && parsedPackQty > 0 ? parsedPackQty : 1,
      location: formLocation.trim(),
      currentStock: editingItem
        ? editingItem.currentStock
        : Number.isFinite(parsedMinStock)
        ? parsedMinStock
        : 0,
      minStock: Number.isFinite(parsedMinStock) ? parsedMinStock : 0,
      maxStock: Number.isFinite(parsedMaxStock) ? parsedMaxStock : 0,
      currentPrice: Number.isFinite(parsedPrice) ? parsedPrice : 0,
      active: true,
    };

    const priceChanged = !editingItem || editingItem.currentPrice !== newItem.currentPrice;
    const providerRelationsPayload = formProviders.map((fp) => ({
      providerId: fp.providerId,
      supplierProductCode: fp.supplierProductCode || newItem.code,
      purchaseUnit: newItem.purchaseUnit,
      packQuantity: newItem.packQuantity,
      minStock: newItem.minStock,
      maxStock: newItem.maxStock,
      lastPurchasePrice:
        !priceChanged && fp.lastPurchasePrice !== undefined
          ? fp.lastPurchasePrice
          : newItem.currentPrice,
      isPrimarySupplier: fp.isPrimarySupplier,
      active: true,
    }));

    setIsSavingItem(true);
    try {
      const result = await addOrUpdateItem(newItem, providerRelationsPayload);

      if (!result.ok) {
        setSaveError(
          result.error ||
            'No se pudo guardar el insumo en la base de datos. Revisá los datos e intentá nuevamente.'
        );
        return;
      }

      if (!editingItem && result.item?.id) {
        const targetCenterIds = resolveReplicationCenterIds(
          itemReplication,
          activeCenterId,
          defaultCenterId,
          allCenters
        );
        await centerMastersService.applyInitialExtension({
          entityType: 'items',
          entityId: result.item.id,
          allCenterIds: allCenters.filter((c) => c.active).map((c) => c.id),
          targetCenterIds,
          primaryCenterId: activeCenterId && activeCenterId !== 'ALL' ? activeCenterId : defaultCenterId,
          itemDefaults: {
            currentStock: newItem.currentStock,
            minStock: newItem.minStock,
            maxStock: newItem.maxStock,
            location: newItem.location,
          },
        });
        await refreshMasterExtensions();
      }

      setIsModalOpen(false);
      setSuccessModalInfo({
        title: editingItem ? 'Insumo Modificado' : 'Insumo Registrado',
        message: editingItem
          ? `El insumo "${result.item?.name || newItem.name}" ha sido actualizado correctamente.`
          : `El insumo "${result.item?.name || newItem.name}" (${result.item?.code || newItem.code}) ha sido registrado correctamente.`,
      });
    } finally {
      setIsSavingItem(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex flex-wrap items-center gap-2">
            <Package className="w-6 h-6 text-orange-500" />
            <span>Maestro General de Insumos y Artículos</span>
            {activeCenter && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                <MapPin className="w-3 h-3 text-amber-600" />
                <span>Stock de: {activeCenter.name}</span>
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Catálogo compartido entre concesiones · El stock actual, mínimo y máximo corresponde solo a la concesión activa.
          </p>
        </div>

        {/* Controls: Botón Nuevo Insumo destacado + barra ordenada de filtros */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          {(userRole === 'admin' || userRole === 'compras') && (
            <button
              onClick={handleOpenNewItemModal}
              className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white font-bold text-xs hover:bg-orange-700 shadow-sm transition cursor-pointer whitespace-nowrap sm:order-last"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Insumo</span>
            </button>
          )}

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar insumo por nombre, código o fecha..."
            className="w-full sm:w-56 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full sm:w-auto">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="py-2 px-3 text-xs bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-700 focus:outline-none cursor-pointer shrink-0"
            >
              <option value="todas">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-700 shrink-0">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">Creación:</span>
              <input
                type="date"
                value={createdDateFrom}
                onChange={(e) => setCreatedDateFrom(e.target.value)}
                aria-label="Fecha de creación desde"
                title="Fecha de creación desde"
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
              />
              <span className="text-slate-400">–</span>
              <input
                type="date"
                value={createdDateTo}
                onChange={(e) => setCreatedDateTo(e.target.value)}
                aria-label="Fecha de creación hasta"
                title="Fecha de creación hasta"
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
              />
              {(createdDateFrom || createdDateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setCreatedDateFrom('');
                    setCreatedDateTo('');
                  }}
                  className="p-0.5 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                  title="Limpiar filtro de fecha"
                  aria-label="Limpiar filtro de fecha"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              onClick={() => setShowLowStockOnly(!showLowStockOnly)}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition border whitespace-nowrap shrink-0 cursor-pointer ${
                showLowStockOnly
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-slate-50 text-slate-700 border-slate-300'
              }`}
            >
              ⚠️ Bajo Mínimo
            </button>

            <button
              onClick={() => setIsHelpOpen(true)}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-slate-600 font-semibold text-xs hover:bg-slate-50 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Guía de Uso</span>
            </button>
          </div>
        </div>
      </div>

      {/* Item Table Grid */}
      <StandardDataTable
        data={filteredItems}
        columns={itemColumns}
        keyExtractor={(item) => item.id}
        emptyMessage="No se encontraron insumos para mostrar."
        pageSize={10}
        pageSizeOptions={[10]}
        maxBodyHeight="min(55vh, 480px)"
        hideScrollbar
      />

      {/* ITEM DETAIL MODAL */}
      {selectedItemDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 shadow-2xl w-full max-w-xl max-h-[90dvh] overflow-y-auto space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-mono text-slate-400 font-bold">
                  {selectedItemDetail.code}
                </span>
                <h3 className="font-black text-lg text-slate-900">{selectedItemDetail.name}</h3>
              </div>
              <button
                onClick={() => setSelectedItemDetail(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl">
                <span className="text-slate-400 block font-medium">Categoría:</span>
                <span className="font-bold text-slate-900">{selectedItemDetail.category}</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl">
                <span className="text-slate-400 block font-medium">Subrubro:</span>
                <span className="font-bold text-slate-900">{selectedItemDetail.subcategory || '-'}</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl">
                <span className="text-slate-400 block font-medium">Marca:</span>
                <span className="font-bold text-slate-900">{selectedItemDetail.brand}</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl">
                <span className="text-slate-400 block font-medium">Ubicación Depósito:</span>
                <span className="font-bold text-slate-900">{selectedItemDetail.location}</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl">
                <span className="text-slate-400 block font-medium">Unidad de Compra:</span>
                <span className="font-bold text-slate-900">{selectedItemDetail.purchaseUnit}</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl">
                <span className="text-slate-400 block font-medium">Cantidad Disponible:</span>
                <span className={`font-black ${selectedItemDetail.currentStock <= selectedItemDetail.minStock ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {selectedItemDetail.currentStock} {selectedItemDetail.storageUnit}
                </span>
              </div>
              {formatCreatedAt(selectedItemDetail.createdAt) && (
                <div className="bg-slate-50 p-3 rounded-xl col-span-2 flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Fecha de Creación:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {formatCreatedAt(selectedItemDetail.createdAt)?.date} · {formatCreatedAt(selectedItemDetail.createdAt)?.time}
                  </span>
                </div>
              )}
            </div>

            {/* Providers for this item */}
            <div className="pt-2 border-t border-slate-100">
              <h4 className="font-bold text-xs text-slate-700 mb-2">Proveedores Habilitados:</h4>
              <div className="space-y-1.5 text-xs">
                {(() => {
                  const detailProviders = providerItems
                    .filter((pi) => pi.itemId === selectedItemDetail.id && pi.active)
                    .sort((a, b) => Number(Boolean(b.isPrimarySupplier)) - Number(Boolean(a.isPrimarySupplier)));

                  if (detailProviders.length === 0) {
                    return (
                      <p className="text-slate-400 italic">
                        No hay proveedores habilitados para este insumo.
                      </p>
                    );
                  }

                  return detailProviders.map((pi) => {
                    const p = providers.find((prov) => prov.id === pi.providerId);
                    return (
                      <div
                        key={pi.id}
                        className={`p-2.5 rounded-xl flex items-center justify-between gap-2 border ${
                          pi.isPrimarySupplier
                            ? 'bg-amber-50/70 border-amber-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-slate-900 truncate">
                            {p?.name || 'Proveedor'}
                          </span>
                          {pi.isPrimarySupplier ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold shrink-0">
                              <Star className="w-2.5 h-2.5 fill-current" />
                              Principal
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold shrink-0">
                              Secundario
                            </span>
                          )}
                        </div>
                        <span className="font-extrabold text-orange-600 shrink-0">
                          $ {pi.lastPurchasePrice.toLocaleString('es-AR')}
                        </span>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <h4 className="font-bold text-xs text-slate-700 mb-2">Historial de Precios / Ingresos:</h4>
              <div className="max-h-32 overflow-y-auto space-y-1.5 text-xs pr-1">
                {priceHistory.filter(ph => ph.itemId === selectedItemDetail.id).length === 0 ? (
                  <p className="text-slate-400 italic">No hay registros de cambios de precio para este insumo.</p>
                ) : (
                  priceHistory.filter(ph => ph.itemId === selectedItemDetail.id).map(ph => {
                    const p = providers.find((prov) => prov.id === ph.providerId);
                    const providerName = p?.name || (ph.providerId === 'manual' ? 'Edición Manual' : 'Desconocido');
                    return (
                      <div key={ph.id} className="p-2 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-200">
                        <div>
                          <span className="font-bold text-slate-900 block">{new Date(ph.date).toLocaleDateString('es-AR')}</span>
                          <span className="text-[10px] text-slate-500 block">{providerName}</span>
                          {ph.quantity && <span className="text-[10px] font-bold text-amber-600 block">Ingresó: {ph.quantity}</span>}
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block line-through">${ph.oldPrice.toLocaleString('es-AR')}</span>
                          <span className="font-black text-emerald-600">${ph.newPrice.toLocaleString('es-AR')}</span>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setItemToDelete(selectedItemDetail)}
                className="flex items-center gap-1.5 px-4 py-2 bg-rose-100 text-rose-700 font-bold text-xs rounded-xl hover:bg-rose-200 mr-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar
              </button>
              <button
                onClick={() => handleEditItem(selectedItemDetail)}
                className="px-5 py-2 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl hover:bg-slate-200"
              >
                Editar
              </button>
              <button
                onClick={() => setSelectedItemDetail(null)}
                className="px-5 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl hover:bg-slate-800"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NEW ITEM MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveItem}
            className="bg-white rounded-3xl p-6 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto no-scrollbar space-y-4 border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-900">{editingItem ? 'Editar Insumo' : 'Registrar Nuevo Insumo'}</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {saveError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">No se pudo guardar el insumo</span>
                  <span className="text-[11px]">{saveError}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Nombre del Insumo:</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ej.: Mozzarella Barra 4kg"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Categoría / Rubro:</label>
                <div className="flex gap-2">
                  <SelectInput
                    options={itemCategories.filter(c => c.active).map(c => ({ value: c.name, label: c.name }))}
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="flex-1"
                  />
                  <button type="button" onClick={() => setConfigModalType('category')} className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl">
                    <Settings className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Subrubro:</label>
                <div className="flex gap-2">
                  <SelectInput
                    options={itemSubcategories.filter(c => c.active).map(c => ({ value: c.name, label: c.name }))}
                    value={formSubcategory}
                    onChange={(e) => setFormSubcategory(e.target.value)}
                    className="flex-1"
                  />
                  <button type="button" onClick={() => setConfigModalType('subcategory')} className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl">
                    <Settings className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Marca:</label>
                <input
                  type="text"
                  value={formBrand}
                  onChange={(e) => setFormBrand(e.target.value)}
                  placeholder="Ej.: La Serenísima"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Unidad de Medida para Recetas:</label>
                <div className="flex gap-2">
                  <SelectInput
                    options={itemUnits.filter(c => c.active).map(c => ({ value: c.name, label: c.name }))}
                    value={formStorageUnit}
                    onChange={(e) => setFormStorageUnit(e.target.value)}
                    className="flex-1"
                  />
                  <button type="button" onClick={() => setConfigModalType('unit')} className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl">
                    <Settings className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Unidad de Compra:</label>
                <div className="flex gap-2">
                  <SelectInput
                    options={itemUnits.filter(c => c.active).map(c => ({ value: c.name, label: c.name }))}
                    value={formPurchaseUnit}
                    onChange={(e) => setFormPurchaseUnit(e.target.value)}
                    className="flex-1"
                  />
                  <button type="button" onClick={() => setConfigModalType('unit')} className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl">
                    <Settings className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Cantidad por Unidad de Compra (Empaque):</label>
                <input
                  type="number"
                  value={formPackQty}
                  onChange={(e) => setFormPackQty(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Stock Mínimo:</label>
                <input
                  type="number"
                  value={formMinStock}
                  onChange={(e) => setFormMinStock(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Stock Máximo:</label>
                <input
                  type="number"
                  value={formMaxStock}
                  onChange={(e) => setFormMaxStock(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Precio Referencia ($):</label>
                <input
                  type="number"
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Ubicación / Depósito:</label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="Ej.: Depósito Seco"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="col-span-2 space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-700">Proveedores del Insumo:</label>
                  <button
                    type="button"
                    onClick={() => {
                      setNewProvName('');
                      setNewProvCommercialName('');
                      setNewProvRubro(formCategory || 'Almacén');
                      setNewProvPhone('');
                      setNewProvWhatsapp('');
                      setNewProvCuit('');
                      setProvReplication({ mode: 'current', customCenterIds: [] });
                      setIsNewProviderModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200 hover:border-orange-300 rounded-lg text-[11px] font-bold transition shadow-2xs cursor-pointer"
                    title="Crear nuevo proveedor"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Nuevo Proveedor</span>
                  </button>
                </div>

                <SearchableSelect
                  options={availableProviderOptions}
                  value=""
                  onChange={(val) => {
                    if (val) handleAddProviderToForm(val);
                  }}
                  placeholder={
                    availableProviderOptions.length > 0
                      ? 'Buscar y agregar proveedor existente...'
                      : 'Todos los proveedores activos ya están agregados'
                  }
                  searchPlaceholder="Buscar proveedor por nombre, rubro o código..."
                  disabled={availableProviderOptions.length === 0}
                  className="w-full"
                />

                {formProviders.length === 0 ? (
                  <div className="p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-[11px] text-slate-500 text-center">
                    Sin proveedores asignados. Buscá uno arriba o creá uno nuevo para asociarlo a este insumo.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {formProviders.map((entry) => {
                      const prov = providers.find((p) => p.id === entry.providerId);
                      return (
                        <div
                          key={entry.providerId}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                            entry.isPrimarySupplier
                              ? 'bg-amber-50/80 border-amber-300'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-slate-900 block truncate">
                              {prov?.name || 'Proveedor'}
                            </span>
                            {(prov?.rubro || prov?.code) && (
                              <span className="text-[10px] text-slate-500 block truncate">
                                {[prov?.rubro, prov?.code].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {entry.isPrimarySupplier ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-extrabold shadow-2xs">
                                <Star className="w-3 h-3 fill-current" />
                                <span>Principal</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSetPrimaryProvider(entry.providerId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-800 border border-slate-300 hover:border-amber-300 text-[11px] font-bold transition cursor-pointer"
                                title="Marcar como proveedor principal"
                              >
                                <Star className="w-3 h-3" />
                                <span>Hacer Principal</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleRemoveProviderFromForm(entry.providerId)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title="Quitar proveedor del insumo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-[10px] text-slate-500">
                  Podés agregar varios proveedores habilitados y definir cuál es el principal (solo uno puede ser Principal).
                </p>
              </div>
            </div>

            {!editingItem && (
              <MasterReplicationPicker
                entityLabel="insumo"
                allCenters={allCenters}
                activeCenterId={activeCenterId}
                defaultCenterId={defaultCenterId}
                value={itemReplication}
                onChange={setItemReplication}
              />
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-slate-100 font-bold text-xs rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingItem}
                className="px-5 py-2 bg-orange-600 text-white font-extrabold text-xs rounded-xl hover:bg-orange-700 disabled:opacity-50"
              >
                {isSavingItem
                  ? 'Guardando...'
                  : editingItem
                  ? 'Guardar Cambios'
                  : 'Guardar Insumo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUBMODAL RÁPIDO PARA CREAR PROVEEDOR EN CALIENTE */}
      {isNewProviderModalOpen && (
        <div className="fixed inset-0 z-60 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDetailedProvider}
            className="bg-white rounded-3xl p-6 shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto space-y-4 border border-slate-200 animate-fadeIn"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-orange-600" />
                <span>Crear Nuevo Proveedor</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsNewProviderModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Al guardar, el proveedor se registrará en el sistema y quedará automáticamente seleccionado para este insumo.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Nombre / Razón Social <span className="text-red-500">*</span>:
                </label>
                <input
                  type="text"
                  required
                  value={newProvName}
                  onChange={(e) => setNewProvName(e.target.value)}
                  placeholder="Ej.: Distribuidora Mayorista Sur"
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Nombre Comercial (opcional):</label>
                <input
                  type="text"
                  value={newProvCommercialName}
                  onChange={(e) => setNewProvCommercialName(e.target.value)}
                  placeholder="Ej.: Mayorista Sur"
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Rubro:</label>
                  <input
                    type="text"
                    value={newProvRubro}
                    onChange={(e) => setNewProvRubro(e.target.value)}
                    placeholder="Ej.: Almacén, Carnes..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">CUIT (opcional):</label>
                  <input
                    type="text"
                    value={newProvCuit}
                    onChange={(e) => setNewProvCuit(e.target.value)}
                    placeholder="30-XXXXXXXX-X"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Teléfono:</label>
                  <input
                    type="text"
                    value={newProvPhone}
                    onChange={(e) => setNewProvPhone(e.target.value)}
                    placeholder="Ej.: 11 4000-0000"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">WhatsApp:</label>
                  <input
                    type="text"
                    value={newProvWhatsapp}
                    onChange={(e) => setNewProvWhatsapp(e.target.value)}
                    placeholder="Ej.: 5491140000000"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
            </div>

            <MasterReplicationPicker
              entityLabel="proveedor"
              allCenters={allCenters}
              activeCenterId={activeCenterId}
              defaultCenterId={defaultCenterId}
              value={provReplication}
              onChange={setProvReplication}
            />

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsNewProviderModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
              >
                Volver al Insumo
              </button>
              <button
                type="submit"
                disabled={isSavingProvider || !newProvName.trim()}
                className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl shadow disabled:opacity-50 flex items-center gap-1.5"
              >
                <Building2 className="w-4 h-4" />
                <span>{isSavingProvider ? 'Guardando...' : 'Guardar y Seleccionar'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CONFIG MANAGER MODAL */}
      {configModalType && (
        <ConfigManagerModal
          title={
            configModalType === 'category' ? 'Rubros' :
            configModalType === 'subcategory' ? 'Subrubros' : 'Unidades'
          }
          options={
            configModalType === 'category' ? itemCategories :
            configModalType === 'subcategory' ? itemSubcategories : itemUnits
          }
          onClose={() => setConfigModalType(null)}
          onUpdate={(newOptions) => {
            if (configModalType === 'category') setItemCategories(newOptions);
            else if (configModalType === 'subcategory') setItemSubcategories(newOptions);
            else setItemUnits(newOptions);
          }}
        />
      )}

      {/* CONFIRM DELETE MODAL */}
      <ConfirmModal
        isOpen={itemToDelete !== null}
        title="Eliminar Insumo"
        message={`¿Estás seguro que deseas eliminar el insumo "${itemToDelete?.name}"? Esta acción no se puede deshacer y eliminará su asociación con los proveedores.`}
        confirmText="Sí, Eliminar"
        cancelText="Cancelar"
        onConfirm={() => {
          if (itemToDelete) {
            deleteItem(itemToDelete.id);
            setSelectedItemDetail(null);
            setItemToDelete(null);
            setSuccessModalInfo({
              title: 'Insumo Eliminado',
              message: `El insumo "${itemToDelete.name}" fue eliminado correctamente.`
            });
          }
        }}
        onCancel={() => setItemToDelete(null)}
      />

      {/* SUCCESS MODAL */}
      <ConfirmModal
        isOpen={successModalInfo !== null}
        title={successModalInfo?.title || ''}
        message={successModalInfo?.message || ''}
        type="success"
        confirmText="Aceptar"
        showCancel={false}
        onConfirm={() => setSuccessModalInfo(null)}
        onCancel={() => setSuccessModalInfo(null)}
      />

      {isHelpOpen && (
        <ModuleHelpModal
          module="ingredients"
          onClose={() => setIsHelpOpen(false)}
        />
      )}
    </div>
  );
};
