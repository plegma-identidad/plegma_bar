import React, { useState } from 'react';
import { X, MessageSquare, CheckCircle2, Pencil, Plus, Trash2, Check } from 'lucide-react';
import { Button } from '../ui/Button';
import { FormField, TextInput } from '../ui/Form';
import { useApp } from '../../context/AppContext';
import { SaleOrderItem } from '../../types';

interface OrderItemCommentModalProps {
  item: SaleOrderItem;
  onClose: () => void;
  onSaveComment: (itemId: string, comment?: string) => void;
}

export const OrderItemCommentModal: React.FC<OrderItemCommentModalProps> = ({
  item,
  onClose,
  onSaveComment,
}) => {
  const { orderQuickNotes, setOrderQuickNotes, showToast } = useApp();

  const [comment, setComment] = useState<string>(item.lineComment || '');
  const [isEditingNotes, setIsEditingNotes] = useState<boolean>(false);
  const [newNoteText, setNewNoteText] = useState<string>('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteValue, setEditingNoteValue] = useState<string>('');

  const activeNotes = (orderQuickNotes || []).filter((n) => n.active !== false);

  const parsedParts = comment
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const isPresetActive = (preset: string) =>
    parsedParts.some((p) => p.toLowerCase() === preset.toLowerCase());

  const handleTogglePreset = (preset: string) => {
    setComment((prev) => {
      const parts = prev
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const existsIdx = parts.findIndex((p) => p.toLowerCase() === preset.toLowerCase());
      if (existsIdx >= 0) {
        parts.splice(existsIdx, 1);
      } else {
        parts.push(preset);
      }
      return parts.join(', ');
    });
  };

  const handleAddQuickNote = () => {
    const clean = newNoteText.trim();
    if (!clean) return;
    const exists = activeNotes.some((n) => n.name.trim().toLowerCase() === clean.toLowerCase());
    if (exists) {
      showToast(`La nota "${clean}" ya existe.`, 'warning');
      return;
    }
    setOrderQuickNotes((prev) => [
      ...(prev || []),
      { id: `qnote-${Date.now()}`, name: clean, active: true },
    ]);
    setNewNoteText('');
    showToast(`Nota rápida "${clean}" agregada.`, 'success');
  };

  const handleStartEditNote = (noteId: string, currentName: string) => {
    setEditingNoteId(noteId);
    setEditingNoteValue(currentName);
  };

  const handleConfirmEditNote = (noteId: string, oldName: string) => {
    const clean = editingNoteValue.trim();
    if (!clean) return;
    const duplicate = activeNotes.some(
      (n) => n.id !== noteId && n.name.trim().toLowerCase() === clean.toLowerCase()
    );
    if (duplicate) {
      showToast(`Ya existe otra nota llamada "${clean}".`, 'warning');
      return;
    }

    setOrderQuickNotes((prev) =>
      (prev || []).map((n) => (n.id === noteId ? { ...n, name: clean } : n))
    );

    // Si la nota editada estaba activa en el comentario actual, actualizarla también
    setComment((prev) => {
      const parts = prev
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const idx = parts.findIndex((p) => p.toLowerCase() === oldName.trim().toLowerCase());
      if (idx >= 0) {
        parts[idx] = clean;
        return parts.join(', ');
      }
      return prev;
    });

    setEditingNoteId(null);
    setEditingNoteValue('');
    showToast('Nota rápida actualizada.', 'success');
  };

  const handleDeleteQuickNote = (noteId: string, noteName: string) => {
    setOrderQuickNotes((prev) => (prev || []).filter((n) => n.id !== noteId));
    if (editingNoteId === noteId) {
      setEditingNoteId(null);
      setEditingNoteValue('');
    }
    showToast(`Nota "${noteName}" eliminada.`, 'info');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveComment(item.id, comment.trim() || undefined);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-4 animate-fade-in">
      <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full max-h-[90dvh] overflow-hidden flex flex-col border border-slate-200">
        {/* Header estilo PLEGMA */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between shadow-md shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                Comentario por Ítem
              </span>
              <h2 className="text-base font-black tracking-tight line-clamp-1">{item.productName}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto no-scrollbar flex-1">
          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <p className="text-xs font-bold text-slate-700">Artículo seleccionado:</p>
            <p className="text-sm font-black text-slate-900 mt-0.5">{item.productName} ({item.quantity}x)</p>
            {item.selectedOptions && item.selectedOptions.length > 0 && (
              <p className="text-xs text-slate-500 mt-1 font-medium">
                Opciones: {item.selectedOptions.map((o) => o.optionName).join(', ')}
              </p>
            )}
          </div>

          <FormField label="Observación / Especificación para Cocina">
            <TextInput
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ej: Sin sal, bien cocido, sin hielo, aderezo aparte..."
              autoFocus
            />
          </FormField>

          {/* Quick presets (con edición en vivo) */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                {isEditingNotes
                  ? 'Administrar notas rápidas:'
                  : 'Notas rápidas (tocá para activar/quitar):'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsEditingNotes((v) => !v);
                  setEditingNoteId(null);
                  setEditingNoteValue('');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  isEditingNotes
                    ? 'bg-slate-900 text-amber-400 hover:bg-slate-800'
                    : 'bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-800 border border-slate-200'
                }`}
              >
                {isEditingNotes ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Listo</span>
                  </>
                ) : (
                  <>
                    <Pencil className="w-3 h-3" />
                    <span>Editar notas</span>
                  </>
                )}
              </button>
            </div>

            {isEditingNotes ? (
              <div className="space-y-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                {/* Agregar nueva nota rápida */}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddQuickNote();
                      }
                    }}
                    placeholder="Nueva nota rápida (ej: Sin TACC)..."
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddQuickNote}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar</span>
                  </button>
                </div>

                {/* Listado editable de notas existentes */}
                <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
                  {activeNotes.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic text-center py-3">
                      No hay notas rápidas cargadas. Agregá una arriba.
                    </p>
                  ) : (
                    activeNotes.map((note) => {
                      const isEditingThis = editingNoteId === note.id;
                      return (
                        <div
                          key={note.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                        >
                          {isEditingThis ? (
                            <>
                              <input
                                type="text"
                                value={editingNoteValue}
                                onChange={(e) => setEditingNoteValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleConfirmEditNote(note.id, note.name);
                                  } else if (e.key === 'Escape') {
                                    setEditingNoteId(null);
                                  }
                                }}
                                autoFocus
                                className="flex-1 min-w-0 px-2 py-1 text-xs font-bold bg-amber-50/50 border border-amber-400 rounded-lg focus:outline-none"
                              />
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmEditNote(note.id, note.name)}
                                  className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200 transition cursor-pointer"
                                  title="Guardar nombre"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteId(null)}
                                  className="p-1.5 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 transition cursor-pointer"
                                  title="Cancelar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          ) : (
                            <>
                              <span className="text-xs font-bold text-slate-800 truncate">
                                {note.name}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditNote(note.id, note.name)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer"
                                  title="Editar nota rápida"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteQuickNote(note.id, note.name)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                  title="Eliminar nota rápida"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {activeNotes.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    Sin notas rápidas configuradas. Tocá "Editar notas" para agregar.
                  </p>
                ) : (
                  activeNotes.map((note) => {
                    const active = isPresetActive(note.name);
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => handleTogglePreset(note.name)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-2xs'
                            : 'bg-slate-100 hover:bg-amber-50 hover:text-amber-900 border-slate-200 text-slate-700'
                        }`}
                      >
                        {active ? `✓ ${note.name}` : `+ ${note.name}`}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Footer buttons */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            {item.lineComment ? (
              <button
                type="button"
                onClick={() => onSaveComment(item.id, undefined)}
                className="text-xs text-rose-600 hover:text-rose-800 font-extrabold cursor-pointer"
              >
                Quitar comentario
              </button>
            ) : (
              <div></div>
            )}

            <div className="flex space-x-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm" leftIcon={<CheckCircle2 className="w-4 h-4" />}>
                Guardar
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
