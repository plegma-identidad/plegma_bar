import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import plegmaLogo from '../assets/logo-plegma.png';

export const LoginView: React.FC = () => {
  const { login, authError } = useAuth();
  const [viewMode, setViewMode] = useState<'login' | 'forgot'>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (authError) {
      setLocalError(authError);
    }
  }, [authError]);

  const handleSubmitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLocalError('Ingresá tu correo electrónico y contraseña.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await login(trimmedEmail, password);
      if (!result.success) {
        setLocalError(result.error || 'No se pudo iniciar sesión.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetSuccessMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setLocalError('Ingresá tu correo electrónico para enviarte el enlace de recuperación.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authService.sendPasswordResetEmail(trimmedEmail);
      if (!res.success) {
        setLocalError(res.error || 'No se pudo enviar el correo de recuperación.');
      } else {
        setResetSuccessMessage(
          `Enviamos un enlace de recuperación a ${trimmedEmail}. Revisá tu bandeja de entrada (o Spam) para crear tu nueva contraseña.`
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      key="login-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25, ease: 'easeInOut' } }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className="min-h-screen w-full bg-[#f8fafc] flex flex-col items-center justify-center px-4 py-10 font-sans antialiased selection:bg-[#e84b73]/20 selection:text-[#252f3f]"
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[460px] flex flex-col items-center"
      >
        {/* Logo PLEGMA */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="mb-6 flex justify-center"
        >
          <img
            src={plegmaLogo}
            alt="PLEGMA"
            className="h-[68px] sm:h-[78px] w-auto object-contain select-none"
            draggable={false}
          />
        </motion.div>

        {/* Título */}
        <motion.h1
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="text-[24px] sm:text-[27px] font-bold tracking-tight text-[#252f3f] text-center mb-8"
        >
          {viewMode === 'login' ? 'Inicia sesión en tu cuenta' : 'Recuperar contraseña'}
        </motion.h1>

        {/* Tarjeta del formulario */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="w-full bg-white rounded-[14px] border border-[#dce3ec] shadow-[0_6px_24px_rgba(15,23,42,0.05)] px-7 py-8 sm:px-9 sm:py-9"
        >
          <AnimatePresence mode="wait">
            {viewMode === 'login' ? (
              <motion.form
                key="form-login"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleSubmitLogin}
                className="space-y-6"
                noValidate
              >
                {/* Correo Electrónico */}
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-[11px] font-bold tracking-[0.06em] text-[#526075] uppercase mb-2"
                  >
                    CORREO ELECTRÓNICO
                    <span className="text-[#e84b73] ml-1">*</span>
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Correo Electrónico"
                    autoComplete="email"
                    autoFocus
                    disabled={isSubmitting}
                    required
                    className="w-full h-[46px] px-4 rounded-[10px] border border-[#cbd5e1] bg-white text-[15px] text-[#1e293b] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#e84b73] focus:ring-2 focus:ring-[#e84b73]/20 disabled:bg-slate-50 disabled:opacity-70 transition"
                  />
                </div>

                {/* Contraseña */}
                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[11px] font-bold tracking-[0.06em] text-[#526075] uppercase mb-2"
                  >
                    CONTRASEÑA
                    <span className="text-[#e84b73] ml-1">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="Contraseña"
                      autoComplete="current-password"
                      disabled={isSubmitting}
                      required
                      className="w-full h-[46px] pl-4 pr-11 rounded-[10px] border border-[#cbd5e1] bg-white text-[15px] text-[#1e293b] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#e84b73] focus:ring-2 focus:ring-[#e84b73]/20 disabled:bg-slate-50 disabled:opacity-70 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      disabled={isSubmitting}
                      tabIndex={-1}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#94a3b8] hover:text-[#475569] transition cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-[18px] h-[18px]" strokeWidth={1.8} />
                      ) : (
                        <Eye className="w-[18px] h-[18px]" strokeWidth={1.8} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Mensaje de error */}
                <AnimatePresence mode="wait">
                  {localError && (
                    <motion.div
                      key="login-error"
                      initial={{ opacity: 0, y: -6, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: 'auto' }}
                      exit={{ opacity: 0, y: -6, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-700 text-[13px] leading-snug">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#e84b73]" />
                        <span>{localError}</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Botón Iniciar Sesión + Olvidaste tu contraseña */}
                <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 min-w-[148px] h-[42px] px-6 rounded-[11px] bg-[#e84b73] hover:bg-[#d83c65] active:bg-[#c53057] text-white text-[13px] font-bold tracking-[0.04em] uppercase shadow-[0_4px_14px_rgba(232,75,115,0.34)] hover:shadow-[0_6px_18px_rgba(232,75,115,0.42)] disabled:opacity-70 disabled:cursor-not-allowed transition-all duration-150 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>INGRESANDO...</span>
                      </>
                    ) : (
                      <span>INICIAR SESIÓN</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setResetSuccessMessage(null);
                      setViewMode('forgot');
                    }}
                    className="text-xs font-semibold text-[#64748b] hover:text-[#e84b73] transition cursor-pointer"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
              </motion.form>
            ) : (
              <motion.form
                key="form-forgot"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleSubmitForgot}
                className="space-y-5"
                noValidate
              >
                <p className="text-[13px] text-[#526075] leading-relaxed">
                  Ingresá tu correo electrónico registrado y te enviaremos un enlace para crear una nueva contraseña.
                </p>

                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-[11px] font-bold tracking-[0.06em] text-[#526075] uppercase mb-2"
                  >
                    CORREO ELECTRÓNICO
                    <span className="text-[#e84b73] ml-1">*</span>
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Correo Electrónico"
                    autoComplete="email"
                    autoFocus
                    disabled={isSubmitting}
                    required
                    className="w-full h-[46px] px-4 rounded-[10px] border border-[#cbd5e1] bg-white text-[15px] text-[#1e293b] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#e84b73] focus:ring-2 focus:ring-[#e84b73]/20 disabled:bg-slate-50 transition"
                  />
                </div>

                {localError && (
                  <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-700 text-[13px] leading-snug">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#e84b73]" />
                    <span>{localError}</span>
                  </div>
                )}

                {resetSuccessMessage && (
                  <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] leading-snug">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <span>{resetSuccessMessage}</span>
                  </div>
                )}

                <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 px-5 h-[42px] rounded-[11px] bg-[#e84b73] hover:bg-[#d83c65] text-white text-[13px] font-bold tracking-[0.04em] uppercase shadow-[0_4px_14px_rgba(232,75,115,0.34)] disabled:opacity-70 transition cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>ENVIANDO...</span>
                      </>
                    ) : (
                      <span>ENVIAR ENLACE</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setResetSuccessMessage(null);
                      setViewMode('login');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748b] hover:text-[#1e293b] transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Volver al login</span>
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
