import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Truck,
  X,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useCenters } from '../../context/CenterContext';
import { stockTransfersService } from '../../services/stockTransfersService';
import { StockTransfer, StockTransferStatus } from '../../types';

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
  }).format(n);

const fmtDate = (iso?: string) => {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

interface DraftTransferLine {
  itemId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  availableStock: number;
  quantitySent: number;
  unitCost: number;
}

export const StockTransfersView: React.FC = () => {
  const { items, showToast } = useApp();
  const { appUser, canEditModule } = useAuth();
  const { allCenters, accessibleCenters, activeCenterId, activeCenter, isAdminProfile } =
    useCenters();

  const canOperate = Boolean(appUser?.isSuperAdmin || canEditModule('traslados') || canEditModule('items'));
  const activeCentersList = useMemo(() => allCenters.filter((c) => c.active), [allCenters]);

  const centerNameById = useMemo(() => {
    const map = new Map<string, string>();
    allCenters.forEach((c) => map.set(c.id, `${c.code} · ${c.name}`));
    return map;
  }, [allCenters]);

  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'Todos' | StockTransferStatus>('Todos');
  const [directionFilter, setDirectionFilter] = useState<'todos' | 'salientes' | 'entrantes'>('todos');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal Nuevo Traslado
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [fromCenterId, setFromCenterId] = useState<string>('');
  const [toCenterId, setToCenterId] = useState<string>('');
  const [originStockMap, setOriginStockMap] = useState<Record<string, number>>({});
  const [loadingOriginStock, setLoadingOriginStock] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [draftQty, setDraftQty] = useState<string>('1');
  const [draftLines, setDraftLines] = useState<DraftTransferLine[]>([]);
  const [draftNotes, setDraftNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal Confirmar Recepción (Paso 2)
  const [receivingTransfer, setReceivingTransfer] = useState<StockTransfer | null>(null);
  const [receivedQtys, setReceivedQtys] = useState<Record<string, string>>({});
  const [isReceiving, setIsReceiving] = useState(false);

  // Modal Anular Traslado
  const [cancellingTransfer, setCancellingTransfer] = useState<StockTransfer | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  const loadTransfers = async () => {
    setIsLoading(true);
    try {
      const data = await stockTransfersService.getTransfers({
        centerId: activeCenterId,
        accessibleCenterIds: accessibleCenters.map((c) => c.id),
      });
      setTransfers(data);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTransfers();
  }, [activeCenterId, accessibleCenters.length]);

  // Cargar stock del centro origen cuando se abre el modal o cambia el origen
  useEffect(() => {
    if (!isNewModalOpen || !fromCenterId) return;
    let mounted = true;
    setLoadingOriginStock(true);
    stockTransfersService.getCenterStockMap(fromCenterId).then((map) => {
      if (mounted) {
        setOriginStockMap(map);
        setDraftLines((prev) =>
          prev.map((l) => ({ ...l, availableStock: map[l.itemId] ?? 0 }))
        );
        setLoadingOriginStock(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, [isNewModalOpen, fromCenterId]);

  const openNewTransferModal = () => {
    const defaultFrom =
      activeCenterId && activeCenterId !== 'ALL'
        ? activeCenterId
        : activeCentersList[0]?.id || '';
    const defaultTo =
      activeCentersList.find((c) => c.id !== defaultFrom)?.id || '';

    setFromCenterId(defaultFrom);
    setToCenterId(defaultTo);
    setDraftLines([]);
    setDraftNotes('');
    setItemSearch('');
    setSelectedItemId('');
    setDraftQty('1');
    setIsNewModalOpen(true);
  };

  const filteredCatalogItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return (items || [])
      .filter((it) => it.active !== false)
      .filter((it) => {
        if (!q) return true;
        return (
          it.name.toLowerCase().includes(q) ||
          (it.code || '').toLowerCase().includes(q) ||
          (it.category || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 50);
  }, [items, itemSearch]);

  const handleAddDraftLine = (targetItemId?: string) => {
    const id = targetItemId || selectedItemId;
    const item = items.find((i) => i.id === id);
    if (!item) {
      showToast('Seleccioná una materia prima.', 'warning');
      return;
    }
    const qty = Number(draftQty.replace(',', '.'));
    if (Number.isNaN(qty) || qty <= 0) {
      showToast('Ingresá una cantidad mayor a 0.', 'warning');
      return;
    }

    const available = originStockMap[item.id] ?? 0;

    setDraftLines((prev) => {
      const existing = prev.find((l) => l.itemId === item.id);
      if (existing) {
        return prev.map((l) =>
          l.itemId === item.id ? { ...l, quantitySent: l.quantitySent + qty } : l
        );
      }
      return [
        ...prev,
        {
          itemId: item.id,
          itemCode: item.code || '',
          itemName: item.name,
          unit: item.storageUnit || 'un',
          availableStock: available,
          quantitySent: qty,
          unitCost: Number(item.currentPrice) || 0,
        },
      ];
    });

    setSelectedItemId('');
    setItemSearch('');
    setDraftQty('1');
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromCenterId || !toCenterId || fromCenterId === toCenterId) {
      showToast('Seleccioná concesiones de origen y destino distintas.', 'warning');
      return;
    }
    if (draftLines.length === 0) {
      showToast('Agregá al menos un insumo para trasladar.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await stockTransfersService.createTransfer({
        fromCenterId,
        fromCenterName: centerNameById.get(fromCenterId) || 'Origen',
        toCenterId,
        toCenterName: centerNameById.get(toCenterId) || 'Destino',
        notes: draftNotes,
        sentByUserId: appUser?.id,
        sentByUserName: appUser?.name || appUser?.email || 'Usuario',
        items: draftLines.map((l) => ({
          itemId: l.itemId,
          itemCode: l.itemCode,
          itemName: l.itemName,
          unit: l.unit,
          quantitySent: l.quantitySent,
          unitCost: l.unitCost,
        })),
      });

      if (!res.success) {
        showToast(res.message, 'danger');
        return;
      }

      showToast(res.message, 'success');
      setIsNewModalOpen(false);
      await loadTransfers();
    } finally {
      setIsSubmitting(false);
    }
  };

  const openReceiveModal = (transfer: StockTransfer) => {
    const initial: Record<string, string> = {};
    transfer.items.forEach((it) => {
      initial[it.id] = String(it.quantitySent);
    });
    setReceivedQtys(initial);
    setReceivingTransfer(transfer);
  };

  const handleConfirmReceive = async () => {
    if (!receivingTransfer) return;
    setIsReceiving(true);
    try {
      const parsedMap: Record<string, number> = {};
      receivingTransfer.items.forEach((it) => {
        const val = Number((receivedQtys[it.id] ?? String(it.quantitySent)).replace(',', '.'));
        parsedMap[it.id] = Number.isNaN(val) ? it.quantitySent : Math.max(0, val);
      });

      const res = await stockTransfersService.receiveTransfer({
        transfer: receivingTransfer,
        fromCenterName: centerNameById.get(receivingTransfer.fromCenterId) || 'Origen',
        toCenterName: centerNameById.get(receivingTransfer.toCenterId) || 'Destino',
        receivedByUserId: appUser?.id,
        receivedByUserName: appUser?.name || appUser?.email || 'Usuario',
        receivedQuantities: parsedMap,
      });

      if (!res.success) {
        showToast(res.message, 'danger');
        return;
      }

      showToast(res.message, 'success');
      setReceivingTransfer(null);
      await loadTransfers();
    } finally {
      setIsReceiving(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancellingTransfer) return;
    setIsCancelling(true);
    try {
      const res = await stockTransfersService.cancelTransfer({
        transfer: cancellingTransfer,
        fromCenterName: centerNameById.get(cancellingTransfer.fromCenterId) || 'Origen',
        toCenterName: centerNameById.get(cancellingTransfer.toCenterId) || 'Destino',
        cancelledByUserName: appUser?.name || appUser?.email || 'Usuario',
        reason: cancelReason,
      });

      if (!res.success) {
        showToast(res.message, 'danger');
        return;
      }

      showToast(res.message, 'warning');
      setCancellingTransfer(null);
      setCancelReason('');
      await loadTransfers();
    } finally {
      setIsCancelling(false);
    }
  };

  const filteredTransfers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transfers.filter((t) => {
      if (statusFilter !== 'Todos' && t.status !== statusFilter) return false;
      if (activeCenterId && activeCenterId !== 'ALL') {
        if (directionFilter === 'salientes' && t.fromCenterId !== activeCenterId) return false;
        if (directionFilter === 'entrantes' && t.toCenterId !== activeCenterId) return false;
      }
      if (q) {
        const fromName = (centerNameById.get(t.fromCenterId) || '').toLowerCase();
        const toName = (centerNameById.get(t.toCenterId) || '').toLowerCase();
        const matchNum = String(t.transferNumber).includes(q);
        const matchItem = t.items.some((i) => i.itemName.toLowerCase().includes(q));
        const matchUser = (t.sentByUserName || '').toLowerCase().includes(q);
        if (!fromName.includes(q) && !toName.includes(q) && !matchNum && !matchItem && !matchUser) {
          return false;
        }
      }
      return true;
    });
  }, [transfers, statusFilter, directionFilter, searchQuery, activeCenterId, centerNameById]);

  const inTransitCount = transfers.filter((t) => t.status === 'En tránsito').length;
  const incomingPendingCount = transfers.filter(
    (t) =>
      t.status === 'En tránsito' &&
      activeCenterId &&
      activeCenterId !== 'ALL' &&
      t.toCenterId === activeCenterId
  ).length;
  const receivedCount = transfers.filter((t) => t.status === 'Recibido').length;
  const totalMovedValue = transfers
    .filter((t) => t.status !== 'Anulado')
    .reduce((acc, t) => acc + t.estimatedTotalCost, 0);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <span>Traslados de Materias Primas entre Concesiones</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Flujo en 2 pasos (Envío descuenta en Origen → Recepción suma en Destino) con trazabilidad completa por centro.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadTransfers}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          {canOperate && activeCentersList.length >= 2 && (
            <button
              type="button"
              onClick={openNewTransferModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Traslado</span>
            </button>
          )}
        </div>
      </div>

      {activeCentersList.length < 2 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Necesitás al menos 2 concesiones activas para registrar traslados de mercadería entre centros.
          </span>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">
            En Tránsito
          </span>
          <p className="text-2xl font-black text-amber-600 mt-1">{inTransitCount}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {incomingPendingCount > 0
              ? `${incomingPendingCount} por recibir en ${activeCenter?.code || 'tu centro'}`
              : 'Pendientes de recepción'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
            Recibidos
          </span>
          <p className="text-2xl font-black text-emerald-600 mt-1">{receivedCount}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Stock acreditado en destino</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
            Movimientos Totales
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">{transfers.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Historial trazable</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
            Valorizado Trasladado
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">{fmt(totalMovedValue)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Costo estimado de insumos</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['Todos', 'En tránsito', 'Recibido', 'Anulado'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}

          {activeCenterId && activeCenterId !== 'ALL' && (
            <select
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 focus:outline-none focus:border-[#e84b73]"
            >
              <option value="todos">Enviados y Recibidos</option>
              <option value="entrantes">Solo Entrantes ({activeCenter?.code})</option>
              <option value="salientes">Solo Salientes ({activeCenter?.code})</option>
            </select>
          )}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar #, concesión, insumo o responsable..."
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
      </div>

      {/* Lista de Traslados */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 text-xs">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#e84b73]" />
          Cargando traslados...
        </div>
      ) : filteredTransfers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <Truck className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-extrabold text-slate-700">Sin traslados registrados</p>
          <p className="text-xs text-slate-500">
            Creá un traslado para mover materias primas entre concesiones manteniendo el stock al día.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTransfers.map((tr) => {
            const fromLabel = centerNameById.get(tr.fromCenterId) || tr.fromCenterId;
            const toLabel = centerNameById.get(tr.toCenterId) || tr.toCenterId;
            const isInTransit = tr.status === 'En tránsito';
            const canReceiveThis =
              isInTransit &&
              canOperate &&
              (isAdminProfile ||
                activeCenterId === tr.toCenterId ||
                accessibleCenters.some((c) => c.id === tr.toCenterId));
            const canCancelThis =
              isInTransit &&
              canOperate &&
              (isAdminProfile || activeCenterId === tr.fromCenterId);

            return (
              <div
                key={tr.id}
                className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-2xs space-y-3.5 ${
                  isInTransit ? 'border-amber-300 ring-1 ring-amber-100' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-black text-sm text-slate-900">
                        TR-{String(tr.transferNumber).padStart(4, '0')}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                          tr.status === 'Recibido'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : tr.status === 'Anulado'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}
                      >
                        {tr.status === 'Recibido' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : tr.status === 'Anulado' ? (
                          <XCircle className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {tr.status}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        Valorizado: <strong className="text-slate-800">{fmt(tr.estimatedTotalCost)}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-xs font-bold text-slate-800">
                      <span className="px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200">
                        Origen: {fromLabel}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#e84b73] shrink-0" />
                      <span className="px-2.5 py-1 rounded-xl bg-rose-50 text-[#e84b73] border border-rose-200">
                        Destino: {toLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canReceiveThis && (
                      <button
                        type="button"
                        onClick={() => openReceiveModal(tr)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs transition cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirmar Recepción</span>
                      </button>
                    )}

                    {canCancelThis && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancellingTransfer(tr);
                          setCancelReason('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Anular</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Detalle de ítems */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {tr.items.map((it) => (
                    <div
                      key={it.id}
                      className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 truncate">{it.itemName}</p>
                        <p className="text-[10px] text-slate-500">
                          {it.itemCode ? `${it.itemCode} · ` : ''}
                          {fmt(it.unitCost)} / {it.unit}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono font-black text-slate-900">
                          {it.quantitySent} {it.unit}
                        </span>
                        {tr.status === 'Recibido' &&
                          it.quantityReceived != null &&
                          it.quantityReceived !== it.quantitySent && (
                            <span className="block text-[10px] font-extrabold text-amber-700">
                              Recib: {it.quantityReceived} {it.unit}
                            </span>
                          )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Trazabilidad de responsables y observaciones */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      Enviado por <strong className="text-slate-700">{tr.sentByUserName || '—'}</strong> ·{' '}
                      {fmtDate(tr.sentAt)}
                    </span>
                    {tr.status === 'Recibido' && (
                      <span className="text-emerald-700">
                        Recibido por <strong>{tr.receivedByUserName || '—'}</strong> ·{' '}
                        {fmtDate(tr.receivedAt)}
                      </span>
                    )}
                    {tr.status === 'Anulado' && (
                      <span className="text-rose-700">
                        Anulado por <strong>{tr.cancelledByUserName || '—'}</strong> ·{' '}
                        {tr.cancelReason || 'Sin motivo'}
                      </span>
                    )}
                  </div>
                  {tr.notes && <span className="italic text-slate-600">Obs: "{tr.notes}"</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: NUEVO TRASLADO */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <Send className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-black text-base">Nuevo Traslado entre Concesiones</h3>
                  <p className="text-[11px] text-slate-400">
                    Descuenta stock en Origen y queda En tránsito hasta que Destino confirme recepción.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNewModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateTransfer}
              className="p-5 sm:p-6 space-y-4 flex-1 min-h-0 overflow-y-auto"
            >
              {/* Origen y Destino */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Concesión Origen (Sale stock)
                  </label>
                  <select
                    value={fromCenterId}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      setFromCenterId(nextFrom);
                      if (nextFrom === toCenterId) {
                        const alt = activeCentersList.find((c) => c.id !== nextFrom);
                        setToCenterId(alt?.id || '');
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-[#e84b73]"
                  >
                    {activeCentersList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Concesión Destino (Recibe stock)
                  </label>
                  <select
                    value={toCenterId}
                    onChange={(e) => setToCenterId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-[#e84b73]"
                  >
                    {activeCentersList
                      .filter((c) => c.id !== fromCenterId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} · {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Buscador y carga de insumos */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-amber-600" />
                    Agregar Materias Primas / Insumos
                  </span>
                  {loadingOriginStock && (
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> Consultando stock origen...
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-6">
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Filtrar insumo por nombre o código..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={draftQty}
                      onChange={(e) => setDraftQty(e.target.value)}
                      placeholder="Cant."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      onClick={() => handleAddDraftLine()}
                      className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      + Agregar
                    </button>
                  </div>
                </div>

                <select
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  size={Math.min(5, Math.max(2, filteredCatalogItems.length))}
                  className="w-full rounded-xl border border-slate-200 bg-white text-xs p-1.5 focus:outline-none focus:border-[#e84b73]"
                >
                  {filteredCatalogItems.map((it) => {
                    const avail = originStockMap[it.id] ?? 0;
                    return (
                      <option
                        key={it.id}
                        value={it.id}
                        onDoubleClick={() => handleAddDraftLine(it.id)}
                        className="py-1 px-2"
                      >
                        {it.name} ({it.storageUnit}) — Stock en origen: {avail} {it.storageUnit}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Ítems cargados */}
              {draftLines.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Detalle a trasladar ({draftLines.length} insumos)
                  </span>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                    {draftLines.map((line) => {
                      const exceedsStock = line.quantitySent > line.availableStock;
                      return (
                        <div
                          key={line.itemId}
                          className="p-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">{line.itemName}</p>
                            <p
                              className={`text-[10px] font-semibold ${
                                exceedsStock ? 'text-amber-700' : 'text-slate-500'
                              }`}
                            >
                              Stock en origen: {line.availableStock} {line.unit}
                              {exceedsStock ? ' (supera el stock registrado)' : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={line.quantitySent}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDraftLines((prev) =>
                                  prev.map((l) =>
                                    l.itemId === line.itemId
                                      ? { ...l, quantitySent: Number.isNaN(val) ? 0 : val }
                                      : l
                                  )
                                );
                              }}
                              className="w-20 px-2 py-1 rounded-lg border border-slate-300 font-mono text-xs font-black text-right"
                            />
                            <span className="text-slate-500 font-bold w-8">{line.unit}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftLines((prev) =>
                                  prev.filter((l) => l.itemId !== line.itemId)
                                )
                              }
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Observaciones */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Observaciones / Remito interno (opcional)
                </label>
                <input
                  type="text"
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Ej: Retira camioneta turno mañana, reposición fin de semana..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#e84b73]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || draftLines.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Enviar Traslado</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PASO 2: CONFIRMAR RECEPCIÓN EN DESTINO */}
      {receivingTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-emerald-700 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-black text-base">
                  Confirmar Recepción TR-{String(receivingTransfer.transferNumber).padStart(4, '0')}
                </h3>
                <p className="text-[11px] text-emerald-100">
                  Destino: {centerNameById.get(receivingTransfer.toCenterId)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceivingTransfer(null)}
                className="p-1.5 rounded-xl text-emerald-100 hover:bg-emerald-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto flex-1">
              <p className="text-xs text-slate-600">
                Verificá las cantidades efectivamente recibidas. Al confirmar, se sumarán automáticamente al stock de la concesión destino.
              </p>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                {receivingTransfer.items.map((it) => (
                  <div key={it.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{it.itemName}</p>
                      <p className="text-[10px] text-slate-500">
                        Enviado: {it.quantitySent} {it.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={receivedQtys[it.id] ?? String(it.quantitySent)}
                        onChange={(e) =>
                          setReceivedQtys((prev) => ({ ...prev, [it.id]: e.target.value }))
                        }
                        className="w-20 px-2 py-1.5 rounded-lg border border-emerald-300 font-mono text-xs font-black text-right"
                      />
                      <span className="text-slate-500 font-bold w-8">{it.unit}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setReceivingTransfer(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isReceiving}
                onClick={handleConfirmReceive}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
              >
                {isReceiving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Acreditar Stock en Destino</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ANULAR TRASLADO */}
      {cancellingTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-base text-slate-900">
              ¿Anular Traslado TR-{String(cancellingTransfer.transferNumber).padStart(4, '0')}?
            </h3>
            <p className="text-xs text-slate-600">
              El traslado pasará a estado <strong>Anulado</strong> y el stock enviado volverá a sumarse en la concesión de origen ({centerNameById.get(cancellingTransfer.fromCenterId)}).
            </p>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Motivo de anulación
              </label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ej: Error de carga, envío cancelado..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-rose-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancellingTransfer(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Volver
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleConfirmCancel}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
              >
                {isCancelling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Anular y Reintegrar Stock</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
