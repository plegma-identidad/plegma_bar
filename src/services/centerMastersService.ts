import { supabase } from '../lib/supabase';
import {
  CenterItemExtension,
  CenterOverrideItemType,
  CenterProductOverride,
  CenterProductionExtension,
  CenterProviderExtension,
  Combo,
  Item,
  ProductionProduct,
  Provider,
  SaleProduct,
} from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isMissingRelationError = (error: any): boolean =>
  Boolean(
    error &&
      (error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (error.message || '').toLowerCase().includes('could not find the table'))
  );

const isMissingColumnError = (error: any): boolean =>
  Boolean(
    error &&
      (error.code === '42703' ||
        error.code === 'PGRST204' ||
        (error.message || '').toLowerCase().includes('column'))
  );

export interface AllMasterExtensionsSnapshot {
  itemExtensions: CenterItemExtension[];
  providerExtensions: CenterProviderExtension[];
  productionExtensions: CenterProductionExtension[];
  productOverrides: CenterProductOverride[];
  missingTables: string[];
}

export interface CloneMastersParams {
  sourceCenterId: string | 'HOUSE';
  targetCenterIds: string[];
  includeItems: boolean;
  includeProviders: boolean;
  includeProductions: boolean;
  includeCatalog: boolean;
  includeDependencies: boolean;
  policy: 'missing_only' | 'overwrite';
  selectedIds?: {
    items?: string[];
    providers?: string[];
    productions?: string[];
    saleProducts?: string[];
    combos?: string[];
  };
  universe: {
    items: Item[];
    providers: Provider[];
    productions: ProductionProduct[];
    saleProducts: SaleProduct[];
    combos: Combo[];
  };
  snapshot: AllMasterExtensionsSnapshot;
}

export interface CloneMastersResult {
  success: boolean;
  counts: {
    items: number;
    providers: number;
    productions: number;
    catalog: number;
  };
  errors: string[];
}

function mapItemExtRow(row: any): CenterItemExtension {
  return {
    id: row.id,
    centerId: row.center_id,
    itemId: row.item_id,
    isExtended: row.is_extended ?? true,
    currentStock: Number(row.current_stock) || 0,
    minStock: Number(row.min_stock) || 0,
    maxStock: row.max_stock != null ? Number(row.max_stock) : null,
    location: row.location || '',
    updatedAt: row.updated_at || undefined,
  };
}

function mapProviderExtRow(row: any): CenterProviderExtension {
  return {
    id: row.id,
    centerId: row.center_id,
    providerId: row.provider_id,
    isExtended: row.is_extended ?? true,
    orderDays: row.order_days || undefined,
    deliveryDays: row.delivery_days || undefined,
    updatedAt: row.updated_at || undefined,
  };
}

function mapProductionExtRow(row: any): CenterProductionExtension {
  return {
    id: row.id,
    centerId: row.center_id,
    productionId: row.production_id,
    isExtended: row.is_extended ?? true,
    updatedAt: row.updated_at || undefined,
  };
}

