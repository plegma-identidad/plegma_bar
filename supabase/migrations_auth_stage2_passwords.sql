-- ============================================================================
-- PLEGMA GASTRO — FLUJO DE CONTRASEÑAS TEMPORALES Y RENOVACIÓN OBLIGATORIA
-- Script idempotente: se puede ejecutar más de una vez sin errores.
-- ============================================================================

ALTER TABLE IF EXISTS public.app_users
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;

-- Asegurar que el superusuario inicial no pida cambio obligatorio
UPDATE public.app_users
SET must_change_password = false
WHERE lower(email) = 'admin@plegma.com';

-- Recargar caché de PostgREST
NOTIFY pgrst, 'reload schema';
