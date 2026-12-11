import { supabase } from '../lib/supabase';
import { Center, ConcessionType, Organization } from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapOrganizationRow(row: any): Organization {
  return {
    id: row.id,
    legalName: row.legal_name,
    tradeName: row.trade_name || '',
    cuit: row.cuit || '',
    address: row.address || '',
    phone: row.phone || '',
    email: row.email || '',
    logoUrl: row.logo_url || undefined,
    active: row.active ?? true,
    createdAt: row.created_at || undefined,
  };
}

function mapCenterRow(row: any): Center {
  return {
    id: row.id,
    organizationId: row.organization_id,
    code: row.code,
    name: row.name,
    address: row.address || '',
    phone: row.phone || '',
    managerName: row.manager_name || '',
    isDefault: Boolean(row.is_default),
    active: row.active ?? true,
    createdAt: row.created_at || undefined,
    concessionType: (row.concession_type as ConcessionType) || 'Propia',
    royaltyPercent: row.royalty_percent != null ? Number(row.royalty_percent) : 0,
    inheritsFiscalFromOrg: row.inherits_fiscal_from_org ?? true,
    fiscalLegalName: row.fiscal_legal_name || '',
    fiscalTradeName: row.fiscal_trade_name || '',
    fiscalCuit: row.fiscal_cuit || '',
    fiscalTaxCondition: row.fiscal_tax_condition || 'Responsable Inscripto',
    fiscalPosNumber: row.fiscal_pos_number || '',
    fiscalAddress: row.fiscal_address || '',
  };
}

