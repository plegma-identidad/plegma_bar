import { createClient, type Session, type User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { centersService } from './centersService';
import { AppUser, UserRole } from '../types';

const VALID_ROLES: UserRole[] = ['admin', 'compras', 'recepcion', 'caja'];

function normalizeRole(rawRole: string | null | undefined, isSuperAdmin?: boolean): UserRole {
  if (isSuperAdmin) return 'admin';
  if (rawRole && VALID_ROLES.includes(rawRole as UserRole)) {
    return rawRole as UserRole;
  }
  return 'caja';
}

function mapAppUserRow(row: any, assignedCenterIds: string[] = []): AppUser {
  const emailLower = typeof row.email === 'string' ? row.email.trim().toLowerCase() : '';
  const profileNameLower =
    typeof row.profile_name === 'string' ? row.profile_name.trim().toLowerCase() : '';
  const isSuperAdmin =
    Boolean(row.is_superadmin) ||
    emailLower === 'admin@plegma.com' ||
    profileNameLower.includes('super administrador') ||
    (row.role === 'admin' && !row.profile_id);

  return {
    id: row.id,
    authUserId: row.auth_user_id || undefined,
    dni: row.dni,
    name: row.name,
    email: row.email,
    phone: row.phone || undefined,
    address: row.address || undefined,
    profileId: row.profile_id || undefined,
    profileName: row.profile_name || undefined,
    role: normalizeRole(row.role, isSuperAdmin),
    assignedRoleIds: row.assigned_role_ids || [],
    isSuperAdmin,
    mustChangePassword: Boolean(row.must_change_password),
    organizationId: row.organization_id || undefined,
    allCentersAccess: isSuperAdmin || Boolean(row.all_centers_access),
    defaultCenterId: row.default_center_id || undefined,
    assignedCenterIds,
    status: (row.status as 'Activo' | 'Inactivo') || 'Activo',
    lastAccess: row.last_access || undefined,
    customPermissions: row.custom_permissions || undefined,
    extraModulePermissions: row.extra_module_permissions || undefined,
  };
}

function translateAuthError(message: string): string {
  const lower = (message || '').toLowerCase();
  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return 'Correo electrónico o contraseña incorrectos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Tu cuenta aún no tiene el correo confirmado. Verificá tu casilla o contactá al administrador.';
  }
  if (lower.includes('too many requests') || lower.includes('rate limit') || lower.includes('email rate limit')) {
    return 'Se alcanzó el límite de envíos de correo o intentos. Esperá unos minutos (o configurá tu SMTP propio en Supabase).';
  }
  if (lower.includes('new password should be different') || lower.includes('same_password')) {
    return 'La nueva contraseña debe ser diferente a la contraseña temporal anterior.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak_password')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'Ese correo electrónico ya está registrado en Supabase Authentication.';
  }
  if (lower.includes('signups not allowed')) {
    return 'El registro de usuarios está deshabilitado en Supabase (Authentication → Providers → Email).';
  }
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('fetch')) {
    return 'No se pudo conectar con Supabase. Verificá tu conexión y las variables en .env.local.';
  }
  return message || 'No se pudo completar la operación. Intentá nuevamente.';
}

export function generateTemporaryPassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;

  const getRandomIndex = (max: number) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  };

  const chars: string[] = [
    upper[getRandomIndex(upper.length)],
    upper[getRandomIndex(upper.length)],
    lower[getRandomIndex(lower.length)],
    lower[getRandomIndex(lower.length)],
    digits[getRandomIndex(digits.length)],
    digits[getRandomIndex(digits.length)],
  ];

  while (chars.length < length) {
    chars.push(all[getRandomIndex(all.length)]);
  }

  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getRandomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}

export interface AuthResolutionResult {
  appUser: AppUser | null;
  error?: string;
}

