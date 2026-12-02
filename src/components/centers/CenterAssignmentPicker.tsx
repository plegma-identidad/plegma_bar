import React from 'react';
import { MapPin, Globe, Check } from 'lucide-react';
import { Center } from '../../types';

interface CenterAssignmentPickerProps {
  centers: Center[];
  allSelected: boolean;
  selectedCenterIds: string[];
  onChangeAll: (all: boolean) => void;
  onChangeSelectedIds: (ids: string[]) => void;
  title?: string;
  allLabel?: string;
  description?: string;
  disabled?: boolean;
}

export const CenterAssignmentPicker: React.FC<CenterAssignmentPickerProps> = ({
  centers,
  allSelected,
  selectedCenterIds,
  onChangeAll,
  onChangeSelectedIds,
  title = 'Concesiones / Centros Asignados',
  allLabel = 'Acceso a todas las concesiones de la Razón Social',
  description = 'Elegí si aplica a todas las concesiones o solo a una o varias específicas.',
  disabled = false,
}) => {
  const activeCenters = centers.filter((c) => c.active);

  const toggleCenter = (centerId: string) => {
    if (disabled) return;
    if (selectedCenterIds.includes(centerId)) {
      onChangeSelectedIds(selectedCenterIds.filter((id) => id !== centerId));
    } else {
      onChangeSelectedIds([...selectedCenterIds, centerId]);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#e84b73]" />
            <span>{title}</span>
          </h4>
          {description && <p className="text-[11px] text-slate-500 mt-0.5">{description}</p>}
        </div>
      </div>

      <label
        className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border transition cursor-pointer ${
          allSelected
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <input
          type="checkbox"
          checked={allSelected}
          disabled={disabled}
          onChange={(e) => onChangeAll(e.target.checked)}
          className="rounded border-slate-300 text-[#e84b73] focus:ring-[#e84b73]"
        />
        <Globe className={`w-4 h-4 shrink-0 ${allSelected ? 'text-[#ff7096]' : 'text-slate-400'}`} />
        <span className="text-xs font-bold">{allLabel}</span>
      </label>

      {!allSelected && (
        <div className="space-y-2 pt-1">
          {activeCenters.length === 0 ? (
            <p className="text-xs text-slate-400 italic">No hay concesiones activas cargadas.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeCenters.map((center) => {
                const checked = selectedCenterIds.includes(center.id);
                return (
                  <button
                    key={center.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleCenter(center.id)}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                      checked
                        ? 'bg-rose-50 border-[#e84b73] text-slate-900 ring-1 ring-[#e84b73]/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] font-bold text-[#e84b73] mr-1.5">
                        {center.code}
                      </span>
                      <span className="text-xs font-bold truncate">{center.name}</span>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-[#e84b73] border-[#e84b73] text-white'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {selectedCenterIds.length === 0 && activeCenters.length > 0 && (
            <p className="text-[11px] font-semibold text-amber-700">
              Seleccioná al menos una concesión (o marcá la opción de todas las concesiones).
            </p>
          )}
        </div>
      )}
    </div>
  );
};
