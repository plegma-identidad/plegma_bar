import { supabase } from '../lib/supabase';
import {
  CenterOverrideItemType,
  CenterProductOverride,
  Combo,
  SaleProduct,
} from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapOverrideRow(row: any): CenterProductOverride {
  return {
    id: row.id,
    centerId: row.center_id,
    itemType: (row.item_type as CenterOverrideItemType) || 'sale_product',
    productId: row.product_id,
    isExtended: row.is_extended ?? true,
    isAvailable: row.is_available ?? true,
    priceOverride: row.price_override != null ? Number(row.price_override) : null,
    updatedAt: row.updated_at || undefined,
  };
}

export const centerPricingService = {
  /**
   * Obtiene todos los overrides de precio y disponibilidad de todas las concesiones (para el reporte comparativo)
   */
  async getAllOverrides(): Promise<CenterProductOverride[]> {
    try {
      const { data, error } = await supabase
        .from('center_product_overrides')
        .select('*');

      if (error) {
        if (error.code !== '42P01' && error.code !== 'PGRST205') {
          console.warn('Advertencia al leer center_product_overrides:', error.message);
        }
        return [];
      }
      return (data || []).map(mapOverrideRow);
    } catch {
      return [];
    }
  },

  /**
   * Obtiene overrides de una concesión puntual (para aplicar en Comandas POS)
   */
  async getOverridesForCenter(centerId: string): Promise<CenterProductOverride[]> {
    if (!centerId || !UUID_REGEX.test(centerId)) return [];
    try {
      const { data, error } = await supabase
        .from('center_product_overrides')
        .select('*')
        .eq('center_id', centerId);

      if (error) {
        if (error.code !== '42P01' && error.code !== 'PGRST205') {
          console.warn('Advertencia al leer overrides de concesión:', error.message);
        }
        return [];
      }
      return (data || []).map(mapOverrideRow);
    } catch {
      return [];
    }
  },

  /**
   * Guarda o actualiza disponibilidad y precio de un producto/combo en una concesión
   */
  async upsertOverride(payload: {
    centerId: string;
    itemType: CenterOverrideItemType;
    productId: string;
    isExtended?: boolean;
    isAvailable: boolean;
    priceOverride: number | null;
  }): Promise<{ data: CenterProductOverride | null; error?: string }> {
    if (!UUID_REGEX.test(payload.centerId) || !UUID_REGEX.test(payload.productId)) {
      return { data: null, error: 'Identificadores inválidos para guardar el precio por concesión.' };
    }
    try {
      const baseRow = {
        center_id: payload.centerId,
        item_type: payload.itemType,
        product_id: payload.productId,
        is_available: payload.isAvailable,
        price_override:
          payload.priceOverride !== null && !Number.isNaN(Number(payload.priceOverride))
            ? Number(payload.priceOverride)
            : null,
        updated_at: new Date().toISOString(),
      };
      const extendedRow = {
        ...baseRow,
        is_extended: payload.isExtended ?? true,
      };

      let { data, error } = await supabase
        .from('center_product_overrides')
        .upsert(extendedRow, { onConflict: 'center_id,item_type,product_id' })
        .select('*')
        .single();

      // Fallback si is_extended aún no fue migrado
      if (error && (error.code === '42703' || error.code === 'PGRST204' || (error.message || '').includes('is_extended'))) {
        const retry = await supabase
          .from('center_product_overrides')
          .upsert(baseRow, { onConflict: 'center_id,item_type,product_id' })
          .select('*')
          .single();
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        return {
          data: null,
          error:
            error.code === '42P01' || error.code === 'PGRST205'
              ? 'Primero ejecutá la migración SQL de concesiones en Supabase.'
              : error.message || 'No se pudo guardar el precio de la concesión.',
        };
      }
      return { data: mapOverrideRow(data) };
    } catch (err: any) {
      return { data: null, error: err?.message || 'Error inesperado al guardar override.' };
    }
  },

  /**
   * Copia los precios y disponibilidad actuales de Casa Madre a una concesión (usado al crear concesión o re-sincronizar)
   */
  async copyFromHouseToCenter(
    centerId: string,
    saleProducts: SaleProduct[],
    combos: Combo[],
    options?: { overwriteExisting?: boolean }
  ): Promise<{ success: boolean; count: number; error?: string }> {
    if (!UUID_REGEX.test(centerId)) {
      return { success: false, count: 0, error: 'Concesión inválida.' };
    }

    try {
      const nowIso = new Date().toISOString();
      const rows: any[] = [];

      (saleProducts || []).forEach((p) => {
        if (!p.id || !UUID_REGEX.test(p.id)) return;
        rows.push({
          center_id: centerId,
          item_type: 'sale_product',
          product_id: p.id,
          is_available: p.active !== false,
          price_override: Number(p.sellingPrice) || 0,
          updated_at: nowIso,
        });
      });

      (combos || []).forEach((c) => {
        if (!c.id || !UUID_REGEX.test(c.id)) return;
        rows.push({
          center_id: centerId,
          item_type: 'combo',
          product_id: c.id,
          is_available: c.active !== false,
          price_override: Number(c.sellingPrice) || 0,
          updated_at: nowIso,
        });
      });

      if (rows.length === 0) {
        return { success: true, count: 0 };
      }

      const { error } = await supabase
        .from('center_product_overrides')
        .upsert(rows, {
          onConflict: 'center_id,item_type,product_id',
          ignoreDuplicates: !options?.overwriteExisting,
        });

      if (error) {
        return {
          success: false,
          count: 0,
          error:
            error.code === '42P01' || error.code === 'PGRST205'
              ? 'Primero ejecutá la migración SQL de concesiones en Supabase.'
              : error.message,
        };
      }

      return { success: true, count: rows.length };
    } catch (err: any) {
      return { success: false, count: 0, error: err?.message || 'Error al copiar precios.' };
    }
  },
};