function mapProductOverrideRow(row: any): CenterProductOverride {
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

export const centerMastersService = {
  /**
   * Obtiene el estado completo de extensiones por centro de todos los maestros.
   */
  async getAllExtensions(): Promise<AllMasterExtensionsSnapshot> {
    const missingTables: string[] = [];

    const [itemsRes, provsRes, prodsRes, ovRes] = await Promise.all([
      supabase.from('center_item_stocks').select('*'),
      supabase.from('center_providers').select('*'),
      supabase.from('center_productions').select('*'),
      supabase.from('center_product_overrides').select('*'),
    ]);

    if (itemsRes.error && isMissingRelationError(itemsRes.error)) {
      missingTables.push('center_item_stocks');
    }
    if (provsRes.error && isMissingRelationError(provsRes.error)) {
      missingTables.push('center_providers');
    }
    if (prodsRes.error && isMissingRelationError(prodsRes.error)) {
      missingTables.push('center_productions');
    }
    if (ovRes.error && isMissingRelationError(ovRes.error)) {
      missingTables.push('center_product_overrides');
    }

    return {
      itemExtensions: itemsRes.error ? [] : (itemsRes.data || []).map(mapItemExtRow),
      providerExtensions: provsRes.error ? [] : (provsRes.data || []).map(mapProviderExtRow),
      productionExtensions: prodsRes.error ? [] : (prodsRes.data || []).map(mapProductionExtRow),
      productOverrides: ovRes.error ? [] : (ovRes.data || []).map(mapProductOverrideRow),
      missingTables,
    };
  },

  /**
   * Extiende, retira o actualiza parámetros locales (mín/máx/ubicación) de un insumo en un centro.
   */
  async upsertItemExtension(payload: {
    centerId: string;
    itemId: string;
    isExtended: boolean;
    currentStock?: number;
    minStock: number;
    maxStock: number | null;
    location?: string;
  }): Promise<{ data: CenterItemExtension | null; error?: string }> {
    if (!UUID_REGEX.test(payload.centerId) || !UUID_REGEX.test(payload.itemId)) {
      return { data: null, error: 'Identificadores inválidos para extender el insumo.' };
    }

    const baseRow = {
      center_id: payload.centerId,
      item_id: payload.itemId,
      current_stock: Number.isFinite(Number(payload.currentStock)) ? Number(payload.currentStock) : 0,
      min_stock: Number.isFinite(Number(payload.minStock)) ? Number(payload.minStock) : 0,
      max_stock:
        payload.maxStock != null && Number.isFinite(Number(payload.maxStock))
          ? Number(payload.maxStock)
          : null,
      updated_at: new Date().toISOString(),
    };

    const fullRow = {
      ...baseRow,
      is_extended: payload.isExtended,
      location: payload.location?.trim() || null,
    };

    let { data, error } = await supabase
      .from('center_item_stocks')
      .upsert(fullRow, { onConflict: 'center_id,item_id' })
      .select('*')
      .single();

    if (error && isMissingColumnError(error)) {
      return {
        data: null,
        error:
          'Ejecutá supabase/migrations_extension_maestros.sql en Supabase para habilitar la extensión de insumos por centro.',
      };
    }

    if (error) {
      return {
        data: null,
        error: isMissingRelationError(error)
          ? 'Ejecutá supabase/migrations_extension_maestros.sql en Supabase.'
          : error.message || 'No se pudo actualizar la extensión del insumo.',
      };
    }

    return { data: mapItemExtRow(data) };
  },

  /**
   * Extiende o retira un proveedor en un centro.
   */
  async upsertProviderExtension(payload: {
    centerId: string;
    providerId: string;
    isExtended: boolean;
  }): Promise<{ data: CenterProviderExtension | null; error?: string }> {
    if (!UUID_REGEX.test(payload.centerId) || !UUID_REGEX.test(payload.providerId)) {
      return { data: null, error: 'Identificadores inválidos para extender el proveedor.' };
    }

    const { data, error } = await supabase
      .from('center_providers')
      .upsert(
        {
          center_id: payload.centerId,
          provider_id: payload.providerId,
          is_extended: payload.isExtended,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'center_id,provider_id' }
      )
      .select('*')
      .single();

    if (error) {
      return {
        data: null,
        error: isMissingRelationError(error)
          ? 'Ejecutá supabase/migrations_extension_maestros.sql en Supabase para habilitar la extensión de proveedores.'
          : error.message || 'No se pudo actualizar la extensión del proveedor.',
      };
    }

    return { data: mapProviderExtRow(data) };
  },

  /**
   * Extiende o retira una producción (semielaborado) en un centro.
   */
  async upsertProductionExtension(payload: {
    centerId: string;
    productionId: string;
    isExtended: boolean;
  }): Promise<{ data: CenterProductionExtension | null; error?: string }> {
    if (!UUID_REGEX.test(payload.centerId) || !UUID_REGEX.test(payload.productionId)) {
      return { data: null, error: 'Identificadores inválidos para extender la producción.' };
    }

    const { data, error } = await supabase
      .from('center_productions')
      .upsert(
        {
          center_id: payload.centerId,
          production_id: payload.productionId,
          is_extended: payload.isExtended,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'center_id,production_id' }
      )
      .select('*')
      .single();

    if (error) {
      return {
        data: null,
        error: isMissingRelationError(error)
          ? 'Ejecutá supabase/migrations_extension_maestros.sql en Supabase para habilitar la extensión de producciones.'
          : error.message || 'No se pudo actualizar la extensión de la producción.',
      };
    }

    return { data: mapProductionExtRow(data) };
  },

  /**
   * Extiende, retira, pausa o edita precio de un producto de carta o combo en un centro.
   */
  async upsertProductExtension(payload: {
    centerId: string;
    itemType: CenterOverrideItemType;
    productId: string;
    isExtended: boolean;
    isAvailable: boolean;
    priceOverride: number | null;
  }): Promise<{ data: CenterProductOverride | null; error?: string }> {
    if (!UUID_REGEX.test(payload.centerId) || !UUID_REGEX.test(payload.productId)) {
      return { data: null, error: 'Identificadores inválidos para extender el producto/combo.' };
    }

    const row = {
      center_id: payload.centerId,
      item_type: payload.itemType,
      product_id: payload.productId,
      is_extended: payload.isExtended,
      is_available: payload.isAvailable,
      price_override:
        payload.priceOverride !== null && Number.isFinite(Number(payload.priceOverride))
          ? Number(payload.priceOverride)
          : null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('center_product_overrides')
      .upsert(row, { onConflict: 'center_id,item_type,product_id' })
      .select('*')
      .single();

    if (error) {
      if (isMissingColumnError(error) || isMissingRelationError(error)) {
        return {
          data: null,
          error:
            'Ejecutá supabase/migrations_extension_maestros.sql en Supabase para habilitar la extensión de Carta y Combos.',
        };
      }
      return {
        data: null,
        error: error.message || 'No se pudo guardar la extensión del producto/combo.',
      };
    }

    return { data: mapProductOverrideRow(data) };
  },

  /**
   * Extiende o clona maestros desde Casa Central o desde una Concesión origen hacia
   * una o varias concesiones destino, con soporte para dependencias de recetas y política de conflictos.
   */
  async cloneOrExtendMasters(params: CloneMastersParams): Promise<CloneMastersResult> {
    const {
      sourceCenterId,
      targetCenterIds,
      includeItems,
      includeProviders,
      includeProductions,
      includeCatalog,
      includeDependencies,
      policy,
      selectedIds,
      universe,
      snapshot,
    } = params;

    const validTargets = targetCenterIds.filter(
      (id) => UUID_REGEX.test(id) && id !== sourceCenterId
    );
    if (validTargets.length === 0) {
      return {
        success: false,
        counts: { items: 0, providers: 0, productions: 0, catalog: 0 },
        errors: ['Seleccioná al menos un centro destino distinto al origen.'],
      };
    }

    const nowIso = new Date().toISOString();
    const errors: string[] = [];
    const counts = { items: 0, providers: 0, productions: 0, catalog: 0 };

    // Mapas rápidos del snapshot actual
    const itemExtMap = new Map<string, CenterItemExtension>();
    snapshot.itemExtensions.forEach((e) => itemExtMap.set(`${e.centerId}::${e.itemId}`, e));

    const provExtMap = new Map<string, CenterProviderExtension>();
    snapshot.providerExtensions.forEach((e) =>
      provExtMap.set(`${e.centerId}::${e.providerId}`, e)
    );

    const prodExtMap = new Map<string, CenterProductionExtension>();
    snapshot.productionExtensions.forEach((e) =>
      prodExtMap.set(`${e.centerId}::${e.productionId}`, e)
    );

    const ovMap = new Map<string, CenterProductOverride>();
    snapshot.productOverrides.forEach((o) =>
      ovMap.set(`${o.centerId}::${o.itemType}::${o.productId}`, o)
    );

    // 1. Determinar conjunto de entidades a extender según origen y selección puntual
    const selectedItemIdSet = selectedIds?.items ? new Set(selectedIds.items) : null;
    const selectedProviderIdSet = selectedIds?.providers ? new Set(selectedIds.providers) : null;
    const selectedProductionIdSet = selectedIds?.productions
      ? new Set(selectedIds.productions)
      : null;
    const selectedSaleIdSet = selectedIds?.saleProducts
      ? new Set(selectedIds.saleProducts)
      : null;
    const selectedComboIdSet = selectedIds?.combos ? new Set(selectedIds.combos) : null;

    const itemIdsToExtend = new Set<string>();
    const providerIdsToExtend = new Set<string>();
    const productionIdsToExtend = new Set<string>();
    const saleProductIdsToExtend = new Set<string>();
    const comboIdsToExtend = new Set<string>();

    if (includeItems) {
      universe.items.forEach((it) => {
        if (!UUID_REGEX.test(it.id)) return;
        if (selectedItemIdSet && !selectedItemIdSet.has(it.id)) return;
        if (sourceCenterId !== 'HOUSE') {
          const src = itemExtMap.get(`${sourceCenterId}::${it.id}`);
          if (src && !src.isExtended) return;
        }
        itemIdsToExtend.add(it.id);
      });
    }

    if (includeProviders) {
      universe.providers.forEach((p) => {
        if (!UUID_REGEX.test(p.id)) return;
        if (selectedProviderIdSet && !selectedProviderIdSet.has(p.id)) return;
        if (sourceCenterId !== 'HOUSE') {
          const src = provExtMap.get(`${sourceCenterId}::${p.id}`);
          if (src && !src.isExtended) return;
        }
        providerIdsToExtend.add(p.id);
      });
    }

    if (includeProductions) {
      universe.productions.forEach((pr) => {
        if (!UUID_REGEX.test(pr.id)) return;
        if (selectedProductionIdSet && !selectedProductionIdSet.has(pr.id)) return;
        if (sourceCenterId !== 'HOUSE') {
          const src = prodExtMap.get(`${sourceCenterId}::${pr.id}`);
          if (src && !src.isExtended) return;
        }
        productionIdsToExtend.add(pr.id);
      });
    }

    if (includeCatalog) {
      universe.saleProducts.forEach((sp) => {
        if (!UUID_REGEX.test(sp.id)) return;
        if (selectedSaleIdSet && !selectedSaleIdSet.has(sp.id)) return;
        if (sourceCenterId !== 'HOUSE') {
          const src = ovMap.get(`${sourceCenterId}::sale_product::${sp.id}`);
          if (src && src.isExtended === false) return;
        }
        saleProductIdsToExtend.add(sp.id);
      });

      universe.combos.forEach((cb) => {
        if (!UUID_REGEX.test(cb.id)) return;
        if (selectedComboIdSet && !selectedComboIdSet.has(cb.id)) return;
        if (sourceCenterId !== 'HOUSE') {
          const src = ovMap.get(`${sourceCenterId}::combo::${cb.id}`);
          if (src && src.isExtended === false) return;
        }
        comboIdsToExtend.add(cb.id);
      });
    }

    // 2. Resolución inteligente de dependencias (Carta/Combos -> Producciones -> Insumos)
    if (includeDependencies) {
      const prodById = new Map(universe.productions.map((p) => [p.id, p]));
      const saleById = new Map(universe.saleProducts.map((s) => [s.id, s]));
      const comboById = new Map(universe.combos.map((c) => [c.id, c]));

      const collectSaleProductDeps = (spId: string) => {
        const sp = saleById.get(spId);
        if (!sp) return;
        if (sp.linkedItemId && UUID_REGEX.test(sp.linkedItemId)) {
          itemIdsToExtend.add(sp.linkedItemId);
        }
        const comps = sp.recipeComponents || sp.recipe || [];
        comps.forEach((rc) => {
          if (!rc?.componentId || !UUID_REGEX.test(rc.componentId)) return;
          const t = String(rc.componentType || '').toUpperCase();
          if (t.includes('PROD')) {
            productionIdsToExtend.add(rc.componentId);
          } else {
            itemIdsToExtend.add(rc.componentId);
          }
        });
      };

      comboIdsToExtend.forEach((cbId) => {
        const cb = comboById.get(cbId);
        if (!cb) return;
        (cb.sections || []).forEach((sec) => {
          (sec.items || []).forEach((si) => {
            if (!si?.componentId || !UUID_REGEX.test(si.componentId)) return;
            const t = String(si.componentType || '').toUpperCase();
            if (t.includes('INS') || t === 'ITEM') {
              itemIdsToExtend.add(si.componentId);
            } else if (t.includes('PROD') && !t.includes('VENTA')) {
              productionIdsToExtend.add(si.componentId);
            } else if (saleById.has(si.componentId)) {
              collectSaleProductDeps(si.componentId);
            }
          });
        });
      });

      saleProductIdsToExtend.forEach(collectSaleProductDeps);

      productionIdsToExtend.forEach((prId) => {
        const pr = prodById.get(prId);
        if (!pr) return;
        (pr.recipe || []).forEach((rc) => {
          if (rc?.itemId && UUID_REGEX.test(rc.itemId)) {
            itemIdsToExtend.add(rc.itemId);
          }
        });
      });
    }

    // 3. Ejecutar upserts por tabla
    const itemById = new Map(universe.items.map((i) => [i.id, i]));
    const saleById = new Map(universe.saleProducts.map((s) => [s.id, s]));
    const comboById = new Map(universe.combos.map((c) => [c.id, c]));

    // 3.1 Insumos
    if (itemIdsToExtend.size > 0) {
      const rows: any[] = [];
      validTargets.forEach((targetId) => {
        itemIdsToExtend.forEach((itemId) => {
          const existingTarget = itemExtMap.get(`${targetId}::${itemId}`);
          if (policy === 'missing_only' && existingTarget?.isExtended) {
            return;
          }
          const baseItem = itemById.get(itemId);
          const srcExt =
            sourceCenterId !== 'HOUSE' ? itemExtMap.get(`${sourceCenterId}::${itemId}`) : undefined;

          rows.push({
            center_id: targetId,
            item_id: itemId,
            // Nunca sobrescribir stock físico existente del centro destino
            current_stock: existingTarget ? existingTarget.currentStock : 0,
            min_stock:
              policy === 'overwrite'
                ? srcExt?.minStock ?? baseItem?.minStock ?? 0
                : existingTarget?.minStock ?? srcExt?.minStock ?? baseItem?.minStock ?? 0,
            max_stock:
              policy === 'overwrite'
                ? srcExt?.maxStock ?? baseItem?.maxStock ?? 0
                : existingTarget?.maxStock ?? srcExt?.maxStock ?? baseItem?.maxStock ?? 0,
            location:
              policy === 'overwrite'
                ? srcExt?.location || baseItem?.location || null
                : existingTarget?.location || srcExt?.location || baseItem?.location || null,
            is_extended: true,
            updated_at: nowIso,
          });
        });
      });

      if (rows.length > 0) {
        const { error } = await supabase
          .from('center_item_stocks')
          .upsert(rows, { onConflict: 'center_id,item_id' });
        if (error) {
          errors.push(
            isMissingColumnError(error) || isMissingRelationError(error)
              ? 'Insumos: ejecutá migrations_extension_maestros.sql en Supabase.'
              : `Insumos: ${error.message}`
          );
        } else {
          counts.items = rows.length;
        }
      }
    }

    // 3.2 Proveedores
    if (providerIdsToExtend.size > 0) {
      const rows: any[] = [];
      validTargets.forEach((targetId) => {
        providerIdsToExtend.forEach((providerId) => {
          const existingTarget = provExtMap.get(`${targetId}::${providerId}`);
          if (policy === 'missing_only' && existingTarget?.isExtended) return;
          const srcExt =
            sourceCenterId !== 'HOUSE'
              ? provExtMap.get(`${sourceCenterId}::${providerId}`)
              : undefined;
          rows.push({
            center_id: targetId,
            provider_id: providerId,
            is_extended: true,
            order_days: srcExt?.orderDays || existingTarget?.orderDays || null,
            delivery_days: srcExt?.deliveryDays || existingTarget?.deliveryDays || null,
            updated_at: nowIso,
          });
        });
      });

      if (rows.length > 0) {
        const { error } = await supabase
          .from('center_providers')
          .upsert(rows, { onConflict: 'center_id,provider_id' });
        if (error) {
          errors.push(
            isMissingRelationError(error)
              ? 'Proveedores: ejecutá migrations_extension_maestros.sql en Supabase.'
              : `Proveedores: ${error.message}`
          );
        } else {
          counts.providers = rows.length;
        }
      }
    }

    // 3.3 Producciones
    if (productionIdsToExtend.size > 0) {
      const rows: any[] = [];
      validTargets.forEach((targetId) => {
        productionIdsToExtend.forEach((productionId) => {
          const existingTarget = prodExtMap.get(`${targetId}::${productionId}`);
          if (policy === 'missing_only' && existingTarget?.isExtended) return;
          rows.push({
            center_id: targetId,
            production_id: productionId,
            is_extended: true,
            updated_at: nowIso,
          });
        });
      });

      if (rows.length > 0) {
        const { error } = await supabase
          .from('center_productions')
          .upsert(rows, { onConflict: 'center_id,production_id' });
        if (error) {
          errors.push(
            isMissingRelationError(error)
              ? 'Producciones: ejecutá migrations_extension_maestros.sql en Supabase.'
              : `Producciones: ${error.message}`
          );
        } else {
          counts.productions = rows.length;
        }
      }
    }

    // 3.4 Carta & Combos
    if (saleProductIdsToExtend.size > 0 || comboIdsToExtend.size > 0) {
      const rows: any[] = [];
      validTargets.forEach((targetId) => {
        saleProductIdsToExtend.forEach((spId) => {
          const existingTarget = ovMap.get(`${targetId}::sale_product::${spId}`);
          if (policy === 'missing_only' && existingTarget && existingTarget.isExtended !== false) {
            return;
          }
          const sp = saleById.get(spId);
          const srcOv =
            sourceCenterId !== 'HOUSE'
              ? ovMap.get(`${sourceCenterId}::sale_product::${spId}`)
              : undefined;
          const resolvedPrice =
            srcOv?.priceOverride != null ? srcOv.priceOverride : Number(sp?.sellingPrice) || 0;
          const resolvedAvailable =
            srcOv != null ? srcOv.isAvailable : sp?.active !== false;

          rows.push({
            center_id: targetId,
            item_type: 'sale_product',
            product_id: spId,
            is_extended: true,
            is_available:
              policy === 'overwrite'
                ? resolvedAvailable
                : existingTarget?.isAvailable ?? resolvedAvailable,
            price_override:
              policy === 'overwrite'
                ? resolvedPrice
                : existingTarget?.priceOverride ?? resolvedPrice,
            updated_at: nowIso,
          });
        });

        comboIdsToExtend.forEach((cbId) => {
          const existingTarget = ovMap.get(`${targetId}::combo::${cbId}`);
          if (policy === 'missing_only' && existingTarget && existingTarget.isExtended !== false) {
            return;
          }
          const cb = comboById.get(cbId);
          const srcOv =
            sourceCenterId !== 'HOUSE'
              ? ovMap.get(`${sourceCenterId}::combo::${cbId}`)
              : undefined;
          const resolvedPrice =
            srcOv?.priceOverride != null ? srcOv.priceOverride : Number(cb?.sellingPrice) || 0;
          const resolvedAvailable =
            srcOv != null ? srcOv.isAvailable : cb?.active !== false;

          rows.push({
            center_id: targetId,
            item_type: 'combo',
            product_id: cbId,
            is_extended: true,
            is_available:
              policy === 'overwrite'
                ? resolvedAvailable
                : existingTarget?.isAvailable ?? resolvedAvailable,
            price_override:
              policy === 'overwrite'
                ? resolvedPrice
                : existingTarget?.priceOverride ?? resolvedPrice,
            updated_at: nowIso,
          });
        });
      });

      if (rows.length > 0) {
        const { error } = await supabase
          .from('center_product_overrides')
          .upsert(rows, { onConflict: 'center_id,item_type,product_id' });
        if (error) {
          errors.push(
            isMissingColumnError(error) || isMissingRelationError(error)
              ? 'Carta y Combos: ejecutá migrations_extension_maestros.sql en Supabase.'
              : `Carta y Combos: ${error.message}`
          );
        } else {
          counts.catalog = rows.length;
        }
      }
    }

    return {
      success: errors.length === 0,
      counts,
      errors,
    };
  },

  /**
   * Aplica la distribución inicial de extensión al crear un nuevo maestro (Insumo, Proveedor,
   * Producción, Producto de Carta o Combo): marca is_extended = true en los centros elegidos
   * e is_extended = false en el resto de los centros activos para garantizar aislamiento exacto.
   */
  async applyInitialExtension(params: {
    entityType: 'items' | 'providers' | 'productions' | 'catalog';
    entityId: string;
    catalogItemType?: CenterOverrideItemType;
    allCenterIds: string[];
    targetCenterIds: string[];
    itemDefaults?: {
      currentStock?: number;
      minStock?: number;
      maxStock?: number;
      location?: string;
    };
    catalogDefaults?: {
      sellingPrice?: number;
      active?: boolean;
    };
    primaryCenterId?: string | null;
  }): Promise<{ success: boolean; error?: string }> {
    const {
      entityType,
      entityId,
      catalogItemType = 'sale_product',
      allCenterIds,
      targetCenterIds,
      itemDefaults,
      catalogDefaults,
      primaryCenterId,
    } = params;

    if (!UUID_REGEX.test(entityId)) {
      return { success: false, error: 'ID de maestro inválido para aplicar extensión inicial.' };
    }

    const validAll = Array.from(new Set(allCenterIds.filter((id) => UUID_REGEX.test(id))));
    if (validAll.length === 0) return { success: true };

    const targetSet = new Set(targetCenterIds.filter((id) => UUID_REGEX.test(id)));
    const nowIso = new Date().toISOString();

    if (entityType === 'items') {
      const rows = validAll.map((centerId) => {
        const isExt = targetSet.has(centerId);
        const isPrimary = primaryCenterId ? centerId === primaryCenterId : targetSet.size === 1 && isExt;
        return {
          center_id: centerId,
          item_id: entityId,
          current_stock: isExt && isPrimary ? Number(itemDefaults?.currentStock) || 0 : 0,
          min_stock: Number(itemDefaults?.minStock) || 0,
          max_stock: itemDefaults?.maxStock != null ? Number(itemDefaults.maxStock) : 0,
          location: itemDefaults?.location?.trim() || null,
          is_extended: isExt,
          updated_at: nowIso,
        };
      });
      const { error } = await supabase
        .from('center_item_stocks')
        .upsert(rows, { onConflict: 'center_id,item_id' });
      if (error) {
        console.warn('No se pudo aplicar extensión inicial del insumo:', error.message);
        return { success: false, error: error.message };
      }
      return { success: true };
    }

    if (entityType === 'providers') {
      const rows = validAll.map((centerId) => ({
        center_id: centerId,
        provider_id: entityId,
        is_extended: targetSet.has(centerId),
        updated_at: nowIso,
      }));
      const { error } = await supabase
        .from('center_providers')
        .upsert(rows, { onConflict: 'center_id,provider_id' });
      if (error) {
        console.warn('No se pudo aplicar extensión inicial del proveedor:', error.message);
        return { success: false, error: error.message };
      }
      return { success: true };
    }

    if (entityType === 'productions') {
      const rows = validAll.map((centerId) => ({
        center_id: centerId,
        production_id: entityId,
        is_extended: targetSet.has(centerId),
        updated_at: nowIso,
      }));
      const { error } = await supabase
        .from('center_productions')
        .upsert(rows, { onConflict: 'center_id,production_id' });
      if (error) {
        console.warn('No se pudo aplicar extensión inicial de la producción:', error.message);
        return { success: false, error: error.message };
      }
      return { success: true };
    }

    // catalog (sale_product | combo)
    const rows = validAll.map((centerId) => {
      const isExt = targetSet.has(centerId);
      return {
        center_id: centerId,
        item_type: catalogItemType,
        product_id: entityId,
        is_extended: isExt,
        is_available: isExt ? catalogDefaults?.active !== false : false,
        price_override: Number(catalogDefaults?.sellingPrice) || 0,
        updated_at: nowIso,
      };
    });
    const { error } = await supabase
      .from('center_product_overrides')
      .upsert(rows, { onConflict: 'center_id,item_type,product_id' });
    if (error) {
      console.warn('No se pudo aplicar extensión inicial de carta/combo:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  },
};
