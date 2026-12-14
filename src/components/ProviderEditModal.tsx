import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Provider, DayOfWeek } from '../types';
import { SelectWithInlineAdd } from './ui/Form';
import { storageService } from '../services/storageService';
import { providersService } from '../services/providersService';
import { X, Building2, Save, Calendar, CreditCard, Camera, Upload, Trash2 } from 'lucide-react';

interface ProviderEditModalProps {
  providerToEdit?: Provider | null;
  onClose: () => void;
}

const ALL_DAYS: DayOfWeek[] = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export const ProviderEditModal: React.FC<ProviderEditModalProps> = ({
  providerToEdit,
  onClose,
}) => {
  const { providers, addOrUpdateProvider } = useApp();

  const [name, setName] = useState(providerToEdit?.name || '');
  const [commercialName, setCommercialName] = useState(providerToEdit?.commercialName || '');
  const [rubro, setRubro] = useState(providerToEdit?.rubro || 'Lácteos y Quesos');
  const [contactName, setContactName] = useState(providerToEdit?.contactName || '');
  const [phone, setPhone] = useState(providerToEdit?.phone || '');
  const [whatsapp, setWhatsapp] = useState(providerToEdit?.whatsapp || '');
  const [cuit, setCuit] = useState(providerToEdit?.cuit || '');
  const [cutoffTime, setCutoffTime] = useState(providerToEdit?.cutoffTime || '14:00');
  const [paymentCondition, setPaymentCondition] = useState(
    providerToEdit?.paymentCondition || 'Cuenta Corriente 14 días'
  );
  const [orderDays, setOrderDays] = useState<DayOfWeek[]>(
    providerToEdit?.orderDays || ['Lunes', 'Jueves']
  );
  const [deliveryDays, setDeliveryDays] = useState<DayOfWeek[]>(
    providerToEdit?.deliveryDays || ['Martes', 'Viernes']
  );
  const [logoUrl, setLogoUrl] = useState<string>(providerToEdit?.logoUrl || '');
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setIsUploadingLogo(true);
    try {
      const uploaded = await storageService.uploadProviderPhoto(
        providerToEdit?.code || name || 'PRV',
        file
      );
      if (uploaded?.url) {
        setLogoUrl(uploaded.url);
      }
    } finally {
      setIsUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isSaving) return;

    const newProv: Provider = {
      ...(providerToEdit || {}),
      id: providerToEdit?.id || 'prov-' + Date.now(),
      code: providerToEdit?.code || providersService.generateNextCode(providers),
      name: name.trim(),
      commercialName: commercialName.trim() || name.trim(),
      rubro,
      logoUrl: logoUrl.trim() || undefined,
      contactName: contactName || 'Representante Ventas',
      phone: phone || '+54 11 4000-0000',
      whatsapp: whatsapp || '5491140000000',
      email: providerToEdit?.email || 'ventas@proveedor.com.ar',
      cuit: cuit || '30-11223344-5',
      address: providerToEdit?.address || 'Av. Corrientes 2000, CABA',
      orderDays: orderDays.length > 0 ? orderDays : ['Lunes'],
      deliveryDays: deliveryDays.length > 0 ? deliveryDays : ['Martes'],
      priority: providerToEdit?.priority || 1,
      purchaseFrequency: providerToEdit?.purchaseFrequency || 'Semanal',
      cutoffTime,
      habitualLeadTimeDays: providerToEdit?.habitualLeadTimeDays ?? 1,
      currentAccount: providerToEdit?.currentAccount ?? true,
      acceptsCash: providerToEdit?.acceptsCash ?? true,
      acceptsTransfer: providerToEdit?.acceptsTransfer ?? true,
      acceptsCheque: providerToEdit?.acceptsCheque ?? true,
      paymentTermDays: providerToEdit?.paymentTermDays ?? 14,
      paymentCondition,
      bankName: providerToEdit?.bankName || 'Banco Galicia',
      accountOwner: providerToEdit?.accountOwner || commercialName || name,
      alias: providerToEdit?.alias || name.toUpperCase().replace(/\s+/g, '.') + '.GALICIA',
      active: providerToEdit?.active ?? true,
    };

    setIsSaving(true);
    try {
      const saved = await addOrUpdateProvider(newProv);
      if (!saved) {
        alert('No se pudo guardar el proveedor. Revisa la conexión o intenta nuevamente.');
        return;
      }
      alert('Proveedor guardado exitosamente.');
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl p-6 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto no-scrollbar space-y-4 border border-slate-200"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-orange-600" />
            <span>{providerToEdit ? 'Editar Proveedor' : 'Registrar Nuevo Proveedor'}</span>
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Nombre Comercial:</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej.: Lácteos La Serenísima"
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl font-bold"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700 block mb-1">Rubro / Categoría:</label>
            <SelectWithInlineAdd
              options={[
                { value: 'Lácteos y Quesos', label: 'Lácteos y Quesos' },
                { value: 'Almacén y Secos', label: 'Almacén y Secos' },
                { value: 'Carnicería y Fritos', label: 'Carnicería y Fritos' },
                { value: 'Frutas y Verduras', label: 'Frutas y Verduras' },
                { value: 'Bebidas y Cervezas', label: 'Bebidas y Cervezas' },
                { value: 'Avícola y Huevos', label: 'Avícola y Huevos' },
              ]}
              value={rubro}
              onChange={(e) => setRubro(e.target.value)}
              onInlineAdd={(newRubro) => setRubro(newRubro)}
              inlineAddTitle="Agregar Rubro"
              inlineAddPlaceholder="Ej. Limpieza y Desinfectantes"
              requiredPermission="canInlineCreate"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700 block mb-1">Persona de Contacto:</label>
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Ej.: Carlos Gómez"
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700 block mb-1">Teléfono WhatsApp:</label>
            <input
              type="text"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="Ej.: 5491143218765"
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700 block mb-1">CUIT:</label>
            <input
              type="text"
              value={cuit}
              onChange={(e) => setCuit(e.target.value)}
              placeholder="30-50001234-9"
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700 block mb-1">Horario Cierre Pedidos:</label>
            <input
              type="text"
              value={cutoffTime}
              onChange={(e) => setCutoffTime(e.target.value)}
              placeholder="13:00"
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>
        </div>

        {/* Foto Visual para Tarjeta */}
        <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
          <label className="font-bold text-slate-800 flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-indigo-600" />
            <span>Foto Visual de Tarjeta (Tablero Semanal):</span>
          </label>
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={name || 'Proveedor'}
                className="w-20 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-20 h-14 rounded-xl bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                <Camera className="w-5 h-5" />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs cursor-pointer transition">
                <Upload className="w-3.5 h-3.5" />
                <span>{isUploadingLogo ? 'Subiendo...' : logoUrl ? 'Cambiar Foto' : 'Subir Foto'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={isUploadingLogo}
                  onChange={handleUploadLogo}
                  className="hidden"
                />
              </label>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs cursor-pointer transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Quitar</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Order Days Selection */}
        <div className="pt-2 border-t border-slate-100">
          <label className="font-bold text-xs text-slate-800 block mb-2">
            Días de Control y Pedido (Agenda Semanal):
          </label>
          <div className="flex flex-wrap gap-2">
            {ALL_DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() =>
                  setOrderDays((prev) =>
                    prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
                  )
                }
                className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                  orderDays.includes(day)
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-slate-50 text-slate-600 border-slate-300'
                }`}
              >
                {day}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl text-center"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="w-full sm:w-auto px-5 py-2.5 bg-orange-600 text-white font-extrabold text-xs rounded-xl hover:bg-orange-700 disabled:opacity-60 shadow-md flex items-center justify-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Guardando...' : 'Guardar Proveedor'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
