import { supabase } from '../lib/supabase';
import { applyCenterFilter, getWriteCenterId } from '../lib/centerScope';
import {
  KitchenBatch,
  KitchenBatchItem,
  KitchenBatchStatus,
  KitchenItemStatus,
  SaleOrder,
  SaleOrderItem,
  SaleProduct,
  ConsolidatedProductionItem,
} from '../types';

/**
 * Helper para verificar si un producto de la carta corresponde a Fabricación (cocina)
 */
export const isManufacturingProduct = (
  productId: string,
  productName: string,
  category: string,
  catalog: SaleProduct[]
): boolean => {
  const normName = (productName || '').trim().replace(/\s+/g, ' ').toLowerCase();
  
  // Buscar en el maestro de productos de venta (priorizando coincidencia exacta por ID)
  const matched =
    (productId ? catalog.find((p) => p.id === productId) : undefined) ||
    catalog.find(
      (p) => p.name && p.name.trim().replace(/\s+/g, ' ').toLowerCase() === normName
    );

  if (matched) {
    const pType = String(matched.productType || '').toLowerCase();
    const pCode = String(matched.code || '').trim().toUpperCase();
    if (pType.includes('reventa') || pCode.startsWith('REV-') || pCode.startsWith('RVD-')) {
      return false; // Excluido: producto envasado / reventa directa
    }
    if (pType.includes('fab') || (matched.recipeComponents && matched.recipeComponents.length > 0)) {
      return true; // Incluido: elaboración en cocina
    }
  }

  // Si no está explícito en el maestro, evaluar por categoría
  const normCat = (category || '').trim().toLowerCase();
  const reventaCategories = ['bebidas', 'gaseosas', 'cervezas', 'vinos', 'tragos', 'kiosco', 'almacen'];
  if (reventaCategories.some((c) => normCat.includes(c))) {
    // Si contiene mención a comida o elaboración, puede ser preparación de barra o cocina
    if (normName.includes('licuado') || normName.includes('jugo natural') || normName.includes('trago')) {
      return true;
    }
    return false;
  }

  // Por defecto, platos y comidas son de fabricación
  return true;
};

// Helper para normalizar la clave de comparación de un plato para evitar duplicados en lotes
const getNormalizedItemKey = (name: string, comment?: string, options?: any[]): string => {
  const normName = (name || '').trim().toLowerCase();
  const normComment = (comment || '').trim().toLowerCase();
  const normOpts = (options || [])
    .map((o: any) => `${(o.groupName || '').trim()}:${(o.optionName || '').trim()}`)
    .sort()
    .join('|')
    .toLowerCase();
  return `${normName}___${normComment}___${normOpts}`;
};

const KDS_LOCAL_EVENT = 'plegma:kds-updated';
const KDS_BROADCAST_CHANNEL = 'plegma_kds_events';
const KDS_SUPABASE_BROADCAST_TOPIC = 'plegma_kds_live_events';

/**
 * Calcula el tiempo total de ciclo en minutos de un lote de cocina finalizado (creación -> listo).
 */
export const getBatchCycleMinutes = (batch: KitchenBatch): number => {
  if (batch.createdAt && batch.finishedAt) {
    const startMs = new Date(batch.createdAt).getTime();
    const endMs = new Date(batch.finishedAt).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
      return Number(((endMs - startMs) / 60000).toFixed(1));
    }
  }
  if (batch.totalMinutes && batch.totalMinutes > 0) {
    return Number(batch.totalMinutes);
  }
  return Math.max(0, Number(batch.waitMinutes || 0) + Number(batch.prepMinutes || 0));
};

