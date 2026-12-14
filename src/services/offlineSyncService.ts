import {
  SaleOrder,
  SaleProduct,
  Combo,
  ConfigOption,
  CashShift,
  KitchenBatch,
  KitchenBatchItem,
  KitchenItemStatus,
  OrderStatus,
} from '../types';
import { saleOrdersService } from './saleOrdersService';
import { kitchenService } from './kitchenService';

export type OfflineOpType =
  | 'CREATE_ORDER'
  | 'UPDATE_ORDER'
  | 'UPDATE_ORDER_STATUS'
  | 'KDS_START_BATCHES'
  | 'KDS_FINISH_BATCHES'
  | 'KDS_UPDATE_ITEM'
  | 'KDS_DELETE_BATCHES';

export interface OfflineQueueOperation {
  id: string;
  type: OfflineOpType;
  centerId: string;
  createdAt: string;
  payload: any;
  retries?: number;
  lastError?: string;
}

export interface OfflineSnapshot {
  centerId: string;
  updatedAt: string;
  saleOrders?: SaleOrder[];
  kitchenBatches?: KitchenBatch[];
  saleProducts?: SaleProduct[];
  combos?: Combo[];
  kitchens?: ConfigOption[];
  orderQuickNotes?: ConfigOption[];
  cashShifts?: CashShift[];
}

export interface OfflineStatusState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncAt: string | null;
  lastError: string | null;
}

const SNAPSHOT_PREFIX = 'plegma_offline_snapshot_v1_';
const QUEUE_PREFIX = 'plegma_offline_queue_v1_';
const ID_MAP_PREFIX = 'plegma_offline_idmap_v1_';
const BROADCAST_CHANNEL_NAME = 'plegma_offline_sync_channel_v1';

const getCenterKey = (centerId?: string | null) =>
  (centerId && String(centerId).trim()) || 'default';

const safeReadJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const safeWriteJson = (key: string, value: unknown): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn(`[offlineSync] No se pudo guardar en localStorage (${key}):`, err);
    return false;
  }
};

/**
 * Detecta si un error corresponde a falta de conectividad / red caída
 */
export const isLikelyNetworkError = (err?: unknown): boolean => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!err) return false;
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('fetch failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('err_network') ||
    msg.includes('err_name_not_resolved') ||
    msg.includes('aborterror') ||
    msg.includes('timeout')
  );
};

/**
 * Construye o actualiza una tanda local de KDS a partir de una SaleOrder
 * para que el Monitor de Cocina refleje comandas nuevas/editadas incluso sin internet.
 */