export const authService = {
  async getSession(): Promise<Session | null> {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      console.error('Error al obtener sesión de Supabase:', error);
      return null;
    }
    return data.session;
  },

  async resolveAppUser(authUser: User): Promise<AuthResolutionResult> {
    try {
      // 1. Buscar primero por auth_user_id
      let { data: row, error } = await supabase
        .from('app_users')
        .select('*')
        .eq('auth_user_id', authUser.id)
        .maybeSingle();

      if (error) {
        console.error('Error al consultar app_users por auth_user_id:', error);
        return {
          appUser: null,
          error: 'No se pudo validar tu perfil en la base de datos. Verificá haber ejecutado el script SQL de autenticación.',
        };
      }

      // 2. Respaldo: buscar por email (case-insensitive) y vincular auth_user_id automáticamente
      if (!row && authUser.email) {
        const emailLookup = await supabase
          .from('app_users')
          .select('*')
          .ilike('email', authUser.email.trim())
          .maybeSingle();

        if (emailLookup.error) {
          console.error('Error al consultar app_users por email:', emailLookup.error);
          return {
            appUser: null,
            error: 'Error al consultar tu usuario en PLEGMA. Intentá nuevamente.',
          };
        }

        row = emailLookup.data;

        if (row && !row.auth_user_id) {
          const { error: linkError } = await supabase
            .from('app_users')
            .update({ auth_user_id: authUser.id })
            .eq('id', row.id);

          if (!linkError) {
            row = { ...row, auth_user_id: authUser.id };
          }
        }
      }

      if (!row) {
        return {
          appUser: null,
          error: 'Tu cuenta no está registrada en PLEGMA. Solicitá el alta a un administrador.',
        };
      }

      if (row.status !== 'Activo') {
        return {
          appUser: null,
          error: 'Tu usuario se encuentra inactivo. Contactá a un administrador.',
        };
      }

      // 3. Registrar último acceso (no bloqueante)
      const nowIso = new Date().toISOString();
      supabase
        .from('app_users')
        .update({ last_access: nowIso })
        .eq('id', row.id)
        .then(({ error: updateErr }) => {
          if (updateErr) {
            console.warn('No se pudo actualizar last_access:', updateErr.message);
          }
        });

      const assignedCenterIds = await centersService.getUserCenterIds(row.id);

      return {
        appUser: mapAppUserRow({ ...row, last_access: nowIso }, assignedCenterIds),
      };
    } catch (err: any) {
      console.error('Excepción al resolver perfil de usuario:', err);
      return {
        appUser: null,
        error: 'Ocurrió un error inesperado al validar tu usuario.',
      };
    }
  },

  async signInWithPassword(
    email: string,
    password: string
  ): Promise<{ session: Session | null; appUser: AppUser | null; error?: string }> {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user || !data.session) {
        return {
          session: null,
          appUser: null,
          error: translateAuthError(error?.message || 'Invalid login credentials'),
        };
      }

      const resolved = await this.resolveAppUser(data.user);

      if (!resolved.appUser) {
        await supabase.auth.signOut();
        return {
          session: null,
          appUser: null,
          error: resolved.error || 'No tenés permiso para ingresar a la aplicación.',
        };
      }

      return {
        session: data.session,
        appUser: resolved.appUser,
      };
    } catch (err: any) {
      return {
        session: null,
        appUser: null,
        error: translateAuthError(err?.message || ''),
      };
    }
  },

  async signOut(): Promise<void> {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('Error al cerrar sesión en Supabase:', error);
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      }
    } catch (err) {
      console.error('Excepción al cerrar sesión en Supabase:', err);
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
  },

  /**
   * Crea un usuario en Supabase Auth usando un cliente temporal sin persistencia
   * para NO cerrar ni pisar la sesión actual del administrador.
   */
  async createAuthAccount(
    email: string,
    tempPassword: string,
    fullName?: string
  ): Promise<{
    authUserId: string | null;
    needsEmailConfirmation?: boolean;
    alreadyExists?: boolean;
    error?: string;
  }> {
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

      const ephemeralClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          storageKey: 'plegma-ephemeral-signup',
        },
      });

      const { data, error } = await ephemeralClient.auth.signUp({
        email: email.trim().toLowerCase(),
        password: tempPassword,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            full_name: fullName?.trim() || '',
          },
        },
      });

      if (error) {
        const lower = (error.message || '').toLowerCase();
        const alreadyExists =
          lower.includes('already registered') || lower.includes('already been registered');
        return {
          authUserId: null,
          alreadyExists,
          error: translateAuthError(error.message),
        };
      }

      // Cuando "Confirm email" está activo y el mail ya existe, Supabase devuelve identities vacío
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          authUserId: null,
          alreadyExists: true,
          error: 'Ese correo electrónico ya existe en Supabase Authentication.',
        };
      }

      if (!data.user) {
        return {
          authUserId: null,
          error: 'No se pudo crear la cuenta de acceso en Supabase Auth.',
        };
      }

      return {
        authUserId: data.user.id,
        needsEmailConfirmation: !data.session,
      };
    } catch (err: any) {
      return {
        authUserId: null,
        error: translateAuthError(err?.message || ''),
      };
    }
  },

  async updateOwnPassword(
    newPassword: string,
    appUserId?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      if (!newPassword || newPassword.length < 6) {
        return { success: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        return { success: false, error: translateAuthError(error.message) };
      }

      if (appUserId) {
        const { error: dbError } = await supabase
          .from('app_users')
          .update({ must_change_password: false })
          .eq('id', appUserId);

        if (dbError) {
          console.warn('Contraseña cambiada, pero no se pudo actualizar must_change_password:', dbError.message);
        }
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: translateAuthError(err?.message || '') };
    }
  },

  async sendPasswordResetEmail(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) {
        return { success: false, error: 'Ingresá un correo electrónico válido.' };
      }

      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin,
      });

      if (error) {
        return { success: false, error: translateAuthError(error.message) };
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: translateAuthError(err?.message || '') };
    }
  },
};
