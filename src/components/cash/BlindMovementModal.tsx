import React, { useState, useMemo } from 'react';
import {
  X,
  ArrowRightLeft,
  TrendingUp,
  TrendingDown,
  Plus,
  Building2,
  AlertCircle,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { FormField, SelectInput, TextInput } from '../ui/Form';
import {
  CashShift,
  CashLine,
  CashMovement,
  CashMovementType,
  CashIncomeCategory,
  CashExpenseCategory,
} from '../../types';
import { useApp } from '../../context/AppContext';

interface BlindMovementModalProps {
  shift: CashShift;
  lines: CashLine[];
  movements: CashMovement[];
  onClose: () => void;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 }).format(n);

const INCOME_CATEGORIES: { value: CashIncomeCategory; label: string }[] = [
  { value: 'Aporte de Cambio / Fondo Extra', label: 'Aporte de Cambio / Fondo Extra' },
  { value: 'Cobro de Cuenta Corriente', label: 'Cobro de Cuenta Corriente' },
  { value: 'Ingreso Varios / Ajuste Positivo', label: 'Ingreso Varios / Ajuste Positivo' },
];

const EXPENSE_CATEGORIES: { value: CashExpenseCategory; label: string }[] = [
  { value: 'Gasto Operativo / Compras Menores', label: 'Gasto Operativo / Compras Menores' },
  { value: 'Pago a Proveedor', label: 'Pago a Proveedor' },
  { value: 'Retiro a Caja Fuerte / Maestra', label: 'Retiro a Caja Fuerte / Maestra' },
  { value: 'Traspaso Saliente a otra Caja', label: 'Traspaso a otra Caja del Turno' },
  { value: 'Consumo Interno', label: 'Consumo Interno' },
  { value: 'Adelanto de Sueldo / Vale', label: 'Adelanto de Sueldo / Vale' },
  { value: 'Salida Varios / Ajuste Negativo', label: 'Salida Varios / Ajuste Negativo' },
];

