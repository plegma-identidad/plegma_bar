import { supabase } from '../lib/supabase';
import { AppModuleKey, ProfileModuleLevel, SecurityProfile, SecurityRole } from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapRoleRow(row: any): SecurityRole {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    createdAt: row.created_at || undefined,
  };
}

function mapProfileRow(row: any): SecurityProfile {
  const joinedRole = Array.isArray(row.security_roles)
    ? row.security_roles[0]
    : row.security_roles;

  return {
    id: row.id,
    roleId: row.role_id,
    roleName: joinedRole?.name || row.role_name || undefined,
    name: row.name,
    description: row.description || '',
    moduleAccess: (row.module_access || {}) as Partial<Record<AppModuleKey, ProfileModuleLevel>>,
    createdAt: row.created_at || undefined,
  };
}

export const securityService = {
  // ----------------------------------------------------
  // 1. ROLES (security_roles) — ej. Cajero, Cocina, Compras
  // ----------------------------------------------------
  async getRoles(): Promise<SecurityRole[]> {
    try {
      const { data, error } = await supabase
        .from('security_roles')
        .select('*')
        .order('name', { ascending: true });

      if (error) {
        console.error('Error al obtener roles:', error);
        return [];
      }

      return (data || []).map(mapRoleRow);
    } catch (err) {
      console.error('Excepción al obtener roles:', err);
      return [];
    }
  },

  async saveRole(role: {
    id?: string;
    name: string;
    description?: string;
  }): Promise<{ data: SecurityRole | null; error?: string }> {
    try {
      const cleanName = role.name.trim();
      if (!cleanName) {
        return { data: null, error: 'El nombre del rol es obligatorio.' };
      }

      const payload = {
        name: cleanName,
        description: role.description?.trim() || null,
      };

      const isExisting = Boolean(role.id && UUID_REGEX.test(role.id));

      const query = isExisting
        ? supabase.from('security_roles').update(payload).eq('id', role.id!).select('*').single()
        : supabase.from('security_roles').insert(payload).select('*').single();

      const { data, error } = await query;

      if (error) {
        if (error.code === '23505') {
          return { data: null, error: `Ya existe un rol con el nombre "${cleanName}".` };
        }
        return { data: null, error: error.message || 'No se pudo guardar el rol.' };
      }

      return { data: mapRoleRow(data) };
    } catch (err: any) {
      return { data: null, error: err?.message || 'Error inesperado al guardar el rol.' };
    }
  },

  async deleteRole(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase.from('security_roles').delete().eq('id', id);
      if (error) {
        return { success: false, error: error.message || 'No se pudo eliminar el rol.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Error inesperado al eliminar el rol.' };
    }
  },

  // ----------------------------------------------------
  // 2. PERFILES (security_profiles) — ej. Cajero 1 dentro del Rol Cajero
  // ----------------------------------------------------
  async getProfiles(): Promise<SecurityProfile[]> {
    try {
      const [{ data: profilesData, error: profilesError }, roles] = await Promise.all([
        supabase.from('security_profiles').select('*').order('name', { ascending: true }),
        this.getRoles(),
      ]);

      if (profilesError) {
        console.error('Error al obtener perfiles:', profilesError);
        return [];
      }

      const roleNameById = new Map(roles.map((r) => [r.id, r.name]));
      return (profilesData || []).map((row) =>
        mapProfileRow({
          ...row,
          role_name: roleNameById.get(row.role_id),
        })
      );
    } catch (err) {
      console.error('Excepción al obtener perfiles:', err);
      return [];
    }
  },

  async getProfileById(id: string): Promise<SecurityProfile | null> {
    if (!id || !UUID_REGEX.test(id)) return null;
    try {
      const { data, error } = await supabase
        .from('security_profiles')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error || !data) {
        if (error) console.error('Error al obtener perfil por id:', error);
        return null;
      }

      let roleName: string | undefined;
      if (data.role_id) {
        const { data: roleRow } = await supabase
          .from('security_roles')
          .select('name')
          .eq('id', data.role_id)
          .maybeSingle();
        roleName = roleRow?.name || undefined;
      }

      return mapProfileRow({ ...data, role_name: roleName });
    } catch (err) {
      console.error('Excepción al obtener perfil por id:', err);
      return null;
    }
  },

  async saveProfile(profile: {
    id?: string;
    roleId: string;
    name: string;
    description?: string;
    moduleAccess: Partial<Record<AppModuleKey, ProfileModuleLevel>>;
  }): Promise<{ data: SecurityProfile | null; error?: string }> {
    try {
      const cleanName = profile.name.trim();
      if (!cleanName) {
        return { data: null, error: 'El nombre del perfil es obligatorio.' };
      }
      if (!profile.roleId || !UUID_REGEX.test(profile.roleId)) {
        return { data: null, error: 'Debés seleccionar un rol válido para el perfil.' };
      }

      const payload = {
        role_id: profile.roleId,
        name: cleanName,
        description: profile.description?.trim() || null,
        module_access: profile.moduleAccess || {},
      };

      const isExisting = Boolean(profile.id && UUID_REGEX.test(profile.id));

      const query = isExisting
        ? supabase
            .from('security_profiles')
            .update(payload)
            .eq('id', profile.id!)
            .select('*')
            .single()
        : supabase
            .from('security_profiles')
            .insert(payload)
            .select('*')
            .single();

      const { data, error } = await query;

      if (error) {
        if (error.code === '23505') {
          return {
            data: null,
            error: `Ya existe un perfil llamado "${cleanName}" dentro de este rol.`,
          };
        }
        return { data: null, error: error.message || 'No se pudo guardar el perfil.' };
      }

      let roleName: string | undefined;
      const { data: roleRow } = await supabase
        .from('security_roles')
        .select('name')
        .eq('id', data.role_id)
        .maybeSingle();
      roleName = roleRow?.name || undefined;

      return { data: mapProfileRow({ ...data, role_name: roleName }) };
    } catch (err: any) {
      return { data: null, error: err?.message || 'Error inesperado al guardar el perfil.' };
    }
  },

  async deleteProfile(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase.from('security_profiles').delete().eq('id', id);
      if (error) {
        return { success: false, error: error.message || 'No se pudo eliminar el perfil.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Error inesperado al eliminar el perfil.' };
    }
  },
};
