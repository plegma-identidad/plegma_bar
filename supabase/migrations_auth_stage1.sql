-- ============================================================================
-- PLEGMA GASTRO — ETAPA 1: AUTENTICACIÓN SUPABASE + SUPERUSUARIO INICIAL
-- + ESTRUCTURA BASE PARA ROLES Y PERFILES (ETAPA 2)
-- Script idempotente: se puede ejecutar más de una vez sin errores.
-- ============================================================================

-- 1. Tablas de Seguridad (Roles y Perfiles por módulo — base para Etapa 2)
CREATE TABLE IF NOT EXISTS public.security_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.security_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES public.security_roles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    module_access JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (role_id, name)
);

-- 2. Columnas adicionales en public.app_users
ALTER TABLE IF EXISTS public.app_users
    ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_superadmin BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES public.security_profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS extra_module_permissions JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_app_users_auth_user_id ON public.app_users(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_app_users_lower_email ON public.app_users(lower(email));

-- 3. RLS en tablas de seguridad y usuarios (solo usuarios autenticados)
ALTER TABLE public.security_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir acceso autenticado security_roles" ON public.security_roles;
CREATE POLICY "Permitir acceso autenticado security_roles"
    ON public.security_roles FOR ALL TO authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso autenticado security_profiles" ON public.security_profiles;
CREATE POLICY "Permitir acceso autenticado security_profiles"
    ON public.security_profiles FOR ALL TO authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso autenticado app_users" ON public.app_users;
CREATE POLICY "Permitir acceso autenticado app_users"
    ON public.app_users FOR ALL TO authenticated
    USING (true) WITH CHECK (true);

-- 4. Semilla de Rol y Perfil Super Administrador
INSERT INTO public.security_roles (name, description)
VALUES ('Administrador', 'Acceso integral y administración general del sistema')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.security_profiles (role_id, name, description, module_access)
SELECT
    r.id,
    'Super Administrador',
    'Acceso total (ver y editar) a todas las visualizaciones de la aplicación',
    '{
      "kanban": "edit",
      "items": "edit",
      "producciones": "edit",
      "ventas_carta": "edit",
      "ventas_combos": "edit",
      "ventas_pedidos": "edit",
      "cocina_kds": "edit",
      "ventas_caja": "edit",
      "ventas_cc": "edit",
      "ventas_reservas": "edit",
      "sales_config": "edit",
      "inbox": "edit",
      "gastos": "edit",
      "dashboard": "edit",
      "audit": "edit",
      "rrhh-empleados": "edit",
      "rrhh-marcacion": "edit",
      "rrhh-adelantos": "edit",
      "rrhh-liquidaciones": "edit",
      "maestros-clientes": "edit",
      "maestros-proveedores": "edit",
      "maestros-usuarios": "edit",
      "maestros-depositos": "edit",
      "maestros-cuentas": "edit",
      "maestros-branding": "edit"
    }'::jsonb
FROM public.security_roles r
WHERE r.name = 'Administrador'
ON CONFLICT (role_id, name) DO NOTHING;

-- 5. Alta / Vinculación automática del Superusuario inicial: admin@plegma.com
DO $$
DECLARE
    v_auth_id UUID;
    v_profile_id UUID;
BEGIN
    SELECT id INTO v_auth_id
    FROM auth.users
    WHERE lower(email) = 'admin@plegma.com'
    LIMIT 1;

    SELECT sp.id INTO v_profile_id
    FROM public.security_profiles sp
    JOIN public.security_roles sr ON sr.id = sp.role_id
    WHERE sr.name = 'Administrador' AND sp.name = 'Super Administrador'
    LIMIT 1;

    IF v_auth_id IS NULL THEN
        RAISE WARNING 'No se encontró admin@plegma.com en auth.users. Verificá que el usuario exista en Authentication -> Users.';
    END IF;

    INSERT INTO public.app_users (
        auth_user_id,
        dni,
        name,
        email,
        profile_id,
        profile_name,
        role,
        status,
        is_superadmin,
        custom_permissions,
        extra_module_permissions
    )
    VALUES (
        v_auth_id,
        '00000000',
        'Super Administrador',
        'admin@plegma.com',
        v_profile_id,
        'Super Administrador',
        'admin',
        'Activo',
        true,
        '{"canCreate": true, "canEdit": true, "canDelete": true, "canInlineCreate": true, "canApprovePayment": true, "canManageUsers": true}'::jsonb,
        '{}'::jsonb
    )
    ON CONFLICT (email) DO UPDATE SET
        auth_user_id = COALESCE(EXCLUDED.auth_user_id, public.app_users.auth_user_id),
        profile_id = COALESCE(EXCLUDED.profile_id, public.app_users.profile_id),
        profile_name = 'Super Administrador',
        role = 'admin',
        status = 'Activo',
        is_superadmin = true,
        custom_permissions = EXCLUDED.custom_permissions;
END $$;

-- 6. Permisos de acceso API y recarga inmediata de caché de PostgREST
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.security_roles TO authenticated, service_role;
GRANT ALL ON TABLE public.security_profiles TO authenticated, service_role;
GRANT ALL ON TABLE public.app_users TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
