import React, { useState, useEffect } from 'react';
import { KitchenBatch, KitchenBatchItem, KitchenItemStatus } from '../../types';
import {
  Clock,
  Play,
  CheckCircle2,
  User,
  MapPin,
  Utensils,
  ShoppingBag,
  Bike,
  AlertCircle,
  Trash2,
  Check,
  Maximize2,
  Ban,
} from 'lucide-react';

export const getEffectiveItemStatus = (
  item: KitchenBatchItem,
  batchStatus: KitchenBatch['status']
): KitchenItemStatus => {
  if (item.itemStatus === 'Cancelado') return 'Cancelado';
  if (item.itemStatus === 'Listo') return 'Listo';
  if (item.itemStatus === 'Pendiente') return 'Pendiente';
  if (item.itemStatus === 'En preparación') return 'En preparación';
  return batchStatus === 'En preparación' ? 'En preparación' : 'Pendiente';
};

export const cleanKitchenOptionValue = (val: string): string =>
  val.replace(/\s*\(\+\$[^)]*\)/g, '').trim();

export const parseAdditionBadge = (alertMessage?: string): string | null => {
  if (!alertMessage) return null;
  if (alertMessage.startsWith('AGREGADO|')) {
    const time = alertMessage.split('|')[1] || '';
    return time ? `+ Agregado ${time}` : '+ Agregado';
  }
  return null;
};

interface KitchenCardProps {
  batch: KitchenBatch;
  isSelected: boolean;
  isHighlighted?: boolean;
  isDimmed?: boolean;
  viewMode?: 'compacta' | 'detallada';
  onToggleSelect: (batchId: string) => void;
  onStart: (batch: KitchenBatch) => void;
  onFinish: (batch: KitchenBatch) => void;
  onDelete?: (batch: KitchenBatch) => void;
  onToggleItemStatus?: (item: KitchenBatchItem, batch: KitchenBatch) => void;
  onOpenDetail?: (batch: KitchenBatch) => void;
  isProcessing?: boolean;
  maxItemsHeightClass?: string;
}

