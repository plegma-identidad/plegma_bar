import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { centersService } from '../services/centersService';
import { setActiveCenterScope } from '../lib/centerScope';
import { ModuleCenterScope } from '../data/appModules';
import { useAuth } from './AuthContext';
import { Center, Organization } from '../types';

export type ActiveCenterSelection = string | 'ALL' | null;

interface CenterContextValue {
  organization: Organization | null;
  allCenters: Center[];
  accessibleCenters: Center[];
  activeCenterId: ActiveCenterSelection;
  activeCenter: Center | null;
  defaultCenterId: string | null;
  lastIndividualCenterId: string | null;
  isConsolidatedView: boolean;
  canUseConsolidatedView: boolean;
  isAdminProfile: boolean;
  activeModuleCenterScope: ModuleCenterScope | null;
  allowConsolidatedInCurrentModule: boolean;
  setActiveModuleCenterScope: (scope: ModuleCenterScope | null) => void;
  isLoadingCenters: boolean;
  needsCenterSelection: boolean;
  selectCenter: (centerId: string | 'ALL') => void;
  clearSelectedCenter: () => void;
  refreshCenters: () => Promise<void>;
}

const CenterContext = createContext<CenterContextValue | undefined>(undefined);

const storageKeyForUser = (userId: string) => `plegma_active_center_${userId}`;
const lastIndividualKeyForUser = (userId: string) => `plegma_last_individual_center_${userId}`;

