import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, CloudUpload, AlertTriangle } from 'lucide-react';
import { offlineSyncService, OfflineStatusState } from '../../services/offlineSyncService';

interface OfflineSyncBannerProps {
  dark?: boolean;
  className?: string;
}

export const OfflineSyncBanner: React.FC<OfflineSyncBannerProps> = ({
  dark = false,
  className = '',
}) => {
  const [status, setStatus] = useState<OfflineStatusState>(() =>
    offlineSyncService.getStatus()
  );

  useEffect(() => {
    return offlineSyncService.subscribeStatus(setStatus);
  }, []);

  if (status.isOnline && status.pendingCount === 0 && !status.isSyncing && !status.lastError) {
    return null;
  }

  const handleManualSync = async () => {
    await offlineSyncService.probeAndSync();
  };

  if (status.isSyncing) {
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold ${
          dark
            ? 'bg-sky-950/90 border-sky-500/50 text-sky-100'
            : 'bg-sky-50 border-sky-200 text-sky-900'
        } ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <RefreshCw className="w-4 h-4 animate-spin text-sky-500 shrink-0" />
          <span>
            Conectividad detectada · Enviando lote de{' '}
            <strong>{status.pendingCount}</strong>{' '}
            {status.pendingCount === 1 ? 'cambio' : 'cambios'} a Supabase...
          </span>
        </div>
      </div>
    );
  }

  if (!status.isOnline) {
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold ${
          dark
            ? 'bg-amber-950/90 border-amber-500/60 text-amber-100'
            : 'bg-amber-50 border-amber-300 text-amber-950'
        } ${className}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
          <div className="min-w-0">
            <span className="font-extrabold">Sin conexión · Memoria local activa.</span>{' '}
            <span className={dark ? 'text-amber-200/90' : 'text-amber-800'}>
              {status.pendingCount > 0
                ? `${status.pendingCount} ${status.pendingCount === 1 ? 'cambio preguardado' : 'cambios preguardados'} en lote (se enviará automáticamente al volver internet).`
                : 'Comandas y Monitor de Cocina siguen operativos en memoria local.'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleManualSync}
          className={`px-3 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
            dark
              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              : 'bg-amber-600 text-white hover:bg-amber-700'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Verificar conexión</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold ${
        dark
          ? 'bg-indigo-950/90 border-indigo-500/60 text-indigo-100'
          : 'bg-indigo-50 border-indigo-200 text-indigo-950'
      } ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {status.lastError ? (
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
        ) : (
          <CloudUpload className="w-4 h-4 text-indigo-500 shrink-0" />
        )}
        <div className="min-w-0">
          <span className="font-extrabold">
            {status.pendingCount}{' '}
            {status.pendingCount === 1
              ? 'cambio preguardado pendiente'
              : 'cambios preguardados pendientes'}
          </span>
          {status.lastError && (
            <span className={`ml-1.5 ${dark ? 'text-amber-200' : 'text-amber-700'}`}>
              ({status.lastError})
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={handleManualSync}
        className={`px-3 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
          dark
            ? 'bg-indigo-500 text-white hover:bg-indigo-400'
            : 'bg-indigo-600 text-white hover:bg-indigo-700'
        }`}
      >
        <CloudUpload className="w-3.5 h-3.5" />
        <span>Enviar lote ahora</span>
      </button>
    </div>
  );
};
