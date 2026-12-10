import React, { useState, useMemo, useEffect } from 'react';
import { X, DollarSign, CreditCard, Receipt, Percent, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { FormField, SelectInput, TextInput } from '../ui/Form';
import { SearchableSelect } from '../ui/SearchableSelect';
import { SaleOrder, CashShift, CashLine, Client, Employee, OperativeCashBox } from '../../types';

interface OrderBillingModalProps {
  order: SaleOrder;
  clients: Client[];
  employees: Employee[];
  activeCashShift?: CashShift | null;
  activeCashLines: CashLine[];
  operativeCashBoxes?: OperativeCashBox[];
  onClose: () => void;
  onConfirmBilling: (billing: any) => { success: boolean; message: string; ticketNumber?: string };
}

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 }).format(n);

const isNonCashPaymentBox = (boxName: string): boolean => {
  const norm = (boxName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return (
    norm.includes('cuenta corriente') ||
    norm.includes('cta cte') ||
    norm.includes('cta. cte') ||
    norm.includes('cortesia') ||
    norm.includes('invitacion')
  );
};

export const OrderBillingModal: React.FC<OrderBillingModalProps> = ({
  order,
  clients,
  employees,
  activeCashShift,
  activeCashLines,
  operativeCashBoxes = [],
  onClose,
  onConfirmBilling,
}) => {
  const activeCashBoxes = useMemo(
    () =>
      (operativeCashBoxes || [])
        .filter((b) => b && b.active !== false && !isNonCashPaymentBox(b.name))
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [operativeCashBoxes]
  );

  const [paymentCondition, setPaymentCondition] = useState<'Contado' | 'Cuenta Corriente' | 'Consumo Empleado'>('Contado');
  const [paymentMethod, setPaymentMethod] = useState<string>(() => activeCashBoxes[0]?.name || '');

  useEffect(() => {
    if (activeCashBoxes.length > 0 && !activeCashBoxes.some((b) => b.name === paymentMethod)) {
      setPaymentMethod(activeCashBoxes[0].name);
    } else if (activeCashBoxes.length === 0 && paymentMethod) {
      setPaymentMethod('');
    }
  }, [activeCashBoxes, paymentMethod]);
  const [discountPercentStr, setDiscountPercentStr] = useState('0');
  const [notes, setNotes] = useState('');
  const [requester, setRequester] = useState('');
  const [pickedUpBy, setPickedUpBy] = useState('');
  const [destination, setDestination] = useState('');
  const [error, setError] = useState('');

  const selectedClient = clients.find((c) => c.id === order.clientId);
  const clientDestinations = useMemo(
    () =>
      selectedClient?.hasCurrentAccount
        ? (selectedClient.destinations || []).map((d) => d.trim()).filter(Boolean)
        : [],
    [selectedClient]
  );
  const requiresDestination = paymentCondition === 'Cuenta Corriente' && clientDestinations.length > 0;
  const subtotal = order.totalAmount;
  const discountPercent = parseFloat(discountPercentStr) || 0;
  const discountAmount = (subtotal * discountPercent) / 100;
  const finalTotal = Math.max(0, subtotal - discountAmount);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // R07: Prohibición de facturar sin caja abierta (salvo Cta Cte)
    if (!activeCashShift && paymentCondition !== 'Cuenta Corriente') {
      setError('Queda estrictamente prohibido procesar facturaciones contra una caja cerrada o sin turno activo (R07).');
      return;
    }

    if (paymentCondition === 'Contado' && (!paymentMethod || activeCashBoxes.length === 0)) {
      setError('Debe seleccionar una caja operativa activa en "Medio de Pago / Cuenta".');
      return;
    }

    // R05: Restricción Cta Cte
    if (paymentCondition === 'Cuenta Corriente') {
      if (!selectedClient || !selectedClient.hasCurrentAccount) {
        setError(`El cliente "${order.clientName}" no posee habilitada la opción de Cuenta Corriente (R05).`);
        return;
      }
      if (requiresDestination && !destination.trim()) {
        setError(`Debe seleccionar un Destino obligatorio para cerrar la comanda en Cuenta Corriente (${order.clientName}).`);
        return;
      }
    }

    // R06: Restricción Consumo Empleado
    if (paymentCondition === 'Consumo Empleado') {
      const isEmployee = employees.some((emp) => emp.name.toLowerCase() === order.clientName.toLowerCase() || emp.id === order.clientId);
      if (!isEmployee) {
        setError(`El titular "${order.clientName}" no figura como empleado registrado en la plantilla de personal (R06).`);
        return;
      }
    }

    const payload = {
      clientId: order.clientId,
      clientName: order.clientName,
      paymentCondition,
      paymentMethod: paymentCondition === 'Contado' ? paymentMethod : paymentCondition,
      cashRegisterId: activeCashShift?.id,
      discountPercentage: discountPercent,
      discountAmount,
      subtotalAmount: subtotal,
      finalTotal,
      notes: notes.trim() || undefined,
      requester: paymentCondition === 'Cuenta Corriente' ? requester.trim() || undefined : undefined,
      pickedUpBy: paymentCondition === 'Cuenta Corriente' ? pickedUpBy.trim() || undefined : undefined,
      destination: paymentCondition === 'Cuenta Corriente' ? destination.trim() || undefined : undefined,
    };

    const res = onConfirmBilling(payload);
    if (!res.success) {
      setError(res.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">Facturar Pedido #{order.orderNumber}</h3>
              <p className="text-xs text-slate-400">Procesamiento de cobro, imputación en caja y ticket (A07)</p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 flex-1 overflow-y-auto">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Active Cash Shift Status */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold">Caja de Turno Imputada</span>
              <p className="font-extrabold text-slate-900">{activeCashShift ? activeCashShift.name : 'Sin Caja Abierta (Solo CC)'}</p>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${activeCashShift ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
              {activeCashShift ? 'Caja Operativa Abierta' : 'Caja Cerrada (R07)'}
            </span>
          </div>

          <FormField label="Condición de Pago" required hint="Seleccione modalidad (Contado / CC / Consumo)">
            <SelectInput
              options={[
                { value: 'Contado', label: 'Contado (Caja Operativa)' },
                { value: 'Cuenta Corriente', label: `Cuenta Corriente ${selectedClient?.hasCurrentAccount ? '[Habilitado]' : '[No Habilitado R05]'}` },
                { value: 'Consumo Empleado', label: 'Consumo Empleado (Descuento Haberes R06)' },
              ]}
              value={paymentCondition}
              onChange={(e) => {
                setPaymentCondition(e.target.value as any);
                setError('');
              }}
            />
          </FormField>

          {paymentCondition === 'Contado' && (
            <FormField label="Medio de Pago / Cuenta" required hint="Solo cajas operativas activas">
              {activeCashBoxes.length > 0 ? (
                <SelectInput
                  options={activeCashBoxes.map((b) => ({ value: b.name, label: b.name }))}
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                />
              ) : (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  No hay cajas operativas activas configuradas.
                </div>
              )}
            </FormField>
          )}

          {paymentCondition === 'Cuenta Corriente' && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Solicitante">
                  <TextInput
                    placeholder="Nombre de quien solicita..."
                    value={requester}
                    onChange={(e) => setRequester(e.target.value)}
                    className="bg-white"
                  />
                </FormField>

                <FormField label="Quién retira">
                  <TextInput
                    placeholder="Nombre de quien retira..."
                    value={pickedUpBy}
                    onChange={(e) => setPickedUpBy(e.target.value)}
                    className="bg-white"
                  />
                </FormField>
              </div>

              {clientDestinations.length > 0 && (
                <FormField
                  label="Destino"
                  required
                  hint="Campo obligatorio para este cliente en Cuenta Corriente"
                >
                  <SearchableSelect
                    options={clientDestinations.map((d) => ({ value: d, label: d }))}
                    value={destination}
                    onChange={(val) => {
                      setDestination(val);
                      if (val) setError('');
                    }}
                    placeholder="Seleccionar destino..."
                    searchPlaceholder="Buscar destino..."
                    error={Boolean(error && requiresDestination && !destination.trim())}
                  />
                </FormField>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Descuento Comercial (%)" hint="Porcentaje de descuento opcional">
              <TextInput
                type="number"
                min="0"
                max="100"
                value={discountPercentStr}
                onChange={(e) => setDiscountPercentStr(e.target.value)}
              />
            </FormField>

            <FormField label="Monto Descuento ($)">
              <TextInput
                value={fmt(discountAmount)}
                readOnly
                disabled
                className="bg-slate-100 font-mono text-slate-700 cursor-not-allowed"
              />
            </FormField>
          </div>

          {/* Amount Breakdown Summary */}
          <div className="p-4 bg-slate-900 text-white rounded-2xl space-y-1.5 font-mono text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Subtotal del Pedido:</span>
              <span>{fmt(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-rose-400">
                <span>Descuento ({discountPercent}%):</span>
                <span>-{fmt(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-black text-amber-400 pt-1 border-t border-slate-800">
              <span>TOTAL FINAL A COBRAR:</span>
              <span className="text-base">{fmt(finalTotal)}</span>
            </div>
          </div>

          <FormField label="Observaciones de Facturación" hint="Notas de cobro o referencia de comprobante">
            <TextInput
              placeholder="Ej. Cobrado con QR Mercado Pago transacción #8841..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" leftIcon={<DollarSign className="w-4 h-4" />}>
              Procesar Cobro & Emitir Ticket (A07)
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
