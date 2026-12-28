import { supabase } from '../lib/supabase';
import { applyCenterFilter, getFilterCenterId, getWriteCenterId } from '../lib/centerScope';
import { Item, ProviderItemRelation } from '../types';

export const itemsService = {
  /**
   * Genera el próximo código secuencial único (INS-XXX / INS-XXXX) evitando colisiones
   * con códigos existentes en el catálogo.
   */
  generateNextCode(existingItems: Array<{ code?: string | null }> = []): string {
    const existingSet = new Set(
      existingItems
        .map((it) => (it?.code || '').trim().toUpperCase())
        .filter(Boolean)
    );

    let maxSeq = 0;
    for (const code of existingSet) {
      const match = code.match(/^INS-(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!Number.isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    }

    let nextNum = Math.max(100, maxSeq + 1);
    let candidate = `INS-${String(nextNum).padStart(3, '0')}`;
    while (existingSet.has(candidate.toUpperCase())) {
      nextNum += 1;
      candidate = `INS-${String(nextNum).padStart(3, '0')}`;
    }
    return candidate;
  },

  /**
   * Obtiene el catálogo compartido de insumos desde Supabase y superpone el stock
   * propio de la concesión activa desde center_item_stocks (en modo consolidado suma stock).
   */
  async getAll(): Promise<Item[]> {
    const [{ data, error }, stockRes] = await Promise.all([
      supabase.from('items').select('*').order('name', { ascending: true }),
      applyCenterFilter(supabase.from('center_item_stocks').select('*')),
    ]);

    if (error) {
      console.error('Error al obtener insumos de Supabase:', error);
      return [];
    }

    const filterCenterId = getFilterCenterId();
    const stockRows = stockRes.error ? [] : stockRes.data || [];

    // Construir mapa de stock por item_id para el centro activo (o suma consolidada)
    const stockByItemId = new Map<string, { currentStock: number; minStock: number; maxStock?: number }>();
    stockRows.forEach((sr: any) => {
      const existing = stockByItemId.get(sr.item_id);
      if (filterCenterId) {
        stockByItemId.set(sr.item_id, {
          currentStock: Number(sr.current_stock) || 0,
          minStock: Number(sr.min_stock) || 0,
          maxStock: sr.max_stock != null ? Number(sr.max_stock) : undefined,
        });
      } else {
        stockByItemId.set(sr.item_id, {
          currentStock: (existing?.currentStock || 0) + (Number(sr.current_stock) || 0),
          minStock: (existing?.minStock || 0) + (Number(sr.min_stock) || 0),
          maxStock:
            sr.max_stock != null
              ? (existing?.maxStock || 0) + Number(sr.max_stock)
              : existing?.maxStock,
        });
      }
    });

    return (data || []).map((row) => {
      const centerStock = stockByItemId.get(row.id);
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description || '',
        category: row.category,
        subcategory: row.subcategory || '',
        brand: row.brand || '',
        storageUnit: row.storage_unit || 'un',
        purchaseUnit: row.purchase_unit || 'un',
        packQuantity: Number(row.pack_quantity) || 1,
        location: row.location || 'Depósito',
        currentStock: centerStock ? centerStock.currentStock : 0,
        minStock: centerStock ? centerStock.minStock : Number(row.min_stock) || 0,
        maxStock:
          centerStock?.maxStock != null ? centerStock.maxStock : Number(row.max_stock) || 0,
        currentPrice: Number(row.current_price) || 0,
        active: row.active ?? true,
        createdAt: row.created_at || undefined,
      };
    });
  },

  /**
   * Guarda o actualiza un insumo en el catálogo compartido devolviendo resultado detallado
   * (item guardado o mensaje de error). Reintenta automáticamente si ocurre colisión de código (23505).
   */
  async saveDetailed(item: Item): Promise<{ item: Item | null; error: string | null }> {
    const isNew = !item.id || item.id.startsWith('item-') || item.id.startsWith('ins-');
    const toFinite = (val: any, fallback = 0) => {
      const n = Number(val);
      return Number.isFinite(n) ? n : fallback;
    };

    const cleanName = (item.name || '').trim();
    if (!cleanName) {
      return { item: null, error: 'El nombre del insumo es obligatorio.' };
    }

    let codeToUse = (item.code || '').trim();
    if (isNew && !codeToUse) {
      const { data: existingCodes } = await supabase.from('items').select('code');
      codeToUse = this.generateNextCode(existingCodes || []);
    }

    const dbPayload: any = {
      code: codeToUse,
      name: cleanName,
      description: (item.description || cleanName).trim(),
      category: (item.category || '').trim() || 'Almacén',
      subcategory: (item.subcategory || '').trim(),
      brand: (item.brand || '').trim() || 'Genérica',
      storage_unit: (item.storageUnit || '').trim() || 'un',
      purchase_unit: (item.purchaseUnit || '').trim() || 'un',
      pack_quantity: Math.max(1, toFinite(item.packQuantity, 1)),
      location: (item.location || '').trim(),
      min_stock: toFinite(item.minStock, 0),
      max_stock: toFinite(item.maxStock, 0),
      current_price: toFinite(item.currentPrice, 0),
      active: item.active ?? true,
    };

    if (!isNew) {
      dbPayload.id = item.id;
    }

    const executeUpsert = async (payload: any) =>
      supabase.from('items').upsert(payload).select('*').single();

    let { data, error } = await executeUpsert(dbPayload);

    // Si es un insumo nuevo y el código ya existía (unique constraint 23505), generar uno libre y reintentar
    let retryCount = 0;
    while (
      isNew &&
      retryCount < 3 &&
      error &&
      error.code === '23505' &&
      ((error.message || '').toLowerCase().includes('code') ||
        (error.details || '').toLowerCase().includes('code'))
    ) {
      retryCount += 1;
      const { data: existingCodes } = await supabase.from('items').select('code');
      const nextCode = this.generateNextCode(existingCodes || []);
      console.warn(
        `Código de insumo duplicado ("${dbPayload.code}"). Reintentando (${retryCount}/3) con "${nextCode}".`
      );
      dbPayload.code = nextCode;
      const retry = await executeUpsert(dbPayload);
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      console.error('Error al guardar insumo en Supabase:', error);
      return {
        item: null,
        error: error?.message || 'Error desconocido al guardar el insumo en Supabase.',
      };
    }

    // Persistir stock físico aislado en center_item_stocks para la concesión activa
    const writeCenterId = getWriteCenterId();
    if (writeCenterId) {
      const { error: stockError } = await supabase.from('center_item_stocks').upsert(
        {
          center_id: writeCenterId,
          item_id: data.id,
          current_stock: toFinite(item.currentStock, 0),
          min_stock: toFinite(item.minStock, 0),
          max_stock: item.maxStock != null ? toFinite(item.maxStock, 0) : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'center_id,item_id' }
      );
      if (stockError) {
        console.warn('Advertencia al actualizar stock en center_item_stocks:', stockError);
      }
    }

    return {
      item: {
        id: data.id,
        code: data.code,
        name: data.name,
        description: data.description || '',
        category: data.category,
        subcategory: data.subcategory || '',
        brand: data.brand || '',
        storageUnit: data.storage_unit || 'un',
        purchaseUnit: data.purchase_unit || 'un',
        packQuantity: Number(data.pack_quantity) || 1,
        location: data.location || 'Depósito',
        currentStock: toFinite(item.currentStock, 0),
        minStock: toFinite(item.minStock, 0),
        maxStock: toFinite(item.maxStock, 0),
        currentPrice: Number(data.current_price) || 0,
        active: data.active ?? true,
        createdAt: data.created_at || undefined,
      },
      error: null,
    };
  },

  /**
   * Guarda o actualiza un insumo en el catálogo compartido y actualiza su stock en la concesión activa.
   */
  async save(item: Item): Promise<Item | null> {
    const { item: saved } = await this.saveDetailed(item);
    return saved;
  },

  /**
   * Elimina un insumo de Supabase.
   */
  async delete(id: string): Promise<boolean> {
    const { error } = await supabase
      .from('items')
      .delete()
      .eq('id', id);

    if (error) {
      console.error(`Error al eliminar insumo (${id}) de Supabase:`, error);
      return false;
    }

    return true;
  },

  /**
   * Obtiene todas las relaciones proveedor <-> insumo.
   */
  async getProviderRelations(): Promise<ProviderItemRelation[]> {
    const { data, error } = await supabase
      .from('provider_items')
      .select('*');

    if (error) {
      console.error('Error al obtener relaciones proveedor-insumo de Supabase:', error);
      return [];
    }

    return (data || []).map((row) => ({
      id: row.id,
      providerId: row.provider_id,
      itemId: row.item_id,
      supplierProductCode: row.supplier_product_code || '',
      purchaseUnit: row.purchase_unit || '',
      packQuantity: Number(row.pack_quantity) || 1,
      minStock: Number(row.min_stock) || 0,
      maxStock: Number(row.max_stock) || 0,
      lastPurchasePrice: Number(row.last_purchase_price) || 0,
      lastPurchaseDate: row.last_purchase_date || undefined,
      isPrimarySupplier: row.is_primary_supplier ?? false,
      active: row.active ?? true,
    }));
  },

  /**
   * Guarda o actualiza una relación proveedor-insumo.
   */
  async saveProviderRelation(rel: Partial<ProviderItemRelation>): Promise<ProviderItemRelation | null> {
    const dbPayload: any = {
      provider_id: rel.providerId,
      item_id: rel.itemId,
      supplier_product_code: rel.supplierProductCode,
      purchase_unit: rel.purchaseUnit,
      pack_quantity: rel.packQuantity,
      min_stock: rel.minStock,
      max_stock: rel.maxStock,
      last_purchase_price: rel.lastPurchasePrice,
      is_primary_supplier: rel.isPrimarySupplier ?? false,
      active: rel.active ?? true,
    };

    if (rel.id && !rel.id.startsWith('pir-')) {
      dbPayload.id = rel.id;
    }

    const { data, error } = await supabase
      .from('provider_items')
      .upsert(dbPayload, { onConflict: 'provider_id,item_id' })
      .select('*')
      .single();

    if (error) {
      console.error('Error al guardar relacion proveedor-insumo en Supabase:', error);
      return null;
    }

    return {
      id: data.id,
      providerId: data.provider_id,
      itemId: data.item_id,
      supplierProductCode: data.supplier_product_code || '',
      purchaseUnit: data.purchase_unit || '',
      packQuantity: Number(data.pack_quantity) || 1,
      minStock: Number(data.min_stock) || 0,
      maxStock: Number(data.max_stock) || 0,
      lastPurchasePrice: Number(data.last_purchase_price) || 0,
      lastPurchaseDate: data.last_purchase_date || undefined,
      isPrimarySupplier: data.is_primary_supplier ?? false,
      active: data.active ?? true,
    };
  },

  /**
   * Sincroniza la lista completa de proveedores habilitados para un insumo:
   * - Elimina (o desactiva como fallback) las relaciones quitadas.
   * - Garantiza que como máximo un proveedor quede marcado como principal (is_primary_supplier = true).
   * - Persiste/actualiza el resto mediante upsert por (provider_id, item_id).
   */
  async syncProviderRelations(
    itemId: string,
    relations: Partial<ProviderItemRelation>[]
  ): Promise<ProviderItemRelation[] | null> {
    // Deduplicar por providerId manteniendo la última entrada válida
    const dedupMap = new Map<string, Partial<ProviderItemRelation>>();
    for (const rel of relations) {
      if (!rel.providerId) continue;
      dedupMap.set(rel.providerId, rel);
    }

    const validRelations = Array.from(dedupMap.values());

    // Garantizar exactamente un proveedor principal si hay al menos uno
    let primaryAssigned = false;
    const normalized = validRelations.map((rel) => {
      const shouldBePrimary = !primaryAssigned && Boolean(rel.isPrimarySupplier);
      if (shouldBePrimary) primaryAssigned = true;
      return {
        ...rel,
        isPrimarySupplier: shouldBePrimary,
      };
    });

    if (normalized.length > 0 && !primaryAssigned) {
      normalized[0].isPrimarySupplier = true;
    }

    const keptProviderIds = new Set(normalized.map((r) => r.providerId as string));

    // 1. Limpiar relaciones que ya no pertenecen al insumo
    const { data: existingRows, error: fetchError } = await supabase
      .from('provider_items')
      .select('id, provider_id')
      .eq('item_id', itemId);

    if (fetchError) {
      console.error('Error al consultar relaciones existentes de provider_items:', fetchError);
    } else if (existingRows && existingRows.length > 0) {
      const idsToDelete = existingRows
        .filter((row: any) => !keptProviderIds.has(row.provider_id))
        .map((row: any) => row.id);

      if (idsToDelete.length > 0) {
        const { error: deleteError } = await supabase
          .from('provider_items')
          .delete()
          .in('id', idsToDelete);

        if (deleteError) {
          console.error('Error al eliminar relaciones obsoletas en provider_items, aplicando fallback:', deleteError);
          await supabase
            .from('provider_items')
            .update({ active: false, is_primary_supplier: false })
            .in('id', idsToDelete);
        }
      }
    }

    if (normalized.length === 0) {
      return [];
    }

    // 2. Upsert de todas las relaciones vigentes con is_primary_supplier explícito
    const dbPayloads = normalized.map((rel) => ({
      provider_id: rel.providerId,
      item_id: itemId,
      supplier_product_code: rel.supplierProductCode || '',
      purchase_unit: rel.purchaseUnit || '',
      pack_quantity: Number(rel.packQuantity) || 1,
      min_stock: Number(rel.minStock) || 0,
      max_stock: Number(rel.maxStock) || 0,
      last_purchase_price: Number(rel.lastPurchasePrice) || 0,
      is_primary_supplier: Boolean(rel.isPrimarySupplier),
      active: rel.active ?? true,
    }));

    const { data, error } = await supabase
      .from('provider_items')
      .upsert(dbPayloads, { onConflict: 'provider_id,item_id' })
      .select('*');

    if (error) {
      console.error('Error al sincronizar relaciones proveedor-insumo en Supabase:', error);
      return null;
    }

    return (data || []).map((row) => ({
      id: row.id,
      providerId: row.provider_id,
      itemId: row.item_id,
      supplierProductCode: row.supplier_product_code || '',
      purchaseUnit: row.purchase_unit || '',
      packQuantity: Number(row.pack_quantity) || 1,
      minStock: Number(row.min_stock) || 0,
      maxStock: Number(row.max_stock) || 0,
      lastPurchasePrice: Number(row.last_purchase_price) || 0,
      lastPurchaseDate: row.last_purchase_date || undefined,
      isPrimarySupplier: row.is_primary_supplier ?? false,
      active: row.active ?? true,
    }));
  }
};