export const CenterProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { appUser, activeProfile, activeRoleName } = useAuth();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [allCenters, setAllCenters] = useState<Center[]>([]);
  const [activeCenterId, setActiveCenterId] = useState<ActiveCenterSelection>(null);
  const [lastIndividualCenterId, setLastIndividualCenterId] = useState<string | null>(null);
  const [activeModuleCenterScope, setActiveModuleCenterScope] = useState<ModuleCenterScope | null>(null);
  const [isLoadingCenters, setIsLoadingCenters] = useState(true);

  // Solo perfiles de Administrador pueden usar Vista Consolidada ("Todas las Concesiones")
  const isAdminProfile = useMemo(() => {
    if (!appUser) return false;
    if (appUser.isSuperAdmin) return true;
    if (appUser.role === 'admin') return true;
    const labels = [activeRoleName, activeProfile?.name, appUser.profileName]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase());
    return labels.some((l) => l.includes('admin'));
  }, [appUser, activeProfile, activeRoleName]);

  const canUseConsolidatedView = Boolean(
    isAdminProfile && (appUser?.isSuperAdmin || appUser?.allCentersAccess)
  );

  const accessibleCenters = useMemo(() => {
    const activeOnly = allCenters.filter((c) => c.active);
    if (!appUser) return [];
    // Tener "todas las concesiones habilitadas" da acceso a todas las concesiones individuales;
    // la restricción de Administrador aplica únicamente a la Vista Consolidada ("ALL")
    if (appUser.isSuperAdmin || appUser.allCentersAccess) return activeOnly;

    const assignedSet = new Set(appUser.assignedCenterIds || []);
    if (assignedSet.size === 0 && appUser.defaultCenterId) {
      assignedSet.add(appUser.defaultCenterId);
    }
    return activeOnly.filter((c) => assignedSet.has(c.id));
  }, [allCenters, appUser]);

  const defaultCenterId = useMemo(
    () => accessibleCenters.find((c) => c.isDefault)?.id || accessibleCenters[0]?.id || null,
    [accessibleCenters]
  );

  const loadCentersData = useCallback(
    async (silent = false) => {
      if (!appUser) {
        setOrganization(null);
        setAllCenters([]);
        setActiveCenterId(null);
        setLastIndividualCenterId(null);
        setIsLoadingCenters(false);
        return;
      }

      if (!silent) {
        setIsLoadingCenters(true);
      }
      try {
        const [org, centers] = await Promise.all([
          centersService.getOrganization(),
          centersService.getCenters(),
        ]);
        setOrganization(org);
        setAllCenters(centers);
      } finally {
        if (!silent) {
          setIsLoadingCenters(false);
        }
      }
    },
    [appUser]
  );

  const refreshCenters = useCallback(() => loadCentersData(true), [loadCentersData]);

  useEffect(() => {
    loadCentersData(false);
  }, [loadCentersData]);

  // Resolver centro inicial / restaurar selección de sesión o forzar pantalla de selección
  useEffect(() => {
    if (!appUser || isLoadingCenters) return;

    const key = storageKeyForUser(appUser.id);
    const lastKey = lastIndividualKeyForUser(appUser.id);
    const saved = sessionStorage.getItem(key);
    const savedLast = sessionStorage.getItem(lastKey);

    if (accessibleCenters.length === 0) {
      setActiveCenterId(null);
      setLastIndividualCenterId(null);
      return;
    }

    const resolvedLast =
      savedLast && accessibleCenters.some((c) => c.id === savedLast)
        ? savedLast
        : defaultCenterId;
    setLastIndividualCenterId(resolvedLast);

    // Si solo existe 1 centro disponible, ingresar directamente
    if (accessibleCenters.length === 1) {
      const singleId = accessibleCenters[0].id;
      setActiveCenterId(singleId);
      setLastIndividualCenterId(singleId);
      sessionStorage.setItem(key, singleId);
      sessionStorage.setItem(lastKey, singleId);
      return;
    }

    // Si hay 2 o más centros: verificar si ya eligió en esta sesión (sobrevive a F5)
    if (saved === 'ALL' && canUseConsolidatedView) {
      setActiveCenterId('ALL');
      return;
    }
    if (saved && accessibleCenters.some((c) => c.id === saved)) {
      setActiveCenterId(saved);
      setLastIndividualCenterId(saved);
      return;
    }

    // Si todavía no eligió en esta sesión → obligar pantalla de selección de concesión
    setActiveCenterId(null);
  }, [appUser, isLoadingCenters, accessibleCenters, canUseConsolidatedView, defaultCenterId]);

  const selectCenter = useCallback(
    (centerId: string | 'ALL') => {
      if (!appUser) return;
      if (centerId === 'ALL' && !canUseConsolidatedView) return;
      setActiveCenterId(centerId);
      sessionStorage.setItem(storageKeyForUser(appUser.id), centerId);
      if (centerId !== 'ALL') {
        setLastIndividualCenterId(centerId);
        sessionStorage.setItem(lastIndividualKeyForUser(appUser.id), centerId);
      }
    },
    [appUser, canUseConsolidatedView]
  );

  const allowConsolidatedInCurrentModule =
    canUseConsolidatedView && activeModuleCenterScope === 'consolidable';

  // Auto-guard: nunca permitir 'ALL' en pantallas operativas ('single') o globales ('global')
  useEffect(() => {
    if (!appUser || activeModuleCenterScope === null) return;
    if (activeCenterId === 'ALL' && !allowConsolidatedInCurrentModule) {
      const fallback = lastIndividualCenterId || defaultCenterId;
      if (fallback) {
        setActiveCenterId(fallback);
        sessionStorage.setItem(storageKeyForUser(appUser.id), fallback);
      }
    }
  }, [appUser, activeCenterId, activeModuleCenterScope, allowConsolidatedInCurrentModule, lastIndividualCenterId, defaultCenterId]);

  const clearSelectedCenter = useCallback(() => {
    if (appUser) {
      sessionStorage.removeItem(storageKeyForUser(appUser.id));
    }
    setActiveCenterId(null);
  }, [appUser]);

  const activeCenter = useMemo(() => {
    if (!activeCenterId || activeCenterId === 'ALL') return null;
    return allCenters.find((c) => c.id === activeCenterId) || null;
  }, [allCenters, activeCenterId]);

  const isConsolidatedView = activeCenterId === 'ALL';
  const needsCenterSelection =
    !isLoadingCenters && accessibleCenters.length > 1 && activeCenterId === null;

  // Sincronizar scope global para todos los servicios de Supabase (sincrónico en render)
  setActiveCenterScope({
    activeCenterId,
    defaultCenterId,
    accessibleCenterIds: accessibleCenters.map((c) => c.id),
    isConsolidated: isConsolidatedView,
  });

  return (
    <CenterContext.Provider
      value={{
        organization,
        allCenters,
        accessibleCenters,
        activeCenterId,
        activeCenter,
        defaultCenterId,
        lastIndividualCenterId,
        isConsolidatedView,
        canUseConsolidatedView,
        isAdminProfile,
        activeModuleCenterScope,
        allowConsolidatedInCurrentModule,
        setActiveModuleCenterScope,
        isLoadingCenters,
        needsCenterSelection,
        selectCenter,
        clearSelectedCenter,
        refreshCenters,
      }}
    >
      {children}
    </CenterContext.Provider>
  );
};

export const useCenters = (): CenterContextValue => {
  const ctx = useContext(CenterContext);
  if (!ctx) {
    throw new Error('useCenters debe utilizarse dentro de CenterProvider');
  }
  return ctx;
};