export const BlindMovementModal: React.FC<BlindMovementModalProps> = ({
  shift,
  lines,
  movements,
  onClose,
}) => {
  const {
    masterCashBoxes,
    recordCashMovement,
    withdrawCashToMaster,
    transferCashBetweenLines,
    showToast,
  } = useApp();

  const openLines = useMemo(() => lines.filter((l) => l.status === 'Abierta'), [lines]);
  const activeMasterBoxes = useMemo(
    () => masterCashBoxes.filter((mb) => mb.active !== false),
    [masterCashBoxes]
  );

  const [selectedLineId, setSelectedLineId] = useState<string>(() => openLines[0]?.id || '');
  const [nature, setNature] = useState<'Ingreso' | 'Salida'>('Salida');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0].value);
  const [amountStr, setAmountStr] = useState('');
  const [origin, setOrigin] = useState('');
  const [voucherNumber, setVoucherNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [targetMasterId, setTargetMasterId] = useState<string>(() => activeMasterBoxes[0]?.id || '');
  const [targetLineId, setTargetLineId] = useState<string>('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedLine = openLines.find((l) => l.id === selectedLineId) || openLines[0];
  const otherOpenLines = openLines.filter((l) => l.id !== selectedLine?.id);

  // Mostrar solo movimientos manuales cargados en este turno (sin tickets ni apertura para preservar el cierre en ciego)
  const manualShiftMovements = useMemo(() => {
    const lineIds = new Set(lines.map((l) => l.id));
    return movements.filter(
      (m) => lineIds.has(m.lineId) && m.type !== 'Ticket' && m.type !== 'Apertura'
    );
  }, [movements, lines]);

  const handleNatureChange = (newNature: 'Ingreso' | 'Salida') => {
    setNature(newNature);
    setCategory(newNature === 'Ingreso' ? INCOME_CATEGORIES[0].value : EXPENSE_CATEGORIES[0].value);
    setError('');
  };

  const resetFields = () => {
    setAmountStr('');
    setOrigin('');
    setVoucherNumber('');
    setNotes('');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedLine) {
      setError('No hay una caja abierta seleccionada en este turno.');
      return;
    }

    const amountVal = parseFloat(amountStr);
    if (isNaN(amountVal) || amountVal <= 0) {
      setError('Ingrese un monto válido superior a $0.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Caso 1: Retiro a Caja Maestra
      if (nature === 'Salida' && category === 'Retiro a Caja Fuerte / Maestra') {
        if (!targetMasterId) {
          setError('Debe seleccionar una Caja Maestra de destino.');
          return;
        }
        const res = await withdrawCashToMaster({
          lineId: selectedLine.id,
          amount: amountVal,
          masterBoxId: targetMasterId,
          notes: notes.trim() || origin.trim() || undefined,
        });
        if (res.success) {
          showToast(res.message, 'success');
          resetFields();
        } else {
          setError(res.message);
        }
        return;
      }

      // Caso 2: Traspaso a otra caja operativa del turno
      if (nature === 'Salida' && category === 'Traspaso Saliente a otra Caja') {
        const destId = targetLineId || otherOpenLines[0]?.id;
        if (!destId) {
          setError('Debe existir otra caja abierta de destino para realizar un traspaso.');
          return;
        }
        const res = await transferCashBetweenLines({
          sourceLineId: selectedLine.id,
          targetLineId: destId,
          amount: amountVal,
          notes: notes.trim() || origin.trim() || undefined,
        });
        if (res.success) {
          showToast(res.message, 'success');
          resetFields();
        } else {
          setError(res.message);
        }
        return;
      }

      // Caso 3: Ingreso o Salida estándar
      if (!origin.trim()) {
        setError('Ingrese el concepto, motivo o referencia del movimiento.');
        return;
      }

      const movType: CashMovementType = nature === 'Ingreso' ? 'Ingreso' : 'Salida';
      const finalAmount = nature === 'Ingreso' ? Math.abs(amountVal) : -Math.abs(amountVal);

      await recordCashMovement({
        lineId: selectedLine.id,
        shiftId: shift.id,
        type: movType,
        category,
        categoryType: nature,
        origin: origin.trim(),
        voucherNumber: voucherNumber.trim() || undefined,
        amount: finalAmount,
        notes: notes.trim() || undefined,
      });

      showToast(`Movimiento de ${nature} registrado en "${selectedLine.boxType}".`, 'success');
      resetFields();
    } finally {
      setIsSubmitting(false);
    }
  };

  const isMasterWithdrawal = nature === 'Salida' && category === 'Retiro a Caja Fuerte / Maestra';
  const isInterLineTransfer = nature === 'Salida' && category === 'Traspaso Saliente a otra Caja';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">Movimientos de Caja — {shift.name}</h3>
              <p className="text-xs text-slate-400">
                Registrar ingresos, gastos, retiros o traspasos durante el turno (modo cierre en ciego)
              </p>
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

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {openLines.length === 0 ? (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
              No hay cajas abiertas en este turno para registrar movimientos.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Selector de Caja Operativa + Naturaleza */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Caja Operativa del Turno" required>
                  <SelectInput
                    value={selectedLine?.id || ''}
                    onChange={(e) => {
                      setSelectedLineId(e.target.value);
                      setTargetLineId('');
                    }}
                    options={openLines.map((l) => ({
                      value: l.id,
                      label: l.boxType,
                    }))}
                  />
                </FormField>

                <FormField label="Tipo de Movimiento" required>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleNatureChange('Ingreso')}
                      className={`py-2 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition ${
                        nature === 'Ingreso'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      Ingreso (+)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNatureChange('Salida')}
                      className={`py-2 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition ${
                        nature === 'Salida'
                          ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <TrendingDown className="w-3.5 h-3.5" />
                      Salida (-)
                    </button>
                  </div>
                </FormField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Categoría" required>
                  <SelectInput
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      setError('');
                    }}
                    options={nature === 'Ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES}
                  />
                </FormField>

                <FormField label="Importe ($)" required>
                  <TextInput
                    type="number"
                    min="0.01"
                    step="any"
                    placeholder="0"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                  />
                </FormField>
              </div>

              {/* Destino especial: Retiro a Caja Maestra */}
              {isMasterWithdrawal && (
                <FormField label="Caja Maestra de Destino" required>
                  <SelectInput
                    value={targetMasterId}
                    onChange={(e) => setTargetMasterId(e.target.value)}
                    options={activeMasterBoxes.map((mb) => ({
                      value: mb.id,
                      label: mb.name,
                    }))}
                  />
                </FormField>
              )}

              {/* Destino especial: Traspaso a otra caja operativa */}
              {isInterLineTransfer && (
                <FormField label="Caja Operativa Destino" required>
                  {otherOpenLines.length > 0 ? (
                    <SelectInput
                      value={targetLineId || otherOpenLines[0]?.id || ''}
                      onChange={(e) => setTargetLineId(e.target.value)}
                      options={otherOpenLines.map((l) => ({
                        value: l.id,
                        label: l.boxType,
                      }))}
                    />
                  ) : (
                    <p className="text-xs text-rose-600 font-semibold p-2.5 bg-rose-50 border border-rose-200 rounded-xl">
                      No hay otra caja abierta en el turno para recibir el traspaso.
                    </p>
                  )}
                </FormField>
              )}

              {/* Referencia / Comprobante */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField
                  label={isMasterWithdrawal || isInterLineTransfer ? 'Referencia (opcional)' : 'Concepto / Origen'}
                  required={!isMasterWithdrawal && !isInterLineTransfer}
                >
                  <TextInput
                    placeholder={
                      nature === 'Ingreso'
                        ? 'Ej. Aporte de cambio billetes chicos...'
                        : 'Ej. Compra hielo / Pago flete / Retiro parcial...'
                    }
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                  />
                </FormField>

                <FormField label="N° Comprobante (opcional)">
                  <TextInput
                    placeholder="Ej. FC-0012 / Recibo #45"
                    value={voucherNumber}
                    onChange={(e) => setVoucherNumber(e.target.value)}
                  />
                </FormField>
              </div>

              <FormField label="Observaciones (opcional)">
                <TextInput
                  placeholder="Detalle adicional del movimiento..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </FormField>

              <div className="flex justify-end pt-1">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  {isSubmitting ? 'Registrando...' : 'Registrar Movimiento'}
                </Button>
              </div>
            </form>
          )}

          {/* Historial solo de movimientos manuales del turno (sin ventas ni totales teóricos) */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                Movimientos manuales registrados en este turno ({manualShiftMovements.length})
              </h4>
              <span className="text-[10px] text-slate-400 font-semibold">
                Ventas y saldos ocultos hasta el cierre
              </span>
            </div>

            {manualShiftMovements.length === 0 ? (
              <p className="text-xs text-slate-400 bg-slate-50 border border-slate-200 rounded-xl p-4 text-center">
                Aún no se registraron movimientos manuales en este turno.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 max-h-52 overflow-y-auto bg-white">
                {manualShiftMovements.map((mov) => {
                  const movLine = lines.find((l) => l.id === mov.lineId);
                  const isPos = mov.amount >= 0;
                  return (
                    <div key={mov.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isPos
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {isPos ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                            {mov.type}
                          </span>
                          <span className="font-bold text-slate-800">{movLine?.boxType || 'Caja'}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{mov.dateTime}</span>
                        </div>
                        <p className="text-slate-600 truncate mt-0.5">
                          {mov.origin}
                          {mov.notes ? ` — ${mov.notes}` : ''}
                        </p>
                      </div>
                      <span className={`font-mono font-black shrink-0 ${isPos ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {isPos ? `+${fmt(mov.amount)}` : fmt(mov.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Los saldos teóricos se revelarán al cerrar el turno.
          </span>
          <Button type="button" variant="outline" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </div>
    </div>
  );
};
