import React, { useState, useMemo } from 'react';
import { X, Lock, EyeOff, AlertCircle, CreditCard, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { FormField, TextInput } from '../ui/Form';
import { CashShift, CashLine } from '../../types';

interface CloseShiftBlindModalProps {
  shift: CashShift;
  lines: CashLine[];
  onClose: () => void;
  onConfirm: (
    declaredLines: { lineId: string; realAmount: number; notes?: string }[],
    closingNotes?: string
  ) => Promise<void>;
}

export const CloseShiftBlindModal: React.FC<CloseShiftBlindModalProps> = ({
  shift,
  lines,
  onClose,
  onConfirm,
}) => {
  const openLines = useMemo(() => lines.filter((l) => l.status === 'Abierta'), [lines]);

  // Montos reales declarados (inician vacíos para obligar conteo real sin sugerencias del sistema)
  const [amounts, setAmounts] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    openLines.forEach((l) => {
      init[l.id] = '';
    });
    return init;
  });

  const [lineNotes, setLineNotes] = useState<Record<string, string>>({});
  const [closingNotes, setClosingNotes] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAmountChange = (lineId: string, val: string) => {
    setAmounts((prev) => ({ ...prev, [lineId]: val }));
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const payload: { lineId: string; realAmount: number; notes?: string }[] = [];

    for (const line of openLines) {
      const raw = amounts[line.id];
      if (raw === undefined || raw.trim() === '') {
        setError(`Debe ingresar el monto real contado/verificado para "${line.boxType}" (ingrese 0 si no registró saldo).`);
        return;
      }
      const parsed = parseFloat(raw);
      if (isNaN(parsed) || parsed < 0) {
        setError(`El monto ingresado para "${line.boxType}" debe ser un número mayor o igual a 0.`);
        return;
      }
      payload.push({
        lineId: line.id,
        realAmount: parsed,
        notes: lineNotes[line.id]?.trim() || undefined,
      });
    }

    setIsSubmitting(true);
    try {
      await onConfirm(payload, closingNotes.trim() || undefined);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base flex items-center gap-2">
                Cierre de Turno en Ciego — {shift.name}
              </h3>
              <p className="text-xs text-slate-400">
                Declare los montos reales de cada caja sin ver previamente lo contabilizado por el sistema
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
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
          <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs flex items-start gap-2.5">
            <EyeOff className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">Arqueo Ciego Activo</p>
              <p className="text-[11px] text-indigo-800 mt-0.5">
                Ingrese el dinero físico contado o el total acreditado en cada medio de pago (si una caja no tuvo movimiento, ingrese <strong>0</strong>). Al confirmar el cierre, se calcularán las diferencias y podrá ver el detalle completo de cada caja y sus movimientos.
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Lista de cajas del turno */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
              <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-amber-600" />
                Montos Reales por Caja ({openLines.length})
              </span>
              <span className="text-[10px] text-rose-600 font-bold uppercase tracking-wider">
                * Todos los campos son obligatorios
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {openLines.map((line) => (
                <div
                  key={line.id}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-slate-900 block">
                      {line.boxType}
                    </label>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">
                      Abierta
                    </span>
                  </div>

                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">$</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required
                      placeholder="Ingrese monto real..."
                      value={amounts[line.id] ?? ''}
                      onChange={(e) => handleAmountChange(line.id, e.target.value)}
                      className="w-full pl-7 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-mono font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <input
                    type="text"
                    placeholder="Observación de esta caja (opcional)"
                    value={lineNotes[line.id] || ''}
                    onChange={(e) =>
                      setLineNotes((prev) => ({ ...prev, [line.id]: e.target.value }))
                    }
                    className="w-full px-3 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                </div>
              ))}
            </div>
          </div>

          <FormField label="Observaciones Generales de Cierre (opcional)">
            <TextInput
              placeholder="Ej. Cierre normal de turno, billetes revisados y sobre entregado a gerencia..."
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
            />
          </FormField>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              Esta acción cerrará todas las cajas del turno.
            </span>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={isSubmitting || openLines.length === 0}
                leftIcon={<Lock className="w-4 h-4" />}
              >
                {isSubmitting ? 'Cerrando Turno...' : 'Confirmar Cierre de Turno'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
