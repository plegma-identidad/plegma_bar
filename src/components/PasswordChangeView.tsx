import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Eye, EyeOff, Loader2, AlertCircle, LockKeyhole, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import plegmaLogo from '../assets/logo-plegma.png';

interface PasswordChangeViewProps {
  mode: 'first-login' | 'recovery';
}

export const PasswordChangeView: React.FC<PasswordChangeViewProps> = ({ mode }) => {
  const { appUser, completePasswordChange, logout } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRecovery = mode === 'recovery';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden. Verificá ambos campos.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await completePasswordChange(newPassword);
      if (!res.success) {
        setError(res.error || 'No se pudo actualizar la contraseña.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      key="password-change-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25 } }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="min-h-screen w-full bg-[#f8fafc] flex flex-col items-center justify-center px-4 py-10 font-sans antialiased"
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[460px] flex flex-col items-center"
      >
        <div className="mb-5 flex justify-center">
          <img
            src={plegmaLogo}
            alt="PLEGMA"
            className="h-[64px] sm:h-[74px] w-auto object-contain select-none"
            draggable={false}
          />
        </div>

        <h1 className="text-[22px] sm:text-[25px] font-bold tracking-tight text-[#252f3f] text-center">
          {isRecovery ? 'Restablecer contraseña' : 'Creá tu contraseña personal'}
        </h1>

        <p className="text-[13px] text-[#526075] text-center mt-2 mb-7 max-w-sm leading-relaxed">
          {isRecovery
            ? 'Ingresá una nueva contraseña segura para volver a acceder a tu cuenta.'
            : `Hola ${appUser?.name?.split(' ')[0] || ''}, estás ingresando con una contraseña temporal. Elegí tu contraseña definitiva para continuar.`}
        </p>

        <div className="w-full bg-white rounded-[14px] border border-[#dce3ec] shadow-[0_6px_24px_rgba(15,23,42,0.05)] px-7 py-8 sm:px-9 sm:py-9">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 mb-6">
            <LockKeyhole className="w-4 h-4 text-[#e84b73] shrink-0" />
            <span className="truncate">{appUser?.email}</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Nueva contraseña */}
            <div>
              <label
                htmlFor="new-password"
                className="block text-[11px] font-bold tracking-[0.06em] text-[#526075] uppercase mb-2"
              >
                NUEVA CONTRASEÑA
                <span className="text-[#e84b73] ml-1">*</span>
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Mínimo 6 caracteres"
                  autoComplete="new-password"
                  autoFocus
                  disabled={isSubmitting}
                  required
                  className="w-full h-[46px] pl-4 pr-11 rounded-[10px] border border-[#cbd5e1] bg-white text-[15px] text-[#1e293b] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#e84b73] focus:ring-2 focus:ring-[#e84b73]/20 disabled:bg-slate-50 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#94a3b8] hover:text-[#475569] cursor-pointer"
                >
                  {showNew ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                </button>
              </div>
            </div>

            {/* Confirmar contraseña */}
            <div>
              <label
                htmlFor="confirm-password"
                className="block text-[11px] font-bold tracking-[0.06em] text-[#526075] uppercase mb-2"
              >
                CONFIRMAR CONTRASEÑA
                <span className="text-[#e84b73] ml-1">*</span>
              </label>
              <div className="relative">
                <input
                  id="confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Repetí tu nueva contraseña"
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  required
                  className="w-full h-[46px] pl-4 pr-11 rounded-[10px] border border-[#cbd5e1] bg-white text-[15px] text-[#1e293b] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#e84b73] focus:ring-2 focus:ring-[#e84b73]/20 disabled:bg-slate-50 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#94a3b8] hover:text-[#475569] cursor-pointer"
                >
                  {showConfirm ? (
                    <EyeOff className="w-[18px] h-[18px]" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
            </div>

            {/* Error */}
            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  key="pwd-error"
                  initial={{ opacity: 0, y: -6, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -6, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-700 text-[13px] leading-snug">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#e84b73]" />
                    <span>{error}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 px-6 h-[42px] rounded-[11px] bg-[#e84b73] hover:bg-[#d83c65] active:bg-[#c53057] text-white text-[13px] font-bold tracking-[0.04em] uppercase shadow-[0_4px_14px_rgba(232,75,115,0.34)] disabled:opacity-70 transition-all cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>GUARDANDO...</span>
                  </>
                ) : (
                  <span>GUARDAR Y CONTINUAR</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => logout()}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Salir</span>
              </button>
            </div>
          </form>
        </div>
      </motion.div>
    </motion.div>
  );
};
