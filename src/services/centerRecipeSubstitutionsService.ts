import { supabase } from '../lib/supabase';
import {
  CenterRecipeSubstitution,
  Item,
  ProductionProduct,
  ProductionRecipeItem,
  RecipeComponent,
  RecipeSubstitutionAction,
  RecipeSubstitutionTargetType,
  SaleProduct,
} from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isMissingTableError = (error: any): boolean =>
  Boolean(
    error &&
      (error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (error.message || '').toLowerCase().includes('could not find the table'))
  );

function mapRow(row: any): CenterRecipeSubstitution {
  return {
    id: row.id,
    centerId: row.center_id,
    targetType: (row.target_type as RecipeSubstitutionTargetType) || 'all',
    targetId: row.target_id || null,
    originalItemId: row.original_item_id,
    action: (row.action as RecipeSubstitutionAction) || 'replace',
    replacementItemId: row.replacement_item_id || null,
    replacementQuantity:
      row.replacement_quantity != null ? Number(row.replacement_quantity) : null,
    replacementUnit: row.replacement_unit || null,
    notes: row.notes || '',
    active: row.active ?? true,
    createdAt: row.created_at || undefined,
    updatedAt: row.updated_at || undefined,
  };
}

export const centerRecipeSubstitutionsService = {
  async getAll(): Promise<{ data: CenterRecipeSubstitution[]; missingTable: boolean }> {
    try {
      const { data, error } = await supabase
        .from('center_recipe_substitutions')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) {
        if (isMissingTableError(error)) {
          return { data: [], missingTable: true };
        }
        console.warn('Advertencia al leer center_recipe_substitutions:', error.message);
        return { data: [], missingTable: false };
      }

      return { data: (data || []).map(mapRow), missingTable: false };
    } catch {
      return { data: [], missingTable: false };
    }
  },

  async save(payload: {
    id?: string;
    centerId: string;
    targetType: RecipeSubstitutionTargetType;
    targetId?: string | null;
    originalItemId: string;
    action: RecipeSubstitutionAction;
    replacementItemId?: string | null;
    replacementQuantity?: number | null;
    replacementUnit?: string | null;
    notes?: string;
    active?: boolean;
  }): Promise<{ data: CenterRecipeSubstitution | null; error?: string }> {
    if (!UUID_REGEX.test(payload.centerId) || !UUID_REGEX.test(payload.originalItemId)) {
      return { data: null, error: 'Centro o insumo original inválido.' };
    }
    if (payload.targetType !== 'all' && (!payload.targetId || !UUID_REGEX.test(payload.targetId))) {
      return { data: null, error: 'Seleccioná el producto o producción específica.' };
    }
    if (payload.action === 'replace') {
      if (!payload.replacementItemId || !UUID_REGEX.test(payload.replacementItemId)) {
        return { data: null, error: 'Seleccioná el insumo reemplazante.' };
      }
      if (payload.replacementItemId === payload.originalItemId) {
        return { data: null, error: 'El insumo reemplazante debe ser distinto al original.' };
      }
    }

    const normalizedTargetId = payload.targetType === 'all' ? null : payload.targetId || null;
    const nowIso = new Date().toISOString();

    const dbPayload = {
      center_id: payload.centerId,
      target_type: payload.targetType,
      target_id: normalizedTargetId,
      original_item_id: payload.originalItemId,
      action: payload.action,
      replacement_item_id:
        payload.action === 'replace' ? payload.replacementItemId || null : null,
      replacement_quantity:
        payload.action === 'replace' &&
        payload.replacementQuantity != null &&
        Number.isFinite(Number(payload.replacementQuantity)) &&
        Number(payload.replacementQuantity) > 0
          ? Number(payload.replacementQuantity)
          : null,
      replacement_unit:
        payload.action === 'replace' && payload.replacementUnit?.trim()
          ? payload.replacementUnit.trim()
          : null,
      notes: payload.notes?.trim() || null,
      active: payload.active ?? true,
      updated_at: nowIso,
    };

    try {
      // Buscar si ya existe una regla con la misma clave lógica (center + target_type + target_id + original_item_id)
      let existingId = payload.id && UUID_REGEX.test(payload.id) ? payload.id : null;
      if (!existingId) {
        let lookup = supabase
          .from('center_recipe_substitutions')
          .select('id')
          .eq('center_id', payload.centerId)
          .eq('target_type', payload.targetType)
          .eq('original_item_id', payload.originalItemId);
        lookup = normalizedTargetId ? lookup.eq('target_id', normalizedTargetId) : lookup.is('target_id', null);
        const { data: found, error: lookupError } = await lookup.maybeSingle();
        if (lookupError && isMissingTableError(lookupError)) {
          return {
            data: null,
            error:
              'Ejecutá supabase/migrations_recipe_substitutions.sql en Supabase para habilitar reemplazos locales de receta.',
          };
        }
        if (found?.id) {
          existingId = found.id;
        }
      }

      const { data, error } = existingId
        ? await supabase
            .from('center_recipe_substitutions')
            .update(dbPayload)
            .eq('id', existingId)
            .select('*')
            .single()
        : await supabase
            .from('center_recipe_substitutions')
            .insert(dbPayload)
            .select('*')
            .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error)
            ? 'Ejecutá supabase/migrations_recipe_substitutions.sql en Supabase para habilitar reemplazos locales de receta.'
            : error.message || 'No se pudo guardar el reemplazo local de receta.',
        };
      }

      return { data: mapRow(data) };
    } catch (err: any) {
      return {
        data: null,
        error: err?.message || 'Error inesperado al guardar el reemplazo local.',
      };
    }
  },

  async delete(id: string): Promise<{ success: boolean; error?: string }> {
    if (!UUID_REGEX.test(id)) return { success: false, error: 'ID inválido.' };
    try {
      const { error } = await supabase
        .from('center_recipe_substitutions')
        .delete()
        .eq('id', id);
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'No se pudo eliminar el reemplazo.' };
    }
  },
};