const buildLocalKitchenBatchFromOrder = (
  order: SaleOrder,
  catalog: SaleProduct[],
  existingBatches: KitchenBatch[]
): KitchenBatch[] => {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const byName = new Map(
    catalog.map((p) => [(p.name || '').trim().toLowerCase(), p])
  );

  const isFabricacionItem = (item: SaleOrder['items'][number]): boolean => {
    const prod =
      byId.get(item.productId) ||
      byName.get((item.productName || '').trim().toLowerCase());
    if (prod) {
      const t = String(prod.productType || '').toLowerCase();
      const c = String(prod.code || '').trim().toUpperCase();
      if (t.includes('rev') || c.startsWith('REV-') || c.startsWith('RVD-')) {
        return false;
      }
      return true;
    }
    const cat = String(item.category || '').toLowerCase();
    if (cat.includes('reventa') || cat.includes('bebidas sin elabor')) return false;
    return true;
  };

  const kitchenItems: KitchenBatchItem[] = (order.items || [])
    .filter((it) => !it.isVoided && isFabricacionItem(it))
    .map((it, idx) => ({
      id: `offline-kitem-${order.id}-${it.id || idx}`,
      batchId: `offline-batch-${order.id}`,
      saleOrderItemId: it.id,
      productId: it.productId,
      productName: it.productName,
      category: it.category || 'Cocina',
      quantity: Number(it.quantity) || 1,
      selectedOptions: it.selectedOptions || [],
      lineComment: it.lineComment || undefined,
      itemStatus: 'Pendiente',
      createdAt: order.createdAt || new Date().toISOString(),
    }));

  const otherBatches = existingBatches.filter((b) => b.orderId !== order.id);

  // Si la comanda fue cancelada o no tiene ítems activos de cocina, quitar del KDS local
  const st = String(order.status || '').toLowerCase();
  if (
    st === 'cancelado' ||
    st === 'facturado' ||
    st === 'cerrado' ||
    st === 'anulado' ||
    kitchenItems.length === 0
  ) {
    return otherBatches;
  }

  const prevBatch = existingBatches.find((b) => b.orderId === order.id);
  const batchId = prevBatch?.id || `offline-batch-${order.id}`;

  // Preservar estado de ítems existentes cuando se actualiza una comanda offline
  const mergedItems: KitchenBatchItem[] = kitchenItems.map((newIt) => {
    const prevIt = prevBatch?.items.find(
      (p) =>
        (p.saleOrderItemId && p.saleOrderItemId === newIt.saleOrderItemId) ||
        (p.productId === newIt.productId &&
          (p.lineComment || '') === (newIt.lineComment || ''))
    );
    return {
      ...newIt,
      id: prevIt?.id || newIt.id,
      batchId,
      itemStatus: prevIt?.itemStatus || 'Pendiente',
    };
  });

  const localBatch: KitchenBatch = {
    id: batchId,
    orderId: order.id,
    orderNumber: order.orderNumber,
    batchNumber: prevBatch?.batchNumber || 1,
    saleTypeName: order.saleTypeName || 'Salón',
    tableName: order.tableName,
    clientName: order.clientName,
    generalNotes: order.generalNotes,
    status: prevBatch?.status || 'Pendiente',
    createdAt: prevBatch?.createdAt || order.createdAt || new Date().toISOString(),
    startedAt: prevBatch?.startedAt,
    finishedAt: prevBatch?.finishedAt,
    items: mergedItems,
  };

  return [...otherBatches, localBatch].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
};

