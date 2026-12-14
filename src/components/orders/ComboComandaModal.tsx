import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Check,
  Plus,
  Minus,
  AlertCircle,
  Layers,
  ShoppingBag,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Combo, ComboSection, ComboSectionItem, SaleOrderItem, SelectedOptionDetail } from '../../types';

export const DEMO_COMBO_MERIENDA_CLASICO: Combo = {
  id: 'prod-combo-01',
  code: 'CMB-001',
  name: 'Combo Merienda Clásico',
  category: 'Combos',
  sellingPrice: 7500,
  costPrice: 2800,
  profitMargin: 62.67,
  description: 'Café a elección + 2 acompañamientos + dip + opción de adicionales',
  imageUrl: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=600&q=80',
  active: true,
  sections: [
    {
      id: 'sec-cafe',
      comboId: 'prod-combo-01',
      name: 'Tipo de café',
      minQuantity: 1,
      maxQuantity: 1,
      required: true,
      allowRepeat: false,
      sortOrder: 1,
      items: [
        {
          id: 'it-cortado',
          sectionId: 'sec-cafe',
          componentType: 'INSUMO',
          componentId: 'ins-cortado',
          componentName: 'Cortado',
          extraPrice: 0,
          isDefault: true,
          available: true,
          imageUrl: 'https://images.unsplash.com/photo-1534778101976-62847782c213?auto=format&fit=crop&w=200&q=80',
        },
        {
          id: 'it-americano',
          sectionId: 'sec-cafe',
          componentType: 'INSUMO',
          componentId: 'ins-americano',
          componentName: 'Americano',
          extraPrice: 0,
          isDefault: false,
          available: true,
        },
        {
          id: 'it-lagrima',
          sectionId: 'sec-cafe',
          componentType: 'INSUMO',
          componentId: 'ins-lagrima',
          componentName: 'Lágrima',
          extraPrice: 0,
          isDefault: false,
          available: true,
        },
        {
          id: 'it-capuchino',
          sectionId: 'sec-cafe',
          componentType: 'INSUMO',
          componentId: 'ins-capuchino',
          componentName: 'Capuchino',
          extraPrice: 0,
          isDefault: false,
          available: true,
        },
      ],
    },
    {
      id: 'sec-acomp',
      comboId: 'prod-combo-01',
      name: 'Acompañamiento',
      minQuantity: 2,
      maxQuantity: 2,
      required: true,
      allowRepeat: true,
      sortOrder: 2,
      items: [
        {
          id: 'it-medialuna',
          sectionId: 'sec-acomp',
          componentType: 'PRODUCCION',
          componentId: 'prod-medialuna',
          componentName: 'Medialuna',
          extraPrice: 0,
          available: true,
          imageUrl: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=200&q=80',
        },
        {
          id: 'it-criollo',
          sectionId: 'sec-acomp',
          componentType: 'PRODUCCION',
          componentId: 'prod-criollo',
          componentName: 'Criollo',
          extraPrice: 0,
          available: true,
          imageUrl: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=200&q=80',
        },
        {
          id: 'it-tostada',
          sectionId: 'sec-acomp',
          componentType: 'PRODUCCION',
          componentId: 'prod-tostada',
          componentName: 'Tostada',
          extraPrice: 0,
          available: true,
          imageUrl: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=200&q=80',
        },
        {
          id: 'it-chipa',
          sectionId: 'sec-acomp',
          componentType: 'PRODUCCION',
          componentId: 'prod-chipa',
          componentName: 'Chipá',
          extraPrice: 0,
          available: true,
          imageUrl: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=200&q=80',
        },
      ],
    },
    {
      id: 'sec-dips',
      comboId: 'prod-combo-01',
      name: 'Dips',
      minQuantity: 1,
      maxQuantity: 1,
      required: true,
      allowRepeat: false,
      sortOrder: 3,
      items: [
        {
          id: 'it-mermelada',
          sectionId: 'sec-dips',
          componentType: 'INSUMO',
          componentId: 'ins-mermelada',
          componentName: 'Mermelada',
          extraPrice: 0,
          isDefault: true,
          available: true,
          imageUrl: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=200&q=80',
        },
        {
          id: 'it-ddl',
          sectionId: 'sec-dips',
          componentType: 'INSUMO',
          componentId: 'ins-ddl',
          componentName: 'Dulce de leche',
          extraPrice: 0,
          available: true,
        },
        {
          id: 'it-queso',
          sectionId: 'sec-dips',
          componentType: 'INSUMO',
          componentId: 'ins-queso',
          componentName: 'Queso crema',
          extraPrice: 0,
          available: true,
        },
      ],
    },
    {
      id: 'sec-adicionales',
      comboId: 'prod-combo-01',
      name: 'Adicionales',
      minQuantity: 0,
      maxQuantity: 10,
      required: false,
      allowRepeat: true,
      sortOrder: 4,
      items: [
        {
          id: 'it-extra-medialuna',
          sectionId: 'sec-adicionales',
          componentType: 'PRODUCCION',
          componentId: 'prod-extra-medialuna',
          componentName: 'Medialuna extra',
          extraPrice: 800,
          available: true,
        },
        {
          id: 'it-cafe-doble',
          sectionId: 'sec-adicionales',
          componentType: 'INSUMO',
          componentId: 'ins-cafe-doble',
          componentName: 'Café doble',
          extraPrice: 600,
          available: true,
        },
        {
          id: 'it-jugo',
          sectionId: 'sec-adicionales',
          componentType: 'PRODUCTO_VENTA',
          componentId: 'prd-jugo',
          componentName: 'Jugo de naranja',
          extraPrice: 1200,
          available: true,
        },
      ],
    },
  ],
};

