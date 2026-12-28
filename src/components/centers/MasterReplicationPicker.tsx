import React from 'react';
import { Building2, Check, Globe2, MapPin } from 'lucide-react';
import { Center } from '../../types';
import { isCasaCentralCenter } from '../../lib/centerScope';

export type ReplicationMode = 'current' | 'all' | 'custom';

export interface ReplicationSelection {
  mode: ReplicationMode;
  customCenterIds: string[];
}

export function resolveReplicationCenterIds(
  selection: ReplicationSelection,
  activeCenterId: string | 'ALL' | null,
  defaultCenterId: string | null,
  allCenters: Center[]
): string[] {
  const activeList = allCenters.filter((c) => c.active);
  if (activeList.length === 0) return [];

  if (selection.mode === 'all') {
    return activeList.map((c) => c.id);
  }

  if (selection.mode === 'custom') {
    const valid = selection.customCenterIds.filter((id) =>
      activeList.some((c) => c.id === id)
    );
    if (valid.length > 0) return valid;
  }

  // Modo 'current': solo el centro activo (o el default si está en consolidado)
  const currentId =
    activeCenterId && activeCenterId !== 'ALL'
      ? activeCenterId
      : defaultCenterId || activeList[0].id;
  return currentId ? [currentId] : [activeList[0].id];
}

interface MasterReplicationPickerProps {
  entityLabel: string; // ej: "insumo", "proveedor", "producción", "producto", "combo"
  allCenters: Center[];
  activeCenterId: string | 'ALL' | null;
  defaultCenterId: string | null;
  value: ReplicationSelection;
  onChange: (next: ReplicationSelection) => void;
}

export const MasterReplicationPicker: React.FC<MasterReplicationPickerProps> = ({
  entityLabel,
  allCenters,
  activeCenterId,
  defaultCenterId,
  value,
  onChange,
}) => {
  const activeCenters = allCenters.filter((c) => c.active);
  if (activeCenters.length <= 1) return null;

  const currentCenterId =
    activeCenterId && activeCenterId !== 'ALL'
      ? activeCenterId
      : defaultCenterId || activeCenters[0]?.id;

  const currentCenter = activeCenters.find((c) => c.id === currentCenterId) || activeCenters[0];
  const currentCenterLabel = currentCenter
    ? isCasaCentralCenter(currentCenter)
      ? 'Casa Central'
      : currentCenter.name
    : 'Centro activo';

  const handleToggleCustomCenter = (centerId: string) => {
    const exists = value.customCenterIds.includes(centerId);
    const nextIds = exists
      ? value.customCenterIds.filter((id) => id !== centerId)
      : [...value.customCenterIds, centerId];
    onChange({ mode: 'custom', customCenterIds: nextIds });
  };

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5 text-xs">
      <div className="flex items-start gap-2">
        <Building2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-extrabold text-slate-900">
            ¿Replicar este {entityLabel} al resto de las concesiones?
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Elegí si aplica solo en <strong>{currentCenterLabel}</strong>, en todas o en centros puntuales.
            Siempre podés ajustarlo luego desde <strong>Gestor de Maestros & Extensión</strong>.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onChange({ ...value, mode: 'current' })}
          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
            value.mode === 'current'
              ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/15 text-slate-900'
              : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
          }`}
        >
          <div className="flex items-center gap-1.5 font-extrabold text-[11px]">
            <MapPin className="w-3.5 h-3.5 text-[#e84b73] shrink-0" />
            <span className="truncate">Solo {currentCenterLabel}</span>
          </div>
          <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
            No se replica a otras concesiones ni a otros centros.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onChange({ ...value, mode: 'all' })}
          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
            value.mode === 'all'
              ? 'bg-white border-emerald-500 ring-2 ring-emerald-500/15 text-slate-900'
              : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
          }`}
        >
          <div className="flex items-center gap-1.5 font-extrabold text-[11px]">
            <Globe2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Replicar a todas ({activeCenters.length})</span>
          </div>
          <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
            Disponible en Casa Central y todas las concesiones.
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            onChange({
              mode: 'custom',
              customCenterIds:
                value.customCenterIds.length > 0
                  ? value.customCenterIds
                  : currentCenterId
                  ? [currentCenterId]
                  : [],
            })
          }
          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
            value.mode === 'custom'
              ? 'bg-white border-amber-500 ring-2 ring-amber-500/15 text-slate-900'
              : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
          }`}
        >
          <div className="flex items-center gap-1.5 font-extrabold text-[11px]">
            <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Elegir centros</span>
          </div>
          <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
            Seleccioná manualmente en qué centros aplica.
          </p>
        </button>
      </div>

      {value.mode === 'custom' && (
        <div className="pt-1 flex flex-wrap gap-1.5">
          {activeCenters.map((c) => {
            const checked = value.customCenterIds.includes(c.id);
            const label = isCasaCentralCenter(c) ? 'Casa Central' : c.name;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleToggleCustomCenter(c.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                  checked
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                }`}
              >
                {checked && <Check className="w-3 h-3" />}
                <span>{label}</span>
              </button>
            );
          })}
          {value.customCenterIds.length === 0 && (
            <span className="text-[11px] text-amber-700 font-semibold">
              Si no marcás ninguno, se guardará solo en {currentCenterLabel}.
            </span>
          )}
        </div>
      )}
    </div>
  );
};
