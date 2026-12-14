import { supabase } from '../lib/supabase';
import { Provider } from '../types';

export const providersService = {
  /**
   * Genera el próximo código secuencial único (PRV-00XX) evitando colisiones con códigos existentes.
   */
  generateNextCode(existingProviders: Array<{ code?: string | null }> = []): string {
    const existingSet = new Set(
      existingProviders
        .map((p) => (p?.code || '').trim().toUpperCase())
        .filter(Boolean)
    );

    let maxSeq = 0;
    for (const code of existingSet) {
      const match = code.match(/^PRV-00(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!Number.isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    }

    let nextNum = maxSeq + 1;
    let candidate = `PRV-00${nextNum}`;
    while (existingSet.has(candidate.toUpperCase())) {
      nextNum += 1;
      candidate = `PRV-00${nextNum}`;
    }
    return candidate;
  },

  /**
   * Obtiene todos los proveedores desde Supabase ordenados por nombre.
   */
  async getAll(): Promise<Provider[]> {
    const { data, error } = await supabase
      .from('providers')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.error('Error al obtener proveedores de Supabase:', error);
      return [];
    }

    return (data || []).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      commercialName: row.commercial_name || '',
      rubro: row.rubro || '',
      subrubro: row.subrubro || '',
      logoUrl: row.logo_url || undefined,
      cuit: row.cuit || '',
      phone: row.phone || '',
      whatsapp: row.whatsapp || '',
      email: row.email || '',
      address: row.address || '',
      orderDays: row.order_days || [],
      deliveryDays: row.delivery_days || [],
      priority: row.priority || 1,
      dayPriorities: row.day_priorities || {},
      purchaseFrequency: row.purchase_frequency || 'Semanal',
      cutoffTime: row.cutoff_time || '14:00',
      habitualLeadTimeDays: row.habitual_lead_time_days || 1,
      paymentCondition: row.payment_condition || 'Contado',
      paymentTermDays: row.payment_term_days || 0,
      currentAccount: row.current_account ?? false,
      bankName: row.bank_name || '',
      accountOwner: row.account_owner || '',
      alias: row.alias || '',
      cbuCvu: row.cbu_cvu || '',
      active: row.active ?? true,
    }));
  },

  /**
   * Guarda o actualiza un proveedor en Supabase.
   */
  async save(provider: Provider): Promise<Provider | null> {
    const isNew = !provider.id || provider.id.startsWith('prov-');
    
    const dbPayload: any = {
      code: provider.code,
      name: provider.name,
      commercial_name: provider.commercialName,
      rubro: provider.rubro,
      subrubro: provider.subrubro,
      logo_url: provider.logoUrl ?? null,
      cuit: provider.cuit,
      phone: provider.phone,
      whatsapp: provider.whatsapp,
      email: provider.email,
      address: provider.address,
      order_days: provider.orderDays,
      delivery_days: provider.deliveryDays,
      priority: provider.priority,
      day_priorities: provider.dayPriorities || {},
      purchase_frequency: provider.purchaseFrequency,
      cutoff_time: provider.cutoffTime,
      habitual_lead_time_days: provider.habitualLeadTimeDays,
      payment_condition: provider.paymentCondition,
      payment_term_days: provider.paymentTermDays,
      current_account: provider.currentAccount,
      bank_name: provider.bankName,
      account_owner: provider.accountOwner,
      alias: provider.alias,
      cbu_cvu: provider.cbuCvu,
      active: provider.active ?? true,
    };

    if (!isNew) {
      dbPayload.id = provider.id;
    } else if (!dbPayload.code || !String(dbPayload.code).trim()) {
      const { data: existingCodes } = await supabase.from('providers').select('code');
      dbPayload.code = this.generateNextCode(existingCodes || []);
    }

    const executeUpsert = async (payload: any) => {
      let { data, error } = await supabase
        .from('providers')
        .upsert(payload)
        .select('*')
        .single();

      // Fallback seguro si la columna logo_url aún no fue agregada en Supabase
      if (error && (error.code === 'PGRST204' || error.code === '42703' || (error.message || '').includes('logo_url'))) {
        console.warn(
          'Columna "logo_url" no encontrada en public.providers. Ejecute supabase/migrations_provider_card_photo.sql en Supabase SQL Editor.'
        );
        const { logo_url: _ignored, ...fallbackPayload } = payload;
        const retry = await supabase
          .from('providers')
          .upsert(fallbackPayload)
          .select('*')
          .single();
        data = retry.data;
        error = retry.error;
      }

      return { data, error };
    };

    let { data, error } = await executeUpsert(dbPayload);

    // Si es un proveedor nuevo y el código ya existía (unique constraint 23505), generar uno libre y reintentar
    if (
      isNew &&
      error &&
      error.code === '23505' &&
      ((error.message || '').toLowerCase().includes('code') || (error.details || '').toLowerCase().includes('code'))
    ) {
      const { data: existingCodes } = await supabase.from('providers').select('code');
      const nextCode = this.generateNextCode(existingCodes || []);
      console.warn(
        `Código de proveedor duplicado ("${dbPayload.code}"). Reintentando con "${nextCode}".`
      );
      dbPayload.code = nextCode;
      const retry = await executeUpsert(dbPayload);
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error('Error al guardar proveedor en Supabase:', error);
      return null;
    }

    return {
      id: data.id,
      code: data.code,
      name: data.name,
      commercialName: data.commercial_name || '',
      rubro: data.rubro || '',
      subrubro: data.subrubro || '',
      logoUrl: data.logo_url !== undefined ? (data.logo_url || undefined) : (provider.logoUrl || undefined),
      cuit: data.cuit || '',
      phone: data.phone || '',
      whatsapp: data.whatsapp || '',
      email: data.email || '',
      address: data.address || '',
      orderDays: data.order_days || [],
      deliveryDays: data.delivery_days || [],
      priority: data.priority || 1,
      dayPriorities: data.day_priorities || {},
      purchaseFrequency: data.purchase_frequency || 'Semanal',
      cutoffTime: data.cutoff_time || '14:00',
      habitualLeadTimeDays: data.habitual_lead_time_days || 1,
      paymentCondition: data.payment_condition || 'Contado',
      paymentTermDays: data.payment_term_days || 0,
      currentAccount: data.current_account ?? false,
      bankName: data.bank_name || '',
      accountOwner: data.account_owner || '',
      alias: data.alias || '',
      cbuCvu: data.cbu_cvu || '',
      active: data.active ?? true,
    };
  },

  /**
   * Cambia el estado activo / inactivo de un proveedor en Supabase.
   */
  async toggleActive(id: string, active: boolean): Promise<boolean> {
    const { error } = await supabase
      .from('providers')
      .update({ active })
      .eq('id', id);

    if (error) {
      console.error(`Error al cambiar estado de proveedor (${id}) en Supabase:`, error);
      return false;
    }

    return true;
  },

  /**
   * Elimina un proveedor de Supabase.
   */
  async delete(id: string): Promise<boolean> {
    const { error } = await supabase
      .from('providers')
      .delete()
      .eq('id', id);

    if (error) {
      console.error(`Error al eliminar proveedor (${id}) de Supabase:`, error);
      return false;
    }

    return true;
  }
};