// -----------------------------------------------------------------------------
// RESOLVERS PUROS DE RECETA EFECTIVA POR CONCESIÓN
// -----------------------------------------------------------------------------

function findRuleForItem(
  centerId: string,
  targetType: 'sale_product' | 'production',
  targetId: string,
  originalItemId: string,
  activeCenterRules: CenterRecipeSubstitution[]
): CenterRecipeSubstitution | undefined {
  // Prioridad 1: regla específica para ese producto/producción en ese centro
  const specific = activeCenterRules.find(
    (r) =>
      r.centerId === centerId &&
      r.targetType === targetType &&
      r.targetId === targetId &&
      r.originalItemId === originalItemId
  );
  if (specific) return specific;

  // Prioridad 2: regla general del centro ('all') para ese insumo
  return activeCenterRules.find(
    (r) =>
      r.centerId === centerId &&
      r.targetType === 'all' &&
      r.originalItemId === originalItemId
  );
}

/**
 * Resuelve la receta efectiva y costo de una Producción para una concesión específica.
 */
export function resolveEffectiveProductionForCenter(
  production: ProductionProduct,
  centerId: string,
  substitutions: CenterRecipeSubstitution[],
  allItemsById: Map<string, Item>
): ProductionProduct {
  const activeCenterRules = substitutions.filter(
    (r) => r.active && r.centerId === centerId
  );
  if (activeCenterRules.length === 0 || !production.recipe || production.recipe.length === 0) {
    return production;
  }

  let changed = false;
  const resolvedRecipe: ProductionRecipeItem[] = [];

  for (const line of production.recipe) {
    const rule = findRuleForItem(
      centerId,
      'production',
      production.id,
      line.itemId,
      activeCenterRules
    );

    if (!rule) {
      resolvedRecipe.push(line);
      continue;
    }

    if (rule.action === 'exclude') {
      changed = true;
      continue;
    }

    if (rule.action === 'replace' && rule.replacementItemId) {
      const replacement = allItemsById.get(rule.replacementItemId);
      if (!replacement) {
        resolvedRecipe.push(line);
        continue;
      }
      changed = true;
      const qty =
        rule.replacementQuantity != null && rule.replacementQuantity > 0
          ? rule.replacementQuantity
          : line.quantity;
      const unit = rule.replacementUnit || replacement.storageUnit || line.unit;
      const unitCost = Number(replacement.currentPrice) || 0;
      const subtotal = Number((qty * unitCost).toFixed(2));
      resolvedRecipe.push({
        ...line,
        itemId: replacement.id,
        itemName: replacement.name,
        quantity: qty,
        unit,
        unitCost,
        subtotal,
      });
    } else {
      resolvedRecipe.push(line);
    }
  }

  if (!changed) return production;

  const newCost = Number(
    resolvedRecipe.reduce((acc, l) => acc + (Number(l.subtotal) || 0), 0).toFixed(2)
  );
  return {
    ...production,
    recipe: resolvedRecipe,
    costPrice: newCost,
    unitCost: newCost,
  };
}

