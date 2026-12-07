import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useCenters } from '../context/CenterContext';
import { CenterAssignmentPicker } from './centers/CenterAssignmentPicker';
import { centerCarouselItem } from '../lib/carouselScroll';
import { securityService } from '../services/securityService';
import { authService, generateTemporaryPassword } from '../services/authService';
import {
  AppModuleKey,
  AppUser,
  Employee,
  HourlyRateLog,
  SecurityProfile,
  SecurityRole,
  UserExtraModuleLevel,
  WorkScheduleItem,
  EmployeeDayOfWeek,
} from '../types';
import { APP_MODULES, APP_MODULE_SECTIONS, getModuleLabel } from '../data/appModules';
import { DEFAULT_POSITIONS } from '../data/initialData';
import {
  X,
  User,
  CreditCard,
  Clock,
  Calendar,
  History,
  Save,
  Phone,
  MessageSquare,
  DollarSign,
  Plus,
  Trash2,
  Shield,
  KeyRound,
  RefreshCw,
  Copy,
  Check,
  Eye,
  EyeOff,
  Mail,
  Loader2,
  Lock,
  AlertTriangle,
  Link2,
  Unlink,
  Sparkles,
} from 'lucide-react';

const EXTRA_LEVEL_OPTIONS: { value: UserExtraModuleLevel; label: string }[] = [
  { value: 'view', label: 'Ver' },
  { value: 'create', label: 'Crear' },
  { value: 'edit', label: 'Ver y Editar' },
];

interface EmployeeModalProps {
  employeeToEdit?: Employee | null;
  onClose: () => void;
}

const ALL_DAYS: EmployeeDayOfWeek[] = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];

