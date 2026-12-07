import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Users,
  Layers,
  Briefcase,
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Check,
  X,
  Search,
  Sparkles,
  Loader2,
  Info,
  Crown,
  Copy,
  RefreshCw,
  KeyRound,
  Mail,
  MapPin,
  Globe,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { centerCarouselItem } from '../../lib/carouselScroll';
import { useAuth } from '../../context/AuthContext';
import { useCenters } from '../../context/CenterContext';
import { authService, generateTemporaryPassword } from '../../services/authService';
import { securityService } from '../../services/securityService';
import { CenterAssignmentPicker } from '../centers/CenterAssignmentPicker';
import {
  APP_MODULES,
  APP_MODULE_SECTIONS,
  createEmptyProfileAccess,
  getModuleLabel,
} from '../../data/appModules';
import {
  AppModuleKey,
  AppUser,
  ProfileModuleLevel,
  SecurityProfile,
  SecurityRole,
  UserExtraModuleLevel,
} from '../../types';

interface SecurityManagementViewProps {
  initialTab?: 'usuarios' | 'perfiles' | 'roles';
}

const PROFILE_LEVEL_OPTIONS: {
  value: ProfileModuleLevel;
  label: string;
  activeClass: string;
}[] = [
  {
    value: 'none',
    label: 'Oculto',
    activeClass: 'bg-slate-700 text-white border-slate-700',
  },
  {
    value: 'view',
    label: 'Ver',
    activeClass: 'bg-sky-600 text-white border-sky-600',
  },
  {
    value: 'edit',
    label: 'Ver y Editar',
    activeClass: 'bg-emerald-600 text-white border-emerald-600',
  },
];

