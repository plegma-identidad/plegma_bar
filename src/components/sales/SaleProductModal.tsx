import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { useCenters } from '../../context/CenterContext';
import { centerMastersService } from '../../services/centerMastersService';
import {
  MasterReplicationPicker,
  ReplicationSelection,
  resolveReplicationCenterIds,
} from '../centers/MasterReplicationPicker';
import { SaleProduct, SaleProductType, RecipeComponent, RecipeComponentType, Item, ProductionProduct, ProductOptionGroup } from '../../types';
import { ProductExtrasEditor } from './ProductExtrasEditor';
import { itemsService } from '../../services/itemsService';
import { saleProductsService } from '../../services/saleProductsService';
import { Button } from '../ui/Button';
import { FormField, TextInput, SelectInput } from '../ui/Form';
import {
  X,
  ChefHat,
  ShoppingBag,
  Plus,
  Trash2,
  Edit2,
  Check,
  Percent,
  Layers,
  FileText,
  Video,
  AlertCircle,
  CheckCircle2,
  Package,
  TrendingUp,
  Upload,
  Image,
  Film,
  FileUp,
  Loader2,
  Settings,
  ExternalLink,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { storageService } from '../../services/storageService';
import { ConfigManagerModal } from '../ui/ConfigManagerModal';
import { SearchableSelect } from '../ui/SearchableSelect';

interface SaleProductModalProps {
  productToEdit?: SaleProduct | null;
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORIES_DEFAULT = [
  'Hamburguesas',
  'Pizzas',
  'Cafetería',
  'Bebidas',
  'Pastas',
  'Entradas & Minutas',
  'Postres',
  'Combos & Promos',
  'Varios',
];

const SUBCATEGORIES_DEFAULT: Record<string, string[]> = {
  'Hamburguesas': ['Clásicas', 'Especiales', 'Smash Burgers', 'Veggie'],
  'Pizzas': ['Tradicionales', 'Especiales', 'Rellenas'],
  'Cafetería': ['Cafés', 'Especialidades', 'Tés & Infusiones', 'Licuados & Jugos'],
  'Bebidas': ['Gaseosas', 'Aguas', 'Cervezas', 'Tragos & Coctelería', 'Vinos'],
  'Pastas': ['Caseras', 'Rellenas', 'Salsas'],
  'Entradas & Minutas': ['Fritos & Snacks', 'Picadas', 'Sandwiches'],
  'Postres': ['Tortas', 'Helados', 'Postres de autor'],
  'Combos & Promos': ['Almuerzos', 'Meriendas', 'Cenas'],
  'Varios': ['General'],
};

// Helper para convertir URLs de YouTube o Vimeo a URLs embebibles
const getEmbedVideoUrl = (url?: string): string | null => {
  if (!url) return null;
  try {
    const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
    if (ytMatch && ytMatch[1]) {
      return `https://www.youtube.com/embed/${ytMatch[1]}`;
    }
    const vimeoMatch = url.match(/vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/([^\/]*)\/videos\/|album\/(\d+)\/video\/|)(\d+)(?:$|\/|\?)/);
    if (vimeoMatch && vimeoMatch[3]) {
      return `https://player.vimeo.com/video/${vimeoMatch[3]}`;
    }
    return null;
  } catch {
    return null;
  }
};

// Helper para obtener un nombre legible del archivo a partir de su URL
const getFileNameFromUrl = (url?: string, defaultName = 'Ficha Técnica de Receta'): string => {
  if (!url) return defaultName;
  try {
    const cleanUrl = url.split('?')[0];
    const segments = cleanUrl.split('/');
    const last = segments[segments.length - 1];
    if (last) {
      const decoded = decodeURIComponent(last);
      return decoded.replace(/^[a-z]+_/i, '');
    }
    return defaultName;
  } catch {
    return defaultName;
  }
};

export const SaleProductModal: React.FC<SaleProductModalProps> = ({
  productToEdit,
  isOpen,
  onClose,
}) => {
  const {
    items,
    saleProducts,
    productionProducts,
    addOrUpdateSaleProduct,
    addOrUpdateItem,
    addOrUpdateProductionProduct,
    itemCategories,
    productionCategories,
    saleCategories,
    saleSubcategories,
    setSaleCategories,
    setSaleSubcategories,
    kitchens,
    setKitchens,
    showToast,
    refreshMasterExtensions,
  } = useApp();
  const { allCenters, activeCenterId, defaultCenterId } = useCenters();

  const [replication, setReplication] = useState<ReplicationSelection>({
    mode: 'current',
    customCenterIds: [],
  });

  // Modal de configuración de Categorías / Subcategorías / Cocinas
  const [configModalType, setConfigModalType] = useState<'category' | 'subcategory' | 'kitchen' | null>(null);

  // Estados para Modal de Creación Rápida de Insumo / Producción desde Receta (Requerimiento 1)
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [quickComponentType, setQuickComponentType] = useState<RecipeComponentType>('INSUMO');
  const [quickName, setQuickName] = useState('');
  const [quickCategory, setQuickCategory] = useState('');
  const [quickUnit, setQuickUnit] = useState('kg');
  const [quickCost, setQuickCost] = useState('0');
  const [quickError, setQuickError] = useState('');
  const [quickLoading, setQuickLoading] = useState(false);

  // Estados de progreso de subida a Storage
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingRecipe, setUploadingRecipe] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [recipeImageError, setRecipeImageError] = useState(false);
  const [recoveredAttempted, setRecoveredAttempted] = useState<{ img?: boolean; rec?: boolean }>({});

  // Estados del Formulario
  const [productType, setProductType] = useState<SaleProductType>('FABRICACION');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [kitchenName, setKitchenName] = useState('');
  const [sellingPrice, setSellingPrice] = useState<string>('0');
  const [imageUrl, setImageUrl] = useState('');
  const [recipeFileUrl, setRecipeFileUrl] = useState('');
  const [recipeFileName, setRecipeFileName] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [active, setActive] = useState(true);

  // Reventa
  const [linkedItemId, setLinkedItemId] = useState<string>('');

  // Fabricación (Receta / Escandallo)
  const [recipeComponents, setRecipeComponents] = useState<RecipeComponent[]>([]);

  // Extras & Acompañamientos del producto (con o sin costo adicional)
  const [extraGroups, setExtraGroups] = useState<ProductOptionGroup[]>([]);

  // Estados para edición en línea de un componente existente en la receta
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [editCompType, setEditCompType] = useState<RecipeComponentType>('INSUMO');
  const [editSelectedId, setEditSelectedId] = useState<string>('');
  const [editCompQuantity, setEditCompQuantity] = useState<string>('1');
  const [editCompUnit, setEditCompUnit] = useState<string>('');
  const [editCompUnitCost, setEditCompUnitCost] = useState<string>('0');

  // Estado para agregar un componente a la receta
  const [newComponentType, setNewComponentType] = useState<RecipeComponentType>('INSUMO');
  const [newComponentId, setNewComponentId] = useState<string>('');
  const [newQuantity, setNewQuantity] = useState<string>('1');

  const [formError, setFormError] = useState<string>('');

  // Helper para resolver el código acorde al tipo de producto (PRD- para Fabricación, REV- para Reventa)
  const resolveCodeForProductType = (
    targetType: 'FABRICACION' | 'REVENTA',
    currentCode: string
  ): string => {
    const trimmedCurrent = (currentCode || '').trim();
    const upperCurrent = trimmedCurrent.toUpperCase();
    const origCode = (productToEdit?.code || '').trim();
    const upperOrig = origCode.toUpperCase();

    if (targetType === 'FABRICACION') {
      if (upperCurrent.startsWith('PRD-')) return trimmedCurrent;
      if (productToEdit && upperOrig.startsWith('PRD-')) return origCode;
      return saleProductsService.generateNextCode('FABRICACION', saleProducts || [], productToEdit?.id);
    } else {
      if (upperCurrent.startsWith('REV-')) return trimmedCurrent;
      if (productToEdit && upperOrig.startsWith('REV-')) return origCode;
      return saleProductsService.generateNextCode('REVENTA', saleProducts || [], productToEdit?.id);
    }
  };

  // Inicializar o resetear cuando se abre el modal
  useEffect(() => {
    if (!isOpen) return;

    if (productToEdit) {
      // Normalizar productType a 'FABRICACION' o 'REVENTA' para que coincida exactamente con las pestañas del modal
      const isFab = String(productToEdit.productType || '').toLowerCase().includes('fab');
      const normalizedModalType: 'FABRICACION' | 'REVENTA' = isFab ? 'FABRICACION' : 'REVENTA';
      setProductType(normalizedModalType);

      const rawCode = (productToEdit.code || '').trim();
      const upperCode = rawCode.toUpperCase();
      const hasMismatchedPrefix =
        (!isFab && upperCode.startsWith('PRD-')) ||
        (isFab && (upperCode.startsWith('REV-') || upperCode.startsWith('RVD-')));

      setCode(
        hasMismatchedPrefix
          ? saleProductsService.generateNextCode(normalizedModalType, saleProducts || [], productToEdit.id)
          : rawCode
      );
      setName(productToEdit.name || '');
      setCategory(productToEdit.category || '');
      setSubcategory(productToEdit.subcategory || '');
      setKitchenName(
        productToEdit.kitchenName ||
          (isFab ? kitchens.find((k) => k.active)?.name || '' : '')
      );
      setSellingPrice((productToEdit.sellingPrice ?? 0).toString());
      setImageUrl(productToEdit.imageUrl || '');
      setRecipeFileUrl(productToEdit.recipeFileUrl || '');
      
      // Asegurar nombre legible del archivo de receta si existe URL
      const resolvedFileName = productToEdit.recipeFileName ||
        (productToEdit.recipeFileUrl ? getFileNameFromUrl(productToEdit.recipeFileUrl) : '');
      setRecipeFileName(resolvedFileName);
      
      setVideoUrl(productToEdit.videoUrl || '');
      setActive(productToEdit.active ?? true);
      setLinkedItemId(productToEdit.linkedItemId || '');
      const existingRecipe = productToEdit.recipe || productToEdit.recipeComponents || [];
      setRecipeComponents([...existingRecipe]);
      setExtraGroups(
        (productToEdit.extraGroups || []).map((g) => ({
          ...g,
          options: (g.options || []).map((o) => ({ ...o })),
        }))
      );

      // Auto-recuperación de seguridad: Si falta receta, video o foto, revisar si ya existen en Storage
      if (productToEdit.code && (!productToEdit.recipeFileUrl || !productToEdit.videoUrl || !productToEdit.imageUrl)) {
        storageService.getProductFiles(productToEdit.code).then((files) => {
          if (files.recipeFileUrl) {
            setRecipeFileUrl((prev) => prev || files.recipeFileUrl!);
            setRecipeFileName((prev) => prev || files.recipeFileName || 'Ficha Técnica de Receta');
          }
          if (files.videoUrl) {
            setVideoUrl((prev) => prev || files.videoUrl!);
          }
          if (files.imageUrl) {
            setImageUrl((prev) => prev || files.imageUrl!);
          }
        });
      }
    } else {
      // Nuevo producto
      setProductType('FABRICACION');
      setCode(saleProductsService.generateNextCode('FABRICACION', saleProducts || []));
      setName('');
      const defaultCat = saleCategories.find((c) => c.active)?.name || 'Hamburguesas';
      const defaultSub = saleSubcategories.find((s) => s.active)?.name || 'General';
      const defaultKitchen = kitchens.find((k) => k.active)?.name || 'Cocina Principal';
      setCategory(defaultCat);
      setSubcategory(defaultSub);
      setKitchenName(defaultKitchen);
      setSellingPrice('0');
      setImageUrl('');
      setRecipeFileUrl('');
      setRecipeFileName('');
      setVideoUrl('');
      setActive(true);
      setLinkedItemId('');
      setRecipeComponents([]);
      setExtraGroups([]);
    }
    setEditingCompId(null);
    setFormError('');
    setNewComponentId('');
    setNewQuantity('1');
    setImageLoadError(false);
    setRecipeImageError(false);
    setRecoveredAttempted({});
  }, [isOpen, productToEdit, saleCategories, saleSubcategories]);

  const handleCoverImageError = async () => {
    if (code.trim() && !recoveredAttempted.img) {
      setRecoveredAttempted((prev) => ({ ...prev, img: true }));
      const files = await storageService.getProductFiles(code.trim());
      if (files.imageUrl && files.imageUrl !== imageUrl) {
        setImageUrl(files.imageUrl);
        setImageLoadError(false);
        if (productToEdit?.id) {
          await supabase
            .from('sale_products')
            .update({ image_url: files.imageUrl, updated_at: new Date().toISOString() })
            .eq('id', productToEdit.id);
        }
        return;
      }
    }
    setImageLoadError(true);
  };

  const handleRecipeImageError = async () => {
    if (code.trim() && !recoveredAttempted.rec) {
      setRecoveredAttempted((prev) => ({ ...prev, rec: true }));
      const files = await storageService.getProductFiles(code.trim());
      if (files.recipeFileUrl && files.recipeFileUrl !== recipeFileUrl) {
        setRecipeFileUrl(files.recipeFileUrl);
        setRecipeFileName(files.recipeFileName || 'Ficha Técnica de Receta');
        setRecipeImageError(false);
        if (productToEdit?.id) {
          await supabase
            .from('sale_products')
            .update({
              recipe_file_url: files.recipeFileUrl,
              recipe_file_name: files.recipeFileName || null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', productToEdit.id);
        }
        return;
      }
    }
    setRecipeImageError(true);
  };

  // Manejo de Subida de Foto a Storage
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!code.trim()) {
      showToast('Por favor asigna un Código de Carta antes de subir la foto.', 'warning');
      return;
    }

    setUploadingImage(true);
    try {
      if (imageUrl && storageService.extractPathFromUrl(imageUrl)) {
        await storageService.deleteProductMedia(imageUrl, {
          table: 'sale_products',
          excludeId: productToEdit?.id,
        });
      }

      const res = await storageService.uploadProductMedia(code.trim(), 'foto', file);
      if (res) {
        setImageUrl(res.url);
        setImageLoadError(false);
        
        // Si estamos editando un producto existente, respaldar de inmediato en Supabase
        if (productToEdit?.id) {
          await supabase
            .from('sale_products')
            .update({ image_url: res.url, updated_at: new Date().toISOString() })
            .eq('id', productToEdit.id);
        }

        showToast('Foto subida exitosamente a Supabase Storage.', 'success');
      } else {
        showToast('Error al subir la foto a Supabase Storage.', 'error');
      }
    } catch (err: any) {
      showToast('Error al subir foto: ' + (err.message || ''), 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = async () => {
    if (imageUrl && storageService.extractPathFromUrl(imageUrl)) {
      await storageService.deleteProductMedia(imageUrl, {
        table: 'sale_products',
        excludeId: productToEdit?.id,
      });
    }
    setImageUrl('');
    setImageLoadError(false);
    if (productToEdit?.id) {
      await supabase
        .from('sale_products')
        .update({ image_url: null, updated_at: new Date().toISOString() })
        .eq('id', productToEdit.id);
    }
    showToast('Foto quitada del producto.', 'info');
  };

  // Manejo de Subida de Archivo de Receta a Storage
  const handleRecipeFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!code.trim()) {
      showToast('Por favor asigna un Código de Carta antes de subir el archivo.', 'warning');
      return;
    }

    setUploadingRecipe(true);
    try {
      if (recipeFileUrl && storageService.extractPathFromUrl(recipeFileUrl)) {
        await storageService.deleteProductMedia(recipeFileUrl, {
          table: 'sale_products',
          excludeId: productToEdit?.id,
        });
      }

      const res = await storageService.uploadProductMedia(code.trim(), 'receta', file);
      if (res) {
        setRecipeFileUrl(res.url);
        setRecipeFileName(res.name);
        setRecipeImageError(false);

        // Si estamos editando un producto existente, respaldar de inmediato en Supabase
        if (productToEdit?.id) {
          await supabase
            .from('sale_products')
            .update({
              recipe_file_url: res.url,
              recipe_file_name: res.name,
              updated_at: new Date().toISOString()
            })
            .eq('id', productToEdit.id);
        }

        showToast('Archivo de receta subido a Supabase Storage.', 'success');
      } else {
        showToast('Error al subir archivo de receta.', 'error');
      }
    } catch (err: any) {
      showToast('Error al subir receta: ' + (err.message || ''), 'error');
    } finally {
      setUploadingRecipe(false);
      e.target.value = '';
    }
  };

  const handleRemoveRecipeFile = async () => {
    if (recipeFileUrl && storageService.extractPathFromUrl(recipeFileUrl)) {
      await storageService.deleteProductMedia(recipeFileUrl, {
        table: 'sale_products',
        excludeId: productToEdit?.id,
      });
    }
    setRecipeFileUrl('');
    setRecipeFileName('');
    setRecipeImageError(false);
    if (productToEdit?.id) {
      await supabase
        .from('sale_products')
        .update({
          recipe_file_url: null,
          recipe_file_name: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', productToEdit.id);
    }
    showToast('Archivo de receta quitado.', 'info');
  };

  // Manejo de Subida de Video a Storage
  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!code.trim()) {
      showToast('Por favor asigna un Código de Carta antes de subir el video.', 'warning');
      return;
    }

    setUploadingVideo(true);
    try {
      if (videoUrl && storageService.extractPathFromUrl(videoUrl)) {
        await storageService.deleteProductMedia(videoUrl, {
          table: 'sale_products',
          excludeId: productToEdit?.id,
        });
      }

      const res = await storageService.uploadProductMedia(code.trim(), 'video', file);
      if (res) {
        setVideoUrl(res.url);

        // Si estamos editando un producto existente, respaldar de inmediato en Supabase
        if (productToEdit?.id) {
          await supabase
            .from('sale_products')
            .update({
              video_url: res.url,
              updated_at: new Date().toISOString()
            })
            .eq('id', productToEdit.id);
        }

        showToast('Video subido exitosamente a Supabase Storage.', 'success');
      } else {
        showToast('Error al subir el video a Supabase Storage.', 'error');
      }
    } catch (err: any) {
      showToast('Error al subir video: ' + (err.message || ''), 'error');
    } finally {
      setUploadingVideo(false);
      e.target.value = '';
    }
  };

  const handleRemoveVideo = async () => {
    if (videoUrl && storageService.extractPathFromUrl(videoUrl)) {
      await storageService.deleteProductMedia(videoUrl, {
        table: 'sale_products',
        excludeId: productToEdit?.id,
      });
    }
    setVideoUrl('');
    if (productToEdit?.id) {
      await supabase
        .from('sale_products')
        .update({
          video_url: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', productToEdit.id);
    }
    showToast('Video quitado.', 'info');
  };

  // Costo calculado
  const calculatedCost = useMemo(() => {
    if (productType === 'REVENTA') {
      if (!linkedItemId) return 0;
      const item = items.find((i) => i.id === linkedItemId);
      return item ? item.currentPrice : 0;
    } else {
      return recipeComponents.reduce((acc, c) => acc + c.subtotal, 0);
    }
  }, [productType, linkedItemId, items, recipeComponents]);

  // Margen de ganancia calculado: ((Venta - Costo) / Venta) * 100
  const profitMargin = useMemo(() => {
    const sell = parseFloat(sellingPrice) || 0;
    if (sell <= 0) return 0;
    return ((sell - calculatedCost) / sell) * 100;
  }, [sellingPrice, calculatedCost]);

  // Ganancia neta monetaria
  const netProfit = useMemo(() => {
    const sell = parseFloat(sellingPrice) || 0;
    return sell - calculatedCost;
  }, [sellingPrice, calculatedCost]);

  // Opciones para el selector de componentes según newComponentType
  const availableComponentOptions = useMemo(() => {
    if (newComponentType === 'INSUMO') {
      return items.map((i) => ({
        value: i.id,
        label: `${i.name} (${i.storageUnit}) - Costo: $${i.currentPrice}`,
        name: i.name,
        unit: i.storageUnit,
        unitCost: i.currentPrice,
      }));
    } else {
      return productionProducts.map((p) => {
        const cost = Number(p.costPrice ?? (p as any).unitCost ?? (p as any).unit_cost ?? 0);
        return {
          value: p.id,
          label: `${p.name} (${p.unit || 'u'}) - Costo: $${cost}`,
          name: p.name,
          unit: p.unit || 'u',
          unitCost: cost,
        };
      });
    }
  }, [newComponentType, items, productionProducts]);

  // Opciones para el selector de componentes en modo edición según editCompType
  const editAvailableComponentOptions = useMemo(() => {
    const isIns = String(editCompType || '').toUpperCase().includes('INS');
    if (isIns) {
      return items.map((i) => ({
        value: i.id,
        label: i.name,
        sublabel: `${i.storageUnit} • Costo: $${(Number(i.currentPrice) || 0).toLocaleString('es-AR')} • [Insumo]`,
        name: i.name,
        unit: i.storageUnit,
        unitCost: Number(i.currentPrice) || 0,
      }));
    } else {
      return productionProducts.map((p) => {
        const cost = Number(p.costPrice ?? (p as any).unitCost ?? (p as any).unit_cost ?? 0);
        return {
          value: p.id,
          label: p.name,
          sublabel: `${p.unit || 'u'} • Costo: $${cost.toLocaleString('es-AR')} • [Producción]`,
          name: p.name,
          unit: p.unit || 'u',
          unitCost: cost,
        };
      });
    }
  }, [editCompType, items, productionProducts]);

  // Agregar componente a la receta
  const handleAddComponent = () => {
    if (!newComponentId) {
      setFormError('Por favor selecciona un insumo o producción para agregar a la receta.');
      return;
    }
    const qty = parseFloat(newQuantity);
    if (isNaN(qty) || qty <= 0) {
      setFormError('La cantidad ingresada debe ser mayor a 0.');
      return;
    }

    const selectedOption = availableComponentOptions.find((o) => o.value === newComponentId);
    if (!selectedOption) return;

    const unitCost = Number(selectedOption.unitCost) || 0;
    const subtotal = qty * unitCost;

    const newComp: RecipeComponent = {
      id: `rc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      saleProductId: productToEdit ? productToEdit.id : '',
      componentType: newComponentType,
      componentId: newComponentId,
      componentName: selectedOption.name,
      quantity: qty,
      unit: selectedOption.unit || 'u',
      unitCost,
      subtotal,
    };

    setRecipeComponents((prev) => [...prev, newComp]);
    setNewComponentId('');
    setNewQuantity('1');
    setFormError('');
  };

  // Apertura y guardado de creación rápida de Insumo / Producción
  const handleOpenQuickCreate = (type?: RecipeComponentType) => {
    const targetType = type || newComponentType;
    setQuickComponentType(targetType);
    setQuickName('');
    setQuickCost('0');
    setQuickError('');
    if (targetType === 'INSUMO') {
      setQuickCategory(itemCategories[0]?.name || 'Almacén');
      setQuickUnit('kg');
    } else {
      setQuickCategory(productionCategories[0]?.name || 'Elaborados');
      setQuickUnit('porción');
    }
    setIsQuickCreateOpen(true);
  };

  const handleSaveQuickComponent = async () => {
    if (!quickName.trim()) {
      setQuickError('El nombre es obligatorio.');
      return;
    }
    const costVal = parseFloat(quickCost);
    if (isNaN(costVal) || costVal < 0) {
      setQuickError('El costo ingresado debe ser un número mayor o igual a 0.');
      return;
    }

    setQuickLoading(true);
    setQuickError('');

    try {
      if (quickComponentType === 'INSUMO') {
        const newItem: Item = {
          id: '',
          code: `INS-${Date.now().toString().slice(-4)}`,
          name: quickName.trim(),
          description: 'Creado desde escandallo de receta',
          category: quickCategory || itemCategories[0]?.name || 'General',
          subcategory: 'General',
          brand: '',
          storageUnit: quickUnit || 'kg',
          purchaseUnit: quickUnit || 'kg',
          packQuantity: 1,
          location: 'Depósito Central',
          currentStock: 0,
          minStock: 0,
          maxStock: 0,
          currentPrice: costVal,
          active: true,
        };

        const saved = await itemsService.save(newItem);
        if (saved) {
          await addOrUpdateItem(saved);
          setNewComponentType('INSUMO');
          setNewComponentId(saved.id);
          showToast(`Insumo "${saved.name}" creado y seleccionado en la receta.`, 'success');
          setIsQuickCreateOpen(false);
        } else {
          setQuickError('Error al guardar el insumo en la base de datos.');
        }
      } else {
        const newProd: Partial<ProductionProduct> = {
          code: `PRD-${Date.now().toString().slice(-4)}`,
          name: quickName.trim(),
          category: quickCategory || productionCategories[0]?.name || 'Elaborados',
          subcategory: 'General',
          unit: quickUnit || 'porción',
          costPrice: costVal,
          unitCost: costVal,
          warehouse: 'Freezer Producción',
          description: 'Creado desde escandallo de receta',
          active: true,
          recipe: [],
        };

        const res = await addOrUpdateProductionProduct(newProd);
        if (res.success && res.product) {
          setNewComponentType('PRODUCCION');
          setNewComponentId(res.product.id);
          showToast(`Producción "${res.product.name}" creada y seleccionada en la receta.`, 'success');
          setIsQuickCreateOpen(false);
        } else {
          setQuickError(res.message || 'Error al guardar la producción.');
        }
      }
    } catch (err: any) {
      setQuickError(err.message || 'Ocurrió un error inesperado al crear el elemento.');
    } finally {
      setQuickLoading(false);
    }
  };

  // Manejadores para edición en línea de componentes de la receta
  const handleStartEditComp = (comp: RecipeComponent) => {
    setEditingCompId(comp.id);
    const isIns = String(comp.componentType || '').toUpperCase().includes('INS');
    const normalizedType: RecipeComponentType = isIns ? 'INSUMO' : 'PRODUCCION';
    setEditCompType(normalizedType);
    setEditSelectedId(comp.componentId);
    setEditCompQuantity(String(comp.quantity));
    setEditCompUnit(comp.unit || '');
    setEditCompUnitCost(String(comp.unitCost || 0));
  };

  const handleCancelEditComp = () => {
    setEditingCompId(null);
  };

  const handleEditTypeChange = (newType: RecipeComponentType) => {
    setEditCompType(newType);
    setEditSelectedId('');
  };

  const handleEditSelectedChange = (newId: string) => {
    setEditSelectedId(newId);
    const found = editAvailableComponentOptions.find((o) => o.value === newId);
    if (found) {
      setEditCompUnit(found.unit || 'u');
      setEditCompUnitCost(String(found.unitCost || 0));
    }
  };

  const handleSaveEditComp = (compRecordId: string) => {
    const qty = parseFloat(editCompQuantity);
    if (isNaN(qty) || qty <= 0) {
      showToast('La cantidad debe ser mayor a 0.', 'warning');
      return;
    }
    const cost = parseFloat(editCompUnitCost);
    if (isNaN(cost) || cost < 0) {
      showToast('El costo unitario debe ser mayor o igual a 0.', 'warning');
      return;
    }

    const foundOption = editAvailableComponentOptions.find((o) => o.value === editSelectedId);
    const currentComp = recipeComponents.find((c) => c.id === compRecordId);
    const componentName = foundOption ? foundOption.name : (currentComp?.componentName || 'Componente');
    const unitToSave = editCompUnit.trim() || foundOption?.unit || currentComp?.unit || 'u';

    setRecipeComponents((prev) =>
      prev.map((c) => {
        if (c.id === compRecordId) {
          return {
            ...c,
            componentType: editCompType,
            componentId: editSelectedId || c.componentId,
            componentName,
            quantity: qty,
            unit: unitToSave,
            unitCost: cost,
            subtotal: qty * cost,
          };
        }
        return c;
      })
    );

    setEditingCompId(null);
    showToast('Componente de la receta modificado exitosamente.', 'success');
  };

  // Quitar componente de la receta
  const handleRemoveComponent = (id: string) => {
    setRecipeComponents((prev) => prev.filter((c) => c.id !== id));
  };

  // Guardar producto
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!code.trim()) {
      setFormError('El código del producto es obligatorio.');
      return;
    }
    if (!name.trim()) {
      setFormError('El nombre del producto es obligatorio.');
      return;
    }

    const priceNum = parseFloat(sellingPrice);
    if (isNaN(priceNum) || priceNum < 0) {
      setFormError('El precio de venta debe ser un número válido mayor o igual a 0.');
      return;
    }

    if (productType === 'REVENTA' && !linkedItemId) {
      setFormError('Para productos de Reventa debes seleccionar un insumo vinculado.');
      return;
    }

    if (productType === 'FABRICACION' && recipeComponents.length === 0) {
      setFormError('Para productos de Fabricación debes armar la receta con al menos un componente (insumo o producción).');
      return;
    }

    const isFab = String(productType || '').toUpperCase().includes('FAB');
    const trimmedCode = code.trim();
    const upperCode = trimmedCode.toUpperCase();
    const finalCode =
      (!isFab && upperCode.startsWith('PRD-')) ||
      (isFab && (upperCode.startsWith('REV-') || upperCode.startsWith('RVD-')))
        ? resolveCodeForProductType(isFab ? 'FABRICACION' : 'REVENTA', trimmedCode)
        : trimmedCode;

    const payload: Partial<SaleProduct> = {
      id: productToEdit ? productToEdit.id : undefined,
      code: finalCode,
      name: name.trim(),
      productType: isFab ? 'Fabricación' : 'Reventa',
      category,
      subcategory: subcategory || undefined,
      kitchenName: isFab ? kitchenName.trim() || undefined : undefined,
      sellingPrice: priceNum,
      costPrice: calculatedCost,
      profitMargin,
      linkedItemId: !isFab ? linkedItemId : undefined,
      imageUrl: imageUrl.trim() || undefined,
      recipeFileUrl: recipeFileUrl.trim() || undefined,
      recipeFileName: recipeFileName.trim() || undefined,
      videoUrl: videoUrl.trim() || undefined,
      active,
      recipe: isFab ? recipeComponents : [],
      recipeComponents: isFab ? recipeComponents : [],
      extraGroups: extraGroups
        .map((g) => ({
          ...g,
          name: g.name.trim(),
          options: (g.options || [])
            .filter((o) => o.name.trim())
            .map((o) => ({
              ...o,
              name: o.name.trim(),
              priceModifier: Math.max(0, Number(o.priceModifier) || 0),
            })),
        }))
        .filter((g) => g.name && g.options.length > 0),
    };

    const res = await addOrUpdateSaleProduct(payload);
    if (res.success) {
      if (!productToEdit && res.product?.id) {
        const targetCenterIds = resolveReplicationCenterIds(
          replication,
          activeCenterId,
          defaultCenterId,
          allCenters
        );
        await centerMastersService.applyInitialExtension({
          entityType: 'catalog',
          catalogItemType: 'sale_product',
          entityId: res.product.id,
          allCenterIds: allCenters.filter((c) => c.active).map((c) => c.id),
          targetCenterIds,
          catalogDefaults: {
            sellingPrice: priceNum,
            active,
          },
        });
        await refreshMasterExtensions();
      }
      showToast(res.message, 'success');
      onClose();
    } else {
      setFormError(res.message);
      showToast(res.message, 'error');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden font-sans">
        {/* Header del Modal */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              {productType === 'FABRICACION' ? (
                <ChefHat className="w-5 h-5" />
              ) : (
                <ShoppingBag className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                {productToEdit ? 'Editar Producto de Venta' : 'Nuevo Producto para la Carta'}
              </h3>
              <p className="text-xs text-slate-500">
                Configura precios, escandallos con insumos/producciones y documentación
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo del Formulario */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-slate-800">
          {formError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* 1. Selector de Tipo: Fabricación vs Reventa */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Tipo de Producto <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setProductType('FABRICACION');
                  setCode((prev) => resolveCodeForProductType('FABRICACION', prev));
                }}
                className={`p-4 rounded-2xl border-2 text-left transition flex items-start gap-3.5 ${productType === 'FABRICACION'
                    ? 'bg-indigo-50/70 border-indigo-600 shadow-sm'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100 opacity-80'
                  }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${productType === 'FABRICACION'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                    }`}
                >
                  <ChefHat className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                    Fabricación
                    {productType === 'FABRICACION' && (
                      <span className="text-[10px] bg-indigo-600 text-white px-2 py-0.5 rounded-full font-bold">
                        Activo
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                    Elaborado en cocina o barra. Requiere armar receta obligatoria (insumos y producciones).
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProductType('REVENTA');
                  setCode((prev) => resolveCodeForProductType('REVENTA', prev));
                }}
                className={`p-4 rounded-2xl border-2 text-left transition flex items-start gap-3.5 ${productType === 'REVENTA'
                    ? 'bg-emerald-50/70 border-emerald-600 shadow-sm'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100 opacity-80'
                  }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${productType === 'REVENTA'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                    }`}
                >
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                    Reventa Directa
                    {productType === 'REVENTA' && (
                      <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold">
                        Activo
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                    Artículo comprado listo para vender (gaseosas, cervezas). Lee costo y stock del insumo.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* 2. Datos Generales del Producto */}
          <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Package className="w-4 h-4 text-indigo-600" />
              Información General del Producto
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField
                label="Código de Carta"
                required
                hint={
                  productToEdit &&
                  productToEdit.code &&
                  code.trim().toUpperCase() !== productToEdit.code.trim().toUpperCase()
                    ? `Actualizado automáticamente de ${productToEdit.code} → ${code} (${productType === 'FABRICACION' ? 'Fabricación' : 'Reventa'})`
                    : productType === 'FABRICACION'
                    ? 'Ej: PRD-101 (Fabricación)'
                    : 'Ej: REV-001 (Reventa)'
                }
              >
                <TextInput
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Código identificador..."
                  className="font-mono font-bold"
                />
              </FormField>

              <div className="sm:col-span-2">
                <FormField label="Nombre Comercial" required hint="Ej: Hamburguesa Plegma Doble">
                  <TextInput
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nombre del producto que verá el mozo y cliente..."
                    className="font-bold"
                  />
                </FormField>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Categoría <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setConfigModalType('category')}
                    className="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 transition"
                    title="Configurar Categorías de Carta"
                  >
                    <Settings className="w-3 h-3" />
                    <span>Gestionar</span>
                  </button>
                </div>
                <SelectInput
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  options={saleCategories.filter((c) => c.active).map((c) => ({ value: c.name, label: c.name }))}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Subcategoría
                  </label>
                  <button
                    type="button"
                    onClick={() => setConfigModalType('subcategory')}
                    className="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 transition"
                    title="Configurar Subcategorías de Carta"
                  >
                    <Settings className="w-3 h-3" />
                    <span>Gestionar</span>
                  </button>
                </div>
                <SelectInput
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  options={saleSubcategories.filter((s) => s.active).map((s) => ({ value: s.name, label: s.name }))}
                />
              </div>
            </div>

            {/* Cocina de Producción (solo para productos de Fabricación -> filtrado en Monitor KDS) */}
            {productType === 'FABRICACION' && (
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                    <ChefHat className="w-3.5 h-3.5 text-amber-600" />
                    <span>Cocina de Producción (Monitor KDS)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setConfigModalType('kitchen')}
                    className="text-[11px] text-amber-800 hover:text-amber-950 font-extrabold flex items-center gap-1 transition cursor-pointer"
                    title="Administrar Maestro de Cocinas"
                  >
                    <Settings className="w-3 h-3" />
                    <span>Gestionar Cocinas</span>
                  </button>
                </div>
                <SelectInput
                  value={kitchenName}
                  onChange={(e) => setKitchenName(e.target.value)}
                  options={[
                    { value: '', label: 'Seleccionar cocina de producción...' },
                    ...kitchens
                      .filter((k) => k.active !== false)
                      .map((k) => ({ value: k.name, label: k.name })),
                  ]}
                />
                <p className="text-[11px] text-amber-800/90 font-medium">
                  Define en qué monitor de cocina aparecerán los pedidos que incluyan este producto.
                </p>
              </div>
            )}

            {/* Subida de Imagen a Storage */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                <span>Foto de Portada del Producto</span>
                <span className="text-[10px] text-slate-400 font-normal">Ventas/Carta/{code || '[código]'}/foto_...</span>
              </label>

              {imageUrl ? (
                imageLoadError ? (
                  <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/60 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                        <AlertCircle className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-amber-900">
                          La imagen de portada no está disponible en Storage
                        </p>
                        <p className="text-[11px] text-amber-800/90">
                          El archivo anterior fue eliminado o movido. Subí una foto nueva o quitá este enlace.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="cursor-pointer px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Subir nueva foto</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          className="hidden"
                          onChange={handleImageUpload}
                          disabled={uploadingImage}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleRemoveImage}
                        className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="relative group rounded-2xl overflow-hidden border border-slate-200 bg-slate-900/5 aspect-video sm:aspect-21/9 max-h-52 flex items-center justify-center">
                    <img
                      src={imageUrl}
                      alt="Portada del producto"
                      className="w-full h-full object-cover"
                      onError={handleCoverImageError}
                    />
                    <div className="absolute inset-0 bg-slate-900/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                      <label className="cursor-pointer px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-bold shadow-lg flex items-center gap-1.5 transition">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Reemplazar Foto</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          className="hidden"
                          onChange={handleImageUpload}
                          disabled={uploadingImage}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleRemoveImage}
                        className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-lg flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar</span>
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <label className={`border-2 border-dashed rounded-2xl p-5 flex flex-col items-center justify-center cursor-pointer transition ${
                  uploadingImage
                    ? 'border-indigo-400 bg-indigo-50/40'
                    : 'border-slate-300 hover:border-indigo-500 hover:bg-slate-50'
                }`}>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={handleImageUpload}
                    disabled={uploadingImage}
                  />
                  {uploadingImage ? (
                    <div className="flex flex-col items-center gap-2 text-indigo-600 py-2">
                      <Loader2 className="w-7 h-7 animate-spin" />
                      <span className="text-xs font-bold">Subiendo foto a Supabase Storage...</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-500 text-center py-2">
                      <div className="w-10 h-10 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 mb-1">
                        <Image className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-slate-800">
                        Selecciona o arrastra una foto para la carta
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Formatos: JPG, PNG o WebP (Se elimina la anterior automáticamente al editar)
                      </span>
                    </div>
                  )}
                </label>
              )}
            </div>
          </div>

          {/* 3. Sección Específica según Tipo */}
          {productType === 'REVENTA' ? (
            /* SECCIÓN REVENTA */
            <div className="bg-emerald-50/40 p-4 sm:p-5 rounded-2xl border border-emerald-200 space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2">
                <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-emerald-600" />
                  Insumo Vinculado para Reventa Directa
                </h4>
                <span className="text-[10px] text-emerald-800 font-bold uppercase">
                  * Obligatorio
                </span>
              </div>

              <FormField
                label="Seleccionar Insumo del Inventario"
                required
                hint="El producto leerá automáticamente el costo actual y el stock disponible desde este insumo."
              >
                <SelectInput
                  value={linkedItemId}
                  onChange={(e) => setLinkedItemId(e.target.value)}
                  options={[
                    { value: '', label: '-- Selecciona un insumo --' },
                    ...items.map((i) => ({
                      value: i.id,
                      label: `${i.name} (${i.storageUnit}) - Costo: $${i.currentPrice} - Stock: ${i.currentStock}`,
                    })),
                  ]}
                />
              </FormField>

              {linkedItemId && (
                (() => {
                  const selItem = items.find((i) => i.id === linkedItemId);
                  if (!selItem) return null;
                  return (
                    <div className="bg-white p-3.5 rounded-xl border border-emerald-200 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-800">{selItem.name}</p>
                        <p className="text-[11px] text-slate-500">
                          Código: {selItem.code} | Depósito: {selItem.location || 'General'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-500 text-[10px] uppercase font-bold">Costo Unitario:</p>
                        <p className="text-base font-black text-emerald-700">${selItem.currentPrice}</p>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          ) : (
            /* SECCIÓN FABRICACIÓN (RECETA / ESCANDALLO) */
            <div className="bg-indigo-50/40 p-4 sm:p-5 rounded-2xl border border-indigo-200 space-y-4">
              <div className="flex items-center justify-between border-b border-indigo-200/80 pb-2">
                <div>
                  <h4 className="text-xs font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                    <ChefHat className="w-4 h-4 text-indigo-600" />
                    Constructor de Receta / Escandallo (Obligatorio)
                  </h4>
                  <p className="text-[11px] text-indigo-800 mt-0.5">
                    Agrega los insumos y productos de producción (semielaborados) que componen este plato o bebida.
                  </p>
                </div>
                <span className="text-[11px] font-bold text-indigo-700 bg-white px-2.5 py-1 rounded-full border border-indigo-200">
                  {recipeComponents.length} ingredientes
                </span>
              </div>

              {/* Agregar nuevo ingrediente */}
              <div className="bg-white p-3.5 rounded-2xl border border-indigo-200 space-y-3">
                <span className="text-[11px] font-bold text-slate-700 uppercase">
                  + Agregar Componente a la Receta
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Tipo de Componente
                    </label>
                    <SelectInput
                      value={newComponentType}
                      onChange={(e) => {
                        setNewComponentType(e.target.value as RecipeComponentType);
                        setNewComponentId('');
                      }}
                      options={[
                        { value: 'INSUMO', label: 'Insumo (Inventario)' },
                        { value: 'PRODUCCION', label: 'Producción (Semielaborado)' },
                      ]}
                      className="h-10"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-slate-600">
                        Seleccionar Componente
                      </label>
                      <button
                        type="button"
                        onClick={() => handleOpenQuickCreate(newComponentType)}
                        className="text-[10px] font-black text-indigo-600 hover:text-indigo-800 flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded-md border border-indigo-200 transition cursor-pointer"
                        title="Crear un insumo o producción que no esté en el maestro"
                      >
                        <Plus className="w-3 h-3" />
                        Crear {newComponentType === 'INSUMO' ? 'Insumo' : 'Producción'}
                      </button>
                    </div>
                    <SearchableSelect
                      options={availableComponentOptions.map((o) => ({
                        value: o.value,
                        label: o.name,
                        sublabel: `${o.unit} • Costo: $${(Number(o.unitCost) || 0).toLocaleString('es-AR')}`,
                      }))}
                      value={newComponentId}
                      onChange={(val) => setNewComponentId(val)}
                      placeholder="-- Buscar insumo o producción --"
                      searchPlaceholder="Escribe para buscar..."
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Cantidad
                    </label>
                    <TextInput
                      type="number"
                      step="any"
                      min="0.0001"
                      value={newQuantity}
                      onChange={(e) => setNewQuantity(e.target.value)}
                      placeholder="Ej: 0.25"
                      className="h-10"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={handleAddComponent}
                      leftIcon={<Plus className="w-4 h-4 shrink-0" />}
                      className="w-full h-10 whitespace-nowrap font-bold text-xs md:text-sm px-3 flex items-center justify-center shadow-xs"
                    >
                      Añadir
                    </Button>
                  </div>
                </div>
              </div>

              {/* Tabla de componentes agregados */}
              {recipeComponents.length === 0 ? (
                <div className="p-6 bg-white rounded-2xl border border-dashed border-indigo-300 text-center text-slate-500 text-xs">
                  <Layers className="w-8 h-8 text-indigo-400 mx-auto mb-1 opacity-70" />
                  <p className="font-bold text-slate-700">Aún no hay componentes en el escandallo.</p>
                  <p className="text-[11px] text-slate-500">Selecciona arriba insumos o producciones y presiona "Añadir".</p>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-indigo-200 shadow-xs relative">
                  <div className="overflow-x-auto min-h-[140px]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                        <tr>
                          <th className="p-2.5 w-28">Tipo</th>
                          <th className="p-2.5 min-w-[200px]">Componente</th>
                          <th className="p-2.5 text-right w-24">Cantidad</th>
                          <th className="p-2.5 text-right w-20">Unidad</th>
                          <th className="p-2.5 text-right w-28">Costo Unit.</th>
                          <th className="p-2.5 text-right w-28">Subtotal</th>
                          <th className="p-2.5 text-center w-24">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {recipeComponents.map((comp) => {
                          const isEditing = editingCompId === comp.id;
                          if (isEditing) {
                            const curSubtotal = (parseFloat(editCompQuantity) || 0) * (parseFloat(editCompUnitCost) || 0);
                            return (
                              <tr key={comp.id} className="bg-indigo-50/60 transition-colors relative z-30">
                                <td className="p-2">
                                  <select
                                    value={String(editCompType || '').toUpperCase().includes('INS') ? 'INSUMO' : 'PRODUCCION'}
                                    onChange={(e) => handleEditTypeChange(e.target.value as RecipeComponentType)}
                                    className="w-full h-10 px-2 text-xs font-bold bg-white border border-indigo-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-indigo-900"
                                  >
                                    <option value="INSUMO">Insumo</option>
                                    <option value="PRODUCCION">Producción</option>
                                  </select>
                                </td>
                                <td className="p-2 relative z-40">
                                  <SearchableSelect
                                    options={editAvailableComponentOptions.map((o) => ({
                                      value: o.value,
                                      label: o.name,
                                      sublabel: `${o.unit} • Costo: $${(Number(o.unitCost) || 0).toLocaleString('es-AR')}`,
                                    }))}
                                    value={editSelectedId}
                                    onChange={handleEditSelectedChange}
                                    placeholder="Seleccionar..."
                                    searchPlaceholder="Buscar componente..."
                                  />
                                </td>
                                <td className="p-2 text-right">
                                  <input
                                    type="number"
                                    step="any"
                                    min="0.0001"
                                    value={editCompQuantity}
                                    onChange={(e) => setEditCompQuantity(e.target.value)}
                                    className="w-full px-2 py-1.5 text-xs text-right border border-indigo-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono bg-white font-bold"
                                    placeholder="Cant."
                                  />
                                </td>
                                <td className="p-2 text-right">
                                  <input
                                    type="text"
                                    value={editCompUnit}
                                    onChange={(e) => setEditCompUnit(e.target.value)}
                                    className="w-full px-2 py-1.5 text-xs text-right border border-indigo-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-semibold"
                                    placeholder="Unidad"
                                  />
                                </td>
                                <td className="p-2 text-right">
                                  <input
                                    type="number"
                                    step="any"
                                    min="0"
                                    value={editCompUnitCost}
                                    onChange={(e) => setEditCompUnitCost(e.target.value)}
                                    className="w-full px-2 py-1.5 text-xs text-right border border-indigo-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-bold bg-white"
                                    placeholder="Costo"
                                  />
                                </td>
                                <td className="p-2 text-right font-mono font-bold text-indigo-900 text-xs">
                                  ${curSubtotal.toLocaleString('es-AR')}
                                </td>
                                <td className="p-2 text-center">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleSaveEditComp(comp.id)}
                                      className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition shadow-xs"
                                      title="Guardar cambios"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleCancelEditComp}
                                      className="p-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg transition"
                                      title="Cancelar edición"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr key={comp.id} className="hover:bg-slate-50/60 transition-colors">
                              <td className="p-2.5">
                                {String(comp.componentType || '').toUpperCase().includes('INS') ? (
                                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold border border-blue-200">
                                    Insumo
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold border border-indigo-200">
                                    Producción
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5 font-bold text-slate-800">{comp.componentName}</td>
                              <td className="p-2.5 text-right font-mono text-slate-700 font-bold">{comp.quantity}</td>
                              <td className="p-2.5 text-right text-slate-500 font-bold">{comp.unit}</td>
                              <td className="p-2.5 text-right font-mono text-slate-500">
                                ${(Number(comp.unitCost) || 0).toLocaleString('es-AR')}
                              </td>
                              <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                                ${(Number(comp.subtotal) || 0).toLocaleString('es-AR')}
                              </td>
                              <td className="p-2.5 text-center">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditComp(comp)}
                                    className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                                    title="Editar componente de la receta"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveComponent(comp.id)}
                                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                    title="Quitar de receta"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-slate-50 font-bold border-t border-slate-200 relative z-0">
                        <tr>
                          <td colSpan={5} className="p-2.5 text-right text-slate-500 uppercase text-[10px]">
                            Costo Total de la Receta:
                          </td>
                          <td className="p-2.5 text-right font-mono text-slate-900 text-sm font-black">
                            ${(Number(calculatedCost) || 0).toLocaleString('es-AR')}
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. Precios, Costos y Margen de Rentabilidad */}
          <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-amber-500" />
              Precios y Análisis de Rentabilidad
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <FormField label="Costo Calculado" hint="Suma de ingredientes o insumo">
                <TextInput
                  value={`$ ${calculatedCost.toLocaleString('es-AR')}`}
                  readOnly
                  disabled
                  className="bg-slate-100 font-mono font-bold text-slate-700 cursor-not-allowed"
                />
              </FormField>

              <FormField label="Precio de Venta ($)" required hint="Precio en carta al público">
                <TextInput
                  type="number"
                  step="any"
                  min="0"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="font-mono font-black text-base text-slate-900"
                />
              </FormField>

              <FormField label="Margen Rentabilidad (%)" hint="((Venta - Costo) / Venta) * 100">
                <div className="h-10 px-3.5 bg-white border border-slate-200 rounded-xl shadow-xs flex items-center justify-between font-mono font-bold">
                  <span
                    className={`text-sm ${profitMargin >= 60
                        ? 'text-emerald-600'
                        : profitMargin >= 35
                          ? 'text-amber-600'
                          : 'text-rose-600'
                      }`}
                  >
                    {profitMargin.toFixed(1)}%
                  </span>
                  <Percent className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </FormField>

              <FormField label="Ganancia Neta ($)" hint="Venta menos Costo">
                <TextInput
                  value={`$ ${netProfit.toLocaleString('es-AR')}`}
                  readOnly
                  disabled
                  className="bg-slate-100 font-mono font-bold text-emerald-700 cursor-not-allowed"
                />
              </FormField>
            </div>
          </div>

          {/* 5. Documentación Adjunta (PDF de Receta & Video Tutorial) - Solo Fabricación */}
          {productType === 'FABRICACION' ? (
            <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  Recursos de Cocina & Capacitación (Fabricación)
                </h4>
                <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full font-bold border border-indigo-200">
                  Ficha Técnica & Video
                </span>
              </div>

              {/* Subida de Archivo de Receta a Storage */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Ficha Técnica / Documento de Receta</span>
                  <span className="text-[10px] text-slate-400 font-normal">PDF, DOC, XLS, imágenes</span>
                </label>

                {recipeFileUrl ? (
                  <div className="bg-white p-3 rounded-2xl border border-indigo-200 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 truncate">
                            {recipeFileName || 'Ficha Técnica de Receta'}
                          </p>
                          {recipeImageError ? (
                            <span className="text-[11px] text-amber-700 font-bold flex items-center gap-1">
                              <AlertCircle className="w-3 h-3 shrink-0" />
                              Archivo no encontrado en Storage (reemplazalo o quitalo)
                            </span>
                          ) : (
                            <a
                              href={recipeFileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-indigo-600 hover:underline flex items-center gap-1 font-medium"
                            >
                              <span>Ver archivo en Supabase Storage</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        <label className="cursor-pointer p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition" title="Reemplazar archivo">
                          <Upload className="w-4 h-4" />
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.png,.jpg,.jpeg,.webp"
                            className="hidden"
                            onChange={handleRecipeFileUpload}
                            disabled={uploadingRecipe}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={handleRemoveRecipeFile}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Quitar archivo de receta"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {storageService.isImageUrl(recipeFileUrl) && !recipeImageError && (
                      <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex items-center justify-center max-h-56">
                        <img
                          src={recipeFileUrl}
                          alt="Vista previa de receta"
                          className="max-h-56 w-auto object-contain"
                          onError={handleRecipeImageError}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <label className={`border-2 border-dashed rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer transition ${
                    uploadingRecipe
                      ? 'border-indigo-400 bg-indigo-50/30'
                      : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
                  }`}>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.png,.jpg,.jpeg"
                      className="hidden"
                      onChange={handleRecipeFileUpload}
                      disabled={uploadingRecipe}
                    />
                    {uploadingRecipe ? (
                      <div className="flex items-center gap-2 text-indigo-600 py-1">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span className="text-xs font-bold">Subiendo archivo a Storage...</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-slate-600 py-1">
                        <FileUp className="w-5 h-5 text-indigo-600" />
                        <span className="text-xs font-bold">Subir archivo de receta (PDF / Documento)</span>
                        <span className="text-[10px] text-slate-400">(Ventas/Carta/{code || '[código]'})</span>
                      </div>
                    )}
                  </label>
                )}
              </div>

              {/* Subida de Video a Storage */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between">
                  <span>Video Tutorial de Elaboración</span>
                  <span className="text-[10px] text-slate-400 font-normal">MP4, WebM, MOV o enlace externo</span>
                </label>

                {videoUrl ? (
                  <div className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 shadow-md">
                    {/* Si es video embebible (YouTube / Vimeo) */}
                    {getEmbedVideoUrl(videoUrl) ? (
                      <div className="relative aspect-video w-full bg-black">
                        <iframe
                          src={getEmbedVideoUrl(videoUrl)!}
                          title="Video Tutorial"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      </div>
                    ) : videoUrl.includes('supabase.co') ||
                      videoUrl.endsWith('.mp4') ||
                      videoUrl.endsWith('.webm') ||
                      videoUrl.endsWith('.mov') ||
                      videoUrl.includes('/video_') ? (
                      <video
                        src={videoUrl}
                        controls
                        className="w-full max-h-56 bg-black"
                      />
                    ) : (
                      <div className="p-4 flex items-center justify-between text-white">
                        <div className="flex items-center gap-2 truncate">
                          <Film className="w-5 h-5 text-indigo-400 shrink-0" />
                          <span className="text-xs truncate">{videoUrl}</span>
                        </div>
                        <a
                          href={videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-indigo-400 hover:underline shrink-0 ml-2 flex items-center gap-1"
                        >
                          Abrir <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                    <div className="p-2.5 bg-slate-950/80 flex items-center justify-between text-xs border-t border-slate-800">
                      <span className="text-slate-400 text-[11px] truncate max-w-[200px]">
                        Video configurado correctamente
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="cursor-pointer text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 text-[11px]">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Reemplazar</span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime,video/x-msvideo"
                            className="hidden"
                            onChange={handleVideoUpload}
                            disabled={uploadingVideo}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={handleRemoveVideo}
                          className="text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1 text-[11px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Quitar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className={`border-2 border-dashed rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer transition ${
                      uploadingVideo
                        ? 'border-indigo-400 bg-indigo-50/30'
                        : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
                    }`}>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/x-msvideo"
                        className="hidden"
                        onChange={handleVideoUpload}
                        disabled={uploadingVideo}
                      />
                      {uploadingVideo ? (
                        <div className="flex items-center gap-2 text-indigo-600 py-1">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span className="text-xs font-bold">Subiendo video a Supabase Storage...</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-slate-600 py-1">
                          <Film className="w-5 h-5 text-indigo-600" />
                          <span className="text-xs font-bold">Subir archivo de video local</span>
                          <span className="text-[10px] text-slate-400">(Ventas/Carta/{code || '[código]'})</span>
                        </div>
                      )}
                    </label>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0">O pegar enlace:</span>
                      <TextInput
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=... o URL de video"
                        className="text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs text-slate-500 flex items-center gap-2.5">
              <ShoppingBag className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Reventa:</strong> No aplica receta paso a paso ni video de preparación. El producto se vende en el mismo estado en que se adquiere.
              </span>
            </div>
          )}

          {/* Sección Extras & Acompañamientos (con o sin costo adicional) */}
          <ProductExtrasEditor groups={extraGroups} onChange={setExtraGroups} />

          {!productToEdit && (
            <MasterReplicationPicker
              entityLabel="producto de carta"
              allCenters={allCenters}
              activeCenterId={activeCenterId}
              defaultCenterId={defaultCenterId}
              value={replication}
              onChange={setReplication}
            />
          )}
        </form>

        {/* Footer del Modal con Botones del Sistema UI */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
          >
            Cancelar
          </Button>

          <Button
            type="button"
            variant="primary"
            onClick={handleSubmit}
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
          >
            {productToEdit ? 'Guardar Cambios' : 'Crear Producto'}
          </Button>
        </div>
      </div>

      {/* Modal de Configuración Dinámica de Categorías / Subcategorías / Maestro de Cocinas */}
      {configModalType && (
        <ConfigManagerModal
          title={
            configModalType === 'category'
              ? 'Categorías de Carta'
              : configModalType === 'subcategory'
              ? 'Subcategorías de Carta'
              : 'Maestro de Cocinas (Monitor KDS)'
          }
          options={
            configModalType === 'category'
              ? saleCategories
              : configModalType === 'subcategory'
              ? saleSubcategories
              : kitchens
          }
          onClose={() => setConfigModalType(null)}
          onUpdate={(newOpts) => {
            if (configModalType === 'category') {
              setSaleCategories(newOpts);
            } else if (configModalType === 'subcategory') {
              setSaleSubcategories(newOpts);
            } else {
              setKitchens(newOpts);
            }
          }}
        />
      )}

      {/* Sub-modal: Creación Rápida de Insumo o Producción desde la Receta (Requerimiento 1) */}
      {isQuickCreateOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full max-h-[90dvh] overflow-hidden border border-slate-200 flex flex-col space-y-0">
            {/* Header */}
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shadow-xs shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-black">
                    Nuevo {quickComponentType === 'INSUMO' ? 'Insumo' : 'Semielaborado'}
                  </h4>
                  <p className="text-[10px] text-slate-400">Alta directa para usar en la receta</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickCreateOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-xs flex-1 min-h-0 overflow-y-auto">
              {quickError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{quickError}</span>
                </div>
              )}

              {/* Selector de Tipo */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Tipo de Elemento a Crear
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenQuickCreate('INSUMO')}
                    className={`py-2 px-3 rounded-xl text-xs font-black border transition ${
                      quickComponentType === 'INSUMO'
                        ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Insumo (Inventario)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenQuickCreate('PRODUCCION')}
                    className={`py-2 px-3 rounded-xl text-xs font-black border transition ${
                      quickComponentType === 'PRODUCCION'
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Producción (Semielaborado)
                  </button>
                </div>
              </div>

              {/* Nombre */}
              <FormField label="Nombre" required>
                <TextInput
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder={quickComponentType === 'INSUMO' ? 'Ej: Queso Tybo en Barra, Pan Brioche...' : 'Ej: Salsa Cuatro Quesos, Medallón Smash...'}
                  autoFocus
                />
              </FormField>

              {/* Categoría y Unidad */}
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Categoría">
                  <TextInput
                    value={quickCategory}
                    onChange={(e) => setQuickCategory(e.target.value)}
                    placeholder="Ej: Lácteos, Carnes..."
                  />
                </FormField>

                <FormField label="Unidad">
                  <SelectInput
                    value={quickUnit}
                    onChange={(e) => setQuickUnit(e.target.value)}
                    options={
                      quickComponentType === 'INSUMO'
                        ? [
                            { value: 'kg', label: 'kg (Kilogramos)' },
                            { value: 'g', label: 'g (Gramos)' },
                            { value: 'lt', label: 'lt (Litros)' },
                            { value: 'ml', label: 'ml (Mililitros)' },
                            { value: 'un', label: 'un (Unidades)' },
                          ]
                        : [
                            { value: 'porción', label: 'porción' },
                            { value: 'kg', label: 'kg' },
                            { value: 'lt', label: 'lt' },
                            { value: 'u', label: 'u (Unidad)' },
                          ]
                    }
                  />
                </FormField>
              </div>

              {/* Costo Unitario */}
              <FormField label={`Costo Unitario ($ por ${quickUnit})`} required>
                <TextInput
                  type="number"
                  step="any"
                  min="0"
                  value={quickCost}
                  onChange={(e) => setQuickCost(e.target.value)}
                  placeholder="Ej: 3500"
                />
              </FormField>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsQuickCreateOpen(false)}
                disabled={quickLoading}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleSaveQuickComponent}
                disabled={quickLoading || !quickName.trim()}
                leftIcon={<Check className="w-4 h-4" />}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-black"
              >
                {quickLoading ? 'Guardando...' : 'Guardar y Usar en Receta'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