export const centersService = {
  // ----------------------------------------------------
  // 1. RAZÓN SOCIAL MADRE (organizations)
  // ----------------------------------------------------
  async getOrganization(): Promise<Organization | null> {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .select('*')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.error('Error al obtener razón social:', error);
        return null;
      }
      return data ? mapOrganizationRow(data) : null;
    } catch (err) {
      console.error('Excepción al obtener razón social:', err);
      return null;
    }
  },

  async saveOrganization(org: {
    id?: string;
    legalName: string;
    tradeName?: string;
    cuit?: string;
    address?: string;
    phone?: string;
    email?: string;
  }): Promise<{ data: Organization | null; error?: string }> {
    try {
      const cleanLegal = org.legalName.trim();
      if (!cleanLegal) {
        return { data: null, error: 'La Razón Social es obligatoria.' };
      }

      const payload = {
        legal_name: cleanLegal,
        trade_name: org.tradeName?.trim() || null,
        cuit: org.cuit?.trim() || null,
        address: org.address?.trim() || null,
        phone: org.phone?.trim() || null,
        email: org.email?.trim() || null,
      };

      const isExisting = Boolean(org.id && UUID_REGEX.test(org.id));
      const query = isExisting
        ? supabase.from('organizations').update(payload).eq('id', org.id!).select('*').single()
        : supabase.from('organizations').insert(payload).select('*').single();

      const { data, error } = await query;
      if (error) {
        return { data: null, error: error.message || 'No se pudo guardar la razón social.' };
      }
      return { data: mapOrganizationRow(data) };
    } catch (err: any) {
      return { data: null, error: err?.message || 'Error inesperado al guardar la razón social.' };
    }
  },

  // ----------------------------------------------------
  // 2. CONCESIONES / CENTROS (centers)
  // ----------------------------------------------------
  async getCenters(): Promise<Center[]> {
    try {
      const { data, error } = await supabase
        .from('centers')
        .select('*')
        .order('is_default', { ascending: false })
        .order('name', { ascending: true });

      if (error) {
        console.error('Error al obtener concesiones/centros:', error);
        return [];
      }
      return (data || []).map(mapCenterRow);
    } catch (err) {
      console.error('Excepción al obtener concesiones/centros:', err);
      return [];
    }
  },

  async saveCenter(center: {
    id?: string;
    organizationId: string;
    code: string;
    name: string;
    address?: string;
    phone?: string;
    managerName?: string;
    isDefault?: boolean;
    active?: boolean;
    concessionType?: ConcessionType;
    royaltyPercent?: number;
    inheritsFiscalFromOrg?: boolean;
    fiscalLegalName?: string;
    fiscalTradeName?: string;
    fiscalCuit?: string;
    fiscalTaxCondition?: string;
    fiscalPosNumber?: string;
    fiscalAddress?: string;
  }): Promise<{ data: Center | null; error?: string }> {
    try {
      const cleanName = center.name.trim();
      const cleanCode = center.code.trim().toUpperCase();
      if (!cleanName || !cleanCode) {
        return { data: null, error: 'El código y el nombre de la concesión son obligatorios.' };
      }

      if (center.isDefault) {
        await supabase
          .from('centers')
          .update({ is_default: false })
          .eq('organization_id', center.organizationId);
      }

      const basePayload = {
        organization_id: center.organizationId,
        code: cleanCode,
        name: cleanName,
        address: center.address?.trim() || null,
        phone: center.phone?.trim() || null,
        manager_name: center.managerName?.trim() || null,
        is_default: Boolean(center.isDefault),
        active: center.active ?? true,
      };

      const extendedPayload = {
        ...basePayload,
        concession_type: center.concessionType || 'Propia',
        royalty_percent: Number(center.royaltyPercent) || 0,
        inherits_fiscal_from_org: center.inheritsFiscalFromOrg ?? true,
        fiscal_legal_name: center.fiscalLegalName?.trim() || null,
        fiscal_trade_name: center.fiscalTradeName?.trim() || null,
        fiscal_cuit: center.fiscalCuit?.trim() || null,
        fiscal_tax_condition: center.fiscalTaxCondition?.trim() || 'Responsable Inscripto',
        fiscal_pos_number: center.fiscalPosNumber?.trim() || null,
        fiscal_address: center.fiscalAddress?.trim() || null,
      };

      const isExisting = Boolean(center.id && UUID_REGEX.test(center.id));
      let { data, error } = isExisting
        ? await supabase.from('centers').update(extendedPayload).eq('id', center.id!).select('*').single()
        : await supabase.from('centers').insert(extendedPayload).select('*').single();

      // Respaldo elegante si la migración SQL de campos fiscales aún no fue ejecutada
      if (error && (error.code === '42703' || error.message?.includes('column'))) {
        console.warn('Columnas fiscales de centers aún no migradas, guardando campos base:', error.message);
        const fallback = isExisting
          ? await supabase.from('centers').update(basePayload).eq('id', center.id!).select('*').single()
          : await supabase.from('centers').insert(basePayload).select('*').single();
        data = fallback.data;
        error = fallback.error;
      }

      if (error) {
        if (error.code === '23505') {
          return { data: null, error: 'Ya existe una concesión con ese código o nombre.' };
        }
        return { data: null, error: error.message || 'No se pudo guardar la concesión.' };
      }
      return { data: mapCenterRow(data) };
    } catch (err: any) {
      return { data: null, error: err?.message || 'Error inesperado al guardar la concesión.' };
    }
  },

  async deleteCenter(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase.from('centers').delete().eq('id', id);
      if (error) {
        if (error.code === '23503') {
          return {
            success: false,
            error:
              'Esta concesión ya tiene operaciones asociadas. Desactivala en lugar de eliminarla para conservar el historial.',
          };
        }
        return { success: false, error: error.message || 'No se pudo eliminar la concesión.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Error inesperado al eliminar la concesión.' };
    }
  },

  // ----------------------------------------------------
  // 3. RELACIONES N:M — USUARIOS ↔ CENTROS
  // ----------------------------------------------------
  async getUserCenterIds(userId: string): Promise<string[]> {
    if (!userId || !UUID_REGEX.test(userId)) return [];
    try {
      const { data, error } = await supabase
        .from('user_centers')
        .select('center_id')
        .eq('user_id', userId);
      if (error) return [];
      return (data || []).map((r) => r.center_id);
    } catch {
      return [];
    }
  },

  async getAllUserCenterMap(): Promise<Record<string, string[]>> {
    try {
      const { data, error } = await supabase.from('user_centers').select('user_id, center_id');
      if (error || !data) return {};
      const map: Record<string, string[]> = {};
      data.forEach((row) => {
        if (!map[row.user_id]) map[row.user_id] = [];
        map[row.user_id].push(row.center_id);
      });
      return map;
    } catch {
      return {};
    }
  },

  async setUserCenters(userId: string, centerIds: string[]): Promise<boolean> {
    if (!userId || !UUID_REGEX.test(userId)) return false;
    try {
      await supabase.from('user_centers').delete().eq('user_id', userId);
      const validIds = Array.from(new Set(centerIds.filter((id) => UUID_REGEX.test(id))));
      if (validIds.length > 0) {
        const { error } = await supabase
          .from('user_centers')
          .insert(validIds.map((centerId) => ({ user_id: userId, center_id: centerId })));
        if (error) {
          console.error('Error al guardar user_centers:', error);
          return false;
        }
      }
      return true;
    } catch (err) {
      console.error('Excepción al guardar user_centers:', err);
      return false;
    }
  },

  // ----------------------------------------------------
  // 4. RELACIONES N:M — CLIENTES ↔ CENTROS
  // ----------------------------------------------------
  async getAllClientCenterMap(): Promise<Record<string, string[]>> {
    try {
      const { data, error } = await supabase.from('client_centers').select('client_id, center_id');
      if (error || !data) return {};
      const map: Record<string, string[]> = {};
      data.forEach((row) => {
        if (!map[row.client_id]) map[row.client_id] = [];
        map[row.client_id].push(row.center_id);
      });
      return map;
    } catch {
      return {};
    }
  },

  async setClientCenters(clientId: string, centerIds: string[]): Promise<boolean> {
    if (!clientId || !UUID_REGEX.test(clientId)) return false;
    try {
      await supabase.from('client_centers').delete().eq('client_id', clientId);
      const validIds = Array.from(new Set(centerIds.filter((id) => UUID_REGEX.test(id))));
      if (validIds.length > 0) {
        const { error } = await supabase
          .from('client_centers')
          .insert(validIds.map((centerId) => ({ client_id: clientId, center_id: centerId })));
        if (error) {
          console.error('Error al guardar client_centers:', error);
          return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  },

  // ----------------------------------------------------
  // 5. RELACIONES N:M — EMPLEADOS ↔ CENTROS
  // ----------------------------------------------------
  async getAllEmployeeCenterMap(): Promise<Record<string, string[]>> {
    try {
      const { data, error } = await supabase
        .from('employee_centers')
        .select('employee_id, center_id');
      if (error || !data) return {};
      const map: Record<string, string[]> = {};
      data.forEach((row) => {
        if (!map[row.employee_id]) map[row.employee_id] = [];
        map[row.employee_id].push(row.center_id);
      });
      return map;
    } catch {
      return {};
    }
  },

  async setEmployeeCenters(employeeId: string, centerIds: string[]): Promise<boolean> {
    if (!employeeId || !UUID_REGEX.test(employeeId)) return false;
    try {
      await supabase.from('employee_centers').delete().eq('employee_id', employeeId);
      const validIds = Array.from(new Set(centerIds.filter((id) => UUID_REGEX.test(id))));
      if (validIds.length > 0) {
        const { error } = await supabase
          .from('employee_centers')
          .insert(validIds.map((centerId) => ({ employee_id: employeeId, center_id: centerId })));
        if (error) {
          console.error('Error al guardar employee_centers:', error);
          return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  },
};