class OfflineSyncManager {
  private listeners = new Set<(state: OfflineStatusState) => void>();
  private dataListeners = new Set<(event: { type: 'SNAPSHOT_UPDATED' | 'SYNC_COMPLETED'; centerId: string }) => void>();
  private channel: BroadcastChannel | null = null;
  private activeCenterId: string = 'default';
  private isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private isSyncing: boolean = false;
  private lastSyncAt: string | null = null;
  private lastError: string | null = null;
  private catalogProvider: (() => SaleProduct[]) | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        if ('BroadcastChannel' in window) {
          this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
          this.channel.onmessage = (ev) => {
            const msg = ev.data;
            if (!msg || !msg.type) return;
            if (msg.type === 'SNAPSHOT_UPDATED' || msg.type === 'SYNC_COMPLETED') {
              this.notifyData({ type: msg.type, centerId: msg.centerId || this.activeCenterId });
              this.notifyStatus();
            }
          };
        }
      } catch {
        this.channel = null;
      }

      window.addEventListener('online', () => {
        this.isOnline = true;
        this.notifyStatus();
        void this.tryAutoFlush();
      });

      window.addEventListener('offline', () => {
        this.isOnline = false;
        this.notifyStatus();
      });

      window.addEventListener('storage', (e) => {
        if (!e.key) return;
        if (e.key.startsWith(SNAPSHOT_PREFIX) || e.key.startsWith(QUEUE_PREFIX)) {
          this.notifyStatus();
          this.notifyData({ type: 'SNAPSHOT_UPDATED', centerId: this.activeCenterId });
        }
      });

      // Verificación periódica liviana cada 15s cuando estamos offline o hay cambios preguardados
      this.pollTimer = setInterval(() => {
        const pending = this.getQueue(this.activeCenterId).length;
        if (!this.isOnline || pending > 0) {
          void this.probeAndSync();
        }
      }, 15000);
    }
  }

  setActiveCenter(centerId: string) {
    this.activeCenterId = getCenterKey(centerId);
    this.notifyStatus();
  }

  registerCatalogProvider(fn: () => SaleProduct[]) {
    this.catalogProvider = fn;
  }

  markOffline() {
    if (this.isOnline) {
      this.isOnline = false;
      this.notifyStatus();
    }
  }

  markOnline() {
    if (!this.isOnline) {
      this.isOnline = true;
      this.notifyStatus();
    }
  }

  getStatus(centerId?: string): OfflineStatusState {
    const key = getCenterKey(centerId || this.activeCenterId);
    return {
      isOnline: this.isOnline,
      isSyncing: this.isSyncing,
      pendingCount: this.getQueue(key).length,
      lastSyncAt: this.lastSyncAt,
      lastError: this.lastError,
    };
  }

  subscribeStatus(listener: (state: OfflineStatusState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeData(
    listener: (event: { type: 'SNAPSHOT_UPDATED' | 'SYNC_COMPLETED'; centerId: string }) => void
  ): () => void {
    this.dataListeners.add(listener);
    return () => {
      this.dataListeners.delete(listener);
    };
  }

  private notifyStatus() {
    const state = this.getStatus();
    this.listeners.forEach((fn) => fn(state));
  }

  private notifyData(event: { type: 'SNAPSHOT_UPDATED' | 'SYNC_COMPLETED'; centerId: string }) {
    this.dataListeners.forEach((fn) => fn(event));
  }

  private broadcast(type: 'SNAPSHOT_UPDATED' | 'SYNC_COMPLETED', centerId: string) {
    try {
      this.channel?.postMessage({ type, centerId });
    } catch {
      // ignore broadcast errors
    }
    this.notifyData({ type, centerId });
  }

  // ---------------------------------------------------------------------------
  // SNAPSHOT LOCAL (Comandas, KDS, Catálogo, Cajas abiertas)
  // ---------------------------------------------------------------------------
  getSnapshot(centerId?: string): OfflineSnapshot | null {
    const key = getCenterKey(centerId || this.activeCenterId);
    return safeReadJson<OfflineSnapshot | null>(`${SNAPSHOT_PREFIX}${key}`, null);
  }

  saveSnapshotPatch(patch: Partial<Omit<OfflineSnapshot, 'centerId' | 'updatedAt'>>, centerId?: string) {
    const key = getCenterKey(centerId || this.activeCenterId);
    const current = this.getSnapshot(key) || { centerId: key, updatedAt: new Date().toISOString() };
    const next: OfflineSnapshot = {
      ...current,
      ...patch,
      centerId: key,
      updatedAt: new Date().toISOString(),
    };
    safeWriteJson(`${SNAPSHOT_PREFIX}${key}`, next);
    this.broadcast('SNAPSHOT_UPDATED', key);
  }

  /**
   * Actualiza localmente el snapshot de comandas y refleja el cambio en las tandas locales de KDS
   */
  applyLocalOrderChange(order: SaleOrder, catalog: SaleProduct[], centerId?: string) {
    const key = getCenterKey(centerId || this.activeCenterId);
    const snap = this.getSnapshot(key) || { centerId: key, updatedAt: new Date().toISOString() };
    const prevOrders = snap.saleOrders || [];
    const exists = prevOrders.some((o) => o.id === order.id);
    const nextOrders = exists
      ? prevOrders.map((o) => (o.id === order.id ? order : o))
      : [order, ...prevOrders];

    const nextBatches = buildLocalKitchenBatchFromOrder(
      order,
      catalog.length > 0 ? catalog : snap.saleProducts || [],
      snap.kitchenBatches || []
    );

    this.saveSnapshotPatch(
      {
        saleOrders: nextOrders,
        kitchenBatches: nextBatches,
      },
      key
    );
  }

  /**
   * Actualiza localmente una o varias tandas en el snapshot de KDS (para operar offline sin retraso)
   */
  applyLocalKitchenBatchUpdate(
    updater: (batches: KitchenBatch[]) => KitchenBatch[],
    orderStatusSync?: { orderId: string; status: OrderStatus },
    centerId?: string
  ) {
    const key = getCenterKey(centerId || this.activeCenterId);
    const snap = this.getSnapshot(key) || { centerId: key, updatedAt: new Date().toISOString() };
    const nextBatches = updater(snap.kitchenBatches || []);

    let nextOrders = snap.saleOrders;
    if (orderStatusSync && snap.saleOrders) {
      nextOrders = snap.saleOrders.map((o) =>
        o.id === orderStatusSync.orderId ? { ...o, status: orderStatusSync.status } : o
      );
    }

    this.saveSnapshotPatch(
      {
        kitchenBatches: nextBatches,
        ...(nextOrders ? { saleOrders: nextOrders } : {}),
      },
      key
    );
  }

  // ---------------------------------------------------------------------------
  // COLA FIFO (OUTBOX) + MAPA DE IDs TEMPORALES
  // ---------------------------------------------------------------------------
  getQueue(centerId?: string): OfflineQueueOperation[] {
    const key = getCenterKey(centerId || this.activeCenterId);
    return safeReadJson<OfflineQueueOperation[]>(`${QUEUE_PREFIX}${key}`, []);
  }

  private setQueue(ops: OfflineQueueOperation[], centerId?: string) {
    const key = getCenterKey(centerId || this.activeCenterId);
    safeWriteJson(`${QUEUE_PREFIX}${key}`, ops);
    this.notifyStatus();
  }

  private getIdMap(centerId?: string): Record<string, string> {
    const key = getCenterKey(centerId || this.activeCenterId);
    return safeReadJson<Record<string, string>>(`${ID_MAP_PREFIX}${key}`, {});
  }

  private setIdMap(map: Record<string, string>, centerId?: string) {
    const key = getCenterKey(centerId || this.activeCenterId);
    safeWriteJson(`${ID_MAP_PREFIX}${key}`, map);
  }

  enqueue(type: OfflineOpType, payload: any, centerId?: string): OfflineQueueOperation {
    const key = getCenterKey(centerId || this.activeCenterId);
    const queue = this.getQueue(key);

    // Compactar actualizaciones consecutivas sobre la misma comanda offline para mantener el lote limpio
    if (type === 'UPDATE_ORDER' && payload?.order?.id) {
      const targetId = payload.order.id;
      const existingCreateIdx = queue.findIndex(
        (op) => op.type === 'CREATE_ORDER' && op.payload?.order?.id === targetId
      );
      if (existingCreateIdx >= 0) {
        queue[existingCreateIdx] = {
          ...queue[existingCreateIdx],
          payload: { ...queue[existingCreateIdx].payload, order: payload.order },
        };
        this.setQueue(queue, key);
        return queue[existingCreateIdx];
      }

      const existingUpdateIdx = queue.findIndex(
        (op) => op.type === 'UPDATE_ORDER' && op.payload?.order?.id === targetId
      );
      if (existingUpdateIdx >= 0) {
        queue[existingUpdateIdx] = {
          ...queue[existingUpdateIdx],
          payload: { ...queue[existingUpdateIdx].payload, order: payload.order },
        };
        this.setQueue(queue, key);
        return queue[existingUpdateIdx];
      }
    }

    const op: OfflineQueueOperation = {
      id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      centerId: key,
      createdAt: new Date().toISOString(),
      payload,
      retries: 0,
    };

    this.setQueue([...queue, op], key);
    return op;
  }

  // ---------------------------------------------------------------------------
  // SONDEO REAL DE CONECTIVIDAD + ENVÍO DEL LOTE PREGUARDADO
  // ---------------------------------------------------------------------------
  async probeSupabaseConnectivity(): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.markOffline();
      return false;
    }

    const supaUrl = (import.meta as any).env?.VITE_SUPABASE_URL;
    const supaKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY;
    if (!supaUrl || !supaKey) {
      return this.isOnline;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`${supaUrl}/rest/v1/`, {
        method: 'HEAD',
        headers: { apikey: supaKey },
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);
      const reachable = res.status > 0;
      if (reachable) this.markOnline();
      return reachable;
    } catch {
      clearTimeout(timer);
      this.markOffline();
      return false;
    }
  }

  async probeAndSync(): Promise<{ synced: number; remaining: number }> {
    const ok = await this.probeSupabaseConnectivity();
    if (!ok) {
      return { synced: 0, remaining: this.getQueue(this.activeCenterId).length };
    }
    return this.flushQueue(this.activeCenterId);
  }

  private async tryAutoFlush() {
    const pending = this.getQueue(this.activeCenterId).length;
    if (pending === 0) return;
    await this.probeAndSync();
  }

  /**
   * Envía en orden cronológico (FIFO) todo el lote de operaciones preguardadas a Supabase.
   */
  async flushQueue(
    centerId?: string,
    catalogOverride?: SaleProduct[]
  ): Promise<{ synced: number; remaining: number; error?: string }> {
    const key = getCenterKey(centerId || this.activeCenterId);
    const initialQueue = this.getQueue(key);

    if (initialQueue.length === 0) {
      return { synced: 0, remaining: 0 };
    }
    if (this.isSyncing) {
      return { synced: 0, remaining: initialQueue.length };
    }

    const reachable = await this.probeSupabaseConnectivity();
    if (!reachable) {
      return { synced: 0, remaining: initialQueue.length, error: 'Sin conexión a internet.' };
    }

    this.isSyncing = true;
    this.lastError = null;
    this.notifyStatus();

    const catalog =
      catalogOverride ||
      this.catalogProvider?.() ||
      this.getSnapshot(key)?.saleProducts ||
      [];

    const idMap = this.getIdMap(key);
    let remaining = [...initialQueue];
    let syncedCount = 0;

    const resolveOrderId = (rawId?: string): string | undefined => {
      if (!rawId) return rawId;
      return idMap[rawId] || rawId;
    };

    const resolveRealBatchIds = async (
      batchIds: string[],
      orderId?: string
    ): Promise<string[]> => {
      const hasOfflineBatch = batchIds.some((id) => id.startsWith('offline-batch-'));
      if (!hasOfflineBatch) return batchIds;

      const realOrderId = resolveOrderId(orderId);
      if (!realOrderId) return [];
      const remoteBatches = await kitchenService.getBatches({ orderId: realOrderId });
      return remoteBatches
        .filter((b) => b.status !== 'Listo')
        .map((b) => b.id);
    };

    try {
      while (remaining.length > 0) {
        const op = remaining[0];
        try {
          if (op.type === 'CREATE_ORDER') {
            const rawOrder: SaleOrder = op.payload.order;
            const tempId = rawOrder.id;
            const alreadyMappedId = idMap[tempId];

            const payloadToSave: SaleOrder = {
              ...rawOrder,
              id: alreadyMappedId || '',
            };
            const saved = await saleOrdersService.save(payloadToSave);
            if (!saved) {
              throw new Error('No se pudo guardar la comanda pendiente en Supabase.');
            }

            if (tempId && tempId !== saved.id) {
              idMap[tempId] = saved.id;
              this.setIdMap(idMap, key);
            }

            await kitchenService.syncOrderToKitchen(
              saved,
              catalog,
              op.payload.userId,
              op.payload.userName
            );
          } else if (op.type === 'UPDATE_ORDER') {
            const rawOrder: SaleOrder = op.payload.order;
            const resolvedId = resolveOrderId(rawOrder.id) || rawOrder.id;
            const isTempUnmapped = resolvedId.startsWith('offline-');
            const payloadToSave: SaleOrder = {
              ...rawOrder,
              id: isTempUnmapped ? '' : resolvedId,
            };
            const saved = await saleOrdersService.save(payloadToSave);
            if (!saved) {
              throw new Error('No se pudo actualizar la comanda pendiente en Supabase.');
            }
            if (isTempUnmapped && rawOrder.id !== saved.id) {
              idMap[rawOrder.id] = saved.id;
              this.setIdMap(idMap, key);
            }
            await kitchenService.syncOrderToKitchen(
              saved,
              catalog,
              op.payload.userId,
              op.payload.userName
            );
          } else if (op.type === 'UPDATE_ORDER_STATUS') {
            const resolvedId = resolveOrderId(op.payload.orderId);
            if (resolvedId && !resolvedId.startsWith('offline-')) {
              const ok = await saleOrdersService.updateStatus(
                resolvedId,
                op.payload.status,
                op.payload.timestamps
              );
              if (!ok) {
                throw new Error('No se pudo actualizar el estado de la comanda en Supabase.');
              }
            }
          } else if (op.type === 'KDS_START_BATCHES') {
            const realBatchIds = await resolveRealBatchIds(
              op.payload.batchIds || [],
              op.payload.orderId
            );
            if (realBatchIds.length > 0) {
              const res = await kitchenService.startMultipleBatches(
                realBatchIds,
                op.payload.userId,
                op.payload.userName
              );
              if (!res.success) {
                throw new Error(res.message || 'No se pudo iniciar la tanda en cocina.');
              }
            }
          } else if (op.type === 'KDS_FINISH_BATCHES') {
            const realBatchIds = await resolveRealBatchIds(
              op.payload.batchIds || [],
              op.payload.orderId
            );
            if (realBatchIds.length > 0) {
              const res = await kitchenService.finishMultipleBatches(
                realBatchIds,
                op.payload.userId,
                op.payload.userName
              );
              if (!res.success) {
                throw new Error(res.message || 'No se pudo finalizar la tanda en cocina.');
              }
            }
          } else if (op.type === 'KDS_UPDATE_ITEM') {
            let targetItemId: string = op.payload.itemId;
            if (targetItemId.startsWith('offline-kitem-')) {
              const realOrderId = resolveOrderId(op.payload.orderId);
              if (realOrderId && !realOrderId.startsWith('offline-')) {
                const remoteBatches = await kitchenService.getBatches({ orderId: realOrderId });
                const match = remoteBatches
                  .flatMap((b) => b.items)
                  .find(
                    (it) =>
                      (op.payload.productName &&
                        it.productName.toLowerCase() ===
                          String(op.payload.productName).toLowerCase()) ||
                      (op.payload.productId && it.productId === op.payload.productId)
                  );
                targetItemId = match?.id || '';
              } else {
                targetItemId = '';
              }
            }
            if (targetItemId) {
              const ok = await kitchenService.updateItemStatus(
                targetItemId,
                op.payload.status
              );
              if (!ok) {
                throw new Error('No se pudo actualizar el estado del plato en cocina.');
              }
            }
          } else if (op.type === 'KDS_DELETE_BATCHES') {
            const realBatchIds = await resolveRealBatchIds(
              op.payload.batchIds || [],
              op.payload.orderId
            );
            if (realBatchIds.length > 0) {
              await kitchenService.deleteMultipleBatches(realBatchIds);
            }
          }

          // Éxito: quitar la operación de la cola inmediatamente
          remaining = remaining.slice(1);
          syncedCount += 1;
          this.setQueue(remaining, key);
        } catch (opErr: any) {
          console.warn(`[offlineSync] Error sincronizando operación ${op.type}:`, opErr);
          if (isLikelyNetworkError(opErr)) {
            this.markOffline();
            this.lastError = 'Se perdió la conexión durante la sincronización. Se reintentará automáticamente.';
            break;
          }
          // Error puntual no de red: incrementar reintentos y detener para que el usuario pueda reintentar
          remaining[0] = {
            ...op,
            retries: (op.retries || 0) + 1,
            lastError: opErr?.message || 'Error al sincronizar con Supabase',
          };
          this.setQueue(remaining, key);
          this.lastError = remaining[0].lastError || 'Error al sincronizar lote.';
          break;
        }
      }

      if (syncedCount > 0) {
        this.lastSyncAt = new Date().toISOString();
        if (remaining.length === 0) {
          this.lastError = null;
          // Limpiar idMap cuando ya no hay operaciones pendientes
          this.setIdMap({}, key);
        }
        this.broadcast('SYNC_COMPLETED', key);
      }

      return {
        synced: syncedCount,
        remaining: remaining.length,
        error: this.lastError || undefined,
      };
    } finally {
      this.isSyncing = false;
      this.notifyStatus();
    }
  }
}

export const offlineSyncService = new OfflineSyncManager();
