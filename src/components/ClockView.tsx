import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useCenters } from '../context/CenterContext';
import { findOwnEmployee, isHrAdminUser, isOwnHrRecord } from '../lib/hrAccess';
import { ClockRecord, ClockState } from '../types';
import { ClockCorrectionModal } from './ClockCorrectionModal';
import { ClockConfirmModal } from './ClockConfirmModal';
import { StandardDataTable, Column } from './ui/DataTable';
import {
  Clock,
  LogIn,
  LogOut,
  Search,
  Users,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Edit3,
  Ban,
  Info,
  DollarSign,
  Calendar,
  Sparkles,
  UserCheck,
  Timer,
  MapPin,
  ArrowRight,
} from 'lucide-react';

export const ClockView: React.FC = () => {
  const { clockRecords, allClockRecords, employees, clockIn, clockOut, branding, showToast } = useApp();
  const { appUser, activeProfile, activeRoleName } = useAuth();
  const { activeCenter, accessibleCenters, canUseConsolidatedView } = useCenters();

  const isAdmin = useMemo(
    () => isHrAdminUser(appUser, activeProfile, activeRoleName),
    [appUser, activeProfile, activeRoleName]
  );

  const ownEmployee = useMemo(
    () => findOwnEmployee(appUser, employees),
    [appUser, employees]
  );

  // Mode: 'empleado' (Terminal Operativa) vs 'admin' (Control / Mis Marcaciones)
  const [viewMode, setViewMode] = useState<'empleado' | 'admin'>('empleado');
  const [adminShowAllCenters, setAdminShowAllCenters] = useState<boolean>(false);

  // Form State - Vista Empleado
  const [dniInput, setDniInput] = useState(() =>
    isAdmin ? '' : ownEmployee?.dni || appUser?.dni || ''
  );

  useEffect(() => {
    if (!isAdmin) {
      setDniInput(ownEmployee?.dni || appUser?.dni || '');
    }
  }, [isAdmin, ownEmployee, appUser]);
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Confirm Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    type: 'in' | 'out';
    employeeName: string;
    dni: string;
    position?: string;
    checkInTime?: string;
    checkInCenterName?: string;
  } | null>(null);

  // Filters State - Vista Admin / Historial
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedState, setSelectedState] = useState<string>('todas');

  // Modal State
  const [editingRecord, setEditingRecord] = useState<ClockRecord | null>(null);

  // Auto-find employee when typing DNI (busca marcación abierta en CUALQUIER concesión para permitir salida tras traslado)
  const cleanDni = (isAdmin ? dniInput : ownEmployee?.dni || appUser?.dni || '').trim();
  const matchedEmployee = isAdmin
    ? employees.find((e) => e.dni === cleanDni)
    : ownEmployee || undefined;
  const openRecordForEmployee = cleanDni
    ? allClockRecords.find(
        (r) =>
          r.state === 'Abierta' &&
          (isAdmin ? r.dni === cleanDni : isOwnHrRecord(r, ownEmployee, appUser))
      )
    : undefined;

  // Ingresos abiertos en curso: incluye ingresos hechos en otra concesión para poder marcar la salida acá
  const activeClockRecords = useMemo(
    () =>
      allClockRecords.filter(
        (r) =>
          r.state === 'Abierta' && (isAdmin || isOwnHrRecord(r, ownEmployee, appUser))
      ),
    [allClockRecords, isAdmin, ownEmployee, appUser]
  );

  const handleOpenClockInModal = () => {
    if (!cleanDni) {
      setFeedbackMessage({ type: 'error', text: 'Por favor ingrese su número de DNI.' });
      return;
    }
    if (!matchedEmployee) {
      setFeedbackMessage({ type: 'error', text: `No existe ningún empleado registrado con el DNI ${cleanDni}.` });
      return;
    }
    if (openRecordForEmployee) {
      setFeedbackMessage({
        type: 'error',
        text: `El empleado ${matchedEmployee.name} ya posee un ingreso abierto desde las ${openRecordForEmployee.checkIn.substring(11)}. Registre la salida en el panel.`,
      });
      return;
    }

    setConfirmModal({
      isOpen: true,
      type: 'in',
      employeeName: matchedEmployee.name,
      dni: matchedEmployee.dni,
      position: matchedEmployee.position,
    });
  };

  const handleOpenClockOutModal = (record: ClockRecord) => {
    const emp = employees.find((e) => e.dni === record.dni);
    setConfirmModal({
      isOpen: true,
      type: 'out',
      employeeName: record.employeeName,
      dni: record.dni,
      position: emp?.position,
      checkInTime: record.checkIn,
      checkInCenterName: record.checkInCenterName || record.centerName || 'Casa Central',
    });
  };

  const handleConfirmClockIn = () => {
    if (!confirmModal) return;
    const result = clockIn(confirmModal.dni);
    if (result.success) {
      setFeedbackMessage({ type: 'success', text: result.message });
      showToast(result.message, 'success');
      if (isAdmin) setDniInput('');
      setTimeout(() => setFeedbackMessage(null), 5000);
    } else {
      setFeedbackMessage({ type: 'error', text: result.message });
    }
    setConfirmModal(null);
  };

  const handleConfirmClockOut = () => {
    if (!confirmModal) return;
    const result = clockOut(confirmModal.dni);
    if (result.success) {
      setFeedbackMessage({ type: 'success', text: result.message });
      showToast(result.message, 'success');
      if (isAdmin) setDniInput('');
      setTimeout(() => setFeedbackMessage(null), 5000);
    } else {
      setFeedbackMessage({ type: 'error', text: result.message });
    }
    setConfirmModal(null);
  };

  const getElapsedTimeStr = (checkInStr: string) => {
    try {
      const tIn = new Date(checkInStr.replace(' ', 'T')).getTime();
      const now = Date.now();
      const diffMs = Math.max(0, now - tIn);
      const totalMins = Math.floor(diffMs / (1000 * 60));
      const hrs = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      if (hrs > 0) return `${hrs} hs ${mins} min`;
      return `${mins} min`;
    } catch (e) {
      return '0 min';
    }
  };

  const handleClockOut = () => {
    if (!cleanDni) {
      setFeedbackMessage({ type: 'error', text: 'Por favor ingrese su número de DNI.' });
      return;
    }

    const result = clockOut(cleanDni);
    if (result.success) {
      setFeedbackMessage({ type: 'success', text: result.message });
      setDniInput('');
      setTimeout(() => setFeedbackMessage(null), 4000);
    } else {
      setFeedbackMessage({ type: 'error', text: result.message });
    }
  };

  const baseHistoryRecords =
    adminShowAllCenters && (canUseConsolidatedView || accessibleCenters.length > 1)
      ? allClockRecords
      : clockRecords;

  const adminSourceRecords = useMemo(
    () =>
      isAdmin
        ? baseHistoryRecords
        : baseHistoryRecords.filter((r) => isOwnHrRecord(r, ownEmployee, appUser)),
    [baseHistoryRecords, isAdmin, ownEmployee, appUser]
  );

  // Export records to CSV
  const handleExportCSV = () => {
    if (adminSourceRecords.length === 0) {
      alert('No existen registros para exportar.');
      return;
    }

    const headers = [
      'ID',
      'DNI',
      'Empleado',
      'Concesion Entrada',
      'Concesion Salida',
      'Entrada',
      'Salida',
      'Horas Trabajadas',
      'Valor Hora',
      'Costo Total',
      'Estado',
      'Motivo Correccion',
    ];

    const rows = adminSourceRecords.map((r) => [
      r.id,
      r.dni,
      `"${r.employeeName}"`,
      `"${r.checkInCenterName || r.centerName || 'Casa Central'}"`,
      `"${r.checkOut ? (r.checkOutCenterName || r.checkInCenterName || r.centerName || 'Casa Central') : 'Pendiente'}"`,
      r.checkIn,
      r.checkOut || '',
      r.hoursWorked || 0,
      r.hourlyRate,
      r.totalCost || 0,
      r.state,
      `"${r.modificationReason || ''}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `marcaciones_rrhh_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered records for admin view
  const filteredRecords = adminSourceRecords.filter((r) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchDni = r.dni.toLowerCase().includes(q);
      const matchName = r.employeeName.toLowerCase().includes(q);
      const matchInCenter = (r.checkInCenterName || r.centerName || '').toLowerCase().includes(q);
      const matchOutCenter = (r.checkOutCenterName || '').toLowerCase().includes(q);
      if (!matchDni && !matchName && !matchInCenter && !matchOutCenter) return false;
    }

    if (selectedState !== 'todas' && r.state !== selectedState) {
      return false;
    }

    return true;
  });

  // Admin KPI calculations
  const openCount = adminSourceRecords.filter((r) => r.state === 'Abierta').length;
  const closedCount = adminSourceRecords.filter((r) => r.state === 'Cerrada' || r.state === 'Corregida').length;
  const totalHours = adminSourceRecords
    .filter((r) => r.state !== 'Anulada')
    .reduce((sum, r) => sum + (r.hoursWorked || 0), 0);
  const totalCostSum = adminSourceRecords
    .filter((r) => r.state !== 'Anulada')
    .reduce((sum, r) => sum + (r.totalCost || 0), 0);

  // Table Columns
  const columns: Column<ClockRecord>[] = [
    {
      key: 'employeeName',
      header: 'Empleado',
      sortable: true,
      render: (r) => (
        <div>
          <span className="font-extrabold text-slate-900 text-xs block">{r.employeeName}</span>
          <span className="font-mono text-[10px] text-slate-500">DNI: {r.dni}</span>
        </div>
      ),
    },
    {
      key: 'centerName',
      header: 'Lugares de Marcación',
      sortable: true,
      render: (r) => {
        const inName = r.checkInCenterName || r.centerName || 'Casa Central';
        const outName = r.checkOut
          ? r.checkOutCenterName || inName
          : null;
        const isDifferent = Boolean(outName && outName.toLowerCase() !== inName.toLowerCase());

        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
              isDifferent
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <MapPin
              className={`w-3.5 h-3.5 shrink-0 ${
                isDifferent ? 'text-amber-600' : 'text-amber-500'
              }`}
            />
            <span>
              Entrada: <strong>{inName}</strong> — Salida:{' '}
              {outName ? (
                <strong>{outName}</strong>
              ) : (
                <span className="italic font-normal text-amber-700">Pendiente</span>
              )}
            </span>
          </span>
        );
      },
    },
    {
      key: 'checkIn',
      header: 'Entrada',
      sortable: true,
      render: (r) => (
        <span className="font-mono text-xs font-bold text-slate-800">{r.checkIn}</span>
      ),
    },
    {
      key: 'checkOut',
      header: 'Salida',
      render: (r) => (
        <span className="font-mono text-xs font-bold text-slate-800">
          {r.checkOut ? r.checkOut : <span className="text-amber-600 font-normal italic">Pendiente</span>}
        </span>
      ),
    },
    {
      key: 'hoursWorked',
      header: 'Horas',
      align: 'center',
      render: (r) => (
        <div className="text-center font-mono font-bold text-xs text-slate-900">
          {r.hoursWorked !== undefined ? `${r.hoursWorked} hs` : '-'}
        </div>
      ),
    },
    {
      key: 'hourlyRate',
      header: 'Valor Hora',
      align: 'right',
      render: (r) => (
        <div className="text-right font-mono font-bold text-xs text-slate-700">
          $ {r.hourlyRate.toLocaleString('es-AR')}
        </div>
      ),
    },
    {
      key: 'totalCost',
      header: 'Costo Total',
      align: 'right',
      render: (r) => (
        <div className="text-right font-mono font-black text-xs text-slate-900">
          {r.totalCost !== undefined ? `$ ${r.totalCost.toLocaleString('es-AR')}` : '-'}
        </div>
      ),
    },
    {
      key: 'state',
      header: 'Estado',
      align: 'center',
      render: (r) => {
        const badges: Record<ClockState, { bg: string; text: string; border: string }> = {
          Abierta: { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300' },
          Cerrada: { bg: 'bg-sky-100', text: 'text-sky-800', border: 'border-sky-300' },
          Corregida: { bg: 'bg-amber-100', text: 'text-amber-900', border: 'border-amber-300' },
          Anulada: { bg: 'bg-rose-100', text: 'text-rose-800', border: 'border-rose-300' },
        };
        const st = badges[r.state] || badges.Abierta;
        return (
          <div className="flex justify-center">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${st.bg} ${st.text} ${st.border}`}>
              {r.state}
            </span>
          </div>
        );
      },
    },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            header: 'Acciones',
            align: 'center' as const,
            render: (r: ClockRecord) => (
              <div className="flex items-center justify-center gap-1.5">
                <button
                  onClick={() => setEditingRecord(r)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] rounded-xl transition shadow-xs cursor-pointer"
                  title="Corregir / Auditar Marcación"
                >
                  <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Corregir</span>
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Top Section Header & View Mode Switcher */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-6 h-6 text-rose-600" />
            <span>Recursos Humanos — Marcación de Horas</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Registro de asistencia de personal, cálculo automático de jornadas y auditoría.
          </p>
        </div>

        {/* View Mode Toggle Switcher — Carrusel horizontal en móvil */}
        <div className="flex items-center p-1 bg-slate-100 rounded-2xl border border-slate-200 overflow-x-auto no-scrollbar w-full md:w-auto max-w-full">
          <button
            type="button"
            onClick={() => setViewMode('empleado')}
            className={`flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition whitespace-nowrap shrink-0 flex-1 md:flex-none cursor-pointer ${
              viewMode === 'empleado'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span>Vista Empleado</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('admin')}
            className={`flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition whitespace-nowrap shrink-0 flex-1 md:flex-none cursor-pointer ${
              viewMode === 'admin'
                ? 'bg-slate-900 text-white shadow-md'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{isAdmin ? 'Control Admin' : 'Mis Marcaciones'}</span>
          </button>
        </div>
      </div>

      {/* VISTA 1: VISTA EMPLEADO (OPERATIVA) */}
      {viewMode === 'empleado' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Clock Terminal Box */}
            <div className="lg:col-span-2 bg-white p-4 sm:p-8 rounded-3xl border border-slate-200 shadow-sm space-y-5 sm:space-y-6">
              <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <h3 className="font-black text-slate-900 text-base flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>Terminal de Marcación Rápida</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ingrese su DNI para validar su identidad y registrar el ingreso de jornada.
                  </p>
                </div>
                {activeCenter && (
                  <span className="self-start sm:self-auto px-3 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-full font-extrabold text-xs inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                    <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{activeCenter.name}</span>
                  </span>
                )}
              </div>

              {/* DNI Input */}
              <div className="space-y-4">
                <div>
                  <label className="font-extrabold text-slate-800 text-xs block mb-1">
                    {isAdmin ? 'Ingrese su DNI' : 'Tu DNI registrado'}{' '}
                    <span className="text-rose-600">*</span>:
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={cleanDni}
                      readOnly={!isAdmin}
                      disabled={!isAdmin}
                      onChange={(e) => {
                        if (!isAdmin) return;
                        setDniInput(e.target.value);
                        setFeedbackMessage(null);
                      }}
                      placeholder="Ej.: 42893400"
                      className="w-full p-4 pl-12 bg-slate-50 border-2 border-slate-200 focus:border-rose-500 rounded-2xl text-lg font-mono font-black text-slate-900 focus:outline-none disabled:opacity-80 disabled:bg-slate-100 transition"
                    />
                    <Search className="w-6 h-6 text-slate-400 absolute left-4 top-4" />
                  </div>
                </div>

                {/* Employee Lookup Result Card */}
                {matchedEmployee ? (
                  <div className="p-4 bg-emerald-50/80 border-2 border-emerald-300 rounded-2xl flex items-center gap-4 animate-in fade-in duration-150">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white font-black text-sm flex items-center justify-center shadow-xs shrink-0">
                      {matchedEmployee.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-black text-emerald-950 text-sm truncate">{matchedEmployee.name}</h4>
                        <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-emerald-200 text-emerald-900 border border-emerald-300">
                          {matchedEmployee.position}
                        </span>
                      </div>
                      <p className="text-xs text-emerald-800 font-mono mt-0.5">DNI: {matchedEmployee.dni}</p>
                    </div>
                  </div>
                ) : cleanDni ? (
                  <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-extrabold text-rose-800 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>No existe ningún empleado registrado con el DNI {cleanDni}.</span>
                  </div>
                ) : null}

                {/* Open Record Notice Banner */}
                {openRecordForEmployee && (
                  <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl flex items-center gap-3 text-amber-900">
                    <Clock className="w-6 h-6 text-amber-600 shrink-0" />
                    <div className="text-xs">
                      <span className="font-extrabold block">Marcación Abierta Detectada</span>
                      <span>
                        Ingreso registrado el <strong>{openRecordForEmployee.checkIn}</strong> en{' '}
                        <strong>
                          {openRecordForEmployee.checkInCenterName ||
                            openRecordForEmployee.centerName ||
                            'Casa Central'}
                        </strong>
                        . Podés registrar la salida ahora desde{' '}
                        <strong>{activeCenter?.name || 'esta concesión'}</strong> en el panel inferior.
                      </span>
                    </div>
                  </div>
                )}

                {/* Action Button: REGISTRAR INGRESO */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleOpenClockInModal}
                    disabled={Boolean(openRecordForEmployee) || !matchedEmployee}
                    className={`w-full p-5 rounded-2xl flex items-center justify-center gap-3 font-black text-base transition shadow-lg ${
                      Boolean(openRecordForEmployee) || !matchedEmployee
                        ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed shadow-none'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white active:scale-95 shadow-emerald-600/30'
                    }`}
                  >
                    <LogIn className="w-6 h-6" />
                    <span>REGISTRAR INGRESO (SOLICITA OK)</span>
                  </button>
                </div>

                {/* Feedback Message Alert */}
                {feedbackMessage && (
                  <div
                    className={`p-4 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                      feedbackMessage.type === 'success'
                        ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                        : 'bg-rose-100 border-rose-300 text-rose-900'
                    }`}
                  >
                    {feedbackMessage.type === 'success' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                    )}
                    <span>{feedbackMessage.text}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Info Card Sidebar */}
            <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200 space-y-4 h-fit">
              <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <Info className="w-4 h-4 text-rose-600" />
                <span>Información de la Terminal</span>
              </h4>

              <ul className="space-y-3 text-xs text-slate-600">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Requiere confirmación explícita (OK) para validar la entrada por nombre.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Lista todos los colaboradores trabajando con opción de marcar salida por línea.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>No muestra importes de tarifas ni valores de costo de jornada en la vista operativa.</span>
                </li>
              </ul>
            </div>
          </div>

          {/* PANEL DE INGRESOS REGISTRADOS ACTIVOS (EN JORNADA) */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                  <Clock className="w-4.5 h-4.5 text-indigo-600" />
                  <span>{isAdmin ? 'Ingresos Registrados Activos' : 'Tu Ingreso Activo'}</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isAdmin
                    ? 'Colaboradores actualmente en jornada de trabajo.'
                    : 'Estado de tu jornada actual en curso.'}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-900 font-extrabold text-xs border border-indigo-200">
                {activeClockRecords.length} Activos
              </span>
            </div>

            {activeClockRecords.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
                <Clock className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-500">No hay ingresos activos en este momento.</p>
                <p className="text-[11px] text-slate-400">Ingrese su DNI arriba para registrar una nueva entrada.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {activeClockRecords.map((record) => {
                  const emp = employees.find((e) => e.dni === record.dni);
                  const entryPlace =
                    record.checkInCenterName || record.centerName || 'Casa Central';
                  const isDifferentFromCurrent = Boolean(
                    activeCenter?.name &&
                      entryPlace.toLowerCase() !== activeCenter.name.toLowerCase()
                  );
                  return (
                    <div
                      key={record.id}
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                        isDifferentFromCurrent
                          ? 'bg-amber-50/60 hover:bg-amber-50 border-amber-300'
                          : 'bg-slate-50 hover:bg-slate-100/80 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0">
                          {record.employeeName.substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-extrabold text-slate-900 text-xs truncate">{record.employeeName}</h4>
                          <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono mt-0.5">
                            <span>DNI: {record.dni}</span>
                            {emp && <span className="text-slate-400">• {emp.position}</span>}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            <span className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              Entrada: {record.checkIn.substring(11)} hs
                            </span>
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-white border border-slate-200 text-[10px] font-extrabold text-slate-700">
                              <MapPin className="w-3 h-3 text-amber-500" />
                              {entryPlace}
                            </span>
                            {isDifferentFromCurrent && activeCenter && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-amber-100 border border-amber-300 text-[10px] font-extrabold text-amber-900">
                                <ArrowRight className="w-3 h-3 text-amber-600" />
                                Salida en {activeCenter.name}
                              </span>
                            )}
                            <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded border border-emerald-200 flex items-center gap-1">
                              <Timer className="w-3 h-3 text-emerald-600" />
                              {getElapsedTimeStr(record.checkIn)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenClockOutModal(record)}
                        className="flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-md transition active:scale-95 shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Registrar Salida</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VISTA 2: VISTA ADMINISTRADOR (CONTROL) */}
      {viewMode === 'admin' && (
        <div className="space-y-6">
          {/* KPI Dashboard Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-emerald-200 bg-emerald-50/20 shadow-2xs">
              <span className="text-xs text-emerald-700 font-bold uppercase tracking-wider block">
                Marcaciones Abiertas
              </span>
              <div className="text-2xl font-black text-emerald-700 mt-1">{openCount}</div>
              <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">
                Personal actualmente trabajando
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-sky-200 bg-sky-50/20 shadow-2xs">
              <span className="text-xs text-sky-700 font-bold uppercase tracking-wider block">
                Marcaciones Cerradas
              </span>
              <div className="text-2xl font-black text-sky-900 mt-1">{closedCount}</div>
              <span className="text-[11px] text-sky-700 font-semibold mt-1 block">Jornadas completadas</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">
                Total Horas Registradas
              </span>
              <div className="text-2xl font-black text-slate-900 font-mono mt-1">
                {totalHours.toFixed(1)} hs
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Horas acumuladas</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-rose-200 bg-rose-50/20 shadow-2xs">
              <span className="text-xs text-rose-700 font-bold uppercase tracking-wider block">
                Costo Total Estimado
              </span>
              <div className="text-2xl font-black text-rose-900 font-mono mt-1">
                $ {totalCostSum.toLocaleString('es-AR')}
              </div>
              <span className="text-[11px] text-rose-700 font-semibold mt-1 block">
                Monto acumulado a liquidar
              </span>
            </div>
          </div>

          {/* Data Table */}
          <StandardDataTable
            title={isAdmin ? 'Historial de Marcaciones & Auditoría' : 'Mi Historial de Marcaciones'}
            subtitle={
              isAdmin
                ? 'Consulte, corrija y exporte los registros de asistencia.'
                : 'Consulte y exporte únicamente sus registros de asistencia.'
            }
            data={filteredRecords}
            columns={columns}
            keyExtractor={(r) => r.id}
            searchPlaceholder={
              isAdmin ? 'Buscar por DNI, empleado o concesión...' : 'Buscar por fecha o concesión...'
            }
            searchFilterKey={(r) =>
              `${r.dni} ${r.employeeName} ${r.checkInCenterName || r.centerName || ''} ${r.checkOutCenterName || ''} ${r.checkIn}`
            }
            headerActions={
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {(canUseConsolidatedView || accessibleCenters.length > 1) && (
                  <button
                    type="button"
                    onClick={() => setAdminShowAllCenters((prev) => !prev)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-extrabold rounded-xl border transition cursor-pointer ${
                      adminShowAllCenters
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                    title="Alternar entre concesión actual y todas las concesiones"
                  >
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    <span>{adminShowAllCenters ? 'Todas las concesiones' : activeCenter?.name || 'Concesión activa'}</span>
                  </button>
                )}

                {/* State Filter */}
                <select
                  value={selectedState}
                  onChange={(e) => setSelectedState(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
                >
                  <option value="todas">Todos los estados</option>
                  <option value="Abierta">🟢 Abierta</option>
                  <option value="Cerrada">🔵 Cerrada</option>
                  <option value="Corregida">🟠 Corregida</option>
                  <option value="Anulada">🔴 Anulada</option>
                </select>

                {/* CSV Export Button */}
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs rounded-xl shadow-xs transition"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Exportar CSV</span>
                </button>
              </div>
            }
          />

          {/* Admin Info Banner */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Info className="w-5 h-5 text-rose-600 shrink-0" />
              <span>
                Las marcaciones cerradas quedan disponibles automáticamente para el módulo de Liquidación de Sueldos.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Modal Corrección Marcación */}
      {editingRecord && (
        <ClockCorrectionModal
          record={editingRecord}
          onClose={() => setEditingRecord(null)}
        />
      )}

      {/* Modal Confirmación de Marcación (Ingreso / Salida) */}
      {confirmModal && confirmModal.isOpen && (
        <ClockConfirmModal
          isOpen={confirmModal.isOpen}
          type={confirmModal.type}
          employeeName={confirmModal.employeeName}
          dni={confirmModal.dni}
          position={confirmModal.position}
          checkInTime={confirmModal.checkInTime}
          checkInCenterName={confirmModal.checkInCenterName}
          currentCenterName={activeCenter?.name || 'Casa Central'}
          currentTimeStr={new Date().toISOString().replace('T', ' ').substring(0, 16)}
          onConfirm={confirmModal.type === 'in' ? handleConfirmClockIn : handleConfirmClockOut}
          onClose={() => setConfirmModal(null)}
        />
      )}
    </div>
  );
};