const EXTRA_LEVEL_OPTIONS: {
  value: UserExtraModuleLevel;
  label: string;
  badgeClass: string;
}[] = [
  {
    value: 'view',
    label: 'Ver',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  {
    value: 'create',
    label: 'Crear',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  {
    value: 'edit',
    label: 'Ver y Editar',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
];

export const SecurityManagementView: React.FC<SecurityManagementViewProps> = ({
  initialTab = 'usuarios',
}) => {
  const { users, addUser, updateUser, deleteUser, showToast } = useApp();
  const { appUser: currentAuthUser, canEditModule, canCreateModule, refreshProfile } = useAuth();
  const { organization, allCenters, activeCenterId } = useCenters();

  const canManage = Boolean(currentAuthUser?.isSuperAdmin || canEditModule('maestros-usuarios'));
  const canCreate = Boolean(canManage || canCreateModule('maestros-usuarios'));

  const [activeTab, setActiveTab] = useState<'usuarios' | 'perfiles' | 'roles'>(initialTab);
  const [roles, setRoles] = useState<SecurityRole[]>([]);
  const [profiles, setProfiles] = useState<SecurityProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRoleId, setFilterRoleId] = useState<string>('all');

  // Modal Role
  const [roleModal, setRoleModal] = useState<{
    isOpen: boolean;
    id?: string;
    name: string;
    description: string;
    saving: boolean;
  }>({ isOpen: false, name: '', description: '', saving: false });

  // Modal Profile
  const [profileModal, setProfileModal] = useState<{
    isOpen: boolean;
    id?: string;
    roleId: string;
    name: string;
    description: string;
    moduleAccess: Record<AppModuleKey, ProfileModuleLevel>;
    saving: boolean;
  }>({
    isOpen: false,
    roleId: '',
    name: '',
    description: '',
    moduleAccess: createEmptyProfileAccess('none'),
    saving: false,
  });

  // Modal User
  const [userModal, setUserModal] = useState<{
    isOpen: boolean;
    isNew: boolean;
    id: string;
    dni: string;
    name: string;
    email: string;
    phone: string;
    status: 'Activo' | 'Inactivo';
    isSuperAdmin: boolean;
    selectedRoleId: string;
    profileId: string;
    extraModulePermissions: Partial<Record<AppModuleKey, UserExtraModuleLevel>>;
    pendingExtraModule: AppModuleKey | '';
    pendingExtraLevel: UserExtraModuleLevel;
    tempPassword: string;
    createInAuth: boolean;
    mustChangePassword: boolean;
    allCentersAccess: boolean;
    assignedCenterIds: string[];
    saving: boolean;
  }>({
    isOpen: false,
    isNew: true,
    id: '',
    dni: '',
    name: '',
    email: '',
    phone: '',
    status: 'Activo',
    isSuperAdmin: false,
    selectedRoleId: '',
    profileId: '',
    extraModulePermissions: {},
    pendingExtraModule: '',
    pendingExtraLevel: 'view',
    tempPassword: '',
    createInAuth: true,
    mustChangePassword: true,
    allCentersAccess: false,
    assignedCenterIds: [],
    saving: false,
  });

  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    tempPassword: string;
    needsEmailConfirmation?: boolean;
  } | null>(null);
  const [copiedFlag, setCopiedFlag] = useState<'temp' | 'summary' | null>(null);
  const [sendingResetId, setSendingResetId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadSecurityCatalog = async () => {
    setIsLoading(true);
    try {
      const [fetchedRoles, fetchedProfiles] = await Promise.all([
        securityService.getRoles(),
        securityService.getProfiles(),
      ]);
      setRoles(fetchedRoles);
      setProfiles(fetchedProfiles);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSecurityCatalog();
  }, []);

  const profilesById = useMemo(() => {
    const map = new Map<string, SecurityProfile>();
    profiles.forEach((p) => map.set(p.id, p));
    return map;
  }, [profiles]);

  const rolesById = useMemo(() => {
    const map = new Map<string, SecurityRole>();
    roles.forEach((r) => map.set(r.id, r));
    return map;
  }, [roles]);

  // ------------------------------------------------------------------
  // HANDLERS: ROLES
  // ------------------------------------------------------------------
  const openRoleModal = (role?: SecurityRole) => {
    setRoleModal({
      isOpen: true,
      id: role?.id,
      name: role?.name || '',
      description: role?.description || '',
      saving: false,
    });
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleModal.name.trim()) {
      showToast('Ingresá un nombre para el rol.', 'warning');
      return;
    }

    setRoleModal((prev) => ({ ...prev, saving: true }));
    const res = await securityService.saveRole({
      id: roleModal.id,
      name: roleModal.name,
      description: roleModal.description,
    });

    if (res.error || !res.data) {
      showToast(res.error || 'No se pudo guardar el rol.', 'danger');
      setRoleModal((prev) => ({ ...prev, saving: false }));
      return;
    }

    showToast(
      roleModal.id ? `Rol "${res.data.name}" actualizado.` : `Rol "${res.data.name}" creado.`,
      'success'
    );
    setRoleModal({ isOpen: false, name: '', description: '', saving: false });
    await loadSecurityCatalog();
  };

  const handleDeleteRole = async (role: SecurityRole) => {
    const linkedProfiles = profiles.filter((p) => p.roleId === role.id);
    const confirmMsg =
      linkedProfiles.length > 0
        ? `El rol "${role.name}" tiene ${linkedProfiles.length} perfil(es) asociados que también se eliminarán. ¿Confirmás eliminarlo?`
        : `¿Confirmás eliminar el rol "${role.name}"?`;

    if (!window.confirm(confirmMsg)) return;

    const res = await securityService.deleteRole(role.id);
    if (!res.success) {
      showToast(res.error || 'No se pudo eliminar el rol.', 'danger');
      return;
    }
    showToast(`Rol "${role.name}" eliminado.`, 'info');
    await loadSecurityCatalog();
  };

  // ------------------------------------------------------------------
  // HANDLERS: PERFILES
  // ------------------------------------------------------------------
  const openProfileModal = (profile?: SecurityProfile, presetRoleId?: string) => {
    const baseAccess = createEmptyProfileAccess('none');
    if (profile?.moduleAccess) {
      Object.entries(profile.moduleAccess).forEach(([k, v]) => {
        if (v === 'none' || v === 'view' || v === 'edit') {
          baseAccess[k as AppModuleKey] = v;
        }
      });
    }

    setProfileModal({
      isOpen: true,
      id: profile?.id,
      roleId: profile?.roleId || presetRoleId || roles[0]?.id || '',
      name: profile?.name || '',
      description: profile?.description || '',
      moduleAccess: baseAccess,
      saving: false,
    });
  };

  const setProfileModuleLevel = (key: AppModuleKey, level: ProfileModuleLevel) => {
    setProfileModal((prev) => ({
      ...prev,
      moduleAccess: {
        ...prev.moduleAccess,
        [key]: level,
      },
    }));
  };

  const setProfileAllLevel = (level: ProfileModuleLevel) => {
    setProfileModal((prev) => ({
      ...prev,
      moduleAccess: createEmptyProfileAccess(level),
    }));
  };

  const setProfileSectionLevel = (sectionId: string, level: ProfileModuleLevel) => {
    setProfileModal((prev) => {
      const next = { ...prev.moduleAccess };
      APP_MODULES.filter((m) => m.sectionId === sectionId).forEach((m) => {
        next[m.key] = level;
      });
      return { ...prev, moduleAccess: next };
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileModal.roleId) {
      showToast('Seleccioná un Rol al que pertenezca este perfil.', 'warning');
      return;
    }
    if (!profileModal.name.trim()) {
      showToast('Ingresá un nombre para el perfil (ej. Cajero 1).', 'warning');
      return;
    }

    setProfileModal((prev) => ({ ...prev, saving: true }));
    const res = await securityService.saveProfile({
      id: profileModal.id,
      roleId: profileModal.roleId,
      name: profileModal.name,
      description: profileModal.description,
      moduleAccess: profileModal.moduleAccess,
    });

    if (res.error || !res.data) {
      showToast(res.error || 'No se pudo guardar el perfil.', 'danger');
      setProfileModal((prev) => ({ ...prev, saving: false }));
      return;
    }

    showToast(
      profileModal.id
        ? `Perfil "${res.data.name}" actualizado.`
        : `Perfil "${res.data.name}" creado.`,
      'success'
    );
    setProfileModal((prev) => ({ ...prev, isOpen: false, saving: false }));
    await loadSecurityCatalog();

    if (currentAuthUser?.profileId && res.data.id === currentAuthUser.profileId) {
      await refreshProfile();
    }
  };

  const handleDeleteProfile = async (profile: SecurityProfile) => {
    const assignedUsersCount = users.filter((u) => u.profileId === profile.id).length;
    const msg =
      assignedUsersCount > 0
        ? `Hay ${assignedUsersCount} usuario(s) con el perfil "${profile.name}". Si lo eliminás quedarán sin perfil asignado. ¿Continuar?`
        : `¿Confirmás eliminar el perfil "${profile.name}"?`;

    if (!window.confirm(msg)) return;

    const res = await securityService.deleteProfile(profile.id);
    if (!res.success) {
      showToast(res.error || 'No se pudo eliminar el perfil.', 'danger');
      return;
    }
    showToast(`Perfil "${profile.name}" eliminado.`, 'info');
    await loadSecurityCatalog();
  };

  // ------------------------------------------------------------------
  // HANDLERS: USUARIOS + PERMISOS EXTRA INDIVIDUALES
  // ------------------------------------------------------------------
  const openUserModal = (user?: AppUser) => {
    const linkedProfile = user?.profileId ? profilesById.get(user.profileId) : undefined;
    const nonAdminRole = roles.find((r) => r.name.toLowerCase() !== 'administrador');
    const initialRoleId = user
      ? linkedProfile?.roleId || ''
      : nonAdminRole?.id || '';
    const initialProfileId = user
      ? user.profileId || ''
      : initialRoleId
      ? profiles.find((p) => p.roleId === initialRoleId)?.id || ''
      : '';

    const defaultCenterFallback =
      activeCenterId && activeCenterId !== 'ALL'
        ? [activeCenterId]
        : allCenters[0]
        ? [allCenters[0].id]
        : [];

    setUserModal({
      isOpen: true,
      isNew: !user,
      id: user?.id || '',
      dni: user?.dni || '',
      name: user?.name || '',
      email: user?.email || '',
      phone: user?.phone || '',
      status: user?.status || 'Activo',
      isSuperAdmin: Boolean(user?.isSuperAdmin),
      selectedRoleId: initialRoleId,
      profileId: initialProfileId,
      extraModulePermissions: { ...(user?.extraModulePermissions || {}) },
      pendingExtraModule: '',
      pendingExtraLevel: 'view',
      tempPassword: user ? '' : generateTemporaryPassword(10),
      createInAuth: !user,
      mustChangePassword: user ? Boolean(user.mustChangePassword) : true,
      allCentersAccess: user ? Boolean(user.isSuperAdmin || user.allCentersAccess) : false,
      assignedCenterIds: user
        ? user.assignedCenterIds && user.assignedCenterIds.length > 0
          ? user.assignedCenterIds
          : user.defaultCenterId
          ? [user.defaultCenterId]
          : []
        : defaultCenterFallback,
      saving: false,
    });
  };

  const profilesForSelectedRole = useMemo(
    () => profiles.filter((p) => p.roleId === userModal.selectedRoleId),
    [profiles, userModal.selectedRoleId]
  );

  const selectedProfileObj = userModal.profileId
    ? profilesById.get(userModal.profileId)
    : undefined;

  const availableExtraModules = useMemo(() => {
    const currentExtras = userModal.extraModulePermissions || {};
    return APP_MODULES.filter((mod) => {
      if (currentExtras[mod.key]) return false;
      const baseLevel = selectedProfileObj?.moduleAccess?.[mod.key] || 'none';
      // Si el perfil ya da 'edit' (Ver y Editar), no hace falta agregar un extra sobre ese módulo
      return baseLevel !== 'edit';
    });
  }, [userModal.extraModulePermissions, selectedProfileObj]);

  const handleAddExtraPermission = () => {
    if (!userModal.pendingExtraModule) return;
    setUserModal((prev) => ({
      ...prev,
      extraModulePermissions: {
        ...prev.extraModulePermissions,
        [prev.pendingExtraModule as AppModuleKey]: prev.pendingExtraLevel,
      },
      pendingExtraModule: '',
    }));
  };

  const handleUpdateExtraLevel = (key: AppModuleKey, level: UserExtraModuleLevel) => {
    setUserModal((prev) => ({
      ...prev,
      extraModulePermissions: {
        ...prev.extraModulePermissions,
        [key]: level,
      },
    }));
  };

  const handleRemoveExtraPermission = (key: AppModuleKey) => {
    setUserModal((prev) => {
      const next = { ...prev.extraModulePermissions };
      delete next[key];
      return { ...prev, extraModulePermissions: next };
    });
  };

  const handleCopyText = async (text: string, flag: 'temp' | 'summary') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFlag(flag);
      setTimeout(() => setCopiedFlag(null), 2200);
    } catch {
      showToast('No se pudo copiar al portapapeles.', 'warning');
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userModal.name.trim() || !userModal.dni.trim() || !userModal.email.trim()) {
      showToast('Nombre, DNI y Correo Electrónico son obligatorios.', 'warning');
      return;
    }

    if (userModal.isNew && userModal.createInAuth && userModal.tempPassword.trim().length < 6) {
      showToast('La contraseña temporal debe tener al menos 6 caracteres.', 'warning');
      return;
    }

    if (
      !userModal.isSuperAdmin &&
      !userModal.allCentersAccess &&
      allCenters.length > 0 &&
      userModal.assignedCenterIds.length === 0
    ) {
      showToast('Asigná al menos una concesión al usuario (o marcá acceso a todas).', 'warning');
      return;
    }

    const chosenProfile = userModal.profileId ? profilesById.get(userModal.profileId) : undefined;
    const chosenRole = chosenProfile ? rolesById.get(chosenProfile.roleId) : undefined;
    const cleanEmail = userModal.email.trim().toLowerCase();
    const cleanTempPassword = userModal.tempPassword.trim();

    setUserModal((prev) => ({ ...prev, saving: true }));
    try {
      let createdAuthUserId: string | undefined;
      let needsEmailConfirmation = false;

      if (userModal.isNew && userModal.createInAuth) {
        const authRes = await authService.createAuthAccount(
          cleanEmail,
          cleanTempPassword,
          userModal.name.trim()
        );

        if (!authRes.authUserId) {
          showToast(
            authRes.alreadyExists
              ? 'Ese correo electrónico ya tiene una cuenta registrada en el sistema de autenticación.'
              : authRes.error || 'No se pudo crear la cuenta de acceso.',
            'danger'
          );
          setUserModal((prev) => ({ ...prev, saving: false }));
          return;
        }

        createdAuthUserId = authRes.authUserId;
        needsEmailConfirmation = Boolean(authRes.needsEmailConfirmation);
      }

      const effectiveAllCenters = userModal.isSuperAdmin || userModal.allCentersAccess;
      const effectiveCenterIds = effectiveAllCenters ? [] : userModal.assignedCenterIds;

      const payload: AppUser = {
        id: userModal.isNew ? '' : userModal.id,
        authUserId: createdAuthUserId,
        dni: userModal.dni.trim(),
        name: userModal.name.trim(),
        email: cleanEmail,
        phone: userModal.phone.trim() || undefined,
        profileId: chosenProfile?.id,
        profileName: chosenProfile
          ? chosenRole
            ? `${chosenRole.name} — ${chosenProfile.name}`
            : chosenProfile.name
          : userModal.isSuperAdmin
          ? 'Super Administrador'
          : undefined,
        role: userModal.isSuperAdmin ? 'admin' : 'caja',
        assignedRoleIds: [],
        isSuperAdmin: userModal.isSuperAdmin,
        mustChangePassword: userModal.mustChangePassword,
        organizationId: organization?.id,
        allCentersAccess: effectiveAllCenters,
        defaultCenterId: effectiveCenterIds[0] || allCenters[0]?.id,
        assignedCenterIds: effectiveCenterIds,
        status: userModal.status,
        extraModulePermissions: userModal.extraModulePermissions,
      };

      const res: any = userModal.isNew ? await addUser(payload) : await updateUser(payload);
      if (res && res.success) {
        showToast(
          userModal.isNew
            ? `Usuario "${payload.name}" dado de alta.`
            : `Usuario "${payload.name}" actualizado.`,
          'success'
        );
        setUserModal((prev) => ({ ...prev, isOpen: false, saving: false }));

        if (userModal.isNew && userModal.createInAuth) {
          setCreatedCredentials({
            name: payload.name,
            email: payload.email,
            tempPassword: cleanTempPassword,
            needsEmailConfirmation,
          });
        }

        if (
          currentAuthUser &&
          (currentAuthUser.id === payload.id ||
            currentAuthUser.email.toLowerCase() === payload.email)
        ) {
          await refreshProfile();
        }
      } else {
        showToast(
          'Error al guardar el usuario en PLEGMA. Verificá que el DNI y el email no estén duplicados.',
          'danger'
        );
        setUserModal((prev) => ({ ...prev, saving: false }));
      }
    } catch {
      showToast('Error inesperado al guardar el usuario.', 'danger');
      setUserModal((prev) => ({ ...prev, saving: false }));
    }
  };

  const handleSendPasswordReset = async (user: AppUser) => {
    if (
      !window.confirm(
        `¿Enviar un correo a ${user.email} para que ${user.name} pueda restablecer su contraseña?`
      )
    ) {
      return;
    }

    setSendingResetId(user.id);
    try {
      const res = await authService.sendPasswordResetEmail(user.email);
      if (res.success) {
        showToast(`Correo de restablecimiento enviado a ${user.email}.`, 'success');
      } else {
        showToast(res.error || 'No se pudo enviar el correo de recuperación.', 'danger');
      }
    } finally {
      setSendingResetId(null);
    }
  };

  const handleDeleteUser = async (user: AppUser) => {
    if (currentAuthUser && user.id === currentAuthUser.id) {
      showToast('No podés eliminar tu propio usuario mientras estás logueado.', 'warning');
      return;
    }
    if (!window.confirm(`¿Confirmás eliminar al usuario "${user.name}" (${user.email})?`)) return;
    await deleteUser(user.id);
    showToast(`Usuario "${user.name}" eliminado.`, 'info');
  };

  // ------------------------------------------------------------------
  // FILTROS Y CONTADORES
  // ------------------------------------------------------------------
  const countProfileStats = (profile: SecurityProfile) => {
    let edit = 0;
    let view = 0;
    let hidden = 0;
    APP_MODULES.forEach((m) => {
      const lvl = profile.moduleAccess?.[m.key] || 'none';
      if (lvl === 'edit') edit += 1;
      else if (lvl === 'view') view += 1;
      else hidden += 1;
    });
    return { edit, view, hidden };
  };

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.dni.toLowerCase().includes(q) ||
        (u.profileName || '').toLowerCase().includes(q)
    );
  }, [users, searchTerm]);

  const filteredProfiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return profiles.filter((p) => {
      if (filterRoleId !== 'all' && p.roleId !== filterRoleId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.roleName || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [profiles, filterRoleId, searchTerm]);

  const filteredRoles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) => r.name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q)
    );
  }, [roles, searchTerm]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Principal */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-[#e84b73] flex items-center justify-center border border-rose-100">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <span>Usuarios, Roles y Perfiles de Seguridad</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Creá <strong>Roles</strong> (ej. Cajero), armá sus <strong>Perfiles</strong> (ej. Cajero 1) con pantallas Ocultas / Ver / Ver y Editar, y sumá <strong>permisos extra individuales</strong> por usuario.
            </p>
          </div>

          {/* Botón contextual según pestaña */}
          {canCreate && (
            <div className="flex items-center gap-2 w-full lg:w-auto shrink-0">
              {activeTab === 'usuarios' && (
                <button
                  type="button"
                  onClick={() => openUserModal()}
                  className="w-full lg:w-auto justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold shadow-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nuevo Usuario</span>
                </button>
              )}
              {activeTab === 'perfiles' && (
                <button
                  type="button"
                  onClick={() => openProfileModal()}
                  disabled={roles.length === 0}
                  className="w-full lg:w-auto justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] disabled:opacity-50 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nuevo Perfil</span>
                </button>
              )}
              {activeTab === 'roles' && (
                <button
                  type="button"
                  onClick={() => openRoleModal()}
                  className="w-full lg:w-auto justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold shadow-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nuevo Rol</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Pestañas (carrusel horizontal en móvil) + Buscador */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 overflow-x-auto no-scrollbar scroll-smooth w-full sm:w-auto max-w-full">
            <button
              type="button"
              onClick={(e) => {
                setActiveTab('usuarios');
                setSearchTerm('');
                centerCarouselItem(e.currentTarget);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'usuarios'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-[#e84b73]" />
              <span>Usuarios</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700">
                {users.length}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                setActiveTab('perfiles');
                setSearchTerm('');
                centerCarouselItem(e.currentTarget);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'perfiles'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>Perfiles</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700">
                {profiles.length}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                setActiveTab('roles');
                setSearchTerm('');
                centerCarouselItem(e.currentTarget);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'roles'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5 text-amber-600" />
              <span>Roles</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700">
                {roles.length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {activeTab === 'perfiles' && roles.length > 0 && (
              <select
                value={filterRoleId}
                onChange={(e) => setFilterRoleId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#e84b73]"
              >
                <option value="all">Todos los roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    Rol: {r.name}
                  </option>
                ))}
              </select>
            )}

            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  activeTab === 'usuarios'
                    ? 'Buscar usuario, DNI o email...'
                    : activeTab === 'perfiles'
                    ? 'Buscar perfil o rol...'
                    : 'Buscar rol...'
                }
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#e84b73] transition"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#e84b73]" />
          <span>Cargando roles y perfiles desde Supabase...</span>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 1: USUARIOS                                                    */}
      {/* ================================================================== */}
      {!isLoading && activeTab === 'usuarios' && (
        <div className="space-y-4">
          <div className="bg-sky-50/80 border border-sky-200/80 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-sky-900">
            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <p>
              Al dar de alta un usuario, la app genera una <strong>contraseña temporal alfanumérica</strong> y crea su acceso en Supabase Auth automáticamente. En su primer ingreso deberá definir su contraseña personal. Si la olvida luego, podés enviarle el correo de recuperación con el ícono{' '}
              <KeyRound className="w-3.5 h-3.5 inline text-sky-700" /> o desde el login.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Usuario</th>
                    <th className="py-3 px-4">DNI</th>
                    <th className="py-3 px-4">Rol & Perfil Asignado</th>
                    <th className="py-3 px-4">Concesiones</th>
                    <th className="py-3 px-4">Permisos Extra</th>
                    <th className="py-3 px-4">Estado</th>
                    {canManage && <th className="py-3 px-4 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        No se encontraron usuarios.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const prof = u.profileId ? profilesById.get(u.profileId) : undefined;
                      const roleObj = prof ? rolesById.get(prof.roleId) : undefined;
                      const extraEntries = Object.entries(u.extraModulePermissions || {}) as [
                        AppModuleKey,
                        UserExtraModuleLevel
                      ][];

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{u.name}</span>
                              {u.isSuperAdmin && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                  <Crown className="w-3 h-3" />
                                  Superadmin
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">{u.email}</p>
                          </td>

                          <td className="py-3.5 px-4 font-mono text-slate-700">{u.dni}</td>

                          <td className="py-3.5 px-4">
                            {prof ? (
                              <div className="inline-flex items-center gap-1.5 flex-wrap">
                                {roleObj && (
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px] border border-slate-200">
                                    {roleObj.name}
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[11px] border border-indigo-200">
                                  {prof.name}
                                </span>
                              </div>
                            ) : u.isSuperAdmin ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-bold text-[11px] border border-amber-200">
                                Acceso Total
                              </span>
                            ) : (
                              <span className="text-rose-500 font-semibold text-[11px]">
                                Sin perfil asignado
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            {u.isSuperAdmin || u.allCentersAccess ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold">
                                <Globe className="w-3 h-3 text-[#ff7096]" />
                                Todas
                              </span>
                            ) : (u.assignedCenterIds || []).length === 0 ? (
                              <span className="text-rose-500 font-semibold text-[11px]">
                                Sin concesión
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1 max-w-[180px]">
                                {(u.assignedCenterIds || []).map((cid) => {
                                  const cObj = allCenters.find((c) => c.id === cid);
                                  return (
                                    <span
                                      key={cid}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-[#e84b73] border border-rose-100 text-[10px] font-bold"
                                    >
                                      <MapPin className="w-2.5 h-2.5" />
                                      <span>{cObj ? cObj.name : cid.slice(0, 6)}</span>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            {extraEntries.length === 0 ? (
                              <span className="text-slate-400 text-[11px]">Ninguno</span>
                            ) : (
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {extraEntries.slice(0, 3).map(([modKey, lvl]) => {
                                  const opt = EXTRA_LEVEL_OPTIONS.find((o) => o.value === lvl);
                                  return (
                                    <span
                                      key={modKey}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                                        opt?.badgeClass || 'bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      <Sparkles className="w-2.5 h-2.5" />
                                      <span className="truncate max-w-[110px]">
                                        {getModuleLabel(modKey)}
                                      </span>
                                      <span>({opt?.label})</span>
                                    </span>
                                  );
                                })}
                                {extraEntries.length > 3 && (
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                                    +{extraEntries.length - 3} más
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                  u.status === 'Activo'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {u.status}
                              </span>
                              {u.mustChangePassword && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold">
                                  <KeyRound className="w-2.5 h-2.5" />
                                  Clave temporal
                                </span>
                              )}
                            </div>
                          </td>

                          {canManage && (
                            <td className="py-3.5 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleSendPasswordReset(u)}
                                  disabled={sendingResetId === u.id}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 disabled:opacity-40 transition cursor-pointer"
                                  title="Enviar correo para restablecer contraseña"
                                >
                                  {sendingResetId === u.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <KeyRound className="w-4 h-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openUserModal(u)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                                  title="Editar usuario y permisos"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u)}
                                  disabled={currentAuthUser?.id === u.id}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 transition cursor-pointer"
                                  title="Eliminar usuario"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: PERFILES (PLANTILLAS POR ROL)                               */}
      {/* ================================================================== */}
      {!isLoading && activeTab === 'perfiles' && (
        <div className="space-y-4">
          {roles.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">Primero creá al menos un Rol</p>
              <p className="text-xs text-slate-500">
                Por ejemplo: creá el rol "Cajero" y luego creá dentro el perfil "Cajero 1".
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => openRoleModal()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#e84b73] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Crear primer Rol</span>
                </button>
              )}
            </div>
          ) : filteredProfiles.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              No hay perfiles que coincidan con el filtro.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProfiles.map((profile) => {
                const stats = countProfileStats(profile);
                const roleName = profile.roleName || rolesById.get(profile.roleId)?.name || 'Sin rol';
                const assignedCount = users.filter((u) => u.profileId === profile.id).length;

                return (
                  <div
                    key={profile.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold uppercase tracking-wider mb-1.5">
                            Rol: {roleName}
                          </span>
                          <h3 className="font-extrabold text-slate-900 text-base leading-tight">
                            {profile.name}
                          </h3>
                        </div>

                        {canManage && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openProfileModal(profile)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                              title="Editar matriz de visualizaciones"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProfile(profile)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title="Eliminar perfil"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {profile.description && (
                        <p className="text-xs text-slate-500 leading-relaxed">{profile.description}</p>
                      )}

                      {/* Resumen de vistas */}
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="rounded-xl bg-emerald-50 border border-emerald-100 px-2.5 py-2 text-center">
                          <p className="text-base font-black text-emerald-700">{stats.edit}</p>
                          <p className="text-[10px] font-bold text-emerald-700/80">Ver y Editar</p>
                        </div>
                        <div className="rounded-xl bg-sky-50 border border-sky-100 px-2.5 py-2 text-center">
                          <p className="text-base font-black text-sky-700">{stats.view}</p>
                          <p className="text-[10px] font-bold text-sky-700/80">Solo Ver</p>
                        </div>
                        <div className="rounded-xl bg-slate-100 border border-slate-200 px-2.5 py-2 text-center">
                          <p className="text-base font-black text-slate-600">{stats.hidden}</p>
                          <p className="text-[10px] font-bold text-slate-500">Ocultas</p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-semibold">
                        {assignedCount} {assignedCount === 1 ? 'usuario asignado' : 'usuarios asignados'}
                      </span>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => openProfileModal(profile)}
                          className="font-bold text-[#e84b73] hover:text-[#c53057] transition cursor-pointer"
                        >
                          Configurar vistas →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 3: ROLES                                                       */}
      {/* ================================================================== */}
      {!isLoading && activeTab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRoles.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              No hay roles registrados. Creá uno como "Cajero", "Cocina" o "Compras".
            </div>
          ) : (
            filteredRoles.map((role) => {
              const roleProfiles = profiles.filter((p) => p.roleId === role.id);

              return (
                <div
                  key={role.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center">
                          <Briefcase className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-slate-900 text-base">{role.name}</h3>
                          <p className="text-[11px] text-slate-500">
                            {roleProfiles.length}{' '}
                            {roleProfiles.length === 1 ? 'perfil creado' : 'perfiles creados'}
                          </p>
                        </div>
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openRoleModal(role)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                            title="Editar rol"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRole(role)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Eliminar rol"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {role.description && (
                      <p className="text-xs text-slate-500 leading-relaxed">{role.description}</p>
                    )}

                    {/* Perfiles del rol */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {roleProfiles.length === 0 ? (
                        <span className="text-[11px] text-slate-400 italic">
                          Sin perfiles todavía
                        </span>
                      ) : (
                        roleProfiles.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => (canManage ? openProfileModal(p) : undefined)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold transition cursor-pointer"
                          >
                            {p.name}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {canCreate && (
                    <div className="pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => openProfileModal(undefined, role.id)}
                        className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#e84b73]" />
                        <span>Crear perfil en {role.name}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 1: CREAR / EDITAR ROL                                        */}
      {/* ================================================================== */}
      {roleModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 text-base">
                {roleModal.id ? 'Editar Rol' : 'Nuevo Rol'}
              </h3>
              <button
                type="button"
                onClick={() => setRoleModal((p) => ({ ...p, isOpen: false }))}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRole} className="p-6 space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Nombre del Rol <span className="text-[#e84b73]">*</span>
                </label>
                <input
                  type="text"
                  value={roleModal.name}
                  onChange={(e) => setRoleModal((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ej: Cajero, Cocina, Compras, Encargado"
                  required
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73] focus:ring-2 focus:ring-[#e84b73]/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Descripción
                </label>
                <textarea
                  rows={3}
                  value={roleModal.description}
                  onChange={(e) => setRoleModal((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Breve descripción del puesto o área..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73] focus:ring-2 focus:ring-[#e84b73]/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRoleModal((p) => ({ ...p, isOpen: false }))}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={roleModal.saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {roleModal.saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Guardar Rol</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 2: CREAR / EDITAR PERFIL + MATRIZ DE VISUALIZACIONES         */}
      {/* ================================================================== */}
      {profileModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  {profileModal.id ? 'Editar Perfil y Visualizaciones' : 'Nuevo Perfil de Rol'}
                </h3>
                <p className="text-xs text-slate-500">
                  Definí qué pantallas quedan <strong>Ocultas</strong>, en <strong>Solo Ver</strong> o en <strong>Ver y Editar</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModal((p) => ({ ...p, isOpen: false }))}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-6 flex-1">
                {/* Datos generales del perfil */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Rol <span className="text-[#e84b73]">*</span>
                    </label>
                    <select
                      value={profileModal.roleId}
                      onChange={(e) => setProfileModal((p) => ({ ...p, roleId: e.target.value }))}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#e84b73]"
                    >
                      <option value="">Seleccionar rol...</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Nombre del Perfil <span className="text-[#e84b73]">*</span>
                    </label>
                    <input
                      type="text"
                      value={profileModal.name}
                      onChange={(e) => setProfileModal((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Ej: Cajero 1"
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Descripción
                    </label>
                    <input
                      type="text"
                      value={profileModal.description}
                      onChange={(e) =>
                        setProfileModal((p) => ({ ...p, description: e.target.value }))
                      }
                      placeholder="Ej: Caja y comandas turno día"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>
                </div>

                {/* Acciones rápidas globales */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
                  <span className="text-xs font-bold text-slate-700">
                    Matriz de visualizaciones ({APP_MODULES.length} pantallas)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setProfileAllLevel('none')}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-slate-600 cursor-pointer"
                    >
                      Todo Oculto
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileAllLevel('view')}
                      className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 hover:bg-sky-100 text-[11px] font-bold text-sky-700 cursor-pointer"
                    >
                      Todo Ver
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileAllLevel('edit')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-[11px] font-bold text-emerald-700 cursor-pointer"
                    >
                      Todo Ver y Editar
                    </button>
                  </div>
                </div>

                {/* Secciones y módulos */}
                <div className="space-y-4">
                  {APP_MODULE_SECTIONS.map((section) => {
                    const mods = APP_MODULES.filter((m) => m.sectionId === section.id);
                    return (
                      <div
                        key={section.id}
                        className="rounded-xl border border-slate-200 overflow-hidden"
                      >
                        <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold uppercase tracking-wider">
                            {section.label}
                          </span>
                          <div className="flex items-center gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => setProfileSectionLevel(section.id, 'none')}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
                            >
                              Ocultar todo
                            </button>
                            <button
                              type="button"
                              onClick={() => setProfileSectionLevel(section.id, 'view')}
                              className="px-2 py-0.5 rounded bg-sky-900/80 hover:bg-sky-800 text-sky-200 font-semibold cursor-pointer"
                            >
                              Ver todo
                            </button>
                            <button
                              type="button"
                              onClick={() => setProfileSectionLevel(section.id, 'edit')}
                              className="px-2 py-0.5 rounded bg-emerald-900/80 hover:bg-emerald-800 text-emerald-200 font-semibold cursor-pointer"
                            >
                              Editar todo
                            </button>
                          </div>
                        </div>

                        <div className="divide-y divide-slate-100 bg-white">
                          {mods.map((mod) => {
                            const currentVal = profileModal.moduleAccess[mod.key] || 'none';
                            return (
                              <div
                                key={mod.key}
                                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-800">{mod.label}</p>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    {mod.description}
                                  </p>
                                </div>

                                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 shrink-0 self-start sm:self-auto">
                                  {PROFILE_LEVEL_OPTIONS.map((opt) => {
                                    const active = currentVal === opt.value;
                                    return (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => setProfileModuleLevel(mod.key, opt.value)}
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition border cursor-pointer ${
                                          active
                                            ? opt.activeClass
                                            : 'border-transparent text-slate-500 hover:text-slate-800'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/80 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setProfileModal((p) => ({ ...p, isOpen: false }))}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={profileModal.saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {profileModal.saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Guardar Perfil</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 3: CREAR / EDITAR USUARIO + PERFIL + EXTRAS INDIVIDUALES     */}
      {/* ================================================================== */}
      {userModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  {userModal.isNew ? 'Nuevo Usuario' : `Editar Usuario — ${userModal.name}`}
                </h3>
                <p className="text-xs text-slate-500">
                  Asigná su Rol, su Perfil base y, si necesita alguna funcionalidad extra, agregala individualmente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUserModal((p) => ({ ...p, isOpen: false }))}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-6 flex-1">
                {/* 1. Datos básicos */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Nombre Completo <span className="text-[#e84b73]">*</span>
                    </label>
                    <input
                      type="text"
                      value={userModal.name}
                      onChange={(e) => setUserModal((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Ej: Lucas Gómez"
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      DNI <span className="text-[#e84b73]">*</span>
                    </label>
                    <input
                      type="text"
                      value={userModal.dni}
                      onChange={(e) => setUserModal((p) => ({ ...p, dni: e.target.value }))}
                      placeholder="Ej: 35123456"
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Correo Electrónico <span className="text-[#e84b73]">*</span>
                    </label>
                    <input
                      type="email"
                      value={userModal.email}
                      onChange={(e) => setUserModal((p) => ({ ...p, email: e.target.value }))}
                      placeholder="usuario@plegma.com"
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                        Teléfono
                      </label>
                      <input
                        type="text"
                        value={userModal.phone}
                        onChange={(e) => setUserModal((p) => ({ ...p, phone: e.target.value }))}
                        placeholder="Opcional"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                        Estado
                      </label>
                      <select
                        value={userModal.status}
                        onChange={(e) =>
                          setUserModal((p) => ({
                            ...p,
                            status: e.target.value as 'Activo' | 'Inactivo',
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#e84b73]"
                      >
                        <option value="Activo">Activo</option>
                        <option value="Inactivo">Inactivo</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 1.B Contraseña Temporal (solo en alta de usuario nuevo) */}
                {userModal.isNew && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2.5">
                    <div>
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                        <KeyRound className="w-4 h-4 text-amber-600" />
                        <span>Contraseña Temporal de Primer Ingreso</span>
                      </h4>
                      <p className="text-[11px] text-amber-900/75 mt-0.5">
                        El usuario deberá cambiar esta clave temporal por una propia al iniciar sesión por primera vez.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={userModal.tempPassword}
                        onChange={(e) =>
                          setUserModal((p) => ({ ...p, tempPassword: e.target.value }))
                        }
                        placeholder="Contraseña temporal"
                        required
                        className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-amber-300 bg-white font-mono text-sm font-bold text-slate-900 tracking-wider focus:outline-none focus:border-[#e84b73]"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setUserModal((p) => ({
                            ...p,
                            tempPassword: generateTemporaryPassword(10),
                          }))
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-100/70 text-amber-900 text-xs font-bold shrink-0 transition cursor-pointer"
                        title="Generar nueva contraseña alfanumérica"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Regenerar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyText(userModal.tempPassword, 'temp')}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 transition cursor-pointer"
                        title="Copiar contraseña temporal"
                      >
                        {copiedFlag === 'temp' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Copiada</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* 2. Rol y Perfil base */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-indigo-600" />
                      <span>1. Rol y Perfil Base</span>
                    </h4>

                    {currentAuthUser?.isSuperAdmin && (
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userModal.isSuperAdmin}
                          onChange={(e) =>
                            setUserModal((p) => ({ ...p, isSuperAdmin: e.target.checked }))
                          }
                          className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                        />
                        <span>Superadministrador (acceso total)</span>
                      </label>
                    )}
                  </div>

                  {!userModal.isSuperAdmin && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Rol (Puesto)
                          </label>
                          <select
                            value={userModal.selectedRoleId}
                            onChange={(e) => {
                              const nextRoleId = e.target.value;
                              const firstProf = profiles.find((p) => p.roleId === nextRoleId);
                              setUserModal((prev) => ({
                                ...prev,
                                selectedRoleId: nextRoleId,
                                profileId: firstProf?.id || '',
                              }));
                            }}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#e84b73]"
                          >
                            <option value="">Seleccionar rol...</option>
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Perfil (Plantilla de vistas)
                          </label>
                          <select
                            value={userModal.profileId}
                            onChange={(e) =>
                              setUserModal((prev) => ({ ...prev, profileId: e.target.value }))
                            }
                            disabled={profilesForSelectedRole.length === 0}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm disabled:bg-slate-100 focus:outline-none focus:border-[#e84b73]"
                          >
                            <option value="">
                              {profilesForSelectedRole.length === 0
                                ? 'Este rol no tiene perfiles aún'
                                : 'Seleccionar perfil...'}
                            </option>
                            {profilesForSelectedRole.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {selectedProfileObj && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
                          {(() => {
                            const s = countProfileStats(selectedProfileObj);
                            return (
                              <>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                                  <Check className="w-3 h-3" /> {s.edit} Ver y Editar
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 font-bold">
                                  <Eye className="w-3 h-3" /> {s.view} Solo Ver
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 font-bold">
                                  <EyeOff className="w-3 h-3" /> {s.hidden} Ocultas
                                </span>
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* 3. Funcionalidades Extra Individuales */}
                {!userModal.isSuperAdmin && (
                  <div className="rounded-2xl border border-slate-200 p-4 space-y-4">
                    <div>
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-[#e84b73]" />
                        <span>2. Funcionalidades Extra Individuales (Opcional)</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Si este usuario necesita acceso adicional a pantallas fuera de su perfil base, agregalas acá con permiso de <strong>Ver</strong>, <strong>Crear</strong> o <strong>Ver y Editar</strong>.
                      </p>
                    </div>

                    {/* Selector para sumar un permiso extra */}
                    {availableExtraModules.length === 0 ? (
                      <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                        El perfil seleccionado ya tiene acceso completo (<strong>Ver y Editar</strong>) en todas las visualizaciones (25/25). Elegí un perfil con menos vistas para sumar permisos extra individuales.
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full min-w-0">
                        <select
                          value={userModal.pendingExtraModule}
                          onChange={(e) =>
                            setUserModal((p) => ({
                              ...p,
                              pendingExtraModule: e.target.value as AppModuleKey | '',
                            }))
                          }
                          className="flex-1 min-w-0 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium truncate focus:outline-none focus:border-[#e84b73]"
                        >
                          <option value="">
                            Elegir visualización extra ({availableExtraModules.length} disponibles)...
                          </option>
                          {APP_MODULE_SECTIONS.map((sec) => {
                            const secMods = availableExtraModules.filter(
                              (m) => m.sectionId === sec.id
                            );
                            if (secMods.length === 0) return null;
                            return (
                              <optgroup key={sec.id} label={sec.label}>
                                {secMods.map((m) => {
                                  const baseLvl = selectedProfileObj?.moduleAccess?.[m.key] || 'none';
                                  const baseTag =
                                    baseLvl === 'view' ? 'Solo Ver en perfil' : 'Oculto en perfil';
                                  return (
                                    <option key={m.key} value={m.key}>
                                      {m.label} ({baseTag})
                                    </option>
                                  );
                                })}
                              </optgroup>
                            );
                          })}
                        </select>

                        <select
                          value={userModal.pendingExtraLevel}
                          onChange={(e) =>
                            setUserModal((p) => ({
                              ...p,
                              pendingExtraLevel: e.target.value as UserExtraModuleLevel,
                            }))
                          }
                          className="w-full sm:w-32 shrink-0 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 focus:outline-none focus:border-[#e84b73]"
                        >
                          <option value="view">Ver</option>
                          <option value="create">Crear</option>
                          <option value="edit">Ver y Editar</option>
                        </select>

                        <button
                          type="button"
                          onClick={handleAddExtraPermission}
                          disabled={!userModal.pendingExtraModule}
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold shrink-0 whitespace-nowrap transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Agregar</span>
                        </button>
                      </div>
                    )}

                    {/* Lista de extras agregados */}
                    {Object.keys(userModal.extraModulePermissions || {}).length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic">
                        Este usuario utiliza únicamente las visualizaciones definidas en su perfil base.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {(
                          Object.entries(userModal.extraModulePermissions || {}) as [
                            AppModuleKey,
                            UserExtraModuleLevel
                          ][]
                        ).map(([modKey, level]) => (
                          <div
                            key={modKey}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                          >
                            <span className="text-xs font-bold text-slate-800">
                              {getModuleLabel(modKey)}
                            </span>

                            <div className="flex items-center gap-2 self-end sm:self-auto">
                              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                                {EXTRA_LEVEL_OPTIONS.map((opt) => (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => handleUpdateExtraLevel(modKey, opt.value)}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer ${
                                      level === opt.value
                                        ? 'bg-[#e84b73] text-white'
                                        : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveExtraPermission(modKey)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Quitar permiso extra"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 4. Concesiones / Centros Asignados */}
                {!userModal.isSuperAdmin && (
                  <CenterAssignmentPicker
                    centers={allCenters}
                    allSelected={userModal.allCentersAccess}
                    selectedCenterIds={userModal.assignedCenterIds}
                    onChangeAll={(val) =>
                      setUserModal((p) => ({ ...p, allCentersAccess: val }))
                    }
                    onChangeSelectedIds={(ids) =>
                      setUserModal((p) => ({ ...p, assignedCenterIds: ids }))
                    }
                    title="3. Concesiones / Centros Asignados"
                    allLabel="Acceso a todas las concesiones (Dueño / Gerente General)"
                    description="Si el usuario tiene 2 o más concesiones asignadas, la app le preguntará en cuál va a trabajar al iniciar sesión."
                  />
                )}
              </div>

              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/80 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setUserModal((p) => ({ ...p, isOpen: false }))}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={userModal.saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {userModal.saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{userModal.isNew ? 'Dar de Alta' : 'Guardar Cambios'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 4: RESUMEN DE CREDENCIALES TEMPORALES GENERADAS              */}
      {/* ================================================================== */}
      {createdCredentials && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/70">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Check className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">
                    Usuario creado con éxito
                  </h3>
                  <p className="text-[11px] text-slate-600">{createdCredentials.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Compartí estas credenciales con el usuario. Al ingresar por primera vez, el sistema le pedirá elegir su contraseña personal definitiva.
              </p>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Correo Electrónico
                  </span>
                  <span className="font-bold text-slate-900 text-sm select-all">
                    {createdCredentials.email}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Contraseña Temporal
                  </span>
                  <span className="font-mono font-black text-[#e84b73] text-lg tracking-wider select-all">
                    {createdCredentials.tempPassword}
                  </span>
                </div>
              </div>

              {createdCredentials.needsEmailConfirmation && (
                <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-snug">
                  <Mail className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    En tu proyecto de Supabase todavía está activo <strong>Confirm email</strong>. Si querés que el empleado ingrese de inmediato sin confirmar su mail, desactivá <em>Confirm email</em> en <strong>Authentication → Providers → Email</strong>.
                  </span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      `Acceso a PLEGMA\nUsuario: ${createdCredentials.email}\nContraseña temporal: ${createdCredentials.tempPassword}\nAl ingresar por primera vez te pedirá crear tu contraseña personal.`,
                      'summary'
                    )
                  }
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold cursor-pointer transition"
                >
                  {copiedFlag === 'summary' ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>¡Credenciales copiadas!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copiar para compartir</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setCreatedCredentials(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
