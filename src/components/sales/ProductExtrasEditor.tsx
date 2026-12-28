import React, { useState } from 'react';
import { ListPlus, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { ProductOptionGroup } from '../../types';

interface ProductExtrasEditorProps {
  groups: ProductOptionGroup[];
  onChange: (next: ProductOptionGroup[]) => void;
}

export const ProductExtrasEditor: React.FC<ProductExtrasEditorProps> = ({
  groups,
  onChange,
}) => {
  // Draft de nueva opción por grupo: { [groupId]: { name, price } }
  const [drafts, setDrafts] = useState<Record<string, { name: string; price: string }>>({});

  const totalOptions = groups.reduce((acc, g) => acc + (g.options?.length || 0), 0);

  const handleAddGroup = (preset?: 'side' | 'extra') => {
    const newGroup: ProductOptionGroup = {
      id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name:
        preset === 'side'
          ? 'Acompañamiento'
          : preset === 'extra'
          ? 'Adicionales / Extras'
          : 'Nuevo Grupo de Extras',
      isRequired: preset === 'side',
      selectionType: preset === 'side' ? 'single' : 'multiple',
      active: true,
      options: [],
    };
    onChange([...groups, newGroup]);
  };

  const handleUpdateGroup = (groupId: string, patch: Partial<ProductOptionGroup>) => {
    onChange(groups.map((g) => (g.id === groupId ? { ...g, ...patch } : g)));
  };

  const handleRemoveGroup = (groupId: string) => {
    onChange(groups.filter((g) => g.id !== groupId));
  };

  const handleAddOption = (groupId: string) => {
    const draft = drafts[groupId] || { name: '', price: '' };
    const cleanName = draft.name.trim();
    if (!cleanName) return;
    const parsedPrice = Math.max(0, parseFloat(draft.price) || 0);

    onChange(
      groups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              options: [
                ...(g.options || []),
                {
                  id: `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  name: cleanName,
                  priceModifier: parsedPrice,
                },
              ],
            }
          : g
      )
    );

    setDrafts((prev) => ({
      ...prev,
      [groupId]: { name: '', price: '' },
    }));
  };

  const handleUpdateOption = (
    groupId: string,
    optionId: string,
    patch: { name?: string; priceModifier?: number }
  ) => {
    onChange(
      groups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              options: g.options.map((o) =>
                o.id === optionId ? { ...o, ...patch } : o
              ),
            }
          : g
      )
    );
  };

  const handleRemoveOption = (groupId: string, optionId: string) => {
    onChange(
      groups.map((g) =>
        g.id === groupId
          ? { ...g, options: g.options.filter((o) => o.id !== optionId) }
          : g
      )
    );
  };

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/35 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Extras & Acompañamientos (Opcional)</span>
            {groups.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-black">
                {groups.length} {groups.length === 1 ? 'grupo' : 'grupos'} · {totalOptions}{' '}
                {totalOptions === 1 ? 'opción' : 'opciones'}
              </span>
            )}
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Agregá guarniciones sin costo ($0) o adicionales con recargo (+$X) que el mozo podrá elegir al comandar este producto.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleAddGroup('side')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-extrabold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Acompañamiento</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddGroup('extra')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold transition cursor-pointer"
          >
            <ListPlus className="w-3.5 h-3.5 text-amber-400" />
            <span>Extras / Adicionales</span>
          </button>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-amber-300/80 bg-white/70 p-4 text-center text-xs text-slate-500">
          Sin extras configurados. Si este plato lleva guarnición a elección (ej. <em>Ensalada completa</em> o <em>Papas fritas</em> sin cargo) o adicionales con costo (ej. <em>Menú completo: Gaseosa + Postre +$3.000</em>), agregá un grupo arriba.
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((group, idx) => {
            const draft = drafts[group.id] || { name: '', price: '' };
            return (
              <div
                key={group.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs space-y-3"
              >
                {/* Cabecera del Grupo */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-900 font-black text-[11px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={group.name}
                      onChange={(e) => handleUpdateGroup(group.id, { name: e.target.value })}
                      placeholder="Nombre del grupo (ej: Acompañamiento, Extras...)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-xs font-extrabold text-slate-900 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={group.selectionType}
                      onChange={(e) =>
                        handleUpdateGroup(group.id, {
                          selectionType: e.target.value === 'multiple' ? 'multiple' : 'single',
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 focus:outline-none focus:border-amber-500 cursor-pointer"
                    >
                      <option value="single">Elegir 1 (Única)</option>
                      <option value="multiple">Elegir varios (Múltiple)</option>
                    </select>

                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={group.isRequired}
                        onChange={(e) =>
                          handleUpdateGroup(group.id, { isRequired: e.target.checked })
                        }
                        className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                      />
                      <span>Obligatorio</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => handleRemoveGroup(group.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Eliminar grupo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Opciones cargadas */}
                {group.options.length > 0 && (
                  <div className="space-y-1.5">
                    {group.options.map((opt) => (
                      <div
                        key={opt.id}
                        className="flex items-center gap-2 bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5"
                      >
                        <input
                          type="text"
                          value={opt.name}
                          onChange={(e) =>
                            handleUpdateOption(group.id, opt.id, { name: e.target.value })
                          }
                          className="flex-1 min-w-0 bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
                        />

                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[11px] font-bold text-slate-400">+$</span>
                          <input
                            type="number"
                            min="0"
                            step="100"
                            value={opt.priceModifier}
                            onChange={(e) =>
                              handleUpdateOption(group.id, opt.id, {
                                priceModifier: Math.max(0, parseFloat(e.target.value) || 0),
                              })
                            }
                            className="w-20 px-2 py-1 rounded-lg border border-slate-200 bg-white font-mono text-xs font-bold text-right text-slate-900 focus:outline-none focus:border-amber-500"
                          />
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                            opt.priceModifier > 0
                              ? 'bg-amber-100 text-amber-900 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {opt.priceModifier > 0
                            ? `+$${opt.priceModifier.toLocaleString('es-AR')}`
                            : 'Sin cargo'}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRemoveOption(group.id, opt.id)}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                          title="Quitar opción"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Agregar nueva opción al grupo */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [group.id]: { ...draft, name: e.target.value },
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddOption(group.id);
                      }
                    }}
                    placeholder="Ej.: Ensalada completa, Papas fritas, Gaseosa + Postre..."
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                  />

                  <div className="flex items-center gap-2">
                    <div className="relative flex items-center">
                      <span className="absolute left-2.5 text-[11px] font-bold text-slate-400">
                        +$
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={draft.price}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [group.id]: { ...draft, price: e.target.value },
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddOption(group.id);
                          }
                        }}
                        placeholder="0 (sin cargo)"
                        className="w-32 pl-7 pr-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!draft.name.trim()}
                      onClick={() => handleAddOption(group.id)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold disabled:opacity-40 transition cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
