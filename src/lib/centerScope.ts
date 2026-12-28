export interface CenterScopeState {
  activeCenterId: string | 'ALL' | null;
  defaultCenterId: string | null;
  accessibleCenterIds: string[];
  isConsolidated: boolean;
}

/**
 * Identifica el registro técnico de Casa Central / Casa Madre, que se administra
 * desde la sección "Razón Social Madre" y no debe listarse como concesión.
 */
export function isCasaCentralCenter(center?: { name?: string | null } | null): boolean {
  if (!center?.name) return false;
  const normalized = center.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  return normalized === 'casa central' || normalized === 'casa madre';
}

let currentScope: CenterScopeState = {
  activeCenterId: null,
  defaultCenterId: null,
  accessibleCenterIds: [],
  isConsolidated: false,
};

export function setActiveCenterScope(next: CenterScopeState): void {
  currentScope = next;
}

export function getActiveCenterScope(): CenterScopeState {
  return currentScope;
}

/**
 * Devuelve el center_id concreto a filtrar en lecturas de Supabase,
 * o null cuando está en modo consolidado ("ALL").
 */
export function getFilterCenterId(): string | null {
  if (!currentScope.activeCenterId || currentScope.activeCenterId === 'ALL') {
    return null;
  }
  return currentScope.activeCenterId;
}

/**
 * Devuelve el center_id con el que debe guardarse un registro operativo.
 * Si está en modo consolidado ("ALL"), usa el centro principal como respaldo seguro.
 */
export function getWriteCenterId(explicitCenterId?: string | null): string | null {
  if (explicitCenterId && explicitCenterId !== 'ALL') return explicitCenterId;
  if (currentScope.activeCenterId && currentScope.activeCenterId !== 'ALL') {
    return currentScope.activeCenterId;
  }
  return currentScope.defaultCenterId || currentScope.accessibleCenterIds[0] || null;
}

/**
 * Aplica el filtro de concesión a una query de Supabase (.from(...).select(...)).
 */
export function applyCenterFilter(
  query: any,
  explicitCenterId?: string | 'ALL' | null
): any {
  const effective = explicitCenterId !== undefined ? explicitCenterId : currentScope.activeCenterId;

  if (effective && effective !== 'ALL') {
    return query.eq('center_id', effective);
  }

  // En modo consolidado ("ALL"), si el usuario tiene un subconjunto específico de centros, restringir a esos
  if (effective === 'ALL' && currentScope.accessibleCenterIds.length > 0) {
    return query.in('center_id', currentScope.accessibleCenterIds);
  }

  return query;
}
