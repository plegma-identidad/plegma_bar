import { supabase } from '../lib/supabase';
import { auditLogsService } from './auditLogsService';
import { StockTransfer, StockTransferItem, StockTransferStatus } from '../types';

async function adjustCenterItemStock(
  centerId: string,
  itemId: string,
  delta: number
): Promise<boolean> {
  try {
    const { data: existing } = await supabase
      .from('center_item_stocks')
      .select('id, current_stock, min_stock, max_stock')
      .eq('center_id', centerId)
      .eq('item_id', itemId)
      .maybeSingle();

    const currentStock = Number(existing?.current_stock || 0);
    const nextStock = Math.max(0, Number((currentStock + delta).toFixed(3)));

    const { error } = await supabase.from('center_item_stocks').upsert(
      {
        center_id: centerId,
        item_id: itemId,
        current_stock: nextStock,
        min_stock: existing?.min_stock ?? 0,
        max_stock: existing?.max_stock ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'center_id,item_id' }
    );

    if (error) {
      console.error('Error ajustando stock en center_item_stocks:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Excepción ajustando stock en center_item_stocks:', err);
    return false;
  }
}

export const stockTransfersService = {
  /**
   * Obtiene mapa de stock disponible por item_id en una concesión concreta
   */
  async getCenterStockMap(centerId: string): Promise<Record<string, number>> {
    if (!centerId) return {};
    try {
      const { data, error } = await supabase
        .from('center_item_stocks')
        .select('item_id, current_stock')
        .eq('center_id', centerId);
      if (error || !data) return {};
      const map: Record<string, number> = {};
      data.forEach((row: any) => {
        map[row.item_id] = Number(row.current_stock) || 0;
      });
      return map;
    } catch {
      return {};
    }
  },

  /**
   * Lista traslados visibles para una concesión (enviados o recibidos) o consolidados
   */
  async getTransfers(options?: {
    centerId?: string | 'ALL' | null;
    accessibleCenterIds?: string[];
  }): Promise<StockTransfer[]> {
    try {
      let query = supabase
        .from('stock_transfers')
        .select('*')
        .order('created_at', { ascending: false });

      if (options?.centerId && options.centerId !== 'ALL') {
        query = query.or(
          `from_center_id.eq.${options.centerId},to_center_id.eq.${options.centerId}`
        );
      } else if (options?.accessibleCenterIds && options.accessibleCenterIds.length > 0) {
        const list = options.accessibleCenterIds.join(',');
        query = query.or(`from_center_id.in.(${list}),to_center_id.in.(${list})`);
      }

      const { data: transfersData, error } = await query;
      if (error) {
        if (error.code !== '42P01' && error.code !== 'PGRST205') {
          console.warn('Error al leer stock_transfers:', error.message);
        }
        return [];
      }
      if (!transfersData || transfersData.length === 0) return [];

      const ids = transfersData.map((t: any) => t.id);
      const { data: itemsData } = await supabase
        .from('stock_transfer_items')
        .select('*')
        .in('transfer_id', ids)
        .order('created_at', { ascending: true });

      const itemsByTransfer = new Map<string, StockTransferItem[]>();
      (itemsData || []).forEach((row: any) => {
        const list = itemsByTransfer.get(row.transfer_id) || [];
        list.push({
          id: row.id,
          transferId: row.transfer_id,
          itemId: row.item_id,
          itemCode: row.item_code || '',
          itemName: row.item_name,
          unit: row.unit || 'un',
          quantitySent: Number(row.quantity_sent) || 0,
          quantityReceived:
            row.quantity_received != null ? Number(row.quantity_received) : undefined,
          unitCost: Number(row.unit_cost) || 0,
          subtotalCost: Number(row.subtotal_cost) || 0,
          notes: row.notes || undefined,
        });
        itemsByTransfer.set(row.transfer_id, list);
      });

      return transfersData.map((row: any) => ({
        id: row.id,
        transferNumber: Number(row.transfer_number) || 0,
        fromCenterId: row.from_center_id,
        toCenterId: row.to_center_id,
        status: (row.status as StockTransferStatus) || 'En tránsito',
        notes: row.notes || undefined,
        estimatedTotalCost: Number(row.estimated_total_cost) || 0,
        sentByUserId: row.sent_by_user_id || undefined,
        sentByUserName: row.sent_by_user_name || undefined,
        sentAt: row.sent_at || row.created_at,
        receivedByUserId: row.received_by_user_id || undefined,
        receivedByUserName: row.received_by_user_name || undefined,
        receivedAt: row.received_at || undefined,
        cancelledByUserName: row.cancelled_by_user_name || undefined,
        cancelledAt: row.cancelled_at || undefined,
        cancelReason: row.cancel_reason || undefined,
        createdAt: row.created_at,
        items: itemsByTransfer.get(row.id) || [],
      }));
    } catch (err) {
      console.error('Excepción en getTransfers:', err);
      return [];
    }
  },

  /**
   * Paso 1: Crear traslado (descuenta stock en Concesión Origen y queda 'En tránsito')
   */
  async createTransfer(payload: {
    fromCenterId: string;
    fromCenterName: string;
    toCenterId: string;
    toCenterName: string;
    notes?: string;
    sentByUserId?: string;
    sentByUserName: string;
    items: Array<{
      itemId: string;
      itemCode?: string;
      itemName: string;
      unit: string;
      quantitySent: number;
      unitCost: number;
      notes?: string;
    }>;
  }): Promise<{ success: boolean; transferId?: string; message: string }> {
    if (!payload.fromCenterId || !payload.toCenterId) {
      return { success: false, message: 'Seleccioná concesión de origen y destino.' };
    }
    if (payload.fromCenterId === payload.toCenterId) {
      return { success: false, message: 'La concesión de origen y destino deben ser distintas.' };
    }
    if (!payload.items || payload.items.length === 0) {
      return { success: false, message: 'Agregá al menos una materia prima al traslado.' };
    }

    try {
      const nowIso = new Date().toISOString();
      const estimatedTotalCost = payload.items.reduce(
        (acc, it) => acc + Number(it.quantitySent) * Number(it.unitCost || 0),
        0
      );

      const { data: inserted, error } = await supabase
        .from('stock_transfers')
        .insert({
          from_center_id: payload.fromCenterId,
          to_center_id: payload.toCenterId,
          status: 'En tránsito',
          notes: payload.notes?.trim() || null,
          estimated_total_cost: Number(estimatedTotalCost.toFixed(2)),
          sent_by_user_id: payload.sentByUserId || null,
          sent_by_user_name: payload.sentByUserName,
          sent_at: nowIso,
          created_at: nowIso,
        })
        .select('*')
        .single();

      if (error || !inserted) {
        return {
          success: false,
          message:
            error?.code === '42P01' || error?.code === 'PGRST205'
              ? 'Primero ejecutá el script SQL de migración en Supabase.'
              : error?.message || 'No se pudo registrar el traslado.',
        };
      }

      const itemsPayload = payload.items.map((it) => ({
        transfer_id: inserted.id,
        item_id: it.itemId,
        item_code: it.itemCode || null,
        item_name: it.itemName,
        unit: it.unit || 'un',
        quantity_sent: Number(it.quantitySent),
        unit_cost: Number(it.unitCost) || 0,
        subtotal_cost: Number((Number(it.quantitySent) * Number(it.unitCost || 0)).toFixed(2)),
        notes: it.notes?.trim() || null,
        created_at: nowIso,
      }));

      const { error: itemsErr } = await supabase
        .from('stock_transfer_items')
        .insert(itemsPayload);

      if (itemsErr) {
        console.error('Error al insertar ítems de traslado:', itemsErr);
        return { success: false, message: 'Error al guardar el detalle de insumos del traslado.' };
      }

      // Descontar stock en la Concesión Origen
      for (const it of payload.items) {
        await adjustCenterItemStock(payload.fromCenterId, it.itemId, -Number(it.quantitySent));
      }

      auditLogsService
        .create({
          userId: payload.sentByUserId || '',
          userName: payload.sentByUserName,
          action: `Traslado #${inserted.transfer_number} enviado`,
          entityType: 'stock' as any,
          entityId: inserted.id,
          oldValue: payload.fromCenterName,
          newValue: payload.toCenterName,
          details: `Envío de ${payload.items.length} insumo(s) desde "${payload.fromCenterName}" hacia "${payload.toCenterName}" (En tránsito).`,
        })
        .catch(() => {});

      return {
        success: true,
        transferId: inserted.id,
        message: `Traslado #${inserted.transfer_number} enviado. Stock descontado en ${payload.fromCenterName} (En tránsito).`,
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error inesperado al crear traslado.' };
    }
  },

  /**
   * Paso 2: Confirmar recepción en Destino (suma stock en Concesión Destino y pasa a 'Recibido')
   */
  async receiveTransfer(payload: {
    transfer: StockTransfer;
    fromCenterName: string;
    toCenterName: string;
    receivedByUserId?: string;
    receivedByUserName: string;
    receivedQuantities?: Record<string, number>; // itemRowId -> qtyReceived
  }): Promise<{ success: boolean; message: string }> {
    const { transfer } = payload;
    if (transfer.status !== 'En tránsito') {
      return { success: false, message: 'Solo se pueden recibir traslados en estado "En tránsito".' };
    }

    try {
      const nowIso = new Date().toISOString();

      const { error } = await supabase
        .from('stock_transfers')
        .update({
          status: 'Recibido',
          received_by_user_id: payload.receivedByUserId || null,
          received_by_user_name: payload.receivedByUserName,
          received_at: nowIso,
        })
        .eq('id', transfer.id)
        .eq('status', 'En tránsito');

      if (error) {
        return { success: false, message: error.message || 'No se pudo confirmar la recepción.' };
      }

      for (const item of transfer.items) {
        const qtyReceived =
          payload.receivedQuantities && payload.receivedQuantities[item.id] != null
            ? Math.max(0, Number(payload.receivedQuantities[item.id]))
            : item.quantitySent;

        await supabase
          .from('stock_transfer_items')
          .update({ quantity_received: qtyReceived })
          .eq('id', item.id);

        if (qtyReceived > 0) {
          await adjustCenterItemStock(transfer.toCenterId, item.itemId, qtyReceived);
        }
      }

      auditLogsService
        .create({
          userId: payload.receivedByUserId || '',
          userName: payload.receivedByUserName,
          action: `Traslado #${transfer.transferNumber} recibido`,
          entityType: 'stock' as any,
          entityId: transfer.id,
          oldValue: payload.fromCenterName,
          newValue: payload.toCenterName,
          details: `Recepción confirmada de ${transfer.items.length} insumo(s) en "${payload.toCenterName}" desde "${payload.fromCenterName}".`,
        })
        .catch(() => {});

      return {
        success: true,
        message: `Traslado #${transfer.transferNumber} recibido. Stock acreditado en ${payload.toCenterName}.`,
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error inesperado al recibir traslado.' };
    }
  },

  /**
   * Anular un traslado En tránsito (devuelve el stock descontado a Concesión Origen)
   */
  async cancelTransfer(payload: {
    transfer: StockTransfer;
    fromCenterName: string;
    toCenterName: string;
    cancelledByUserName: string;
    reason?: string;
  }): Promise<{ success: boolean; message: string }> {
    const { transfer } = payload;
    if (transfer.status !== 'En tránsito') {
      return { success: false, message: 'Solo se pueden anular traslados en estado "En tránsito".' };
    }

    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('stock_transfers')
        .update({
          status: 'Anulado',
          cancelled_by_user_name: payload.cancelledByUserName,
          cancelled_at: nowIso,
          cancel_reason: payload.reason?.trim() || 'Anulado por usuario',
        })
        .eq('id', transfer.id)
        .eq('status', 'En tránsito');

      if (error) {
        return { success: false, message: error.message || 'No se pudo anular el traslado.' };
      }

      // Reintegrar stock a Concesión Origen
      for (const item of transfer.items) {
        await adjustCenterItemStock(transfer.fromCenterId, item.itemId, Number(item.quantitySent));
      }

      auditLogsService
        .create({
          userId: '',
          userName: payload.cancelledByUserName,
          action: `Traslado #${transfer.transferNumber} anulado`,
          entityType: 'stock' as any,
          entityId: transfer.id,
          oldValue: payload.fromCenterName,
          newValue: 'Anulado',
          details: `Traslado hacia "${payload.toCenterName}" anulado (${payload.reason || 'Sin motivo'}). Stock reintegrado en "${payload.fromCenterName}".`,
        })
        .catch(() => {});

      return {
        success: true,
        message: `Traslado #${transfer.transferNumber} anulado. Stock reintegrado en ${payload.fromCenterName}.`,
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error inesperado al anular traslado.' };
    }
  },
};