export const kitchenService = {
  /**
   * Emite un evento instantáneo (sin polling ni procesos de fondo) para actualizar
   * el Monitor de Cocina en la misma pestaña, otras pestañas y otros dispositivos.
   */
  notifyKitchenUpdate(reason: string = 'update'): void {
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(KDS_LOCAL_EVENT, { detail: { reason, ts: Date.now() } }));
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel(KDS_BROADCAST_CHANNEL);
          bc.postMessage({ type: KDS_LOCAL_EVENT, reason, ts: Date.now() });
          bc.close();
        }
      }
    } catch {
      // Silencioso si BroadcastChannel no está disponible
    }

    try {
      const channel = supabase.channel(KDS_SUPABASE_BROADCAST_TOPIC);
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          channel
            .send({
              type: 'broadcast',
              event: 'kds_updated',
              payload: { reason, ts: Date.now() },
            })
            .finally(() => {
              setTimeout(() => {
                supabase.removeChannel(channel);
              }, 300);
            });
        }
      });
    } catch {
      // Respaldo silencioso
    }
  },
  /**
   * Obtiene todos los lotes de cocina activos (Pendiente o En preparación) o según filtros
   */
  async getBatches(options?: {
    activeOnly?: boolean;
    orderId?: string;
    saleTypeName?: string;
  }): Promise<KitchenBatch[]> {
    try {
      let query = applyCenterFilter(
        supabase
          .from('kitchen_batches')
          .select('*')
      ).order('created_at', { ascending: true }); // Estricto orden cronológico

      if (options?.orderId) {
        query = query.eq('order_id', options.orderId);
      } else if (options?.activeOnly !== false) {
        query = query.in('status', ['Pendiente', 'En preparación']);
      }

      if (options?.saleTypeName && options.saleTypeName !== 'TODOS') {
        query = query.ilike('sale_type_name', `%${options.saleTypeName}%`);
      }

      const { data: batchesData, error: batchesError } = await query;

      if (batchesError) {
        console.error('Error al obtener lotes de cocina de Supabase:', batchesError);
        return [];
      }

      if (!batchesData || batchesData.length === 0) {
        return [];
      }

      const batchIds = batchesData.map((b) => b.id);

      // Cargar ítems asociados a los lotes
      const { data: itemsData, error: itemsError } = await supabase
        .from('kitchen_batch_items')
        .select('*')
        .in('batch_id', batchIds)
        .order('created_at', { ascending: true });

      if (itemsError) {
        console.error('Error al obtener ítems de cocina de Supabase:', itemsError);
      }

      const itemsByBatch = new Map<string, KitchenBatchItem[]>();
      (itemsData || []).forEach((row: any) => {
        const item: KitchenBatchItem = {
          id: row.id,
          batchId: row.batch_id,
          saleOrderItemId: row.sale_order_item_id || undefined,
          productId: row.product_id || '',
          productName: row.product_name,
          category: row.category || undefined,
          quantity: Number(row.quantity) || 1,
          selectedOptions: row.selected_options || [],
          lineComment: row.line_comment || undefined,
          itemStatus: (row.item_status as any) || 'Activo',
          alertMessage: row.alert_message || undefined,
          createdAt: row.created_at,
        };
        const list = itemsByBatch.get(row.batch_id) || [];
        list.push(item);
        itemsByBatch.set(row.batch_id, list);
      });

      return batchesData.map((row: any) => ({
        id: row.id,
        orderId: row.order_id,
        orderNumber: row.order_number,
        batchNumber: row.batch_number || 1,
        centerId: row.center_id || undefined,
        status: (row.status as KitchenBatchStatus) || 'Pendiente',
        saleTypeName: row.sale_type_name || 'Salón',
        tableName: row.table_name || undefined,
        clientName: row.client_name || undefined,
        generalNotes: row.general_notes || undefined,
        deliveryAddress: row.delivery_address || undefined,
        createdAt: row.created_at,
        startedAt: row.started_at || undefined,
        startedByUserId: row.started_by_user_id || undefined,
        startedByUserName: row.started_by_user_name || undefined,
        finishedAt: row.finished_at || undefined,
        finishedByUserId: row.finished_by_user_id || undefined,
        finishedByUserName: row.finished_by_user_name || undefined,
        deliveredAt: row.delivered_at || undefined,
        waitMinutes: Number(row.wait_minutes) || 0,
        prepMinutes: Number(row.prep_minutes) || 0,
        deliveryMinutes: Number(row.delivery_minutes) || 0,
        totalMinutes: Number(row.total_minutes) || 0,
        items: itemsByBatch.get(row.id) || [],
      }));
    } catch (err) {
      console.error('Exception en kitchenService.getBatches:', err);
      return [];
    }
  },

  /**
   * Obtiene lotes históricos finalizados (Listo / Entregado) para el panel de Indicadores KDS
   * (Diario, Semanal, Mensual y Paretos), permitiendo filtrar por cocina/concesión específica o ver todas.
   */
  async getMetricsBatches(options?: {
    sinceIso?: string;
    centerId?: string | 'ALL';
  }): Promise<KitchenBatch[]> {
    try {
      let query = supabase
        .from('kitchen_batches')
        .select('*')
        .in('status', ['Listo', 'Entregado'])
        .order('created_at', { ascending: false });

      if (options?.sinceIso) {
        query = query.gte('created_at', options.sinceIso);
      }

      if (options?.centerId && options.centerId !== 'ALL') {
        query = query.eq('center_id', options.centerId);
      } else if (!options?.centerId) {
        query = applyCenterFilter(query);
      }

      const { data: batchesData, error: batchesError } = await query;

      if (batchesError) {
        console.error('Error al obtener métricas de cocina de Supabase:', batchesError);
        return [];
      }

      if (!batchesData || batchesData.length === 0) {
        return [];
      }

      const batchIds = batchesData.map((b: any) => b.id);
      const itemsByBatch = new Map<string, KitchenBatchItem[]>();

      for (let i = 0; i < batchIds.length; i += 150) {
        const chunk = batchIds.slice(i, i + 150);
        const { data: itemsData, error: itemsError } = await supabase
          .from('kitchen_batch_items')
          .select('*')
          .in('batch_id', chunk);

        if (itemsError) {
          console.warn('Error al obtener ítems para métricas de cocina:', itemsError);
          continue;
        }

        (itemsData || []).forEach((row: any) => {
          const item: KitchenBatchItem = {
            id: row.id,
            batchId: row.batch_id,
            saleOrderItemId: row.sale_order_item_id || undefined,
            productId: row.product_id || '',
            productName: row.product_name,
            category: row.category || undefined,
            quantity: Number(row.quantity) || 1,
            selectedOptions: row.selected_options || [],
            lineComment: row.line_comment || undefined,
            itemStatus: (row.item_status as any) || 'Activo',
            alertMessage: row.alert_message || undefined,
            createdAt: row.created_at,
          };
          const list = itemsByBatch.get(row.batch_id) || [];
          list.push(item);
          itemsByBatch.set(row.batch_id, list);
        });
      }

      return batchesData.map((row: any) => ({
        id: row.id,
        orderId: row.order_id,
        orderNumber: row.order_number,
        batchNumber: row.batch_number || 1,
        centerId: row.center_id || undefined,
        status: (row.status as KitchenBatchStatus) || 'Listo',
        saleTypeName: row.sale_type_name || 'Salón',
        tableName: row.table_name || undefined,
        clientName: row.client_name || undefined,
        generalNotes: row.general_notes || undefined,
        deliveryAddress: row.delivery_address || undefined,
        createdAt: row.created_at,
        startedAt: row.started_at || undefined,
        startedByUserId: row.started_by_user_id || undefined,
        startedByUserName: row.started_by_user_name || undefined,
        finishedAt: row.finished_at || undefined,
        finishedByUserId: row.finished_by_user_id || undefined,
        finishedByUserName: row.finished_by_user_name || undefined,
        deliveredAt: row.delivered_at || undefined,
        waitMinutes: Number(row.wait_minutes) || 0,
        prepMinutes: Number(row.prep_minutes) || 0,
        deliveryMinutes: Number(row.delivery_minutes) || 0,
        totalMinutes: Number(row.total_minutes) || 0,
        items: itemsByBatch.get(row.id) || [],
      }));
    } catch (err) {
      console.error('Exception en kitchenService.getMetricsBatches:', err);
      return [];
    }
  },

  /**
   * Crea o actualiza lotes de cocina desde una Comanda de Ventas POS
   * - Filtra únicamente productos de FABRICACIÓN (excluye Reventa)
   * - Si es un agregado posterior, genera un nuevo lote (batch_number = N)
   * - Si un ítem fue cancelado desde POS y ya estaba en preparación, lo marca con alerta
   */
  async syncOrderToKitchen(
    order: SaleOrder,
    catalog: SaleProduct[],
    currentUserId?: string,
    currentUserName?: string
  ): Promise<{ success: boolean; batchCreated?: boolean; message: string }> {
    try {
      if (!order.id) {
        return { success: false, message: 'La comanda no posee ID válido para cocina.' };
      }

      // 1. Filtrar solo ítems activos (no anulados) de Fabricación
      const kitchenItems = (order.items || []).filter(
        (item) =>
          !item.isVoided &&
          isManufacturingProduct(item.productId, item.productName, item.category, catalog)
      );

      // 2. Obtener lotes previos existentes de esta comanda (activos y finalizados)
      const existingBatches = await this.getBatches({ activeOnly: false, orderId: order.id });

      // Si no hay productos activos de elaboración NI lotes previos que cancelar en cocina
      if (kitchenItems.length === 0 && existingBatches.length === 0) {
        return {
          success: true,
          batchCreated: false,
          message: 'La comanda solo contiene productos de reventa. No requiere envío a cocina.',
        };
      }

      // Calcular qué ítems ya fueron enviados en lotes anteriores (incluye lotes ya finalizados/entregados)
      const previouslySentItemKeys = new Map<string, number>();
      existingBatches.forEach((batch) => {
        batch.items.forEach((it) => {
          if (it.itemStatus !== 'Cancelado') {
            const key = getNormalizedItemKey(it.productName, it.lineComment, it.selectedOptions);
            const currentQty = previouslySentItemKeys.get(key) || 0;
            previouslySentItemKeys.set(key, currentQty + it.quantity);
          }
        });
      });

      // Mapa de cantidades actuales en la comanda del POS
      const currentOrderQtyByKey = new Map<string, number>();
      kitchenItems.forEach((item) => {
        const key = getNormalizedItemKey(item.productName, item.lineComment, item.selectedOptions);
        currentOrderQtyByKey.set(key, (currentOrderQtyByKey.get(key) || 0) + item.quantity);
      });

      // 3. Determinar si hay ítems NUEVOS o incrementales
      const newItemsToSend: SaleOrderItem[] = [];
      const currentItemKeys = new Map<string, number>();

      kitchenItems.forEach((item) => {
        const key = getNormalizedItemKey(item.productName, item.lineComment, item.selectedOptions);
        const previousQty = previouslySentItemKeys.get(key) || 0;
        const seenInThisPass = currentItemKeys.get(key) || 0;

        if (seenInThisPass + item.quantity > previousQty) {
          const incrementalQty = seenInThisPass + item.quantity - previousQty;
          newItemsToSend.push({
            ...item,
            quantity: incrementalQty,
          });
          currentItemKeys.set(key, previousQty + incrementalQty);
        } else {
          currentItemKeys.set(key, seenInThisPass + item.quantity);
        }
      });

      // 4. Verificar cancelaciones reales desde POS (usando la misma clave normalizada para evitar falsas cancelaciones)
      let hasCancelledUpdates = false;
      if (existingBatches.length > 0) {
        const remainingExpectedByKey = new Map<string, number>(currentOrderQtyByKey);

        // Primero descontar ítems ya despachados/listos (no se cancelan retroactivamente)
        existingBatches.forEach((batch) => {
          const isFinishedBatch = batch.status !== 'Pendiente' && batch.status !== 'En preparación';
          batch.items.forEach((bItem) => {
            if (bItem.itemStatus === 'Cancelado') return;
            if (isFinishedBatch || bItem.itemStatus === 'Listo') {
              const key = getNormalizedItemKey(bItem.productName, bItem.lineComment, bItem.selectedOptions);
              const left = remainingExpectedByKey.get(key) || 0;
              remainingExpectedByKey.set(key, Math.max(0, left - bItem.quantity));
            }
          });
        });

        // Luego validar ítems activos pendientes o en preparación
        for (const batch of existingBatches) {
          if (batch.status === 'Pendiente' || batch.status === 'En preparación') {
            for (const bItem of batch.items) {
              if (bItem.itemStatus === 'Cancelado' || bItem.itemStatus === 'Listo') continue;
              const key = getNormalizedItemKey(bItem.productName, bItem.lineComment, bItem.selectedOptions);
              const expectedLeft = remainingExpectedByKey.get(key) || 0;

              if (expectedLeft <= 0) {
                await supabase
                  .from('kitchen_batch_items')
                  .update({
                    item_status: 'Cancelado',
                    alert_message: '🚫 CANCELADO EN SALÓN — NO PREPARAR',
                  })
                  .eq('id', bItem.id);
                hasCancelledUpdates = true;
              } else {
                remainingExpectedByKey.set(key, Math.max(0, expectedLeft - bItem.quantity));
              }
            }
          }
        }
      }

      // 5. Si no hay ítems nuevos que cocinar, terminamos
      if (newItemsToSend.length === 0) {
        if (hasCancelledUpdates) {
          this.notifyKitchenUpdate('item_cancelled');
        }
        return {
          success: true,
          batchCreated: false,
          message: 'Los productos de fabricación ya se encuentran registrados en cocina.',
        };
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      // 6. Buscar si ya existe un lote ACTIVO (Pendiente o En preparación) para esta comanda
      //    - Si existe, incorporamos los ítems nuevos DENTRO de esa misma tarjeta/mesa con estado 'Pendiente'
      //    - Si la tanda anterior ya fue marcada 'Listo' (entregada), se crea un lote nuevo solo con los ítems nuevos en 'Pendiente'
      const existingActiveBatch = existingBatches.find(
        (b) => b.status === 'Pendiente' || b.status === 'En preparación'
      );

      if (existingActiveBatch) {
        const isAdditionToExisting = existingActiveBatch.items.length > 0;
        const itemsPayload = newItemsToSend.map((item) => ({
          batch_id: existingActiveBatch.id,
          sale_order_item_id: item.id || null,
          product_id: item.productId || null,
          product_name: item.productName,
          category: item.category || 'Cocina',
          quantity: item.quantity,
          selected_options: item.selectedOptions || [],
          line_comment: item.lineComment || null,
          item_status: 'Pendiente',
          alert_message: isAdditionToExisting ? `AGREGADO|${hhmm}` : null,
          created_at: nowIso,
        }));

        const { error: appendError } = await supabase
          .from('kitchen_batch_items')
          .insert(itemsPayload);

        if (appendError) {
          console.error('Error al incorporar agregados al lote activo de cocina:', appendError);
          return { success: false, message: 'No se pudieron sumar los ítems al pedido en cocina.' };
        }

        // Actualizar nota general si cambió
        if (order.generalNotes !== existingActiveBatch.generalNotes) {
          await supabase
            .from('kitchen_batches')
            .update({ general_notes: order.generalNotes || null })
            .eq('id', existingActiveBatch.id);
        }

        this.notifyKitchenUpdate('items_appended');

        return {
          success: true,
          batchCreated: false,
          message: `Ítems agregados como pendientes en la tarjeta activa de Comanda #${order.orderNumber}.`,
        };
      }

      // 7. No hay lote activo (es comanda inicial o la tanda previa ya fue finalizada/entregada) -> crear lote nuevo solo con lo nuevo en 'Pendiente'
      const nextBatchNumber =
        existingBatches.length > 0
          ? Math.max(...existingBatches.map((b) => b.batchNumber || 1)) + 1
          : 1;

      const batchPayload: Record<string, any> = {
        order_id: order.id,
        order_number: order.orderNumber,
        batch_number: nextBatchNumber,
        status: 'Pendiente',
        sale_type_name: order.saleTypeName || 'Salón',
        table_name: order.tableName || null,
        client_name: order.clientName || 'Consumidor Final',
        general_notes: order.generalNotes || null,
        delivery_address: order.deliveryAddress || null,
        created_at: nowIso,
      };

      const { data: insertedBatch, error: batchError } = await supabase
        .from('kitchen_batches')
        .insert({ ...batchPayload, center_id: getWriteCenterId() })
        .select('*')
        .single();

      if (batchError || !insertedBatch) {
        console.error('Error al crear lote de cocina:', batchError);
        return { success: false, message: 'No se pudo crear el lote de cocina en Supabase.' };
      }

      const itemsPayload = newItemsToSend.map((item) => ({
        batch_id: insertedBatch.id,
        sale_order_item_id: item.id || null,
        product_id: item.productId || null,
        product_name: item.productName,
        category: item.category || 'Cocina',
        quantity: item.quantity,
        selected_options: item.selectedOptions || [],
        line_comment: item.lineComment || null,
        item_status: 'Pendiente',
        alert_message: nextBatchNumber > 1 ? `AGREGADO|${hhmm}` : null,
        created_at: nowIso,
      }));

      const { error: itemsError } = await supabase
        .from('kitchen_batch_items')
        .insert(itemsPayload);

      if (itemsError) {
        console.error('Error al insertar ítems de lote en cocina:', itemsError);
      }

      // 8. Actualizar trazabilidad de cocina en la comanda madre
      await supabase
        .from('sale_orders')
        .update({
          kitchen_status: 'Pendiente',
          t2_comanda_at: order.t2ComandaAt || nowIso,
        })
        .eq('id', order.id);

      this.notifyKitchenUpdate('batch_created');

      return {
        success: true,
        batchCreated: true,
        message:
          nextBatchNumber === 1
            ? `Comanda #${order.orderNumber} enviada a Cocina.`
            : `Nuevo agregado enviado como pendiente para Comanda #${order.orderNumber}.`,
      };
    } catch (err) {
      console.error('Exception en syncOrderToKitchen:', err);
      return { success: false, message: 'Error inesperado al sincronizar comanda con cocina.' };
    }
  },

  /**
   * Inicia la preparación de un lote de cocina
   * Cambia estado a 'En preparación', guarda timestamp de inicio, usuario y calcula wait_minutes
   */
  async startBatch(
    batchId: string,
    userId?: string,
    userName?: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      const now = new Date();
      const nowIso = now.toISOString();

      // Obtener el lote para calcular el tiempo de espera
      const { data: batch, error: getError } = await supabase
        .from('kitchen_batches')
        .select('id, order_id, order_number, status, created_at')
        .eq('id', batchId)
        .single();

      if (getError || !batch) {
        return { success: false, message: 'Lote de cocina no encontrado.' };
      }

      if (batch.status === 'En preparación') {
        // Si ya estaba en preparación pero tiene ítems nuevos pendientes, pasarlos a En preparación
        await supabase
          .from('kitchen_batch_items')
          .update({ item_status: 'En preparación' })
          .eq('batch_id', batchId)
          .in('item_status', ['Pendiente', 'Activo']);
        this.notifyKitchenUpdate('batch_items_started');
        return { success: true, message: `Agregados puestos en preparación para Comanda #${batch.order_number}.` };
      }

      // Tiempo de espera en minutos
      const createdDate = new Date(batch.created_at);
      const waitMinutes = Math.max(0, Math.round((now.getTime() - createdDate.getTime()) / 60000));

      const payload = {
        status: 'En preparación',
        started_at: nowIso,
        started_by_user_id: userId && /^[0-9a-f-]{36}$/i.test(userId) ? userId : null,
        started_by_user_name: userName || 'Cocina',
        wait_minutes: waitMinutes,
      };

      const { error: updateError } = await supabase
        .from('kitchen_batches')
        .update(payload)
        .eq('id', batchId);

      if (updateError) {
        console.error('Error al iniciar preparación en cocina:', updateError);
        return { success: false, message: 'Error al actualizar estado en Supabase.' };
      }

      // Pasar ítems pendientes/activos del lote a En preparación
      await supabase
        .from('kitchen_batch_items')
        .update({ item_status: 'En preparación' })
        .eq('batch_id', batchId)
        .in('item_status', ['Pendiente', 'Activo']);

      // Sincronizar estado en Comandas POS (sin pisar comandas ya facturadas/canceladas)
      if (batch.order_id) {
        await supabase
          .from('sale_orders')
          .update({
            kitchen_status: 'En preparación',
            t_kitchen_start: nowIso,
          })
          .eq('id', batch.order_id)
          .not('status', 'in', '("Facturado","Cancelado")')
          .is('billing_details', null);
      }

      this.notifyKitchenUpdate('batch_started');

      return {
        success: true,
        message: `Preparación iniciada para Comanda #${batch.order_number}.`,
      };
    } catch (err) {
      console.error('Exception en startBatch:', err);
      return { success: false, message: 'Error inesperado al iniciar preparación.' };
    }
  },

  /**
   * Valida si una comanda puede cobrarse/cerrarse verificando su estado en el Monitor de Cocina (KDS).
   * Regla: no se puede cobrar si existen lotes abiertos (Pendiente / En preparación) en cocina,
   * o si contiene productos de fabricación que aún no fueron marcados como preparados (Listo) en KDS.
   * Comandas compuestas únicamente por productos de Reventa (sin lotes abiertos en cocina) sí pueden cobrarse.
   */
  async canOrderBeBilled(
    order: SaleOrder,
    catalog: SaleProduct[]
  ): Promise<{ allowed: boolean; reason?: string }> {
    try {
      const hasManufacturingItems = (order.items || []).some(
        (item) =>
          !item.isVoided &&
          isManufacturingProduct(item.productId, item.productName, item.category, catalog)
      );

      if (order.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(order.id)) {
        const { data: batches, error } = await supabase
          .from('kitchen_batches')
          .select('id, status')
          .eq('order_id', order.id);

        if (!error && Array.isArray(batches)) {
          const openBatches = batches.filter(
            (b: any) => b.status === 'Pendiente' || b.status === 'En preparación'
          );
          if (openBatches.length > 0) {
            return {
              allowed: false,
              reason:
                'No se puede cobrar esta comanda: todavía figura pendiente o en preparación en el Monitor de Cocina (KDS). Debe marcarse como preparada/lista en cocina antes de cobrar.',
            };
          }

          if (hasManufacturingItems) {
            const finishedBatches = batches.filter(
              (b: any) => b.status === 'Listo' || b.status === 'Entregado'
            );
            if (finishedBatches.length === 0) {
              return {
                allowed: false,
                reason:
                  'No se puede cobrar esta comanda: contiene productos de elaboración que aún no fueron marcados como preparados en el Monitor de Cocina (KDS).',
              };
            }
          }

          return { allowed: true };
        }
      }

      // Respaldo en memoria si no hubo consulta a BD
      if (hasManufacturingItems) {
        const isPreparedInMemory =
          order.kitchenStatus === 'Listo' ||
          order.status === 'Listo' ||
          order.status === 'Entregado';
        if (!isPreparedInMemory) {
          return {
            allowed: false,
            reason:
              'No se puede cobrar esta comanda hasta que el Monitor de Cocina (KDS) la marque como preparada/lista.',
          };
        }
      }

      return { allowed: true };
    } catch (err) {
      console.error('Error en canOrderBeBilled:', err);
      return {
        allowed: false,
        reason: 'No se pudo verificar el estado en el Monitor de Cocina. Intentá nuevamente.',
      };
    }
  },

  /**
   * Inicia en lote múltiples comandas seleccionadas vía checkbox
   */
  async startMultipleBatches(
    batchIds: string[],
    userId?: string,
    userName?: string
  ): Promise<{ success: boolean; startedCount: number; message: string }> {
    try {
      let startedCount = 0;
      for (const id of batchIds) {
        const res = await this.startBatch(id, userId, userName);
        if (res.success) startedCount++;
      }
      return {
        success: true,
        startedCount,
        message: `Se inició la preparación de ${startedCount} comanda(s).`,
      };
    } catch (err) {
      console.error('Exception en startMultipleBatches:', err);
      return { success: false, startedCount: 0, message: 'Error al iniciar comandas múltiples.' };
    }
  },

  /**
   * Marca como 'Listo' un lote finalizado en cocina
   * Guarda timestamp de fin, usuario, calcula prep_minutes y sincroniza con Comandas POS
   */
  async finishBatch(
    batchId: string,
    userId?: string,
    userName?: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      const now = new Date();
      const nowIso = now.toISOString();

      const { data: batch, error: getError } = await supabase
        .from('kitchen_batches')
        .select('id, order_id, order_number, status, created_at, started_at')
        .eq('id', batchId)
        .single();

      if (getError || !batch) {
        return { success: false, message: 'Lote de cocina no encontrado.' };
      }

      // Regla de negocio: preferentemente debe haber pasado por 'En preparación'
      const createdAt = new Date(batch.created_at);
      const startedAt = batch.started_at ? new Date(batch.started_at) : createdAt;
      const prepMinutes = Math.max(0, Math.round((now.getTime() - startedAt.getTime()) / 60000));
      const totalMinutes = Math.max(0, Math.round((now.getTime() - createdAt.getTime()) / 60000));

      const payload = {
        status: 'Listo',
        finished_at: nowIso,
        finished_by_user_id: userId && /^[0-9a-f-]{36}$/i.test(userId) ? userId : null,
        finished_by_user_name: userName || 'Cocina',
        prep_minutes: prepMinutes,
        total_minutes: totalMinutes,
      };

      const { error: updateError } = await supabase
        .from('kitchen_batches')
        .update(payload)
        .eq('id', batchId);

      if (updateError) {
        console.error('Error al finalizar lote en cocina:', updateError);
        return { success: false, message: 'Error al actualizar lote en Supabase.' };
      }

      // Marcar todos los ítems no cancelados del lote como Listo
      await supabase
        .from('kitchen_batch_items')
        .update({ item_status: 'Listo' })
        .eq('batch_id', batchId)
        .neq('item_status', 'Cancelado');

      // Sincronizar con Comandas POS para que pase a 'Listo' (azul)
      // Solo si NO quedan otros lotes abiertos de la misma comanda y la comanda NO está ya Facturada/Cancelada
      if (batch.order_id) {
        const { data: remainingOpen } = await supabase
          .from('kitchen_batches')
          .select('id')
          .eq('order_id', batch.order_id)
          .in('status', ['Pendiente', 'En preparación']);

        if (!remainingOpen || remainingOpen.length === 0) {
          await supabase
            .from('sale_orders')
            .update({
              status: 'Listo',
              kitchen_status: 'Listo',
              t3_kitchen_output_at: nowIso,
              t_kitchen_end: nowIso,
            })
            .eq('id', batch.order_id)
            .not('status', 'in', '("Facturado","Cancelado")')
            .is('billing_details', null);
        }
      }

      this.notifyKitchenUpdate('batch_finished');

      return {
        success: true,
        message: `Comanda #${batch.order_number} finalizada y marcada como Lista 🔵.`,
      };
    } catch (err) {
      console.error('Exception en finishBatch:', err);
      return { success: false, message: 'Error inesperado al finalizar comanda.' };
    }
  },

  /**
   * Actualiza el estado individual de un ítem dentro de una tarjeta KDS (Pendiente | En preparación | Listo)
   */
  async updateItemStatus(itemId: string, status: KitchenItemStatus): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('kitchen_batch_items')
        .update({ item_status: status })
        .eq('id', itemId);

      if (error) {
        console.error('Error al actualizar estado de ítem en cocina:', error);
        return false;
      }

      this.notifyKitchenUpdate('item_status_updated');
      return true;
    } catch (err) {
      console.error('Exception en updateItemStatus:', err);
      return false;
    }
  },

  /**
   * Finaliza múltiples lotes agrupados en una misma tarjeta unificada de mesa/pedido
   */
  async finishMultipleBatches(
    batchIds: string[],
    userId?: string,
    userName?: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      let lastMessage = 'Pedido marcado como listo 🔵.';
      for (const id of batchIds) {
        const res = await this.finishBatch(id, userId, userName);
        if (res.success) lastMessage = res.message;
      }
      return { success: true, message: lastMessage };
    } catch (err) {
      console.error('Exception en finishMultipleBatches:', err);
      return { success: false, message: 'Error al finalizar comandas agrupadas.' };
    }
  },

  /**
   * Elimina múltiples lotes agrupados en una misma tarjeta unificada
   */
  async deleteMultipleBatches(batchIds: string[]): Promise<boolean> {
    try {
      for (const id of batchIds) {
        await this.deleteBatch(id);
      }
      return true;
    } catch (err) {
      console.error('Exception en deleteMultipleBatches:', err);
      return false;
    }
  },

  /**
   * Elimina un lote de cocina (útil para pruebas o descarte de lotes)
   */
  async deleteBatch(batchId: string): Promise<boolean> {
    try {
      const { error } = await supabase.from('kitchen_batches').delete().eq('id', batchId);
      if (error) {
        console.error('Error al eliminar lote en cocina:', error);
        return false;
      }
      this.notifyKitchenUpdate('batch_deleted');
      return true;
    } catch (err) {
      console.error('Exception en deleteBatch:', err);
      return false;
    }
  },

  /**
   * Suscribe de forma 100% orientada a eventos (sin polling) a nuevas comandas y cambios de cocina:
   * - Postgres Changes (Supabase Realtime) en kitchen_batches, kitchen_batch_items y sale_orders
   * - Broadcast de Supabase (multidispositivo inmediato incluso sin publicación de replicación)
   * - BroadcastChannel y CustomEvent del navegador (mismo dispositivo / otras pestañas)
   */
  subscribeToChanges(onUpdate: () => void): () => void {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const triggerDebounced = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        onUpdate();
      }, 220);
    };

    const cleanups: Array<() => void> = [];

    // 1. Eventos locales (misma pestaña)
    if (typeof window !== 'undefined') {
      const handleLocalEvent = () => triggerDebounced();
      window.addEventListener(KDS_LOCAL_EVENT, handleLocalEvent);
      cleanups.push(() => window.removeEventListener(KDS_LOCAL_EVENT, handleLocalEvent));

      // 2. Eventos entre pestañas del mismo navegador
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const bc = new BroadcastChannel(KDS_BROADCAST_CHANNEL);
          bc.onmessage = () => triggerDebounced();
          cleanups.push(() => bc.close());
        } catch {
          // Ignorar si BroadcastChannel no está disponible
        }
      }
    }

    // 3. Eventos push desde Supabase (Postgres Changes + Broadcast multidispositivo)
    try {
      const dbChannel = supabase
        .channel('kds_realtime_channel_' + Math.random().toString(36).substring(7))
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'kitchen_batches' },
          () => triggerDebounced()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'kitchen_batch_items' },
          () => triggerDebounced()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'sale_orders' },
          () => triggerDebounced()
        )
        .subscribe();

      const broadcastChannel = supabase
        .channel(KDS_SUPABASE_BROADCAST_TOPIC)
        .on('broadcast', { event: 'kds_updated' }, () => triggerDebounced())
        .subscribe();

      cleanups.push(() => {
        supabase.removeChannel(dbChannel);
        supabase.removeChannel(broadcastChannel);
      });
    } catch (err) {
      console.warn('Advertencia al suscribir canal de eventos de cocina:', err);
    }

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      cleanups.forEach((fn) => fn());
    };
  },

  /**
   * Genera el Resumen Consolidado de Producción sumando cantidades por producto
   * pero aislando estrictamente por variantes (selectedOptions) y observaciones de línea
   */
  getConsolidatedProduction(batches: KitchenBatch[]): ConsolidatedProductionItem[] {
    const map = new Map<string, ConsolidatedProductionItem>();

    batches.forEach((batch) => {
      // Solo considerar lotes pendientes o en preparación
      if (batch.status !== 'Pendiente' && batch.status !== 'En preparación') return;

      batch.items.forEach((item) => {
        // Excluir ítems cancelados o ya marcados como listos/emplatados
        if (item.itemStatus === 'Cancelado' || item.itemStatus === 'Listo') return;

        // Normalizar opciones para ordenar y construir clave única
        const sortedOptions = (item.selectedOptions || [])
          .map((o) => `${o.groupName || ''}:${o.optionName || ''}`)
          .sort()
          .join('|');

        const normComment = (item.lineComment || '').trim().toUpperCase();

        // Clave única discriminando producto + variantes + observación
        const uniqueKey = `${item.productName.trim().toUpperCase()}___OPT[${sortedOptions}]___OBS[${normComment}]`;

        if (!map.has(uniqueKey)) {
          map.set(uniqueKey, {
            key: uniqueKey,
            productName: item.productName,
            totalQuantity: item.quantity,
            selectedOptions: item.selectedOptions,
            lineComment: item.lineComment,
            orderNumbers: [batch.orderNumber],
            batchIds: [batch.id],
          });
        } else {
          const existing = map.get(uniqueKey)!;
          existing.totalQuantity += item.quantity;
          if (!existing.orderNumbers.includes(batch.orderNumber)) {
            existing.orderNumbers.push(batch.orderNumber);
          }
          if (!existing.batchIds.includes(batch.id)) {
            existing.batchIds.push(batch.id);
          }
        }
      });
    });

    return Array.from(map.values()).sort((a, b) => b.totalQuantity - a.totalQuantity);
  },
};
