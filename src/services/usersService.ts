import { supabase } from '../lib/supabase';
import { centersService } from './centersService';
import { AppUser, GranularRole } from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapUserRow(row: any, assignedCenterIds: string[] = []): AppUser {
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
    role: row.role || 'caja',
    assignedRoleIds: row.assigned_role_ids || [],
    isSuperAdmin: Boolean(row.is_superadmin),
    mustChangePassword: Boolean(row.must_change_password),
    organizationId: row.organization_id || undefined,
    allCentersAccess: Boolean(row.is_superadmin) || Boolean(row.all_centers_access),
    defaultCenterId: row.default_center_id || undefined,
    assignedCenterIds,
    status: (row.status as 'Activo' | 'Inactivo') || 'Activo',
    lastAccess: row.last_access || undefined,
    customPermissions: row.custom_permissions || undefined,
    extraModulePermissions: row.extra_module_permissions || undefined,
  };
}

export const usersService = {
  // ----------------------------------------------------
  // 1. USUARIOS DE LA APLICACIÓN (app_users)
  // ----------------------------------------------------
  async getUsers(): Promise<AppUser[]> {
    try {
      const [{ data, error }, centerMap] = await Promise.all([
        supabase.from('app_users').select('*').order('name', { ascending: true }),
        centersService.getAllUserCenterMap(),
      ]);

      if (error) {
        console.error('Error al obtener usuarios desde Supabase:', error);
        return [];
      }

      return (data || []).map((row) => mapUserRow(row, centerMap[row.id] || []));
    } catch (err) {
      console.error('Exception al obtener usuarios:', err);
      return [];
    }
  },

  async saveUser(user: AppUser): Promise<AppUser | null> {
    try {
      const isExistingUuid = Boolean(user.id && UUID_REGEX.test(user.id));

      const validRoleIds = (user.assignedRoleIds || []).filter((id) => UUID_REGEX.test(id));
      const validProfileId = user.profileId && UUID_REGEX.test(user.profileId) ? user.profileId : null;
      const validOrgId =
        user.organizationId && UUID_REGEX.test(user.organizationId) ? user.organizationId : null;
      const validDefaultCenterId =
        user.defaultCenterId && UUID_REGEX.test(user.defaultCenterId) ? user.defaultCenterId : null;

      const payload: Record<string, any> = {
        dni: user.dni,
        name: user.name,
        email: user.email.trim().toLowerCase(),
        phone: user.phone || null,
        address: user.address || null,
        profile_id: validProfileId,
        profile_name: user.profileName || null,
        role: user.role || 'caja',
        assigned_role_ids: validRoleIds.length > 0 ? validRoleIds : null,
        status: user.status || 'Activo',
        custom_permissions: user.customPermissions || null,
        extra_module_permissions: user.extraModulePermissions || {},
      };

      if (typeof user.isSuperAdmin === 'boolean') {
        payload.is_superadmin = user.isSuperAdmin;
      }

      if (typeof user.mustChangePassword === 'boolean') {
        payload.must_change_password = user.mustChangePassword;
      }

      if (typeof user.allCentersAccess === 'boolean') {
        payload.all_centers_access = user.allCentersAccess;
      }

      if (validOrgId) {
        payload.organization_id = validOrgId;
      }

      if (validDefaultCenterId || user.defaultCenterId === '') {
        payload.default_center_id = validDefaultCenterId;
      }

      if (user.authUserId && UUID_REGEX.test(user.authUserId)) {
        payload.auth_user_id = user.authUserId;
      } else if (user.authUserId === '') {
        payload.auth_user_id = null;
      }

      const query = isExistingUuid
        ? supabase.from('app_users').update(payload).eq('id', user.id).select('*').single()
        : supabase.from('app_users').insert(payload).select('*').single();

      const { data, error } = await query;

      if (error || !data) {
        console.error('Error al guardar usuario en Supabase:', error?.message || error);
        return null;
      }

      // Sincronizar centros asignados (N:M) si se especificaron
      let finalCenterIds = user.assignedCenterIds || [];
      if (Array.isArray(user.assignedCenterIds)) {
        await centersService.setUserCenters(data.id, user.assignedCenterIds);
      } else {
        finalCenterIds = await centersService.getUserCenterIds(data.id);
      }

      return mapUserRow(data, finalCenterIds);
    } catch (err) {
      console.error('Exception al guardar usuario:', err);
      return null;
    }
  },

  async deleteUser(id: string): Promise<boolean> {
    try {
      const { error } = await supabase.from('app_users').delete().eq('id', id);
      if (error) {
        console.error('Error al eliminar usuario en Supabase:', error);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Exception al eliminar usuario:', err);
      return false;
    }
  },

  // ----------------------------------------------------
  // 2. ROLES GRANULARES (granular_roles)
  // ----------------------------------------------------
  async getGranularRoles(): Promise<GranularRole[]> {
    try {
      const { data, error } = await supabase
        .from('granular_roles')
        .select('*')
        .order('name', { ascending: true });

      if (error) {
        console.error('Error al obtener roles granulares desde Supabase:', error);
        return [];
      }

      return (data || []).map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description || '',
        moduleAccess: row.module_access || {
          kanban: 'view',
          inbox: 'view',
          items: 'view',
          dashboard: 'view',
          audit: 'view',
          maestros: 'view',
        },
      }));
    } catch (err) {
      console.error('Exception al obtener roles granulares:', err);
      return [];
    }
  },
};