interface ComboComandaModalProps {
  combo: Combo;
  isOpen: boolean;
  onClose: () => void;
  onConfirmCombo: (orderItem: SaleOrderItem) => void;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 }).format(n);

const fmtExtra = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 }).format(n);

export const ComboComandaModal: React.FC<ComboComandaModalProps> = ({
  combo: initialCombo,
  isOpen,
  onClose,
  onConfirmCombo,
}) => {
  // Si el combo no tiene secciones configuradas o es el combo por defecto, usamos el modelo de ejemplo
  const activeCombo = useMemo(() => {
    if (!initialCombo.sections || initialCombo.sections.length === 0) {
      return {
        ...DEMO_COMBO_MERIENDA_CLASICO,
        id: initialCombo.id || DEMO_COMBO_MERIENDA_CLASICO.id,
        name: initialCombo.name || DEMO_COMBO_MERIENDA_CLASICO.name,
        sellingPrice: initialCombo.sellingPrice || DEMO_COMBO_MERIENDA_CLASICO.sellingPrice,
      };
    }
    return initialCombo;
  }, [initialCombo]);

  const sections = activeCombo.sections || [];

  // Estado de selecciones por sección e ítem: Map de sectionId -> { [itemId]: number }
  const [quantities, setQuantities] = useState<Record<string, Record<string, number>>>({});

  // Inicialización de cantidades cuando cambia el combo o se abre
  useEffect(() => {
    if (!isOpen) return;

    const init: Record<string, Record<string, number>> = {};
    sections.forEach((sec) => {
      init[sec.id] = {};
      const max = sec.maxQuantity || 1;
      const items = sec.items || [];

      if (max === 1 && sec.required && items.length > 0) {
        // Por defecto seleccionar el ítem marcado como default o el primero disponible
        const defaultItem = items.find((i) => i.isDefault) || items.find((i) => i.available !== false) || items[0];
        if (defaultItem) {
          init[sec.id][defaultItem.id] = 1;
        }
      } else if (sec.id === 'sec-acomp' || (max === 2 && items.length >= 2)) {
        // En el ejemplo de la infografía: Medialuna = 1, Criollo = 1
        if (items[0]) init[sec.id][items[0].id] = 1;
        if (items[1]) init[sec.id][items[1].id] = 1;
      }
    });

    setQuantities(init);
    setValidationError('');
  }, [isOpen, activeCombo]);

  const [validationError, setValidationError] = useState<string>('');

  // Manejo de Radio Button (Selección única, maxQuantity === 1)
  const handleSelectRadio = (sectionId: string, itemId: string) => {
    setQuantities((prev) => ({
      ...prev,
      [sectionId]: {
        [itemId]: 1,
      },
    }));
    setValidationError('');
  };

  // Manejo de Contador [-] [cant] [+] (Selección múltiple / cantidades)
  const handleUpdateQuantity = (
    section: ComboSection,
    itemId: string,
    delta: number
  ) => {
    const secId = section.id;
    const currentMap = quantities[secId] || {};
    const currentQty = currentMap[itemId] || 0;
    const newQty = Math.max(0, currentQty + delta);

    // Calcular suma total actual de la sección
    const totalInSec: number = (Object.values(currentMap) as number[]).reduce((acc: number, q: number) => acc + (Number(q) || 0), 0);
    const newTotalInSec: number = totalInSec - Number(currentQty) + Number(newQty);

    if (delta > 0 && newTotalInSec > section.maxQuantity) {
      setValidationError(`En "${section.name}" el máximo permitido es ${section.maxQuantity}.`);
      return;
    }

    setQuantities((prev) => ({
      ...prev,
      [secId]: {
        ...currentMap,
        [itemId]: newQty,
      },
    }));
    setValidationError('');
  };

  // Manejo de Checkbox (Opcionales con recargo)
  const handleToggleCheckbox = (sectionId: string, itemId: string) => {
    const currentMap = quantities[sectionId] || {};
    const currentVal = currentMap[itemId] || 0;
    const newVal = currentVal > 0 ? 0 : 1;

    setQuantities((prev) => ({
      ...prev,
      [sectionId]: {
        ...currentMap,
        [itemId]: newVal,
      },
    }));
    setValidationError('');
  };

  // Cálculo del precio total: Base + Recargos de opciones seleccionadas
  const totalPrice = useMemo(() => {
    let extra = 0;
    sections.forEach((sec) => {
      const itemMap = quantities[sec.id] || {};
      (sec.items || []).forEach((it) => {
        const qty = itemMap[it.id] || 0;
        if (qty > 0) {
          extra += (Number(it.extraPrice) || 0) * qty;
        }
      });
    });
    return (Number(activeCombo.sellingPrice) || 0) + extra;
  }, [activeCombo.sellingPrice, sections, quantities]);

  // Validar y Confirmar adición a la comanda
  const handleConfirm = () => {
    setValidationError('');

    // Validar mínimos de cada sección obligatoria
    for (const sec of sections) {
      const itemMap = quantities[sec.id] || {};
      const totalInSec: number = (Object.values(itemMap) as number[]).reduce((acc: number, q: number) => acc + (Number(q) || 0), 0);

      if (sec.required && totalInSec < sec.minQuantity) {
        setValidationError(
          `Debes seleccionar ${sec.minQuantity} opción${sec.minQuantity > 1 ? 'es' : ''} en "${sec.name}".`
        );
        return;
      }
    }

    // Construir desglose de opciones seleccionadas (SelectedOptionDetail)
    const selectedOptionDetails: SelectedOptionDetail[] = [];
    const breakdownTexts: string[] = [];

    sections.forEach((sec) => {
      const itemMap = quantities[sec.id] || {};
      const chosenItems: string[] = [];

      (sec.items || []).forEach((it) => {
        const qty = itemMap[it.id] || 0;
        if (qty > 0) {
          const extraText = Number(it.extraPrice) > 0 ? ` (+${fmt(it.extraPrice)})` : '';
          const qtyText = qty > 1 ? `${qty}x ` : '';
          chosenItems.push(`${qtyText}${it.componentName}${extraText}`);

          selectedOptionDetails.push({
            groupId: sec.id,
            groupName: sec.name,
            optionId: it.id,
            optionName: `${qtyText}${it.componentName}`,
            priceModifier: (Number(it.extraPrice) || 0) * qty,
          });
        }
      });

      if (chosenItems.length > 0) {
        breakdownTexts.push(`${sec.name}: ${chosenItems.join(', ')}`);
      }
    });

    // Crear el SaleOrderItem formateado para la comanda
    const orderItem: SaleOrderItem = {
      id: `combo-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      productId: activeCombo.id,
      productName: activeCombo.name,
      category: activeCombo.category || 'Combos',
      unitPrice: totalPrice,
      costPrice: Number(activeCombo.costPrice) || 0,
      quantity: 1,
      subtotal: totalPrice,
      selectedOptions: selectedOptionDetails,
      lineComment: breakdownTexts.join(' | '),
    };

    onConfirmCombo(orderItem);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/70 backdrop-blur-xs animate-fadeIn overflow-hidden font-sans">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 w-full max-w-[1280px] overflow-hidden my-1 sm:my-4 flex flex-col max-h-[94vh] sm:max-h-[92vh] animate-scaleUp">
        
        {/* Encabezado Estilo UI de Plegma */}
        <div className="px-3.5 py-3 sm:px-6 sm:py-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-white shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base md:text-lg text-slate-900 tracking-tight truncate">
                Configuración del Combo
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">
                Personaliza las opciones de <span className="text-slate-800 font-bold">{activeCombo.name}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido Principal: Responsive sin scroll lateral en móvil, panel lateral + grilla amplia de 2 columnas en PC */}
        <div className="p-3 sm:p-5 lg:p-6 overflow-y-auto overflow-x-hidden no-scrollbar flex-1 space-y-3 sm:space-y-4 bg-slate-50/40">
          {validationError && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 animate-shake">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Layout adaptable: columna única en móvil, sidebar + grilla amplia de 2 columnas en PC para leer todos los nombres completos */}
          <div className="flex flex-col lg:flex-row gap-3 sm:gap-4 lg:gap-5 items-stretch lg:items-start w-full min-w-0">
            
            {/* TARJETA 0: Vista General del Combo (compacta horizontal en cel/tablet, sidebar fija en PC) */}
            <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between gap-3 w-full lg:w-[270px] xl:w-[290px] shrink-0 lg:sticky lg:top-0 min-w-0">
              <div className="flex flex-row lg:flex-col items-center lg:items-stretch gap-3 min-w-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 lg:w-full lg:h-auto lg:aspect-16/11 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 relative flex items-center justify-center shadow-inner shrink-0">
                  {activeCombo.imageUrl ? (
                    <img
                      src={activeCombo.imageUrl}
                      alt={activeCombo.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-1.5 lg:p-3 text-slate-300">
                      <Layers className="w-6 h-6 lg:w-10 lg:h-10 mx-auto lg:mb-1 stroke-1" />
                      <span className="hidden lg:inline text-[10px] font-bold text-slate-400">Combo Plegma</span>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/60 inline-block mb-0.5 lg:mb-1">
                    {activeCombo.category || 'Combos'}
                  </span>
                  <h4 className="text-sm lg:text-base font-black text-slate-900 leading-snug">
                    {activeCombo.name}
                  </h4>
                  <p className="text-base lg:text-lg font-black text-slate-900 mt-0.5 lg:mt-1 font-mono tracking-tight">
                    {fmt(activeCombo.sellingPrice)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 lg:mt-1.5 font-medium leading-snug lg:leading-relaxed line-clamp-2 lg:line-clamp-none">
                    {activeCombo.description ||
                      sections.map((s) => s.name).join(' + ') ||
                      'Selección completa de pasos y opciones'}
                  </p>
                </div>
              </div>

              {/* Resumen en vivo de opciones seleccionadas (visible en PC para control rápido) */}
              <div className="hidden lg:block pt-3 border-t border-slate-100 space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Selección Actual
                </span>
                <div className="space-y-1 max-h-44 overflow-y-auto no-scrollbar pr-0.5">
                  {sections.map((sec) => {
                    const secMap = quantities[sec.id] || {};
                    const picked = (sec.items || []).filter((it) => (secMap[it.id] || 0) > 0);
                    return (
                      <div key={sec.id} className="text-[11px] leading-snug">
                        <span className="font-bold text-slate-500">{sec.name}: </span>
                        {picked.length > 0 ? (
                          <span className="font-semibold text-slate-800">
                            {picked
                              .map((it) => {
                                const q = secMap[it.id] || 0;
                                return q > 1 ? `${q}x ${it.componentName}` : it.componentName;
                              })
                              .join(', ')}
                          </span>
                        ) : (
                          <span className="italic text-slate-400">Sin elegir</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {activeCombo.code && (
                <div className="hidden lg:flex pt-2.5 border-t border-slate-100 items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                  <span className="shrink-0">Código:</span>
                  <span className="font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md break-all text-right">
                    {activeCombo.code}
                  </span>
                </div>
              )}
            </div>

            {/* SECCIONES CONFIGURABLES: 1 columna en móvil, 2 columnas amplias en tablet/PC para mostrar cada opción completa */}
            <div className="flex-1 min-w-0 w-full grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 items-stretch">
              {sections.map((sec, sIdx) => {
                const max = sec.maxQuantity || 1;
                const min = sec.minQuantity || (sec.required ? 1 : 0);
                const isSingle = max === 1 && sec.required;
                const isCounter = max > 1;
                const isOptional = !sec.required;
                const itemMap = quantities[sec.id] || {};
                const selectedCount: number = (Object.values(itemMap) as number[]).reduce(
                  (acc: number, q: number) => acc + (Number(q) || 0),
                  0
                );
                const isFulfilled = !sec.required || selectedCount >= min;

                return (
                  <div
                    key={sec.id}
                    className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-2.5 sm:space-y-3 min-w-0"
                  >
                    <div>
                      {/* Encabezado de la Sección */}
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                        <div className="flex items-baseline gap-1.5 min-w-0">
                          <span className="text-xs sm:text-sm font-black text-amber-600 shrink-0">
                            {sIdx + 1}.
                          </span>
                          <span className="text-xs sm:text-sm font-extrabold text-slate-900 leading-snug break-words">
                            {sec.name}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-bold whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full border ${
                            isOptional
                              ? 'bg-slate-50 text-slate-500 border-slate-200'
                              : isFulfilled
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {isOptional
                            ? selectedCount > 0
                              ? `Opcional (${selectedCount})`
                              : 'Opcional'
                            : isCounter
                            ? `${selectedCount}/${max} elegidos`
                            : `Elegí ${max}`}
                        </span>
                      </div>

                      {/* Lista de Opciones de la Sección */}
                      <div className="space-y-2 mt-3">
                        {(!sec.items || sec.items.length === 0) ? (
                          <p className="text-xs text-slate-400 italic py-4 text-center">
                            Sin opciones
                          </p>
                        ) : (
                          sec.items.map((it) => {
                            const isAvail = it.available !== false && it.isAvailable !== false;
                            const currentQty = itemMap[it.id] || 0;
                            const isSelected = currentQty > 0;
                            const extraPriceNum = Number(it.extraPrice) || 0;

                            // CASO 1: Radio Buttons (maxQuantity === 1) ej. Tipo de café, Infusiones
                            if (isSingle) {
                              return (
                                <button
                                  type="button"
                                  key={it.id}
                                  onClick={() => isAvail && handleSelectRadio(sec.id, it.id)}
                                  disabled={!isAvail}
                                  className={`w-full py-2.5 px-3 rounded-xl border text-left transition flex items-center justify-between gap-2.5 cursor-pointer ${
                                    isSelected
                                      ? 'border-amber-500 bg-amber-50/50 text-slate-950 font-bold shadow-2xs'
                                      : !isAvail
                                      ? 'border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed opacity-50'
                                      : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700 font-medium'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    {/* Radio Button Azul con Punto Blanco */}
                                    <span
                                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition ${
                                        isSelected
                                          ? 'border-blue-600 bg-blue-600'
                                          : 'border-slate-300 bg-white'
                                      }`}
                                    >
                                      {isSelected && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                      )}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <span className="text-xs sm:text-[13px] leading-snug break-words whitespace-normal block">
                                        {it.componentName}
                                      </span>
                                      {extraPriceNum > 0 && (
                                        <span className="text-[11px] font-bold text-amber-700 block">
                                          + {fmtExtra(extraPriceNum)}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Foto Miniatura a la derecha */}
                                  {it.imageUrl && (
                                    <img
                                      src={it.imageUrl}
                                      alt={it.componentName}
                                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                                    />
                                  )}
                                </button>
                              );
                            }

                            // CASO 2: Contadores [-] [cant] [+] para Panificados, Dips, Soda/Jugo, etc.
                            if (isCounter) {
                              return (
                                <div
                                  key={it.id}
                                  className={`p-2.5 rounded-xl border transition flex items-center justify-between gap-2.5 ${
                                    isSelected
                                      ? 'border-amber-300 bg-amber-50/40 text-slate-900 font-bold'
                                      : 'border-slate-200 bg-white text-slate-700'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    {it.imageUrl ? (
                                      <img
                                        src={it.imageUrl}
                                        alt={it.componentName}
                                        className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                                      />
                                    ) : (
                                      <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center text-xs font-black shrink-0">
                                        🥐
                                      </span>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <span className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-snug break-words whitespace-normal block">
                                        {it.componentName}
                                      </span>
                                      {extraPriceNum > 0 && (
                                        <span className="text-[11px] font-bold text-amber-700 block">
                                          + {fmtExtra(extraPriceNum)} c/u
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Controles [-] [cant] [+] */}
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateQuantity(sec, it.id, -1)}
                                      disabled={currentQty === 0}
                                      className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-black transition cursor-pointer ${
                                        currentQty > 0
                                          ? 'border-rose-400 bg-white text-rose-600 hover:bg-rose-50'
                                          : 'border-slate-200 bg-slate-100 text-slate-300 cursor-not-allowed'
                                      }`}
                                    >
                                      -
                                    </button>
                                    <span className="w-5 text-center font-bold text-xs sm:text-sm text-slate-900">
                                      {currentQty}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateQuantity(sec, it.id, 1)}
                                      className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-black transition cursor-pointer ${
                                        currentQty > 0
                                          ? 'border-rose-400 bg-white text-rose-600 hover:bg-rose-50'
                                          : 'border-slate-200 bg-slate-100 text-slate-500 hover:border-rose-400 hover:text-rose-600'
                                      }`}
                                    >
                                      +
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            // CASO 3: Checkboxes Cuadrados para Adicionales (Opcional)
                            return (
                              <button
                                type="button"
                                key={it.id}
                                onClick={() => isAvail && handleToggleCheckbox(sec.id, it.id)}
                                disabled={!isAvail}
                                className={`w-full py-2.5 px-3 rounded-xl border text-left transition flex items-center justify-between gap-2.5 cursor-pointer ${
                                  isSelected
                                    ? 'border-amber-500 bg-amber-50/40 text-slate-950 font-bold'
                                    : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700 font-medium'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  {/* Checkbox cuadrado */}
                                  <span
                                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition ${
                                      isSelected
                                        ? 'border-amber-500 bg-amber-500 text-slate-950'
                                        : 'border-slate-300 bg-white'
                                    }`}
                                  >
                                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                  </span>
                                  <span className="text-xs sm:text-[13px] leading-snug break-words whitespace-normal">
                                    {it.componentName}
                                  </span>
                                </div>

                                <span className="font-semibold text-xs text-slate-900 shrink-0">
                                  {extraPriceNum > 0 ? `+ ${fmtExtra(extraPriceNum)}` : 'Incluido'}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer con Resumen de Precio y Botones de la Carpeta UI */}
        <div className="px-3.5 py-3 sm:px-6 sm:py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-center justify-between sm:justify-start sm:items-baseline gap-2 flex-wrap">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Total del Combo
              </span>
              <p className="text-xl sm:text-2xl font-black text-slate-900 font-mono tracking-tight">
                {fmt(totalPrice)}
              </p>
            </div>
            {totalPrice > activeCombo.sellingPrice && (
              <span className="text-[11px] sm:text-xs font-bold text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded-md border border-amber-300">
                (+ {fmt(totalPrice - activeCombo.sellingPrice)} recargos)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="md"
              onClick={onClose}
              className="flex-1 sm:flex-none justify-center text-xs sm:text-sm"
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handleConfirm}
              leftIcon={<ShoppingBag className="w-4 h-4 shrink-0" />}
              className="flex-2 sm:flex-none justify-center text-xs sm:text-sm whitespace-nowrap"
            >
              <span className="sm:hidden">Confirmar</span>
              <span className="hidden sm:inline">Confirmar & Agregar a Comanda</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
