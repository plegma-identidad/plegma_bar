import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { authService } from '../services/authService';
import { securityService } from '../services/securityService';
import { APP_MODULES, MODULE_LEVEL_RANK, resolveEffectiveModuleLevel } from '../data/appModules';
import { AppModuleKey, AppUser, EffectiveModuleLevel, SecurityProfile } from '../types';
import { LogoutConfirmModal } from '../components/ui/LogoutConfirmModal';

interface AuthContextValue {
  session: Session | null;
  authUser: User | null;
  appUser: AppUser | null;
  activeProfile: SecurityProfile | null;
  activeRoleName: string | null;
  isInitializing: boolean;
  isPasswordRecovery: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: (options?: { skipConfirmation?: boolean }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  completePasswordChange: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  getModuleAccess: (moduleKey: AppModuleKey) => EffectiveModuleLevel;
  canViewModule: (moduleKey: AppModuleKey) => boolean;
  canCreateModule: (moduleKey: AppModuleKey) => boolean;
  canEditModule: (moduleKey: AppModuleKey) => boolean;
  firstAccessibleModule: AppModuleKey | null;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [activeProfile, setActiveProfile] = useState<SecurityProfile | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.hash.includes('type=recovery')
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const resolvedAuthUserIdRef = useRef<string | null>(null);
  const isLoggingInRef = useRef(false);

  const loadSecurityProfileForUser = async (user: AppUser | null): Promise<SecurityProfile | null> => {
    if (!user?.profileId) return null;
    return await securityService.getProfileById(user.profileId);
  };

  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        // Detectar errores de enlace de recuperación expirado o inválido en el hash de Supabase
        if (typeof window !== 'undefined' && window.location.hash) {
          const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
          const hashError = hashParams.get('error');
          const hashErrorCode = hashParams.get('error_code');
          if (hashError || hashErrorCode) {
            setIsPasswordRecovery(false);
            if (hashErrorCode === 'otp_expired' || hashError === 'access_denied') {
              setAuthError(
                'El enlace de recuperación expiró o ya fue utilizado. Solicitá uno nuevo desde "¿Olvidaste tu contraseña?".'
              );
            } else {
              setAuthError('El enlace de autenticación no es válido. Intentá solicitar uno nuevo.');
            }
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }

        const currentSession = await authService.getSession();
        if (!isMounted) return;

        if (currentSession?.user) {
          const resolved = await authService.resolveAppUser(currentSession.user);
          if (!isMounted) return;

          if (resolved.appUser) {
            const profile = await loadSecurityProfileForUser(resolved.appUser);
            if (!isMounted) return;

            resolvedAuthUserIdRef.current = currentSession.user.id;
            setSession(currentSession);
            setAuthUser(currentSession.user);
            setAppUser(resolved.appUser);
            setActiveProfile(profile);
            setAuthError(null);
          } else {
            await authService.signOut();
            resolvedAuthUserIdRef.current = null;
            setSession(null);
            setAuthUser(null);
            setAppUser(null);
            setActiveProfile(null);
            setAuthError(resolved.error || null);
          }
        } else {
          resolvedAuthUserIdRef.current = null;
          setSession(null);
          setAuthUser(null);
          setAppUser(null);
          setActiveProfile(null);
        }
      } catch (err) {
        console.error('Error inicializando autenticación:', err);
      } finally {
        if (isMounted) {
          setIsInitializing(false);
        }
      }
    };

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!isMounted) return;
      if (event === 'INITIAL_SESSION') return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }

      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        resolvedAuthUserIdRef.current = null;
        setSession(null);
        setAuthUser(null);
        setAppUser(null);
        setActiveProfile(null);
        setIsPasswordRecovery(false);
        setIsLogoutConfirmOpen(false);
        return;
      }

      if (isLoggingInRef.current) return;

      setSession(nextSession);
      setAuthUser(nextSession.user);

      if (resolvedAuthUserIdRef.current !== nextSession.user.id) {
        const resolved = await authService.resolveAppUser(nextSession.user);
        if (!isMounted) return;

        if (resolved.appUser) {
          const profile = await loadSecurityProfileForUser(resolved.appUser);
          if (!isMounted) return;

          resolvedAuthUserIdRef.current = nextSession.user.id;
          setAppUser(resolved.appUser);
          setActiveProfile(profile);
          setAuthError(null);
        } else {
          await authService.signOut();
          resolvedAuthUserIdRef.current = null;
          setSession(null);
          setAuthUser(null);
          setAppUser(null);
          setActiveProfile(null);
          setAuthError(resolved.error || null);
        }
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string) => {
    isLoggingInRef.current = true;
    setAuthError(null);
    try {
      const result = await authService.signInWithPassword(email, password);

      if (!result.session || !result.appUser) {
        const errMsg = result.error || 'No se pudo iniciar sesión.';
        setAuthError(errMsg);
        return { success: false, error: errMsg };
      }

      const profile = await loadSecurityProfileForUser(result.appUser);

      resolvedAuthUserIdRef.current = result.session.user.id;
      setSession(result.session);
      setAuthUser(result.session.user);
      setAppUser(result.appUser);
      setActiveProfile(profile);
      setAuthError(null);

      return { success: true };
    } finally {
      isLoggingInRef.current = false;
    }
  };

  const executeLogout = useCallback(async () => {
    setIsLoggingOut(true);
    resolvedAuthUserIdRef.current = null;
    try {
      Object.keys(sessionStorage).forEach((k) => {
        if (
          k.startsWith('plegma_active_center_') ||
          k.startsWith('plegma_last_individual_center_')
        ) {
          sessionStorage.removeItem(k);
        }
      });
    } catch {}
    try {
      await authService.signOut();
    } finally {
      setIsLogoutConfirmOpen(false);
      setIsLoggingOut(false);
      setSession(null);
      setAuthUser(null);
      setAppUser(null);
      setActiveProfile(null);
      setIsPasswordRecovery(false);
      setAuthError(null);
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
  }, []);

  const logout = useCallback(
    async (options?: { skipConfirmation?: boolean }) => {
      if (options?.skipConfirmation) {
        await executeLogout();
        return;
      }
      setIsLogoutConfirmOpen(true);
    },
    [executeLogout]
  );

  const completePasswordChange = useCallback(
    async (newPassword: string) => {
      const res = await authService.updateOwnPassword(newPassword, appUser?.id);
      if (!res.success) return res;

      setIsPasswordRecovery(false);
      setAppUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));

      // Limpiar hash #access_token=...type=recovery de la URL si venía de un link de correo
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }

      return { success: true };
    },
    [appUser?.id]
  );

  const refreshProfile = useCallback(async () => {
    if (!authUser) return;
    const resolved = await authService.resolveAppUser(authUser);
    if (resolved.appUser) {
      const profile = await loadSecurityProfileForUser(resolved.appUser);
      setAppUser(resolved.appUser);
      setActiveProfile(profile);
    }
  }, [authUser]);

  const getModuleAccess = useCallback(
    (moduleKey: AppModuleKey): EffectiveModuleLevel => {
      return resolveEffectiveModuleLevel(
        appUser?.isSuperAdmin,
        activeProfile?.moduleAccess,
        appUser?.extraModulePermissions,
        moduleKey
      );
    },
    [appUser, activeProfile]
  );

  const canViewModule = useCallback(
    (moduleKey: AppModuleKey): boolean => {
      return MODULE_LEVEL_RANK[getModuleAccess(moduleKey)] >= MODULE_LEVEL_RANK.view;
    },
    [getModuleAccess]
  );

  const canCreateModule = useCallback(
    (moduleKey: AppModuleKey): boolean => {
      return MODULE_LEVEL_RANK[getModuleAccess(moduleKey)] >= MODULE_LEVEL_RANK.create;
    },
    [getModuleAccess]
  );

  const canEditModule = useCallback(
    (moduleKey: AppModuleKey): boolean => {
      return MODULE_LEVEL_RANK[getModuleAccess(moduleKey)] >= MODULE_LEVEL_RANK.edit;
    },
    [getModuleAccess]
  );

  const firstAccessibleModule = useMemo<AppModuleKey | null>(() => {
    if (!appUser) return null;
    const found = APP_MODULES.find((m) => canViewModule(m.key));
    return found ? found.key : null;
  }, [appUser, canViewModule]);

  const activeRoleName = activeProfile?.roleName || (appUser?.isSuperAdmin ? 'Administrador' : null);

  return (
    <AuthContext.Provider
      value={{
        session,
        authUser,
        appUser,
        activeProfile,
        activeRoleName,
        isInitializing,
        isPasswordRecovery,
        authError,
        login,
        logout,
        refreshProfile,
        completePasswordChange,
        getModuleAccess,
        canViewModule,
        canCreateModule,
        canEditModule,
        firstAccessibleModule,
      }}
    >
      {children}
      <LogoutConfirmModal
        isOpen={isLogoutConfirmOpen}
        isSubmitting={isLoggingOut}
        userName={appUser?.name}
        userEmail={appUser?.email || authUser?.email}
        onConfirm={executeLogout}
        onCancel={() => {
          if (!isLoggingOut) setIsLogoutConfirmOpen(false);
        }}
      />
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider');
  }
  return ctx;
};