export const KitchenCard: React.FC<KitchenCardProps> = ({
  batch,
  isSelected,
  isHighlighted = false,
  isDimmed = false,
  viewMode = 'detallada',
  onToggleSelect,
  onStart,
  onFinish,
  onDelete,
  onToggleItemStatus,
  onOpenDetail,
  isProcessing = false,
  maxItemsHeightClass,
}) => {
  const isCompact = viewMode === 'compacta';
  const [nowMs, setNowMs] = useState<number>(Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Tiempos calculados
  const createdMs = new Date(batch.createdAt).getTime();
  const totalElapsedSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  const totalElapsedMin = Math.floor(totalElapsedSec / 60);

  let prepElapsedSec = 0;
  if (batch.status === 'En preparación' && batch.startedAt) {
    const startedMs = new Date(batch.startedAt).getTime();
    prepElapsedSec = Math.max(0, Math.floor((nowMs - startedMs) / 1000));
  }

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const formatHour = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      const h = String(d.getHours()).padStart(2, '0');
      const m = String(d.getMinutes()).padStart(2, '0');
      return `${h}:${m}`;
    } catch {
      return '';
    }
  };

  // Métricas por ítem dentro de la tarjeta
  const activeItems = batch.items.filter((i) => i.itemStatus !== 'Cancelado');
  const readyItemsCount = activeItems.filter(
    (i) => getEffectiveItemStatus(i, batch.status) === 'Listo'
  ).length;
  const pendingItemsInPrepCard =
    batch.status === 'En preparación'
      ? activeItems.filter((i) => getEffectiveItemStatus(i, batch.status) === 'Pendiente').length
      : 0;
  const progressPct =
    activeItems.length > 0 ? Math.round((readyItemsCount / activeItems.length) * 100) : 0;

  const isSalon =
    batch.saleTypeName.toLowerCase().includes('salón') ||
    batch.saleTypeName.toLowerCase().includes('salon');
  const isTakeAway =
    batch.saleTypeName.toLowerCase().includes('take') ||
    batch.saleTypeName.toLowerCase().includes('retiro');

  // Semáforo de demoras parametrizado (aplica tanto en Pendiente como en En preparación):
  // - Hasta 15 min (<= 15m): Verde
  // - De 15 a 25 min (> 15m y <= 25m): Amarillo
  // - Más de 25 min (> 25m): Rojo y parpadeando
  const getSemaforoClasses = () => {
    if (totalElapsedSec <= 15 * 60) {
      return {
        zone: 'green' as const,
        cardSurface: 'bg-emerald-950/35',
        cardBorder: 'border-emerald-500/80 ring-1 ring-emerald-500/30 hover:border-emerald-400',
        headerBg: 'bg-emerald-950/75 border-emerald-500/40',
        badgeBg: 'bg-emerald-500 text-slate-950 font-black',
        timerBox: 'bg-emerald-950/90 border-emerald-400/80 text-emerald-300',
        statusLabel: '0–15 min',
        isBlinking: false,
      };
    }
    if (totalElapsedSec <= 25 * 60) {
      return {
        zone: 'yellow' as const,
        cardSurface: 'bg-amber-950/35',
        cardBorder: 'border-amber-400 ring-2 ring-amber-400/45 hover:border-amber-300',
        headerBg: 'bg-amber-950/75 border-amber-400/50',
        badgeBg: 'bg-amber-400 text-slate-950 font-black',
        timerBox: 'bg-amber-950/90 border-amber-400 text-amber-300',
        statusLabel: '15–25 min',
        isBlinking: false,
      };
    }
    return {
      zone: 'red' as const,
      cardSurface: 'bg-rose-950/45',
      cardBorder: 'border-rose-500 ring-2 ring-rose-500/80 kds-alert-blink',
      headerBg: 'bg-rose-950/90 border-rose-500/80',
      badgeBg: 'bg-rose-600 text-white font-black animate-pulse',
      timerBox: 'bg-rose-600 border-rose-200 text-white animate-pulse shadow-lg shadow-rose-600/40',
      statusLabel: '+25 min',
      isBlinking: true,
    };
  };

  const semaforo = getSemaforoClasses();
  const formattedCreatedTime = formatHour(batch.createdAt);

  // En vista compacta mostramos hasta 5 ítems para mantener alta densidad y evitar scrolls diminutos
  const COMPACT_VISIBLE_LIMIT = 5;
  const visibleItems = isCompact ? batch.items.slice(0, COMPACT_VISIBLE_LIMIT) : batch.items;
  const hiddenItemsCount = Math.max(0, batch.items.length - visibleItems.length);

  const primaryTitle = isSalon
    ? batch.tableName || `Mesa #${batch.orderNumber}`
    : isTakeAway
    ? `Take Away #${batch.orderNumber}`
    : `Delivery #${batch.orderNumber}`;

  const orderNumbersLabel =
    batch.orderNumbers && batch.orderNumbers.length > 1
      ? batch.orderNumbers.map((n) => `#${n}`).join(' · ')
      : `#${batch.orderNumber}`;

  return (
    <div
      className={`flex flex-col min-w-0 w-full h-full bg-slate-900 rounded-2xl border-2 transition-all duration-200 shadow-xl overflow-hidden select-none ${
        semaforo.cardSurface
      } ${semaforo.cardBorder} ${
        isSelected
          ? 'ring-4 ring-amber-400 border-amber-400 scale-[1.01]'
          : isHighlighted
          ? 'ring-4 ring-amber-400 border-amber-400 shadow-amber-500/20 scale-[1.01]'
          : isDimmed
          ? 'opacity-35 hover:opacity-80'
          : ''
      }`}
    >
      {/* 1. ENCABEZADO FUSIONADO (Mesa/Pedido + Cronómetro Grande + Estado Semáforo) */}
      <div
        className={`${semaforo.headerBg} ${
          isCompact ? 'px-3 py-2.5' : 'px-3.5 py-3'
        } border-b space-y-2`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 pt-0.5">
            {(batch.status === 'Pendiente' || pendingItemsInPrepCard > 0) && (
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggleSelect(batch.id)}
                className="w-4 h-4 rounded-md text-amber-500 bg-slate-950 border-slate-600 focus:ring-amber-400 cursor-pointer shrink-0"
                title="Seleccionar para iniciar en lote"
              />
            )}

            <button
              type="button"
              onClick={() => onOpenDetail && onOpenDetail(batch)}
              className="flex items-center gap-1.5 min-w-0 text-left group cursor-pointer"
              title="Ver detalle completo"
            >
              {isSalon ? (
                <Utensils className="w-4 h-4 text-amber-400 shrink-0" />
              ) : isTakeAway ? (
                <ShoppingBag className="w-4 h-4 text-sky-400 shrink-0" />
              ) : (
                <Bike className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span
                className={`font-black ${
                  isCompact ? 'text-base' : 'text-lg'
                } text-white group-hover:text-amber-300 transition truncate leading-tight`}
              >
                {primaryTitle}
              </span>
            </button>
          </div>

          {/* Cronómetro ampliado de alta visibilidad + acciones rápidas */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div
              className={`px-2.5 py-1 rounded-xl border-2 flex items-center gap-1.5 ${semaforo.timerBox}`}
              title={
                batch.status === 'En preparación'
                  ? `Tiempo total: ${formatTime(totalElapsedSec)} · En preparación: ${formatTime(prepElapsedSec)}`
                  : `Tiempo total en cocina: ${formatTime(totalElapsedSec)}`
              }
            >
              <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span
                className={`font-mono font-black tabular-nums leading-none tracking-tight ${
                  isCompact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
                }`}
              >
                {formatTime(totalElapsedSec)}
              </span>
            </div>

            <div className="flex flex-col gap-0.5">
              {onOpenDetail && (
                <button
                  type="button"
                  onClick={() => onOpenDetail(batch)}
                  className="p-1 rounded-lg text-slate-300 hover:text-amber-300 hover:bg-slate-700/70 transition cursor-pointer"
                  title="Ampliar detalle de esta tarjeta"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              )}

              {onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`¿Descartar este pedido de cocina (${primaryTitle})?`)) {
                      onDelete(batch);
                    }
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-700/70 transition cursor-pointer"
                  title="Descartar pedido de cocina"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sub-fila compacta: #comanda · hora · cliente · estado · semáforo */}
        <div className="flex items-center justify-between gap-2 text-[11px] flex-wrap">
          <div className="flex items-center gap-1.5 text-slate-300 min-w-0 flex-wrap">
            <span className="font-mono font-black text-white">{orderNumbersLabel}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
              <Clock className="w-3 h-3" />
              {formattedCreatedTime}
            </span>
            {batch.clientName && batch.clientName !== 'Consumidor Final' && (
              <span className="inline-flex items-center gap-1 text-slate-200 font-semibold truncate max-w-[120px]">
                <User className="w-3 h-3 text-slate-300 shrink-0" />
                <span className="truncate">{batch.clientName}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {batch.status === 'En preparación' && (
              <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white font-black text-[10px] uppercase">
                En Prep. ({formatTime(prepElapsedSec)})
              </span>
            )}
            {pendingItemsInPrepCard > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-slate-950 font-black text-[10px] uppercase animate-pulse">
                +{pendingItemsInPrepCard} Pend.
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] uppercase tracking-wide ${semaforo.badgeBg}`}
            >
              {semaforo.statusLabel}
            </span>
          </div>
        </div>

        {batch.deliveryAddress && (
          <div
            className="text-[11px] text-emerald-300 font-semibold truncate flex items-center gap-1 pt-0.5"
            title={batch.deliveryAddress}
          >
            <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
            <span className="truncate">{batch.deliveryAddress}</span>
          </div>
        )}

        {/* Barra de progreso de ítems emplatados */}
        {activeItems.length > 0 && readyItemsCount > 0 && (
          <div className="pt-0.5 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-emerald-400">
                ✓ {readyItemsCount}/{activeItems.length} listos
              </span>
              <span className="text-slate-400">{progressPct}%</span>
            </div>
            <div className="h-1 w-full bg-slate-950 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 2. LISTADO DE ÍTEMS (con check individual, combos sin duplicar y cancelados en 1 línea) */}
      <div
        className={`${isCompact ? 'p-2.5 space-y-1.5' : 'p-3 space-y-2'} flex-1 ${
          isCompact
            ? 'overflow-hidden'
            : `overflow-y-auto no-scrollbar overscroll-contain ${
                maxItemsHeightClass || 'max-h-[420px]'
              }`
        }`}
      >
        {visibleItems.map((item, idx) => {
          const effStatus = getEffectiveItemStatus(item, batch.status);
          const isCancelled = effStatus === 'Cancelado';
          const isItemReady = effStatus === 'Listo';
          const isItemPending = effStatus === 'Pendiente';
          const additionLabel = parseAdditionBadge(item.alertMessage);

          // Ítem cancelado en 1 sola línea compacta (ahorra altura y mantiene alerta clara)
          if (isCancelled) {
            return (
              <div
                key={item.id || idx}
                className="px-2.5 py-1.5 rounded-xl bg-rose-950/60 border border-rose-800/80 text-rose-200 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-1.5 min-w-0 line-through opacity-85">
                  <span className="font-mono font-black text-rose-300 shrink-0">
                    {item.quantity}×
                  </span>
                  <span className="font-bold truncate">{item.productName}</span>
                </div>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-700/90 text-white text-[9px] font-black uppercase shrink-0">
                  <Ban className="w-2.5 h-2.5" />
                  No preparar
                </span>
              </div>
            );
          }

          // Desglose estructurado de Combo vs observación libre (SIN duplicar chips + desglose)
          const hasBreakdown = Boolean(
            item.lineComment &&
              (item.lineComment.includes(' | ') || item.lineComment.includes(':'))
          );
          const breakdownParts =
            hasBreakdown && item.lineComment
              ? item.lineComment.split(' | ').filter(Boolean)
              : [];

          return (
            <div
              key={item.id || idx}
              onClick={() => onToggleItemStatus && onToggleItemStatus(item, batch)}
              className={`${
                isCompact ? 'p-2 rounded-xl' : 'p-2.5 rounded-xl'
              } border transition-all cursor-pointer active:scale-[0.99] ${
                isItemReady
                  ? 'bg-emerald-950/30 border-emerald-800/60 opacity-65 hover:opacity-90'
                  : isItemPending && batch.status === 'En preparación'
                  ? 'bg-amber-950/35 border-amber-500/80 shadow-sm'
                  : 'bg-slate-800/80 border-slate-700/80 hover:border-slate-500'
              }`}
              title={isItemReady ? 'Tocá para desmarcar' : 'Tocá para marcar ítem como listo'}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 flex-1 min-w-0">
                  {/* Badge táctil cantidad / check */}
                  <span
                    className={`${
                      isCompact ? 'w-6 h-6 text-xs rounded-lg' : 'w-7 h-7 text-sm rounded-lg'
                    } flex items-center justify-center font-black shrink-0 shadow-xs transition-colors ${
                      isItemReady
                        ? 'bg-emerald-500 text-slate-950'
                        : isItemPending
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-blue-500 text-white'
                    }`}
                  >
                    {isItemReady ? <Check className="w-4 h-4 stroke-[3]" /> : `${item.quantity}×`}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p
                        className={`font-black ${
                          isCompact ? 'text-xs' : 'text-sm'
                        } leading-snug break-words ${
                          isItemReady ? 'line-through text-emerald-200/80' : 'text-white'
                        }`}
                      >
                        {isItemReady ? `${item.quantity}× ${item.productName}` : item.productName}
                      </p>

                      {/* Etiqueta explícita si el ítem fue agregado y está Pendiente */}
                      {!isItemReady && isItemPending && batch.status === 'En preparación' && (
                        <span className="px-1.5 py-0.2 rounded-md bg-amber-500 text-slate-950 text-[9px] font-black uppercase tracking-wide shrink-0">
                          Pendiente
                        </span>
                      )}

                      {!isItemReady && additionLabel && (
                        <span className="px-1.5 py-0.2 rounded-md bg-orange-500/20 text-orange-300 border border-orange-500/40 text-[9px] font-extrabold shrink-0">
                          {additionLabel}
                        </span>
                      )}
                    </div>

                    {/* Opciones de combo: mostrar UNA SOLA VEZ (sin repetir chips + bloque) */}
                    {hasBreakdown && breakdownParts.length > 0 ? (
                      isCompact ? (
                        <p className="mt-1 text-[11px] text-slate-300 leading-tight line-clamp-2">
                          {breakdownParts
                            .map((part) => {
                              const colonIdx = part.indexOf(':');
                              const rawVal = colonIdx > -1 ? part.slice(colonIdx + 1) : part;
                              return cleanKitchenOptionValue(rawVal);
                            })
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      ) : (
                        <div className="mt-1.5 bg-slate-950/60 border border-slate-700/60 rounded-lg px-2 py-1.5 space-y-0.5 text-[11px]">
                          {breakdownParts.map((part, pIdx) => {
                            const colonIdx = part.indexOf(':');
                            const hasColon = colonIdx > -1;
                            const label = hasColon ? part.slice(0, colonIdx).trim() : '';
                            const val = cleanKitchenOptionValue(
                              hasColon ? part.slice(colonIdx + 1) : part
                            );
                            return (
                              <div key={pIdx} className="flex items-start gap-1 text-slate-200 leading-tight">
                                <span className="text-amber-400 font-black">•</span>
                                <span>
                                  {label && (
                                    <strong className="text-slate-400 uppercase text-[10px] mr-1">
                                      {label}:
                                    </strong>
                                  )}
                                  <span className="text-slate-100 font-medium">{val}</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )
                    ) : (
                      item.selectedOptions &&
                      item.selectedOptions.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.selectedOptions.map((opt, oIdx) => (
                            <span
                              key={oIdx}
                              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-700/90 text-amber-200 border border-slate-600"
                            >
                              {cleanKitchenOptionValue(opt.optionName)}
                            </span>
                          ))}
                        </div>
                      )
                    )}

                    {/* Observación libre de cocina (ej: SIN CEBOLLA, A PUNTO) */}
                    {!hasBreakdown && item.lineComment && (
                      <div className="mt-1.5 px-2 py-1 rounded-lg bg-amber-950/80 border border-amber-400/80 text-amber-200 text-[11px] font-black inline-flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="uppercase tracking-wide">{item.lineComment}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Botón para expandir cuando en vista compacta hay más ítems */}
        {hiddenItemsCount > 0 && onOpenDetail && (
          <button
            type="button"
            onClick={() => onOpenDetail(batch)}
            className="w-full py-1.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-black text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Ver detalle completo (+{hiddenItemsCount} más)</span>
          </button>
        )}

        {/* Nota general de comanda */}
        {batch.generalNotes && (
          <div className="px-2.5 py-1.5 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-200 text-[11px]">
            <span className="font-black uppercase text-[9px] text-amber-400 mr-1.5">Nota:</span>
            <span className="italic font-medium">{batch.generalNotes}</span>
          </div>
        )}
      </div>

      {/* 3. PIE DE TARJETA CON BOTÓN TÁCTIL PRINCIPAL */}
      <div
        className={`${
          isCompact ? 'p-2' : 'p-2.5'
        } bg-slate-800/95 border-t border-slate-700 flex items-center gap-2 shrink-0`}
      >
        {batch.status === 'Pendiente' ? (
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onStart(batch)}
            className={`w-full ${
              isCompact ? 'py-2 text-xs' : 'py-2.5 text-sm'
            } bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 active:scale-[0.98] text-slate-950 font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Iniciar Preparación</span>
          </button>
        ) : pendingItemsInPrepCard > 0 ? (
          <>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onStart(batch)}
              className={`flex-1 ${
                isCompact ? 'py-2 text-[11px]' : 'py-2.5 text-xs'
              } bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50`}
              title="Poner en preparación los ítems recién agregados"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Iniciar ({pendingItemsInPrepCard})</span>
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onFinish(batch)}
              className={`flex-1 ${
                isCompact ? 'py-2 text-[11px]' : 'py-2.5 text-xs'
              } bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Lista 🔵</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onFinish(batch)}
            className={`w-full ${
              isCompact ? 'py-2 text-xs' : 'py-2.5 text-sm'
            } bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 active:scale-[0.98] text-white font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Marcar como Lista 🔵</span>
          </button>
        )}
      </div>
    </div>
  );
};