/**
 * Resuelve la receta efectiva, insumo de reventa y costo/margen de un Producto de Carta
 * para una concesión específica (sin modificar la receta maestra de Casa Central).
 */
export function resolveEffectiveSaleProductForCenter(
  saleProduct: SaleProduct,
  centerId: string,
  substitutions: CenterRecipeSubstitution[],
  allItemsById: Map<string, Item>,
  effectiveProductionsById: Map<string, ProductionProduct>
): SaleProduct {
  const activeCenterRules = substitutions.filter(
    (r) => r.active && r.centerId === centerId
  );

  const isReventa = String(saleProduct.productType || '').toUpperCase().includes('REV');

  // Caso 1: Producto de Reventa vinculado a un insumo
  if (isReventa && saleProduct.linkedItemId) {
    if (activeCenterRules.length === 0) return saleProduct;
    const rule = findRuleForItem(
      centerId,
      'sale_product',
      saleProduct.id,
      saleProduct.linkedItemId,
      activeCenterRules
    );
    if (!rule || rule.action !== 'replace' || !rule.replacementItemId) {
      return saleProduct;
    }
    const replacement = allItemsById.get(rule.replacementItemId);
    if (!replacement) return saleProduct;

    const newCost = Number(replacement.currentPrice) || 0;
    const sell = Number(saleProduct.sellingPrice) || 0;
    const newMargin = sell > 0 ? Number((((sell - newCost) / sell) * 100).toFixed(2)) : 0;
    return {
      ...saleProduct,
      linkedItemId: replacement.id,
      costPrice: newCost,
      profitMargin: newMargin,
    };
  }

  // Caso 2: Producto de Fabricación con receta
  const sourceComponents = saleProduct.recipeComponents || saleProduct.recipe || [];
  if (sourceComponents.length === 0) return saleProduct;

  let changed = false;
  const resolvedComponents: RecipeComponent[] = [];

  for (const comp of sourceComponents) {
    const isProd = String(comp.componentType || '').toUpperCase().includes('PROD');

    if (isProd) {
      const effProd = effectiveProductionsById.get(comp.componentId);
      if (effProd) {
        const effUnitCost = Number(effProd.costPrice ?? effProd.unitCost ?? comp.unitCost) || 0;
        if (Math.abs(effUnitCost - (Number(comp.unitCost) || 0)) >= 0.01) {
          changed = true;
          resolvedComponents.push({
            ...comp,
            unitCost: effUnitCost,
            subtotal: Number(((Number(comp.quantity) || 0) * effUnitCost).toFixed(2)),
          });
          continue;
        }
      }
      resolvedComponents.push(comp);
      continue;
    }

    // Componente es Insumo
    const rule = findRuleForItem(
      centerId,
      'sale_product',
      saleProduct.id,
      comp.componentId,
      activeCenterRules
    );

    if (!rule) {
      resolvedComponents.push(comp);
      continue;
    }

    if (rule.action === 'exclude') {
      changed = true;
      continue;
    }

    if (rule.action === 'replace' && rule.replacementItemId) {
      const replacement = allItemsById.get(rule.replacementItemId);
      if (!replacement) {
        resolvedComponents.push(comp);
        continue;
      }
      changed = true;
      const qty =
        rule.replacementQuantity != null && rule.replacementQuantity > 0
          ? rule.replacementQuantity
          : comp.quantity;
      const unit = rule.replacementUnit || replacement.storageUnit || comp.unit;
      const unitCost = Number(replacement.currentPrice) || 0;
      const subtotal = Number((qty * unitCost).toFixed(2));
      resolvedComponents.push({
        ...comp,
        componentId: replacement.id,
        componentName: replacement.name,
        quantity: qty,
        unit,
        unitCost,
        subtotal,
      });
    } else {
      resolvedComponents.push(comp);
    }
  }

  if (!changed) return saleProduct;

  const newCost = Number(
    resolvedComponents.reduce((acc, c) => acc + (Number(c.subtotal) || 0), 0).toFixed(2)
  );
  const sell = Number(saleProduct.sellingPrice) || 0;
  const newMargin = sell > 0 ? Number((((sell - newCost) / sell) * 100).toFixed(2)) : 0;

  return {
    ...saleProduct,
    recipe: resolvedComponents,
    recipeComponents: resolvedComponents,
    costPrice: newCost,
    profitMargin: newMargin,
  };
}
