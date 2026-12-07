import { AppUser, Employee, SecurityProfile } from '../types';

/**
 * Determina si el usuario autenticado tiene perfil/rol de Administrador
 * para visualizar información global de todos los empleados en RRHH.
 */
export function isHrAdminUser(
  appUser: AppUser | null,
  activeProfile: SecurityProfile | null,
  activeRoleName: string | null
): boolean {
  if (!appUser) return false;
  if (appUser.isSuperAdmin) return true;
  if (appUser.role === 'admin') return true;

  const candidates = [
    activeRoleName,
    activeProfile?.roleName,
    activeProfile?.name,
    appUser.profileName,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

  return candidates.some((val) => val.includes('admin'));
}

/**
 * Encuentra el legajo de empleado vinculado al usuario autenticado (por email o DNI).
 */
export function findOwnEmployee(
  appUser: AppUser | null,
  employees: Employee[]
): Employee | null {
  if (!appUser) return null;

  const userEmail = appUser.email?.trim().toLowerCase();
  if (userEmail) {
    const byEmail = employees.find(
      (e) => e.loginEmail?.trim().toLowerCase() === userEmail
    );
    if (byEmail) return byEmail;
  }

  const userDni = appUser.dni?.trim();
  if (userDni) {
    const byDni = employees.find((e) => e.dni?.trim() === userDni);
    if (byDni) return byDni;
  }

  return null;
}

/**
 * Verifica si un registro de RRHH (marcación, adelanto, consumo o detalle de liquidación)
 * pertenece al usuario autenticado.
 */
export function isOwnHrRecord(
  record: { employeeId?: string; dni?: string },
  ownEmployee: Employee | null,
  appUser: AppUser | null
): boolean {
  if (ownEmployee && record.employeeId && record.employeeId === ownEmployee.id) {
    return true;
  }

  const ownDni = ownEmployee?.dni?.trim() || appUser?.dni?.trim();
  if (ownDni && record.dni?.trim() === ownDni) {
    return true;
  }

  return false;
}
