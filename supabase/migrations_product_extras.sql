-- ============================================================================
-- PLEGMA — Migración Extras & Acompañamientos por Producto de Carta
-- Agrega la columna JSONB `extra_groups` en `public.sale_products` para guardar
-- grupos de opciones y extras propios de cada producto (con o sin costo extra).
-- Script 100% idempotente (puede re-ejecutarse sin errores ni pérdida de datos).
-- ============================================================================

ALTER TABLE public.sale_products
  ADD COLUMN IF NOT EXISTS extra_groups JSONB NOT NULL DEFAULT '[]'::jsonb;
