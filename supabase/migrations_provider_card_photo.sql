-- ====================================================================
-- MIGRACIÓN: FOTO VISUAL PARA TARJETAS DE PROVEEDORES (TABLERO SEMANAL)
-- Ejecutar este script en el SQL Editor de Supabase
-- ====================================================================

ALTER TABLE IF EXISTS public.providers
  ADD COLUMN IF NOT EXISTS logo_url TEXT;

COMMENT ON COLUMN public.providers.logo_url IS
  'URL o imagen de portada visual para la tarjeta del proveedor en el Tablero Semanal de Pedidos';
