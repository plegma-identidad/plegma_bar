import React from 'react';
import { motion } from 'motion/react';
import { Building2, MapPin, Globe, ArrowRight, LogOut, UserCheck, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCenters } from '../context/CenterContext';
import plegmaLogo from '../assets/logo-plegma.png';

export const CenterSelectorView: React.FC = () => {
  const { appUser, logout } = useAuth();
  const { organization, accessibleCenters, canUseConsolidatedView, selectCenter } = useCenters();

  const firstName = appUser?.name?.trim().split(' ')[0] || 'Usuario';

  return (
    <motion.div
      key="center-selector-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="min-h-screen w-full bg-[#f8fafc] flex flex-col items-center justify-center px-4 py-10 font-sans antialiased"
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-3xl flex flex-col items-center"
      >
        <div className="mb-5 flex justify-center">
          <img
            src={plegmaLogo}
            alt="PLEGMA"
            className="h-[62px] sm:h-[72px] w-auto object-contain select-none"
            draggable={false}
          />
        </div>

        {organization && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 shadow-2xs text-[11px] font-bold text-slate-600 mb-3">
            <Building2 className="w-3.5 h-3.5 text-[#e84b73]" />
            <span>{organization.tradeName || organization.legalName}</span>
          </span>
        )}

        <h1 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#252f3f] text-center">
          Hola {firstName}, ¿en qué concesión vas a trabajar?
        </h1>

        <p className="text-[13px] text-[#526075] text-center mt-2 mb-8 max-w-md leading-relaxed">
          Seleccioná el centro operativo antes de ingresar para filtrar correctamente la operación, caja y stock.
        </p>

        {accessibleCenters.length === 0 ? (
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#dce3ec] p-8 shadow-sm text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-[#e84b73] flex items-center justify-center mx-auto border border-rose-100">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-slate-900">Sin concesiones asignadas</h2>
              <p className="text-xs text-slate-500">
                Tu usuario ({appUser?.email}) no tiene ninguna concesión activa asignada. Contactá al administrador.
              </p>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        ) : (
          <div className="w-full space-y-4">
            {/* Opción Vista Consolidada (solo para Dueño / Admin con all_centers_access) */}
            {canUseConsolidatedView && (
              <button
                type="button"
                onClick={() => selectCenter('ALL')}
                className="w-full text-left bg-slate-900 hover:bg-slate-800 text-white rounded-2xl border border-slate-800 p-5 shadow-md hover:shadow-lg transition-all flex items-center justify-between gap-4 group cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#e84b73]/20 border border-[#e84b73]/40 text-[#ff7096] flex items-center justify-center shrink-0">
                    <Globe className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-base tracking-tight">
                        Vista Consolidada — Todas las Concesiones
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#e84b73] text-white text-[10px] font-bold uppercase">
                        {accessibleCenters.length} centros
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      Monitoreo global de la razón social madre. Podrás cambiar a cualquier concesión individual desde la barra superior.
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-white group-hover:translate-x-1 transition shrink-0" />
              </button>
            )}

            {/* Grilla de Concesiones Asignadas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {accessibleCenters.map((center) => (
                <button
                  key={center.id}
                  type="button"
                  onClick={() => selectCenter(center.id)}
                  className="text-left bg-white hover:border-[#e84b73] rounded-2xl border border-[#dce3ec] p-5 shadow-[0_4px_16px_rgba(15,23,42,0.04)] hover:shadow-[0_8px_24px_rgba(232,75,115,0.12)] transition-all flex flex-col justify-between gap-4 group cursor-pointer"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-50 text-[#e84b73] border border-rose-100 font-mono text-[11px] font-bold">
                        {center.code}
                      </span>
                      <MapPin className="w-4 h-4 text-slate-300 group-hover:text-[#e84b73] transition" />
                    </div>

                    <div>
                      <h3 className="font-extrabold text-slate-900 text-base group-hover:text-[#e84b73] transition">
                        {center.name}
                      </h3>
                      {center.address && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-1">{center.address}</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium flex items-center gap-1.5 truncate">
                      {center.managerName ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{center.managerName}</span>
                        </>
                      ) : (
                        <span>Centro operativo activo</span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#e84b73] shrink-0">
                      <span>Ingresar</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                    </span>
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-4 flex justify-center">
              <button
                type="button"
                onClick={() => logout()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar sesión ({appUser?.email})</span>
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};