export const EmployeeModal: React.FC<EmployeeModalProps> = ({ employeeToEdit, onClose }) => {
  const {
    addOrUpdateEmployee,
    providers,
    employees,
    users,
    addUser,
    updateUser,
    showToast,
    specialHoursPercentage,
  } = useApp();
  const { appUser: currentAuthUser, refreshProfile } = useAuth();
  const { organization, allCenters, activeCenterId } = useCenters();

  const [activeTab, setActiveTab] = useState<
    'generales' | 'pago' | 'valor_hora' | 'cronograma' | 'historial'
  >('generales');

  // Usuario vinculado automáticamente si estamos editando un empleado ya asociado
  const autoLinkedUser = useMemo<AppUser | null>(() => {
    if (!employeeToEdit) return null;
    const empEmail = employeeToEdit.loginEmail?.trim().toLowerCase();
    if (empEmail) {
      const byEmail = users.find((u) => u.email.trim().toLowerCase() === empEmail);
      if (byEmail) return byEmail;
    }
    const empDni = employeeToEdit.dni?.trim();
    if (empDni) {
      const byDni = users.find((u) => u.dni?.trim() === empDni);
      if (byDni) return byDni;
    }
    return null;
  }, [employeeToEdit, users]);

  // Usuario existente asociado manualmente al escribir un email ya registrado en Usuarios y Roles
  const [manuallyLinkedUserId, setManuallyLinkedUserId] = useState<string | null>(null);

  const manuallyLinkedUser = useMemo<AppUser | null>(
    () => (manuallyLinkedUserId ? users.find((u) => u.id === manuallyLinkedUserId) || null : null),
    [manuallyLinkedUserId, users]
  );

  const linkedUser = autoLinkedUser || manuallyLinkedUser;
  const isNewlyAssociatedExistingUser = Boolean(!autoLinkedUser && manuallyLinkedUser);

  // Roles y perfiles reales cargados desde Usuarios y Roles
  const [securityRoles, setSecurityRoles] = useState<SecurityRole[]>([]);
  const [securityProfiles, setSecurityProfiles] = useState<SecurityProfile[]>([]);
  const [isLoadingSecurity, setIsLoadingSecurity] = useState(true);

  useEffect(() => {
    let mounted = true;
    const loadSecurity = async () => {
      setIsLoadingSecurity(true);
      try {
        const [rolesData, profilesData] = await Promise.all([
          securityService.getRoles(),
          securityService.getProfiles(),
        ]);
        if (!mounted) return;
        setSecurityRoles(rolesData);
        setSecurityProfiles(profilesData);
      } finally {
        if (mounted) setIsLoadingSecurity(false);
      }
    };
    loadSecurity();
    return () => {
      mounted = false;
    };
  }, []);

  // Form State - Datos Generales
  const [dni, setDni] = useState(employeeToEdit?.dni || '');
  const [name, setName] = useState(employeeToEdit?.name || '');
  const [address, setAddress] = useState(employeeToEdit?.address || '');
  const [phone, setPhone] = useState(employeeToEdit?.phone || '');
  const [birthDate, setBirthDate] = useState(employeeToEdit?.birthDate || '');
  const [gender, setGender] = useState<'Masculino' | 'Femenino' | 'Otro'>(
    employeeToEdit?.gender || 'Femenino'
  );
  const [position, setPosition] = useState(employeeToEdit?.position || DEFAULT_POSITIONS[0]);
  const [isSharedEmail] = useState(employeeToEdit?.isSharedEmail || false);
  const [enableClockIn, setEnableClockIn] = useState(
    employeeToEdit?.enableClockIn !== undefined ? employeeToEdit.enableClockIn : true
  );
  const [hourlyRate] = useState<number>(employeeToEdit?.hourlyRate || 5800);
  const [isPartner, setIsPartner] = useState(employeeToEdit?.isPartner || false);
  const [relatedProviderId, setRelatedProviderId] = useState(employeeToEdit?.relatedProviderId || '');
  const [active, setActive] = useState(employeeToEdit?.active !== undefined ? employeeToEdit.active : true);
  const [allCentersFlag, setAllCentersFlag] = useState<boolean>(
    employeeToEdit ? (employeeToEdit.allCenters ?? true) : true
  );
  const [assignedCenterIds, setAssignedCenterIds] = useState<string[]>(
    employeeToEdit?.assignedCenterIds ||
      (activeCenterId && activeCenterId !== 'ALL' ? [activeCenterId] : [])
  );

  // Form State - Acceso al Sistema (sincronizado con Usuarios y Roles)
  const [enableSystemAccess, setEnableSystemAccess] = useState<boolean>(() =>
    Boolean(autoLinkedUser && autoLinkedUser.status === 'Activo')
  );
  const [loginEmail, setLoginEmail] = useState<string>(
    autoLinkedUser?.email || employeeToEdit?.loginEmail || ''
  );
  const [tempPassword, setTempPassword] = useState<string>(() => generateTemporaryPassword(10));
  const [showTempPassword, setShowTempPassword] = useState<boolean>(true);
  const [mustChangePassword, setMustChangePassword] = useState<boolean>(
    autoLinkedUser ? Boolean(autoLinkedUser.mustChangePassword) : true
  );
  const [isSuperAdminAccess, setIsSuperAdminAccess] = useState<boolean>(
    Boolean(autoLinkedUser?.isSuperAdmin)
  );
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [selectedProfileId, setSelectedProfileId] = useState<string>(autoLinkedUser?.profileId || '');
  const [extraModulePermissions, setExtraModulePermissions] = useState<
    Partial<Record<AppModuleKey, UserExtraModuleLevel>>
  >(() => ({ ...(autoLinkedUser?.extraModulePermissions || {}) }));
  const [pendingExtraModule, setPendingExtraModule] = useState<AppModuleKey | ''>('');
  const [pendingExtraLevel, setPendingExtraLevel] = useState<UserExtraModuleLevel>('view');
  const [copiedFlag, setCopiedFlag] = useState<'temp' | 'summary' | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [createAuthOnEmailChange, setCreateAuthOnEmailChange] = useState(true);
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    tempPassword: string;
    roleProfileLabel: string;
    needsEmailConfirmation: boolean;
  } | null>(null);

  const hasInitializedRoleRef = useRef(false);

  // Sincronizar Rol/Perfil inicial una sola vez cuando terminan de cargar desde Supabase
  useEffect(() => {
    if (isLoadingSecurity || hasInitializedRoleRef.current) return;
    if (securityRoles.length === 0 && securityProfiles.length === 0) return;

    hasInitializedRoleRef.current = true;

    if (selectedProfileId) {
      const matched = securityProfiles.find((p) => p.id === selectedProfileId);
      if (matched) {
        setSelectedRoleId(matched.roleId);
        return;
      }
    }

    if (securityRoles.length > 0) {
      const defaultRole = securityRoles[0];
      const firstProfile = securityProfiles.find((p) => p.roleId === defaultRole.id);
      setSelectedRoleId(defaultRole.id);
      if (!selectedProfileId && firstProfile) {
        setSelectedProfileId(firstProfile.id);
      }
    }
  }, [isLoadingSecurity, securityRoles, securityProfiles, selectedProfileId]);

  const rolesById = useMemo(
    () => new Map(securityRoles.map((r) => [r.id, r])),
    [securityRoles]
  );

  const profilesById = useMemo(
    () => new Map(securityProfiles.map((p) => [p.id, p])),
    [securityProfiles]
  );

  const profilesForSelectedRole = useMemo(
    () => securityProfiles.filter((p) => p.roleId === selectedRoleId),
    [securityProfiles, selectedRoleId]
  );

  const selectedProfileObj = useMemo(
    () => (selectedProfileId ? profilesById.get(selectedProfileId) : undefined),
    [selectedProfileId, profilesById]
  );

  const selectedProfileStats = useMemo(() => {
    if (!selectedProfileObj) return null;
    let edit = 0;
    let view = 0;
    let hidden = 0;
    APP_MODULES.forEach((mod) => {
      const lvl = selectedProfileObj.moduleAccess?.[mod.key] || 'none';
      if (lvl === 'edit') edit += 1;
      else if (lvl === 'view') view += 1;
      else hidden += 1;
    });
    return { edit, view, hidden };
  }, [selectedProfileObj]);

  const availableExtraModules = useMemo(() => {
    const currentExtras = extraModulePermissions || {};
    return APP_MODULES.filter((mod) => {
      if (currentExtras[mod.key]) return false;
      const baseLevel = selectedProfileObj?.moduleAccess?.[mod.key] || 'none';
      return baseLevel !== 'edit';
    });
  }, [extraModulePermissions, selectedProfileObj]);

  const handleAddExtraPermission = () => {
    if (!pendingExtraModule) return;
    setExtraModulePermissions((prev) => ({
      ...prev,
      [pendingExtraModule]: pendingExtraLevel,
    }));
    setPendingExtraModule('');
  };

  const handleUpdateExtraLevel = (key: AppModuleKey, level: UserExtraModuleLevel) => {
    setExtraModulePermissions((prev) => ({
      ...prev,
      [key]: level,
    }));
  };

  const handleRemoveExtraPermission = (key: AppModuleKey) => {
    setExtraModulePermissions((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const isEmailChanged = useMemo(() => {
    if (!linkedUser) return false;
    const clean = loginEmail.trim().toLowerCase();
    return Boolean(clean && clean !== linkedUser.email.trim().toLowerCase());
  }, [linkedUser, loginEmail]);

  // Detectar si el email cambiado choca con OTRO usuario distinto en Usuarios y Roles
  const conflictingEmailUser = useMemo<AppUser | null>(() => {
    if (!linkedUser || !isEmailChanged || !enableSystemAccess) return null;
    const clean = loginEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) return null;
    return (
      users.find((u) => u.id !== linkedUser.id && u.email.trim().toLowerCase() === clean) || null
    );
  }, [linkedUser, isEmailChanged, enableSystemAccess, loginEmail, users]);

  // Detectar en tiempo real si el email ingresado ya pertenece a un usuario creado en Usuarios y Roles
  const candidateExistingUser = useMemo<AppUser | null>(() => {
    if (linkedUser || !enableSystemAccess) return null;
    const clean = loginEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) return null;
    return users.find((u) => u.email.trim().toLowerCase() === clean) || null;
  }, [linkedUser, enableSystemAccess, loginEmail, users]);

  const employeeAlreadyUsingCandidate = useMemo<Employee | null>(() => {
    if (!candidateExistingUser) return null;
    const candEmail = candidateExistingUser.email.trim().toLowerCase();
    const candDni = candidateExistingUser.dni?.trim();
    return (
      employees.find(
        (emp) =>
          emp.id !== employeeToEdit?.id &&
          (emp.loginEmail?.trim().toLowerCase() === candEmail ||
            (Boolean(candDni) && emp.dni?.trim() === candDni))
      ) || null
    );
  }, [candidateExistingUser, employees, employeeToEdit]);

  const handleAssociateExistingUser = (user: AppUser) => {
    setManuallyLinkedUserId(user.id);
    setLoginEmail(user.email);
    setIsSuperAdminAccess(Boolean(user.isSuperAdmin));
    setMustChangePassword(Boolean(user.mustChangePassword));

    if (user.profileId) {
      setSelectedProfileId(user.profileId);
      const matchedProfile = securityProfiles.find((p) => p.id === user.profileId);
      if (matchedProfile) {
        setSelectedRoleId(matchedProfile.roleId);
      }
    }

    const userAllCenters = Boolean(user.isSuperAdmin || user.allCentersAccess);
    setAllCentersFlag(userAllCenters);
    setAssignedCenterIds(userAllCenters ? [] : user.assignedCenterIds || []);
    setExtraModulePermissions({ ...(user.extraModulePermissions || {}) });
    setPendingExtraModule('');

    if (!dni.trim() && user.dni) setDni(user.dni);
    if (!name.trim() && user.name) setName(user.name);
    if (!phone.trim() && user.phone) setPhone(user.phone);
    if (!address.trim() && user.address) setAddress(user.address);

    showToast(
      `Usuario "${user.name}" asociado al legajo. Revisá los datos y guardá para confirmar.`,
      'success'
    );
  };

  const handleUnlinkManualUser = () => {
    setManuallyLinkedUserId(null);
    setConfirmResetOpen(false);
    setExtraModulePermissions({});
    setPendingExtraModule('');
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

  const handleSendPasswordReset = async () => {
    if (!linkedUser?.email) return;
    setIsSendingReset(true);
    try {
      const res = await authService.sendPasswordResetEmail(linkedUser.email);
      if (res.success) {
        showToast(`Correo de restablecimiento enviado a ${linkedUser.email}.`, 'success');
      } else {
        showToast(res.error || 'No se pudo enviar el correo de recuperación.', 'danger');
      }
    } finally {
      setIsSendingReset(false);
      setConfirmResetOpen(false);
    }
  };

  // Form State - Datos de Pago
  const [bankCompany, setBankCompany] = useState<
    'Mercado Pago' | 'Naranja X' | 'Banco' | 'Ualá' | 'Otra'
  >(employeeToEdit?.bankCompany || 'Mercado Pago');
  const [accountType, setAccountType] = useState<'Caja de Ahorro' | 'Cuenta Corriente' | 'CVU'>(
    employeeToEdit?.accountType || 'CVU'
  );
  const [cbuCvu, setCbuCvu] = useState(employeeToEdit?.cbuCvu || '');
  const [alias, setAlias] = useState(employeeToEdit?.alias || '');

  // Form State - Valor Hora Adjustment
  const [rateAdjustment, setRateAdjustment] = useState<number>(employeeToEdit?.hourlyRate || 5800);
  const [rateChangeNotes, setRateChangeNotes] = useState<string>('');

  // Form State - Cronograma Laboral (Multiturno & Hora Especial)
  const [schedule, setSchedule] = useState<WorkScheduleItem[]>(() => {
    if (employeeToEdit?.schedule && employeeToEdit.schedule.length > 0) {
      return employeeToEdit.schedule;
    }
    return ALL_DAYS.map((day, idx) => ({
      id: `sch-${day}-${idx}-${Date.now()}`,
      employeeId: employeeToEdit?.id || '',
      day,
      shiftName: 'Turno 1',
      startTime: day === 'Sábado' ? '09:00' : '08:00',
      endTime: day === 'Sábado' ? '13:00' : '16:00',
      isSpecialHours: day === 'Viernes' || day === 'Sábado',
      active: day !== 'Domingo',
    }));
  });

  // History logs
  const [logs, setLogs] = useState<HourlyRateLog[]>(employeeToEdit?.hourlyRateLogs || []);

  const calculatePct = (oldVal: number, newVal: number) => {
    if (oldVal <= 0) return 0;
    const pct = ((newVal - oldVal) / oldVal) * 100;
    return Number(pct.toFixed(2));
  };

  const handleUpdateShift = (id: string, key: keyof WorkScheduleItem, value: any) => {
    setSchedule((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [key]: value } : item))
    );
  };

  const handleAddShift = (day: EmployeeDayOfWeek) => {
    const existingForDay = schedule.filter((s) => s.day === day);
    const shiftNumber = existingForDay.length + 1;
    const newShift: WorkScheduleItem = {
      id: `sch-${day}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      employeeId: employeeToEdit?.id || '',
      day,
      shiftName: `Turno ${shiftNumber}`,
      startTime: shiftNumber === 2 ? '16:00' : '08:00',
      endTime: shiftNumber === 2 ? '20:00' : '16:00',
      isSpecialHours: false,
      active: true,
    };
    setSchedule((prev) => [...prev, newShift]);
  };

  const handleRemoveShift = (id: string) => {
    setSchedule((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanDni = dni.trim();
    const cleanName = name.trim();
    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanTempPassword = tempPassword.trim();

    if (!cleanDni) {
      setActiveTab('generales');
      showToast('El DNI es obligatorio.', 'warning');
      return;
    }
    if (!cleanName) {
      setActiveTab('generales');
      showToast('El Nombre completo es obligatorio.', 'warning');
      return;
    }
    if (!position) {
      setActiveTab('generales');
      showToast('El Puesto es obligatorio.', 'warning');
      return;
    }

    // Check DNI uniqueness in employees
    const duplicate = employees.find((emp) => emp.dni === cleanDni && emp.id !== employeeToEdit?.id);
    if (duplicate) {
      setActiveTab('generales');
      showToast(`Ya existe un empleado registrado con el DNI ${cleanDni}.`, 'warning');
      return;
    }

    const chosenProfile = selectedProfileId ? profilesById.get(selectedProfileId) : undefined;
    const chosenRole = chosenProfile ? rolesById.get(chosenProfile.roleId) : undefined;
    const resolvedProfileLabel = isSuperAdminAccess
      ? 'Super Administrador'
      : chosenProfile
      ? chosenRole
        ? `${chosenRole.name} — ${chosenProfile.name}`
        : chosenProfile.name
      : '';

    // Validaciones de Acceso al Sistema (si está habilitado)
    if (enableSystemAccess) {
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setActiveTab('generales');
        showToast('Ingresá un correo electrónico válido para el acceso al sistema.', 'warning');
        return;
      }

      if (!isSuperAdminAccess && !chosenProfile) {
        setActiveTab('generales');
        showToast('Seleccioná un Rol y Perfil de Acceso para el usuario.', 'warning');
        return;
      }

      if (
        !isSuperAdminAccess &&
        !allCentersFlag &&
        allCenters.length > 0 &&
        assignedCenterIds.length === 0
      ) {
        setActiveTab('generales');
        showToast('Asigná al menos una concesión al empleado (o marcá todas).', 'warning');
        return;
      }

      if (!linkedUser) {
        const existingUserByEmail = users.find(
          (u) => u.email.trim().toLowerCase() === cleanEmail
        );
        if (existingUserByEmail) {
          setActiveTab('generales');
          if (employeeAlreadyUsingCandidate) {
            showToast(
              `El correo ${cleanEmail} pertenece al usuario "${existingUserByEmail.name}", ya vinculado al empleado "${employeeAlreadyUsingCandidate.name}".`,
              'danger'
            );
          } else {
            showToast(
              `El correo ${cleanEmail} ya existe en Usuarios y Roles ("${existingUserByEmail.name}"). Hacé clic en "Asociar usuario existente" para vincularlo.`,
              'warning'
            );
          }
          return;
        }

        if (cleanTempPassword.length < 6) {
          setActiveTab('generales');
          showToast('La contraseña temporal debe tener al menos 6 caracteres.', 'warning');
          return;
        }

        const existingUserByDni = users.find((u) => u.dni?.trim() === cleanDni);
        if (existingUserByDni) {
          setActiveTab('generales');
          showToast(
            `El DNI ${cleanDni} ya pertenece al usuario "${existingUserByDni.name}" en Usuarios y Roles.`,
            'danger'
          );
          return;
        }
      } else {
        const conflictingUserByEmail = users.find(
          (u) => u.email.trim().toLowerCase() === cleanEmail && u.id !== linkedUser.id
        );
        if (conflictingUserByEmail) {
          setActiveTab('generales');
          showToast(
            `El correo ${cleanEmail} ya pertenece a otro usuario ("${conflictingUserByEmail.name}") en Usuarios y Roles.`,
            'danger'
          );
          return;
        }

        if (isEmailChanged && createAuthOnEmailChange && cleanTempPassword.length < 6) {
          setActiveTab('generales');
          showToast(
            'La contraseña temporal para el nuevo correo debe tener al menos 6 caracteres.',
            'warning'
          );
          return;
        }

        const conflictingUserByDni = users.find(
          (u) => u.dni?.trim() === cleanDni && u.id !== linkedUser.id
        );
        if (conflictingUserByDni) {
          setActiveTab('generales');
          showToast(
            `El DNI ${cleanDni} ya pertenece a otro usuario ("${conflictingUserByDni.name}") en Usuarios y Roles.`,
            'danger'
          );
          return;
        }
      }
    }

    // Generate Hourly Rate Log if rate changed
    let updatedLogs = [...logs];
    const initialRate = employeeToEdit?.hourlyRate || 0;
    const finalRate = rateAdjustment;

    if (employeeToEdit && finalRate !== initialRate && initialRate > 0) {
      const pct = calculatePct(initialRate, finalRate);
      const newLog: HourlyRateLog = {
        id: 'log-' + Date.now(),
        employeeId: employeeToEdit.id,
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
        oldPrice: initialRate,
        newPrice: finalRate,
        percentageIncrease: pct,
        modifiedBy: currentAuthUser?.name || 'ADMINISTRADOR',
        notes: rateChangeNotes || 'Ajuste de tarifa hora',
      };
      updatedLogs = [newLog, ...updatedLogs];
    }

    setIsSaving(true);
    try {
      let createdAuthInfo: {
        name: string;
        email: string;
        tempPassword: string;
        roleProfileLabel: string;
        needsEmailConfirmation: boolean;
      } | null = null;

      const effectiveAllCenters = isSuperAdminAccess || allCentersFlag;
      const effectiveCenterIds = effectiveAllCenters ? [] : assignedCenterIds;
      const effectiveDefaultCenterId = effectiveCenterIds[0] || allCenters[0]?.id;

      // 1. Sincronizar Acceso al Sistema (Supabase Auth + app_users en Usuarios y Roles)
      if (enableSystemAccess && !linkedUser) {
        // Crear cuenta nueva en Supabase Auth (sin cerrar sesión del administrador)
        const authRes = await authService.createAuthAccount(
          cleanEmail,
          cleanTempPassword,
          cleanName
        );

        if (!authRes.authUserId) {
          showToast(
            authRes.alreadyExists
              ? 'Ese correo electrónico ya existe en Supabase Authentication.'
              : authRes.error || 'No se pudo crear la cuenta de acceso al sistema.',
            'danger'
          );
          return;
        }

        const newUserPayload: AppUser = {
          id: '',
          authUserId: authRes.authUserId,
          dni: cleanDni,
          name: cleanName,
          email: cleanEmail,
          phone: phone.trim() || undefined,
          address: address.trim() || undefined,
          profileId: isSuperAdminAccess ? undefined : chosenProfile?.id,
          profileName: resolvedProfileLabel || undefined,
          role: isSuperAdminAccess ? 'admin' : 'caja',
          assignedRoleIds: [],
          isSuperAdmin: isSuperAdminAccess,
          mustChangePassword,
          organizationId: organization?.id,
          allCentersAccess: effectiveAllCenters,
          defaultCenterId: effectiveDefaultCenterId,
          assignedCenterIds: effectiveCenterIds,
          status: active ? 'Activo' : 'Inactivo',
          extraModulePermissions: isSuperAdminAccess ? {} : extraModulePermissions,
        };

        const userRes: any = await addUser(newUserPayload);
        if (!userRes?.success) {
          showToast(
            'La cuenta de autenticación se creó, pero hubo un error al registrar el usuario en Usuarios y Roles. Verificá que DNI y email no estén duplicados.',
            'danger'
          );
          return;
        }

        createdAuthInfo = {
          name: cleanName,
          email: cleanEmail,
          tempPassword: cleanTempPassword,
          roleProfileLabel: resolvedProfileLabel || 'Sin perfil',
          needsEmailConfirmation: Boolean(authRes.needsEmailConfirmation),
        };
      } else if (linkedUser) {
        // Actualizar usuario existente en Usuarios y Roles (o pasarlo a Inactivo si se apagó el acceso o se desactivó el empleado)
        const nextStatus: 'Activo' | 'Inactivo' =
          enableSystemAccess && active ? 'Activo' : 'Inactivo';

        let updatedAuthUserId: string | undefined = linkedUser.authUserId;
        let updatedEmail = linkedUser.email;

        if (enableSystemAccess && isEmailChanged) {
          updatedEmail = cleanEmail;

          if (createAuthOnEmailChange) {
            const authRes = await authService.createAuthAccount(
              cleanEmail,
              cleanTempPassword,
              cleanName
            );

            if (!authRes.authUserId) {
              showToast(
                authRes.alreadyExists
                  ? 'Ese nuevo correo ya existe en Supabase Auth. Si querés vincularlo sin crear uno nuevo, destildá "Crear acceso en Supabase Auth".'
                  : authRes.error || 'No se pudo crear el acceso para el nuevo correo.',
                'danger'
              );
              return;
            }

            updatedAuthUserId = authRes.authUserId;
            createdAuthInfo = {
              name: cleanName,
              email: cleanEmail,
              tempPassword: cleanTempPassword,
              roleProfileLabel: resolvedProfileLabel || linkedUser.profileName || 'Sin perfil',
              needsEmailConfirmation: Boolean(authRes.needsEmailConfirmation),
            };
          } else {
            // Limpiar auth_user_id para que se vincule automáticamente por email al iniciar sesión
            updatedAuthUserId = '';
          }
        }

        const updatedUserPayload: AppUser = {
          ...linkedUser,
          authUserId: updatedAuthUserId,
          dni: cleanDni,
          name: cleanName,
          email: updatedEmail,
          phone: phone.trim() || undefined,
          address: address.trim() || undefined,
          ...(enableSystemAccess
            ? {
                profileId: isSuperAdminAccess ? undefined : chosenProfile?.id,
                profileName: resolvedProfileLabel || linkedUser.profileName,
                role: isSuperAdminAccess
                  ? 'admin'
                  : linkedUser.role === 'admin'
                  ? 'caja'
                  : linkedUser.role,
                isSuperAdmin: isSuperAdminAccess,
                mustChangePassword:
                  isEmailChanged && createAuthOnEmailChange
                    ? mustChangePassword
                    : linkedUser.mustChangePassword,
                allCentersAccess: effectiveAllCenters,
                defaultCenterId: effectiveDefaultCenterId,
                assignedCenterIds: effectiveCenterIds,
                extraModulePermissions: isSuperAdminAccess ? {} : extraModulePermissions,
              }
            : {}),
          organizationId: linkedUser.organizationId || organization?.id,
          status: nextStatus,
        };

        const userRes: any = await updateUser(updatedUserPayload);
        if (!userRes?.success) {
          showToast(
            'No se pudo actualizar el usuario vinculado en Usuarios y Roles.',
            'danger'
          );
          return;
        }

        if (
          currentAuthUser &&
          (currentAuthUser.id === linkedUser.id ||
            currentAuthUser.email.toLowerCase() === linkedUser.email.toLowerCase())
        ) {
          await refreshProfile();
        }
      }

      // 2. Guardar legajo del empleado en RRHH
      const employeeProfileDisplay = enableSystemAccess
        ? resolvedProfileLabel || linkedUser?.profileName || position
        : linkedUser
        ? `${linkedUser.profileName || position} (Inactivo)`
        : 'Sin acceso';

      const empObj: Employee = {
        id: employeeToEdit?.id || 'emp-' + Date.now(),
        dni: cleanDni,
        name: cleanName,
        address: address.trim(),
        phone: phone.trim(),
        birthDate,
        gender,
        position,
        profile: employeeProfileDisplay,
        loginEmail: enableSystemAccess || linkedUser ? cleanEmail : '',
        isSharedEmail,
        enableClockIn,
        hourlyRate: finalRate,
        isPartner,
        relatedProviderId,
        active,
        allCenters: allCentersFlag,
        assignedCenterIds: allCentersFlag ? [] : assignedCenterIds,
        bankCompany,
        accountType,
        cbuCvu: cbuCvu.trim(),
        alias: alias.trim(),
        hourlyRateLogs: updatedLogs,
        schedule,
      };

      await addOrUpdateEmployee(empObj);

      if (createdAuthInfo) {
        showToast(
          employeeToEdit
            ? 'Empleado actualizado y acceso al sistema habilitado.'
            : 'Empleado creado y usuario dado de alta en Usuarios y Roles.',
          'success'
        );
        setCreatedCredentials(createdAuthInfo);
      } else {
        showToast(
          isNewlyAssociatedExistingUser
            ? employeeToEdit
              ? 'Empleado actualizado y asociado al usuario existente en Usuarios y Roles.'
              : 'Empleado creado y asociado al usuario existente en Usuarios y Roles.'
            : employeeToEdit
            ? linkedUser
              ? 'Empleado y usuario de acceso actualizados correctamente.'
              : 'Empleado actualizado correctamente.'
            : 'Nuevo empleado creado exitosamente.',
          'success'
        );
        onClose();
      }
    } catch (err) {
      console.error('Error al guardar empleado / usuario:', err);
      showToast('Ocurrió un error inesperado al guardar. Intentá nuevamente.', 'danger');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-5xl h-[94dvh] sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Modal Top Bar Header */}
        <div className="bg-slate-900 text-white px-4 py-3 sm:p-5 flex items-center justify-between gap-2 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-orange-600 text-white flex items-center justify-center font-bold shadow-md shrink-0">
              <User className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base tracking-tight truncate">
                {employeeToEdit ? `Ficha de Empleado: ${employeeToEdit.name}` : 'Alta de Nuevo Empleado'}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-400 hidden sm:block">
                Gestión integral de legajo, datos personales, pago, valor hora y cronograma.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body & Footer Form */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden min-h-0">
          {/* Body Container with Responsive Tabs (Carrusel horizontal en móvil, Sidebar en desktop) */}
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
            {/* Navigation Tabs */}
            <div className="w-full md:w-64 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 p-2.5 md:p-4 flex flex-row md:flex-col items-center md:items-stretch gap-1.5 md:gap-1 shrink-0 overflow-x-auto md:overflow-y-auto no-scrollbar scroll-smooth">
            <button
              type="button"
              onClick={(e) => {
                setActiveTab('generales');
                centerCarouselItem(e.currentTarget);
              }}
              className={`w-auto md:w-full shrink-0 whitespace-nowrap flex items-center gap-2 md:gap-3 px-3 md:px-3.5 py-2 md:py-3 rounded-xl md:rounded-2xl text-xs font-bold transition text-left cursor-pointer ${
                activeTab === 'generales'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <User className="w-4 h-4 shrink-0 text-rose-600" />
              <span>Datos Generales</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                setActiveTab('pago');
                centerCarouselItem(e.currentTarget);
              }}
              className={`w-auto md:w-full shrink-0 whitespace-nowrap flex items-center gap-2 md:gap-3 px-3 md:px-3.5 py-2 md:py-3 rounded-xl md:rounded-2xl text-xs font-bold transition text-left cursor-pointer ${
                activeTab === 'pago'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <CreditCard className="w-4 h-4 shrink-0 text-rose-600" />
              <span>Datos de Pago</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                setActiveTab('valor_hora');
                centerCarouselItem(e.currentTarget);
              }}
              className={`w-auto md:w-full shrink-0 whitespace-nowrap flex items-center gap-2 md:gap-3 px-3 md:px-3.5 py-2 md:py-3 rounded-xl md:rounded-2xl text-xs font-bold transition text-left cursor-pointer ${
                activeTab === 'valor_hora'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <DollarSign className="w-4 h-4 shrink-0 text-rose-600" />
              <span>Valor Hora</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                setActiveTab('cronograma');
                centerCarouselItem(e.currentTarget);
              }}
              className={`w-auto md:w-full shrink-0 whitespace-nowrap flex items-center gap-2 md:gap-3 px-3 md:px-3.5 py-2 md:py-3 rounded-xl md:rounded-2xl text-xs font-bold transition text-left cursor-pointer ${
                activeTab === 'cronograma'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-4 h-4 shrink-0 text-rose-600" />
              <span>Cronograma</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                setActiveTab('historial');
                centerCarouselItem(e.currentTarget);
              }}
              className={`w-auto md:w-full shrink-0 whitespace-nowrap flex items-center gap-2 md:gap-3 px-3 md:px-3.5 py-2 md:py-3 rounded-xl md:rounded-2xl text-xs font-bold transition text-left cursor-pointer ${
                activeTab === 'historial'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <History className="w-4 h-4 shrink-0 text-rose-600" />
              <span>Historial Precio Hora</span>
            </button>
          </div>

          {/* Main Content Area per Tab */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5 bg-white">
            {/* PESTAÑA 1: DATOS GENERALES */}
            {activeTab === 'generales' && (
              <div className="space-y-6">
                <h4 className="font-extrabold text-slate-900 text-sm border-b border-slate-100 pb-2">
                  Datos Generales & Legajo
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Left Form Column */}
                  <div className="space-y-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">
                        DNI <span className="text-rose-600">*</span>:
                      </label>
                      <input
                        type="text"
                        required
                        value={dni}
                        onChange={(e) => setDni(e.target.value)}
                        placeholder="Ej.: 42893400"
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">
                        Nombre y Apellido Completo <span className="text-rose-600">*</span>:
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ej.: GIULIANA NIETO ASIS"
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">
                        Dirección / Domicilio <span className="text-rose-600">*</span>:
                      </label>
                      <input
                        type="text"
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Ej.: Brig. Juan Manuel de Rosas 460, Córdoba"
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">
                        Teléfono de Contacto <span className="text-rose-600">*</span>:
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Ej.: 3518061694"
                          className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold focus:ring-2 focus:ring-rose-500"
                        />
                        {phone && (
                          <div className="flex items-center gap-1 shrink-0">
                            <a
                              href={`tel:${phone}`}
                              className="p-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
                              title="Llamar"
                            >
                              <Phone className="w-4 h-4" />
                            </a>
                            <a
                              href={`https://wa.me/${phone}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 rounded-xl bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                              title="WhatsApp"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Fecha de Nacimiento:</label>
                        <input
                          type="date"
                          value={birthDate}
                          onChange={(e) => setBirthDate(e.target.value)}
                          className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Sexo:</label>
                        <select
                          value={gender}
                          onChange={(e) => setGender(e.target.value as any)}
                          className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold cursor-pointer"
                        >
                          <option value="Femenino">Femenino</option>
                          <option value="Masculino">Masculino</option>
                          <option value="Otro">Otro</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Right Form Column */}
                  <div className="space-y-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">
                        Puesto <span className="text-rose-600">*</span>:
                      </label>
                      <select
                        value={position}
                        onChange={(e) => setPosition(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold cursor-pointer"
                      >
                        {DEFAULT_POSITIONS.map((pos) => (
                          <option key={pos} value={pos}>
                            {pos}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Toggles Group (Activa, Marcación, Socio) */}
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800">Empleado Activo:</span>
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={(e) => setActive(e.target.checked)}
                          className="w-5 h-5 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                        <span className="font-bold text-slate-800">Habilitar Marcación de Horas:</span>
                        <input
                          type="checkbox"
                          checked={enableClockIn}
                          onChange={(e) => setEnableClockIn(e.target.checked)}
                          className="w-5 h-5 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                        <span className="font-bold text-slate-800">Es Socio de la Empresa:</span>
                        <input
                          type="checkbox"
                          checked={isPartner}
                          onChange={(e) => setIsPartner(e.target.checked)}
                          className="w-5 h-5 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Proveedor Relacionado Sub-Section */}
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">
                        Proveedor Relacionado (Opcional):
                      </label>
                      <select
                        value={relatedProviderId}
                        onChange={(e) => setRelatedProviderId(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-xs cursor-pointer"
                      >
                        <option value="">Sin proveedor asociado</option>
                        {providers.map((prov) => (
                          <option key={prov.id} value={prov.id}>
                            {prov.name} ({prov.rubro || 'General'})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Acceso al Sistema — Vinculado con Usuarios y Roles */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`p-2 rounded-xl border shrink-0 ${
                          enableSystemAccess
                            ? 'bg-rose-50 border-rose-200 text-[#e84b73]'
                            : 'bg-white border-slate-200 text-slate-400'
                        }`}
                      >
                        <Shield className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h5 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">
                            Acceso al Sistema (Usuarios y Roles)
                          </h5>
                          {linkedUser ? (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                isNewlyAssociatedExistingUser
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : linkedUser.status === 'Activo'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {isNewlyAssociatedExistingUser
                                ? 'Usuario existente asociado'
                                : linkedUser.status === 'Activo'
                                ? 'Usuario vinculado activo'
                                : 'Usuario vinculado inactivo'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/70 text-slate-600">
                              {enableSystemAccess ? 'Se creará usuario nuevo' : 'Sin acceso'}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Gestioná las credenciales y el perfil de permisos directamente desde el legajo. Los cambios impactan en Maestros → Usuarios y Roles.
                        </p>
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white border border-slate-200 shadow-2xs cursor-pointer shrink-0 select-none">
                      <input
                        type="checkbox"
                        checked={enableSystemAccess}
                        onChange={(e) => setEnableSystemAccess(e.target.checked)}
                        className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                      />
                      <span className="font-extrabold text-slate-800 text-xs">
                        Habilitar acceso al sistema
                      </span>
                    </label>
                  </div>

                  {!enableSystemAccess && linkedUser && linkedUser.status === 'Activo' && (
                    <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-snug">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Al guardar, el usuario <strong>{linkedUser.email}</strong> pasará a estado{' '}
                        <strong>Inactivo</strong> en Usuarios y Roles (se conserva el historial de auditoría).
                      </span>
                    </div>
                  )}

                  {enableSystemAccess && (
                    <div className="space-y-4 pt-3 border-t border-slate-200">
                      {/* Email de acceso al sistema */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="font-bold text-slate-700">
                            Email de Acceso al Sistema <span className="text-rose-600">*</span>:
                          </label>
                          {linkedUser && isEmailChanged && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
                              Correo modificado (antes: {linkedUser.email})
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="email"
                            required={enableSystemAccess}
                            value={loginEmail}
                            onChange={(e) => {
                              setLoginEmail(e.target.value);
                              if (confirmResetOpen) setConfirmResetOpen(false);
                            }}
                            placeholder="empleado@empresa.com"
                            className="flex-1 p-2.5 bg-white border border-slate-300 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-rose-500"
                          />

                          {linkedUser && (
                            isNewlyAssociatedExistingUser ? (
                              <button
                                type="button"
                                onClick={handleUnlinkManualUser}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0 transition cursor-pointer"
                                title="Desvincular este usuario antes de guardar"
                              >
                                <Unlink className="w-3.5 h-3.5 text-slate-500" />
                                <span>Desvincular</span>
                              </button>
                            ) : !isEmailChanged ? (
                              confirmResetOpen ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={isSendingReset}
                                    onClick={handleSendPasswordReset}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-[11px] font-bold transition disabled:opacity-60 cursor-pointer"
                                  >
                                    {isSendingReset ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Mail className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isSendingReset ? 'Enviando...' : 'Confirmar envío'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSendingReset}
                                    onClick={() => setConfirmResetOpen(false)}
                                    className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-[11px] font-bold cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmResetOpen(true)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0 transition cursor-pointer"
                                  title="Enviar correo de restablecimiento de contraseña"
                                >
                                  <Mail className="w-3.5 h-3.5 text-[#e84b73]" />
                                  <span>Enviar reset de clave</span>
                                </button>
                              )
                            ) : null
                          )}
                        </div>

                        {/* Aviso si el correo editado ya pertenece a otro usuario */}
                        {conflictingEmailUser && (
                          <div className="mt-2.5 flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] leading-snug">
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <span>
                              El correo <strong>{conflictingEmailUser.email}</strong> ya pertenece a otro usuario (
                              <strong>{conflictingEmailUser.name}</strong>) en Usuarios y Roles.
                            </span>
                          </div>
                        )}

                        {/* Detección automática de usuario existente en Usuarios y Roles */}
                        {candidateExistingUser && employeeAlreadyUsingCandidate && (
                          <div className="mt-2.5 flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] leading-snug">
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <span>
                              El correo <strong>{candidateExistingUser.email}</strong> pertenece al usuario{' '}
                              <strong>{candidateExistingUser.name}</strong>, que ya está vinculado al empleado{' '}
                              <strong>{employeeAlreadyUsingCandidate.name}</strong>.
                            </span>
                          </div>
                        )}

                        {candidateExistingUser && !employeeAlreadyUsingCandidate && (
                          <div className="mt-2.5 rounded-xl bg-indigo-50/90 border border-indigo-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div className="p-2 rounded-lg bg-indigo-100 text-indigo-700 shrink-0">
                                <Link2 className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-extrabold text-indigo-950 text-xs">
                                  Este correo ya tiene acceso en Usuarios y Roles
                                </p>
                                <p className="text-[11px] text-indigo-900/80 mt-0.5 leading-snug">
                                  Usuario: <strong>{candidateExistingUser.name}</strong>
                                  {candidateExistingUser.dni ? ` · DNI ${candidateExistingUser.dni}` : ''}
                                  {candidateExistingUser.profileName ? ` · ${candidateExistingUser.profileName}` : ''}
                                  {' · '}
                                  <span className="font-bold">{candidateExistingUser.status}</span>.
                                  ¿Querés asociarlo automáticamente a este empleado en lugar de crear una cuenta nueva?
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAssociateExistingUser(candidateExistingUser)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold shrink-0 shadow-xs transition cursor-pointer"
                            >
                              <Link2 className="w-3.5 h-3.5" />
                              <span>Asociar usuario</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Rol y Perfil de Acceso (dinámicos desde Usuarios y Roles) */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-bold text-slate-700">
                            Rol y Perfil de Acceso <span className="text-rose-600">*</span>:
                          </span>
                          {currentAuthUser?.isSuperAdmin && (
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-800 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={isSuperAdminAccess}
                                onChange={(e) => setIsSuperAdminAccess(e.target.checked)}
                                className="rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                              />
                              <span>Superadministrador (acceso total)</span>
                            </label>
                          )}
                        </div>

                        {!isSuperAdminAccess && (
                          isLoadingSecurity ? (
                            <div className="flex items-center gap-2 text-slate-500 py-2">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e84b73]" />
                              <span>Cargando roles y perfiles...</span>
                            </div>
                          ) : securityRoles.length === 0 ? (
                            <div className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                              Todavía no hay roles configurados. Crealos primero en{' '}
                              <strong>Maestros → Usuarios y Roles</strong>.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                  Rol
                                </label>
                                <select
                                  value={selectedRoleId}
                                  onChange={(e) => {
                                    const nextRoleId = e.target.value;
                                    const firstProf = securityProfiles.find(
                                      (p) => p.roleId === nextRoleId
                                    );
                                    setSelectedRoleId(nextRoleId);
                                    setSelectedProfileId(firstProf?.id || '');
                                  }}
                                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-rose-500"
                                >
                                  <option value="">Seleccionar rol...</option>
                                  {securityRoles.map((r) => (
                                    <option key={r.id} value={r.id}>
                                      {r.name}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                  Perfil de Acceso
                                </label>
                                <select
                                  value={selectedProfileId}
                                  onChange={(e) => setSelectedProfileId(e.target.value)}
                                  disabled={profilesForSelectedRole.length === 0}
                                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-bold cursor-pointer disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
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
                          )
                        )}

                        {!isSuperAdminAccess && selectedProfileStats && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                              <Check className="w-3 h-3" /> {selectedProfileStats.edit} Ver y Editar
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 font-bold">
                              <Eye className="w-3 h-3" /> {selectedProfileStats.view} Solo Ver
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 font-bold">
                              <EyeOff className="w-3 h-3" /> {selectedProfileStats.hidden} Ocultas
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Visualizaciones Extra Individuales (Opcional — sincronizado con Usuarios y Roles) */}
                      {!isSuperAdminAccess && (
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                          <div>
                            <h6 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-[#e84b73]" />
                              <span>Visualizaciones Extra Individuales (Opcional)</span>
                            </h6>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Si este empleado necesita acceso adicional a pantallas fuera de su perfil base, agregalas acá con permiso de{' '}
                              <strong>Ver</strong>, <strong>Crear</strong> o <strong>Ver y Editar</strong>.
                            </p>
                          </div>

                          {availableExtraModules.length === 0 ? (
                            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium">
                              El perfil seleccionado ya tiene acceso completo (<strong>Ver y Editar</strong>) en todas las visualizaciones ({APP_MODULES.length}/{APP_MODULES.length}).
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full min-w-0">
                              <select
                                value={pendingExtraModule}
                                onChange={(e) =>
                                  setPendingExtraModule(e.target.value as AppModuleKey | '')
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
                                        const baseLvl =
                                          selectedProfileObj?.moduleAccess?.[m.key] || 'none';
                                        const baseTag =
                                          baseLvl === 'view'
                                            ? 'Solo Ver en perfil'
                                            : 'Oculto en perfil';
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
                                value={pendingExtraLevel}
                                onChange={(e) =>
                                  setPendingExtraLevel(e.target.value as UserExtraModuleLevel)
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
                                disabled={!pendingExtraModule}
                                className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold shrink-0 whitespace-nowrap transition cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Agregar</span>
                              </button>
                            </div>
                          )}

                          {Object.keys(extraModulePermissions || {}).length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">
                              Este empleado utiliza únicamente las visualizaciones definidas en su perfil base.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {(
                                Object.entries(extraModulePermissions || {}) as [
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
                                      title="Quitar visualización extra"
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

                      {/* Contraseña Temporal (alta de usuario nuevo O cambio de correo de usuario existente) */}
                      {(!linkedUser || (isEmailChanged && !conflictingEmailUser)) && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-extrabold text-[11px] uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                              <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                              <span>
                                {isEmailChanged
                                  ? 'Nuevo acceso en Auth por cambio de correo'
                                  : 'Contraseña Temporal de Primer Ingreso'}
                              </span>
                            </span>
                            {isEmailChanged ? (
                              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={createAuthOnEmailChange}
                                  onChange={(e) => setCreateAuthOnEmailChange(e.target.checked)}
                                  className="rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                />
                                <span>Crear acceso en Supabase Auth</span>
                              </label>
                            ) : (
                              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={mustChangePassword}
                                  onChange={(e) => setMustChangePassword(e.target.checked)}
                                  className="rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                />
                                <span>Obligar cambio al primer ingreso</span>
                              </label>
                            )}
                          </div>

                          {isEmailChanged && (
                            <p className="text-[11px] text-amber-900/80 leading-snug">
                              {createAuthOnEmailChange
                                ? 'Se creará el acceso para el nuevo correo con esta contraseña temporal y se actualizará el usuario en Usuarios y Roles.'
                                : 'Solo se actualizará el correo en Usuarios y Roles y se vinculará automáticamente cuando ese usuario inicie sesión.'}
                            </p>
                          )}

                          {(!isEmailChanged || createAuthOnEmailChange) && (
                            <>
                              <div className="flex flex-col sm:flex-row gap-2">
                                <div className="relative flex-1 min-w-0">
                                  <input
                                    type={showTempPassword ? 'text' : 'password'}
                                    value={tempPassword}
                                    onChange={(e) => setTempPassword(e.target.value)}
                                    placeholder="Mínimo 6 caracteres"
                                    required={
                                      enableSystemAccess &&
                                      (!linkedUser || (isEmailChanged && createAuthOnEmailChange))
                                    }
                                    className="w-full pl-3 pr-9 py-2 rounded-xl border border-amber-300 bg-white font-mono text-sm font-bold text-slate-900 tracking-wider focus:outline-none focus:border-[#e84b73]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowTempPassword((v) => !v)}
                                    tabIndex={-1}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                    title={showTempPassword ? 'Ocultar' : 'Mostrar'}
                                  >
                                    {showTempPassword ? (
                                      <EyeOff className="w-4 h-4" />
                                    ) : (
                                      <Eye className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setTempPassword(generateTemporaryPassword(10))}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-100/70 text-amber-900 text-xs font-bold shrink-0 transition cursor-pointer"
                                  title="Generar nueva contraseña temporal"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>Regenerar</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleCopyText(tempPassword, 'temp')}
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

                              {isEmailChanged && (
                                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={mustChangePassword}
                                    onChange={(e) => setMustChangePassword(e.target.checked)}
                                    className="rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                  />
                                  <span>Obligar cambio de contraseña al primer ingreso</span>
                                </label>
                              )}
                            </>
                          )}
                        </div>
                      )}

                      <p className="text-[11px] text-slate-500">
                        Las concesiones que asignes abajo se sincronizarán automáticamente con los permisos del usuario en <strong>Usuarios y Roles</strong>.
                      </p>
                    </div>
                  )}
                </div>

                {/* Concesiones donde trabaja este operario */}
                <CenterAssignmentPicker
                  centers={allCenters}
                  allSelected={allCentersFlag}
                  selectedCenterIds={assignedCenterIds}
                  onChangeAll={setAllCentersFlag}
                  onChangeSelectedIds={setAssignedCenterIds}
                  title="Concesiones donde trabaja este empleado"
                  allLabel="Habilitado en todas las concesiones"
                  description="Podrá marcar ingreso/egreso y acceder en las concesiones tildadas; se sincroniza automáticamente con Usuarios y Roles."
                />
              </div>
            )}

            {/* PESTAÑA 2: DATOS DE PAGO */}
            {activeTab === 'pago' && (
              <div className="space-y-6">
                <h4 className="font-extrabold text-slate-900 text-sm border-b border-slate-100 pb-2">
                  Datos de Cuenta & Depósito de Haberes
                </h4>

                {/* Compañía de Cuenta (Badges/Logos selector) */}
                <div className="space-y-2">
                  <label className="font-bold text-slate-700 text-xs block">
                    Compañía de Cuenta / Entidad Financiera:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {['Mercado Pago', 'Naranja X', 'Banco', 'Ualá', 'Otra'].map((compName) => (
                      <button
                        key={compName}
                        type="button"
                        onClick={() => setBankCompany(compName as any)}
                        className={`py-3 px-2 rounded-2xl border text-center transition flex items-center justify-center ${
                          bankCompany === compName
                            ? 'border-rose-500 bg-rose-50/60 ring-2 ring-rose-500/20 font-extrabold text-rose-900 shadow-xs'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold'
                        }`}
                      >
                        <span className="text-xs">{compName}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Tipo de Cuenta:</label>
                    <select
                      value={accountType}
                      onChange={(e) => setAccountType(e.target.value as any)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold cursor-pointer"
                    >
                      <option value="CVU">CVU (Virtual)</option>
                      <option value="Caja de Ahorro">Caja de Ahorro</option>
                      <option value="Cuenta Corriente">Cuenta Corriente</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Número de CBU / CVU:</label>
                    <input
                      type="text"
                      value={cbuCvu}
                      onChange={(e) => setCbuCvu(e.target.value)}
                      placeholder="0000003100089123849102"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Alias de Cuenta:</label>
                    <input
                      type="text"
                      value={alias}
                      onChange={(e) => setAlias(e.target.value)}
                      placeholder="GIULIANA.NIETO.MP"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold uppercase"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* PESTAÑA 3: VALOR HORA */}
            {activeTab === 'valor_hora' && (
              <div className="space-y-6">
                <h4 className="font-extrabold text-slate-900 text-sm border-b border-slate-100 pb-2">
                  Configuración del Valor Hora & Ajuste Paritario
                </h4>

                <div className="bg-rose-50/50 p-5 rounded-3xl border border-rose-200 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-slate-500 font-medium block">Valor Hora Anterior:</span>
                      <strong className="text-base font-black text-slate-700 font-mono">
                        $ {(employeeToEdit?.hourlyRate || 0).toLocaleString('es-AR')}
                      </strong>
                    </div>

                    <div>
                      <label className="font-bold text-slate-900 block mb-1">Nuevo Valor Hora ($):</label>
                      <input
                        type="number"
                        min="0"
                        value={rateAdjustment}
                        onChange={(e) => setRateAdjustment(Number(e.target.value))}
                        className="w-full p-2.5 bg-white border border-rose-300 rounded-xl text-base font-black font-mono text-rose-900 focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div>
                      <span className="text-slate-500 font-medium block">% Variación Calculada:</span>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span
                          className={`text-base font-black font-mono px-3 py-1 rounded-xl border ${
                            calculatePct(employeeToEdit?.hourlyRate || 0, rateAdjustment) > 0
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          +{calculatePct(employeeToEdit?.hourlyRate || 0, rateAdjustment)}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-800 block mb-1">
                      Observación / Motivo del Cambio de Valor Hora:
                    </label>
                    <textarea
                      rows={2}
                      value={rateChangeNotes}
                      onChange={(e) => setRateChangeNotes(e.target.value)}
                      placeholder="Ej.: Aumento paritario sindicato gastronómicos Julio 2026."
                      className="w-full p-3 text-xs bg-white border border-rose-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* PESTAÑA 4: CRONOGRAMA LABORAL */}
            {activeTab === 'cronograma' && (() => {
              const baseRate = rateAdjustment || hourlyRate || 0;
              const pct = specialHoursPercentage || 50;
              const calculatedSpecialRate = Math.round(baseRate * (1 + pct / 100));

              return (
                <div className="space-y-5">
                  {/* Banner Informativo */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-slate-900 to-slate-800 text-white p-4 rounded-2xl border border-slate-700 shadow-sm">
                    <div>
                      <h4 className="font-extrabold text-sm flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-400" />
                        <span>Cronograma Laboral (Doble Turno & Hora Especial)</span>
                      </h4>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        Asigna uno o más turnos por día. Marca <span className="text-amber-300 font-bold">"Aplica Hora Especial"</span> para aplicar un incremento del <span className="font-extrabold text-amber-400">+{pct}%</span>.
                      </p>
                    </div>
                    <div className="bg-slate-800/90 px-3.5 py-1.5 rounded-xl border border-slate-700 text-right shrink-0">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Valor Hora Especial Calculado</span>
                      <span className="font-mono font-black text-emerald-400 text-xs">
                        ${calculatedSpecialRate.toLocaleString('es-AR')} / hr
                      </span>
                    </div>
                  </div>

                  {/* Días y Turnos */}
                  <div className="space-y-4">
                    {ALL_DAYS.map((day) => {
                      const dayShifts = schedule.filter((s) => s.day === day);
                      return (
                        <div key={day} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                          {/* Cabecera del Día */}
                          <div className="bg-slate-100/80 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-slate-900 text-xs uppercase tracking-wider">{day}</span>
                              {dayShifts.length > 1 && (
                                <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-black border border-purple-200">
                                  {dayShifts.length} TURNOS (DOBLE TURNO)
                                </span>
                              )}
                              {dayShifts.length === 1 && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[10px] font-bold">
                                  1 Turno
                                </span>
                              )}
                              {dayShifts.length === 0 && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  Sin Turnos (Franco)
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleAddShift(day)}
                              className="flex items-center gap-1 px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-[11px] rounded-xl border border-rose-200 transition shadow-xs"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Agregar Turno</span>
                            </button>
                          </div>

                          {/* Lista de Turnos para este día */}
                          {dayShifts.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400 bg-slate-50/30 italic">
                              No hay turnos configurados para el {day}. Presiona "+ Agregar Turno" para asignarle un horario.
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-100">
                              {dayShifts.map((shift, idx) => (
                                <div
                                  key={shift.id}
                                  className={`p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs transition ${
                                    shift.active ? 'bg-white' : 'bg-slate-50/70 opacity-60'
                                  }`}
                                >
                                  {/* Nombre de Turno */}
                                  <div className="w-36">
                                    <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Etiqueta Turno:</label>
                                    <input
                                      type="text"
                                      disabled={!shift.active}
                                      value={shift.shiftName || `Turno ${idx + 1}`}
                                      onChange={(e) => handleUpdateShift(shift.id, 'shiftName', e.target.value)}
                                      placeholder="Ej. Turno Mañana"
                                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-bold text-slate-800 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-rose-500"
                                    />
                                  </div>

                                  {/* Rango de Horas */}
                                  <div className="flex items-center gap-2">
                                    <div>
                                      <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Hora Inicio:</label>
                                      <input
                                        type="time"
                                        disabled={!shift.active}
                                        value={shift.startTime}
                                        onChange={(e) => handleUpdateShift(shift.id, 'startTime', e.target.value)}
                                        className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                                      />
                                    </div>
                                    <span className="self-end pb-2 font-bold text-slate-400">a</span>
                                    <div>
                                      <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Hora Fin:</label>
                                      <input
                                        type="time"
                                        disabled={!shift.active}
                                        value={shift.endTime}
                                        onChange={(e) => handleUpdateShift(shift.id, 'endTime', e.target.value)}
                                        className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                                      />
                                    </div>
                                  </div>

                                  {/* Checkbox Hora Especial */}
                                  <div className="flex items-center gap-2 bg-amber-50/80 border border-amber-200 px-3 py-2 rounded-xl mt-3 sm:mt-0">
                                    <label className="flex items-center gap-2 cursor-pointer select-none">
                                      <input
                                        type="checkbox"
                                        disabled={!shift.active}
                                        checked={shift.isSpecialHours || false}
                                        onChange={(e) => handleUpdateShift(shift.id, 'isSpecialHours', e.target.checked)}
                                        className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                                      />
                                      <span className="font-extrabold text-amber-950 text-xs">Aplica Hora Especial</span>
                                    </label>

                                    {shift.isSpecialHours && (
                                      <span className="px-2 py-0.5 rounded-md font-mono font-black text-[10px] bg-amber-200 text-amber-900 border border-amber-300">
                                        +{pct}% (${calculatedSpecialRate.toLocaleString('es-AR')})
                                      </span>
                                    )}
                                  </div>

                                  {/* Switch Habilitado / Eliminar */}
                                  <div className="flex items-center gap-3">
                                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700">
                                      <input
                                        type="checkbox"
                                        checked={shift.active}
                                        onChange={(e) => handleUpdateShift(shift.id, 'active', e.target.checked)}
                                        className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                                      />
                                      <span>Activo</span>
                                    </label>

                                    <button
                                      type="button"
                                      onClick={() => handleRemoveShift(shift.id)}
                                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                      title="Eliminar turno"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* PESTAÑA 5: HISTORIAL PRECIO HORA */}
            {activeTab === 'historial' && (
              <div className="space-y-6">
                <h4 className="font-extrabold text-slate-900 text-sm border-b border-slate-100 pb-2">
                  Log Histórico de Valor Hora
                </h4>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                          <th className="p-3">Fecha y Hora</th>
                          <th className="p-3 text-right">Valor Anterior</th>
                          <th className="p-3 text-right">Valor Nuevo</th>
                          <th className="p-3 text-center">% Aumento</th>
                          <th className="p-3">Usuario Modificación</th>
                          <th className="p-3">Observaciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {logs.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-slate-400">
                              No existen registros históricos de variación de tarifa.
                            </td>
                          </tr>
                        ) : (
                          logs.map((log) => (
                            <tr key={log.id} className="hover:bg-slate-50">
                              <td className="p-3 font-mono text-slate-600">{log.timestamp}</td>
                              <td className="p-3 text-right font-mono text-slate-500">
                                $ {log.oldPrice.toLocaleString('es-AR')}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-slate-900">
                                $ {log.newPrice.toLocaleString('es-AR')}
                              </td>
                              <td className="p-3 text-center">
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                  +{log.percentageIncrease}%
                                </span>
                              </td>
                              <td className="p-3 font-bold text-slate-700">{log.modifiedBy}</td>
                              <td className="p-3 text-slate-500">{log.notes || '-'}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer Bar */}
        <div className="bg-slate-900 px-3.5 py-3 sm:p-4 border-t border-slate-800 flex flex-row items-center justify-between gap-2 shrink-0 text-white w-full">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition text-center disabled:opacity-50 cursor-pointer shrink-0"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs rounded-xl shadow-lg transition disabled:opacity-70 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>
                    {isNewlyAssociatedExistingUser
                      ? 'Guardar Empleado y Asociar Usuario'
                      : enableSystemAccess && !linkedUser
                      ? 'Guardar Empleado y Crear Acceso'
                      : 'Guardar Empleado'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Modal Resumen de Credenciales Creadas */}
      {createdCredentials && (
        <div className="fixed inset-0 z-[70] bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Check className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">
                    Empleado y acceso creados con éxito
                  </h3>
                  <p className="text-[11px] text-slate-600">{createdCredentials.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Compartí estas credenciales con el empleado. Ya quedó registrado también en{' '}
                <strong>Maestros → Usuarios y Roles</strong>.
              </p>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Rol y Perfil
                  </span>
                  <span className="font-bold text-slate-800 text-xs">
                    {createdCredentials.roleProfileLabel}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200">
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
                    En tu proyecto de Supabase está activo <strong>Confirm email</strong>. Si querés que el empleado ingrese sin confirmar su correo, desactivá <em>Confirm email</em> en <strong>Authentication → Providers → Email</strong>.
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
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Listo, cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
