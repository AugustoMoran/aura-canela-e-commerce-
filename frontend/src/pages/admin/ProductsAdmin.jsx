import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  useGetProductsQuery,
  useDeleteProductMutation,
  useCreateProductMutation,
  useUpdateProductMutation,
  useGetCategoriesQuery,
  useAddProductImageMutation,
  useRemoveProductImageMutation,
  useAddProductVideoMutation,
  useRemoveProductVideoMutation,
  useGetProductSuggestionsQuery,
} from '../../services/productsApi';
import { useUploadImageMutation } from '../../services/cartApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { TALLAS_ADULTAS, TALLAS_LETRAS, TALLAS_NUMEROS, sortTallas } from '../../utils/tallas';
import toast from 'react-hot-toast';
import { HiOutlinePlus, HiOutlineTrash, HiOutlinePencil, HiX, HiOutlinePhotograph, HiOutlineSearch, HiOutlineRefresh, HiOutlineFilm } from 'react-icons/hi';

const MAX_IMAGES = 7;
const GRUPOS_TALLAS = [
  { label: 'Letras', items: TALLAS_LETRAS },
  { label: 'Números', items: TALLAS_NUMEROS },
  { label: 'Del 34 al 52', items: TALLAS_ADULTAS },
];

const rebuildVariantes = (tallas, colores, prev) => {
  const sizes = tallas?.habilitadas?.length ? tallas.habilitadas : [''];
  const colorNames = (colores || []).filter((c) => c.habilitado !== false).map((c) => c.nombre);
  const cols = colorNames.length ? colorNames : [''];
  const map = {};
  (prev || []).forEach((v) => {
    map[`${v.talla || ''}::${v.color || ''}`] = Number(v.stock) || 0;
  });
  const next = [];
  sizes.forEach((t) => cols.forEach((c) => next.push({ talla: t, color: c, stock: map[`${t}::${c}`] ?? 0 })));
  return next;
};

// Normalizar a strings para consistency (HTML input values son siempre strings)
const EMPTY = { 
  nombre: '', 
  descripcion: '', 
  ventaPorUnidad: false,
  precio: '', 
  precioOferta: '', 
  stock: '', 
  categoria: '', 
  tags: '',
  peso: '',
  largo: '',
  ancho: '',
  alto: '',
  tallas: { habilitadas: [], rango: '' },
  colores: [],
  variantes: [],
  stockAnterior: 0,
};

const normalizeForm = (formData) => ({
  nombre: String(formData.nombre || ''),
  descripcion: String(formData.descripcion || ''),
  ventaPorUnidad: Boolean(formData.ventaPorUnidad),
  precio: formData.precio === 0 || formData.precio ? String(formData.precio) : '',
  precioOferta: formData.precioOferta ? String(formData.precioOferta) : '',
  stock: String(formData.stock || ''),
  categoria: String(formData.categoria || ''),
  tags: String(formData.tags || ''),
  peso: String(formData.peso || ''),
  largo: String(formData.largo || ''),
  ancho: String(formData.ancho || ''),
  alto: String(formData.alto || ''),
  tallas: formData.tallas || { habilitadas: [], rango: '' },
  colores: formData.colores || [],
  variantes: formData.variantes || [],
  stockAnterior: formData.stockAnterior || 0,
});

const ProductsAdmin = () => {
  const [searchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestionsRef = useRef(null);
  const sinStock = searchParams.get('sinStock') === '1';
  
  const { data, isLoading } = useGetProductsQuery({ page, limit: 12, search: search || undefined, categoria: filterCat || undefined, sinStock: sinStock || undefined });
  const { data: categories = [] } = useGetCategoriesQuery();
  const { data: suggestions = [] } = useGetProductSuggestionsQuery(search);
  
  const [deleteProduct] = useDeleteProductMutation();
  const [createProduct] = useCreateProductMutation();
  const [updateProduct] = useUpdateProductMutation();
  const [addImage] = useAddProductImageMutation();
  const [removeImage] = useRemoveProductImageMutation();
  const [addVideo] = useAddProductVideoMutation();
  const [removeVideo] = useRemoveProductVideoMutation();
  const [uploadImage] = useUploadImageMutation();

  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newImageFiles, setNewImageFiles] = useState([]);
  const [newImagePreviews, setNewImagePreviews] = useState([]);
  const [newVideoFiles, setNewVideoFiles] = useState([]);
  const [newVideoPreviews, setNewVideoPreviews] = useState([]);
  const [restockId, setRestockId] = useState(null);
  const [restockQty, setRestockQty] = useState('');
  const [nuevoColor, setNuevoColor] = useState({ nombre: '', codigo: '#000000', habilitado: true });

  const existingImages = editingProduct?.imagenes || [];
  const existingVideos = editingProduct?.videos || [];
  const totalImages = existingImages.length + newImagePreviews.length;
  const totalVideos = existingVideos.length + newVideoPreviews.length;

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (suggestionsRef.current && !suggestionsRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleAddImages = (e) => {
    const files = Array.from(e.target.files || []);
    const remaining = MAX_IMAGES - totalImages;
    const toAdd = files.slice(0, remaining);
    setNewImageFiles((prev) => [...prev, ...toAdd]);
    setNewImagePreviews((prev) => [...prev, ...toAdd.map((f) => URL.createObjectURL(f))]);
    e.target.value = '';
  };

  const removeNewImage = (index) => {
    setNewImageFiles((prev) => prev.filter((_, i) => i !== index));
    setNewImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddVideos = (e) => {
    const files = Array.from(e.target.files || []);
    const remaining = 3 - totalVideos;
    const toAdd = files.slice(0, remaining);
    setNewVideoFiles((prev) => [...prev, ...toAdd]);
    setNewVideoPreviews((prev) => [...prev, ...toAdd.map((f) => ({ name: f.name, url: URL.createObjectURL(f) }))]);
    e.target.value = '';
  };

  const removeNewVideo = (index) => {
    setNewVideoFiles((prev) => prev.filter((_, i) => i !== index));
    setNewVideoPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleTalla = (talla) => {
    setForm((prev) => {
      const habilitadas = sortTallas(
        prev.tallas.habilitadas.includes(talla)
          ? prev.tallas.habilitadas.filter((t) => t !== talla)
          : [...prev.tallas.habilitadas, talla]
      );
      const tallas = { ...prev.tallas, habilitadas };
      return { ...prev, tallas, variantes: rebuildVariantes(tallas, prev.colores, prev.variantes) };
    });
  };

  const agregarColor = () => {
    if (!nuevoColor.nombre.trim()) {
      toast.error('El color debe tener un nombre');
      return;
    }
    if (form.colores.length >= 8) {
      toast.error('Máximo 8 colores por producto');
      return;
    }
    setForm((prev) => {
      const colores = [...prev.colores, { ...nuevoColor }];
      return { ...prev, colores, variantes: rebuildVariantes(prev.tallas, colores, prev.variantes) };
    });
    setNuevoColor({ nombre: '', codigo: '#000000', habilitado: true });
  };

  const removerColor = (index) => {
    setForm((prev) => {
      const colores = prev.colores.filter((_, i) => i !== index);
      return { ...prev, colores, variantes: rebuildVariantes(prev.tallas, colores, prev.variantes) };
    });
  };

  const toggleColorHabilitado = (index) => {
    setForm((prev) => {
      const colores = [...prev.colores];
      colores[index].habilitado = !colores[index].habilitado;
      return { ...prev, colores };
    });
  };

  const handleRemoveExistingImage = async (publicId) => {
    if (!editingProduct) return;
    try {
      await removeImage({ id: editingProduct._id, publicId }).unwrap();
      setEditingProduct((prev) => ({ ...prev, imagenes: prev.imagenes.filter((img) => img.publicId !== publicId) }));
      toast.success('Imagen eliminada');
    } catch {
      toast.error('Error al eliminar imagen');
    }
  };

  const handleRemoveExistingVideo = async (publicId) => {
    if (!editingProduct) return;
    try {
      await removeVideo({ id: editingProduct._id, publicId }).unwrap();
      setEditingProduct((prev) => ({ ...prev, videos: prev.videos.filter((vid) => vid.publicId !== publicId) }));
      toast.success('Video eliminado');
    } catch {
      toast.error('Error al eliminar video');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setUploading(true);
    try {
      if (!form.nombre.trim()) {
        toast.error('El nombre es requerido');
        setUploading(false);
        return;
      }

      const precioUnitario = Number(form.precio);
      const precioOferta = form.precioOferta ? Number(form.precioOferta) : null;
      if (form.ventaPorUnidad) {
        if (!(precioUnitario > 0)) {
          toast.error('Para publicar por unidad cargá un precio mayor a 0');
          setUploading(false);
          return;
        }
        if (precioOferta != null && (!(precioOferta > 0) || precioOferta >= precioUnitario)) {
          toast.error('El precio de oferta tiene que ser menor al precio');
          setUploading(false);
          return;
        }
      }

      const optionalMeasure = (value) => {
        if (value === '' || value == null) return 0;
        const n = Number(value);
        return Number.isFinite(n) && n > 0 ? n : 0;
      };

      const payload = {
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.trim(),
        ventaPorUnidad: Boolean(form.ventaPorUnidad),
        precio: form.ventaPorUnidad ? precioUnitario : 0,
        precioOferta: form.ventaPorUnidad ? precioOferta : null,
        stock: Number(form.stock) || 0,
        categoria: form.categoria || undefined,
        peso: optionalMeasure(form.peso),
        largo: optionalMeasure(form.largo),
        ancho: optionalMeasure(form.ancho),
        alto: optionalMeasure(form.alto),
        tags: form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
        tallas: { ...form.tallas, habilitadas: sortTallas(form.tallas.habilitadas) },
        colores: form.colores,
        variantes: (() => {
          if (!(form.tallas.habilitadas.length || form.colores.length)) return [];
          const rebuilt = rebuildVariantes(form.tallas, form.colores, form.variantes);
          const hasAssigned = rebuilt.some((v) => (Number(v.stock) || 0) > 0);
          const alreadyHadGrid = Boolean(editingProduct?.variantes?.length);
          // No crear grilla en 0 si todavía usan stock total (evita borrar el stock al guardar)
          return hasAssigned || alreadyHadGrid ? rebuilt : [];
        })(),
      };

      let productId = editing;
      if (editing) {
        await updateProduct({ id: editing, ...payload }).unwrap();
        toast.success('Producto actualizado');
      } else {
        const created = await createProduct(payload).unwrap();
        productId = created._id;
        toast.success('Producto creado');
      }
      
      for (const file of newImageFiles) {
        const fd = new FormData();
        fd.append('image', file);
        const { url, publicId } = await uploadImage(fd).unwrap();
        await addImage({ id: productId, url, publicId }).unwrap();
      }
      
      for (const file of newVideoFiles) {
        const fd = new FormData();
        fd.append('image', file); // Cloudinary acepta videos en el campo "image"
        const { url, publicId } = await uploadImage(fd).unwrap();
        await addVideo({ id: productId, url, publicId }).unwrap();
      }
      
      setForm(EMPTY);
      setEditing(null);
      setEditingProduct(null);
      setShowForm(false);
      setNewImageFiles([]);
      setNewImagePreviews([]);
      setNewVideoFiles([]);
      setNewVideoPreviews([]);
      setNuevoColor({ nombre: '', codigo: '#000000', habilitado: true });
    } catch (err) {
      toast.error(err?.data?.message || 'Error al guardar');
    } finally {
      setUploading(false);
    }
  };

  const handleEdit = (p) => {
    // Normalizar todos los valores a strings para consistency
    setForm(normalizeForm({
      nombre: p.nombre,
      descripcion: p.descripcion,
      ventaPorUnidad: Boolean(p.ventaPorUnidad),
      precio: p.ventaPorUnidad ? p.precio : '',
      precioOferta: p.ventaPorUnidad ? p.precioOferta : '',
      stock: p.needsStockAssignment ? p.stockAnterior : p.stock,
      categoria: p.categoria?._id || p.categoria || '',
      tags: p.tags?.join(', ') || '',
      peso: p.peso,
      largo: p.largo,
      ancho: p.ancho,
      alto: p.alto,
      tallas: {
        habilitadas: sortTallas(p.tallas?.habilitadas || []),
        rango: p.tallas?.rango || '',
      },
      colores: p.colores || [],
      variantes: p.variantes?.length
        ? p.variantes
        : rebuildVariantes(p.tallas || { habilitadas: [] }, p.colores || [], []),
      stockAnterior: p.stockAnterior || 0,
    }));
    setEditing(p._id);
    setEditingProduct(p);
    setShowForm(true);
    setNewImageFiles([]);
    setNewImagePreviews([]);
    setNewVideoFiles([]);
    setNewVideoPreviews([]);
    setNuevoColor({ nombre: '', codigo: '#000000', habilitado: true });
  };

  const handleDelete = async (id) => {
    if (!window.confirm('¿Eliminar producto?')) return;
    try {
      await deleteProduct(id).unwrap();
      toast.success('Eliminado');
    } catch { toast.error('Error'); }
  };

  const hasRealVariantStock = (p) =>
    (p.variantes || []).some((v) => (Number(v.stock) || 0) > 0);

  const handleRestock = async (p) => {
    const qty = parseInt(restockQty, 10);
    if (!qty || qty <= 0) { toast.error('Ingresá una cantidad válida'); return; }
    if (hasRealVariantStock(p)) {
      toast.error('Este producto tiene stock por talle/color. Editá el producto para actualizarlo.');
      setRestockId(null);
      setRestockQty('');
      handleEdit(p);
      return;
    }
    try {
      // Si quedó una grilla vacía (todo en 0), la limpiamos para que el stock total vuelva a valer
      await updateProduct({ id: p._id, stock: qty, variantes: [] }).unwrap();
      toast.success(`Stock actualizado a ${qty}`);
      setRestockId(null);
      setRestockQty('');
    } catch { toast.error('Error al actualizar stock'); }
  };

  const handleSuggestionClick = async (suggestionProduct) => {
    try {
      // Obtener el producto completo para asegurar todos los datos
      const response = await fetch(`http://localhost:5000/api/products/${suggestionProduct._id}`);
      const fullProduct = await response.json();
      handleEdit(fullProduct);
      setSearch('');
      setShowSuggestions(false);
      toast.success(`Editando: ${fullProduct.nombre}`);
    } catch (err) {
      toast.error('Error al cargar producto');
    }
  };

  return (
    <AdminLayout>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Productos</h1>
        <button onClick={() => { setShowForm(true); setEditing(null); setEditingProduct(null); setForm(EMPTY); setNewImageFiles([]); setNewImagePreviews([]); setNewVideoFiles([]); setNewVideoPreviews([]); setNuevoColor({ nombre: '', codigo: '#000000', habilitado: true }); }} className="btn-primary flex items-center gap-2">
          <HiOutlinePlus size={16} /> Nuevo producto
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-[180px]" ref={suggestionsRef}>
          <HiOutlineSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar producto..."
            value={search}
            onChange={(e) => { 
              setSearch(e.target.value); 
              setPage(1);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            className="input-field pl-9"
          />
          
          {/* Suggestions dropdown */}
          {showSuggestions && search.trim().length > 0 && suggestions.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl z-50 max-h-80 overflow-y-auto">
              {suggestions.map((product) => (
                <button
                  key={product._id}
                  onClick={() => handleSuggestionClick(product)}
                  className="w-full px-4 py-3 flex items-center gap-3 hover:bg-amber-50 transition-colors border-b border-slate-100 last:border-b-0 text-left"
                >
                  <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-gray-100">
                    {product.imagenes?.[0]?.url ? (
                      <img src={product.imagenes[0].url} alt={product.nombre} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-400">
                        <HiOutlineSearch size={16} />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{product.nombre}</p>
                    <p className="text-xs text-gray-500">
                      {product.ventaPorUnidad && Number(product.precio) > 0
                        ? formatCurrency(product.precioOferta || product.precio)
                        : 'Solo pack'}
                      {product.categoria?.nombre ? ` · ${product.categoria.nombre}` : ''}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
          
          {/* No results message */}
          {showSuggestions && search.trim().length > 0 && suggestions.length === 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl z-50 p-4 text-center text-sm text-gray-500">
              No se encontraron productos
            </div>
          )}
        </div>
        <select
          value={filterCat}
          onChange={(e) => { setFilterCat(e.target.value); setPage(1); }}
          className="input-field w-auto"
        >
          <option value="">Todas las categorías</option>
          {categories.map((c) => <option key={c._id} value={c._id}>{c.nombre}</option>)}
        </select>
        {(search || filterCat) && (
          <button onClick={() => { setSearch(''); setFilterCat(''); setPage(1); }} className="btn-secondary text-sm">
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Form */}
      {showForm && (
        <div className="card p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">{editing ? 'Editar producto' : 'Nuevo producto'}</h2>
            <button onClick={() => setShowForm(false)}><HiX size={18} /></button>
          </div>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1">Nombre *</label>
              <input type="text" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="input-field" required />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1">Descripción</label>
              <textarea value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} className="input-field" rows={3} />
            </div>
            <div className="md:col-span-2 rounded-xl border border-gray-200 p-4 bg-gray-50">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.ventaPorUnidad}
                  onChange={(e) => setForm({ ...form, ventaPorUnidad: e.target.checked })}
                  className="mt-1 w-4 h-4"
                />
                <span>
                  <span className="block text-sm font-semibold text-gray-900">Publicar por unidad</span>
                  <span className="block text-xs text-gray-500 mt-0.5">
                    El producto se puede comprar suelto al precio que cargues. Los packs de la categoría siguen disponibles.
                  </span>
                </span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Precio por unidad {form.ventaPorUnidad ? '*' : ''}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.precio}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === '' || !isNaN(v)) {
                        setForm({
                          ...form,
                          precio: v,
                          ventaPorUnidad: v !== '' && Number(v) > 0 ? true : form.ventaPorUnidad,
                        });
                      }
                    }}
                    className="input-field"
                    required={form.ventaPorUnidad}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Precio oferta (opcional)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.precioOferta}
                    onChange={(e) => { const v = e.target.value; if (v === '' || !isNaN(v)) setForm({ ...form, precioOferta: v }); }}
                    className="input-field"
                    placeholder="0.00"
                  />
                </div>
              </div>
            </div>
            {!(form.tallas.habilitadas.length || form.colores.length) && (
            <div>
              <label className="block text-sm font-medium mb-1">Stock</label>
              <input type="text" inputMode="numeric" value={form.stock} onChange={(e) => { const v = e.target.value; if (v === '' || /^\d+$/.test(v)) setForm({ ...form, stock: v }); }} className="input-field" required placeholder="0" />
            </div>
            )}
            <div>
              <label className="block text-sm font-medium mb-1">Categoría</label>
              <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="input-field">
                <option value="">Sin categoría</option>
                {categories.map((c) => <option key={c._id} value={c._id}>{c.nombre}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1">Tags (separados por coma)</label>
              <input type="text" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} className="input-field" placeholder="verano, oferta, nuevo" />
            </div>

            {/* Dimensiones y Peso para Envíos */}
            <div className="md:col-span-2 border-t border-b border-gray-200 py-3 my-2">
              <h3 className="font-semibold text-sm text-gray-800 mb-2">Dimensiones y peso para envíos (opcional)</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Peso (kg)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.peso}
                    onChange={(e) => { const v = e.target.value; if (v === '' || !isNaN(v)) setForm({ ...form, peso: v }); }}
                    className="input-field"
                    placeholder="Ej: 0.5"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Largo (cm)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.largo}
                    onChange={(e) => { const v = e.target.value; if (v === '' || !isNaN(v)) setForm({ ...form, largo: v }); }}
                    className="input-field"
                    placeholder="Ej: 20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Ancho (cm)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.ancho}
                    onChange={(e) => { const v = e.target.value; if (v === '' || !isNaN(v)) setForm({ ...form, ancho: v }); }}
                    className="input-field"
                    placeholder="Ej: 15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Alto (cm)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.alto}
                    onChange={(e) => { const v = e.target.value; if (v === '' || !isNaN(v)) setForm({ ...form, alto: v }); }}
                    className="input-field"
                    placeholder="Ej: 10"
                  />
                </div>
              </div>
            </div>

            {/* Tallas section */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-2">Tallas disponibles</label>
              <div className="space-y-3">
                {GRUPOS_TALLAS.map((grupo) => (
                  <div key={grupo.label}>
                    <p className="text-xs font-medium text-gray-500 mb-1.5">{grupo.label}</p>
                    <div className="flex flex-wrap gap-2">
                      {grupo.items.map((talla) => (
                        <button
                          key={talla}
                          type="button"
                          onClick={() => toggleTalla(talla)}
                          className={`px-3 py-2 rounded-lg font-medium border-2 transition-colors ${
                            form.tallas.habilitadas.includes(talla)
                              ? 'border-yellow-400 bg-yellow-100 text-gray-900'
                              : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          {talla}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <label className="block text-xs font-medium text-gray-600 mb-1">Rango (ej: XS-XL)</label>
                <input
                  type="text"
                  value={form.tallas.rango}
                  onChange={(e) => setForm({ ...form, tallas: { ...form.tallas, rango: e.target.value } })}
                  className="input-field text-sm"
                  placeholder="Opcional: descripción del rango"
                />
              </div>
            </div>

            {/* Colores section */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-2">Colores ({form.colores.length}/8)</label>
              
              {/* Add new color */}
              <div className="mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Nombre del color</label>
                    <input
                      type="text"
                      value={nuevoColor.nombre}
                      onChange={(e) => setNuevoColor({ ...nuevoColor, nombre: e.target.value })}
                      className="input-field text-sm"
                      placeholder="ej: Rojo, Azul oscuro"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Código de color</label>
                    <div className="flex gap-2">
                      <input
                        type="color"
                        value={nuevoColor.codigo}
                        onChange={(e) => setNuevoColor({ ...nuevoColor, codigo: e.target.value })}
                        className="w-12 h-9 rounded border border-gray-300 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={nuevoColor.codigo}
                        onChange={(e) => setNuevoColor({ ...nuevoColor, codigo: e.target.value })}
                        className="input-field text-sm flex-1"
                        placeholder="#000000"
                      />
                    </div>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={agregarColor}
                      disabled={form.colores.length >= 8}
                      className="w-full btn-primary text-sm"
                    >
                      + Agregar color
                    </button>
                  </div>
                </div>
              </div>

              {/* List of colors */}
              {form.colores.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {form.colores.map((color, i) => (
                    <div key={i} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg border border-gray-200">
                      <div
                        className="w-8 h-8 rounded-full border-2 border-gray-300 flex-shrink-0"
                        style={{ backgroundColor: color.codigo }}
                        title={color.codigo}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{color.nombre}</p>
                        <p className="text-xs text-gray-500">{color.codigo}</p>
                      </div>
                      <label className="flex items-center gap-1 cursor-pointer flex-shrink-0">
                        <input
                          type="checkbox"
                          checked={color.habilitado}
                          onChange={() => toggleColorHabilitado(i)}
                          className="w-4 h-4"
                        />
                        <span className="text-xs text-gray-600">Activo</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => removerColor(i)}
                        className="p-1 rounded hover:bg-primary-50 text-primary-400 flex-shrink-0"
                      >
                        <HiX size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(form.tallas.habilitadas.length > 0 || form.colores.length > 0) && (
              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-2">Stock por talle y color</label>
                {Number(form.stockAnterior) > 0 && (form.variantes || []).every((v) => !v.stock) && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-3">
                    Stock total actual: <strong>{form.stockAnterior}</strong>. Si completás la grilla por talle/color, ese total se reemplaza por la suma de la grilla. Si la dejás en 0, se sigue usando el stock total.
                  </p>
                )}
                <div className="overflow-x-auto border rounded-xl">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-gray-50">
                        <th className="p-2 text-left">Talle \ Color</th>
                        {(form.colores.filter((c) => c.habilitado !== false).length ? form.colores.filter((c) => c.habilitado !== false) : [{ nombre: 'Único' }]).map((c) => (
                          <th key={c.nombre} className="p-2">{c.nombre}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(form.tallas.habilitadas.length ? form.tallas.habilitadas : ['Único']).map((talla) => (
                        <tr key={talla} className="border-t">
                          <td className="p-2 font-medium">{talla}</td>
                          {(form.colores.filter((c) => c.habilitado !== false).length ? form.colores.filter((c) => c.habilitado !== false).map((c) => c.nombre) : ['']).map((color) => {
                            const cellTalla = talla === 'Único' ? '' : talla;
                            const cellColor = color === 'Único' ? '' : color;
                            const variant = (form.variantes || []).find((v) => (v.talla || '') === cellTalla && (v.color || '') === cellColor);
                            return (
                              <td key={`${talla}-${color}`} className="p-1">
                                <input
                                  type="number"
                                  min="0"
                                  className="input-field text-center py-1"
                                  value={variant?.stock ?? 0}
                                  onChange={(e) => {
                                    const stock = Math.max(0, parseInt(e.target.value, 10) || 0);
                                    setForm((prev) => {
                                      const variantes = rebuildVariantes(prev.tallas, prev.colores, prev.variantes).map((v) =>
                                        (v.talla || '') === cellTalla && (v.color || '') === cellColor ? { ...v, stock } : v
                                      );
                                      return { ...prev, variantes };
                                    });
                                  }}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Total asignado: {(form.variantes || []).reduce((s, v) => s + (Number(v.stock) || 0), 0)} u.
                </p>
              </div>
            )}

            {/* Multi-image section */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-2">
                Imágenes <span className="text-gray-400 font-normal">({totalImages}/{MAX_IMAGES})</span>
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {/* Existing images */}
                {existingImages.map((img) => (
                  <div key={img.publicId} className="relative aspect-square">
                    <img src={img.url} alt="" className="w-full h-full object-cover rounded-lg border" />
                    <button
                      type="button"
                      onClick={() => handleRemoveExistingImage(img.publicId)}
                      className="absolute -top-1.5 -right-1.5 bg-primary-500 text-white rounded-full p-0.5 shadow"
                    >
                      <HiX size={10} />
                    </button>
                  </div>
                ))}
                {/* New image previews */}
                {newImagePreviews.map((src, i) => (
                  <div key={i} className="relative aspect-square">
                    <img src={src} alt="" className="w-full h-full object-cover rounded-lg border" />
                    <button
                      type="button"
                      onClick={() => removeNewImage(i)}
                      className="absolute -top-1.5 -right-1.5 bg-primary-500 text-white rounded-full p-0.5 shadow"
                    >
                      <HiX size={10} />
                    </button>
                  </div>
                ))}
                {/* Add slot */}
                {totalImages < MAX_IMAGES && (
                  <label className="aspect-square border-2 border-dashed border-gray-200 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-primary-400 transition-colors">
                    <HiOutlinePlus size={18} className="text-gray-300" />
                    <span className="text-xs text-gray-400 mt-1">Agregar</span>
                    <input type="file" accept="image/*" multiple className="sr-only" onChange={handleAddImages} />
                  </label>
                )}
              </div>
            </div>

            {/* Multi-video section */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-2">
                Vídeos <span className="text-gray-400 font-normal">({totalVideos}/3)</span>
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {/* Existing videos */}
                {existingVideos.map((vid) => (
                  <div key={vid.publicId} className="relative aspect-square">
                    <video src={vid.url} className="w-full h-full object-cover rounded-lg border bg-black" />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-lg">
                      <HiOutlineFilm size={24} className="text-white" />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveExistingVideo(vid.publicId)}
                      className="absolute -top-1.5 -right-1.5 bg-primary-500 text-white rounded-full p-0.5 shadow"
                    >
                      <HiX size={10} />
                    </button>
                  </div>
                ))}
                {/* New video previews */}
                {newVideoPreviews.map((vidData, i) => (
                  <div key={i} className="relative aspect-square">
                    <video src={vidData.url} className="w-full h-full object-cover rounded-lg border bg-black" />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-lg">
                      <HiOutlineFilm size={24} className="text-white" />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeNewVideo(i)}
                      className="absolute -top-1.5 -right-1.5 bg-primary-500 text-white rounded-full p-0.5 shadow"
                    >
                      <HiX size={10} />
                    </button>
                  </div>
                ))}
                {/* Add slot */}
                {totalVideos < 3 && (
                  <label className="aspect-square border-2 border-dashed border-gray-200 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-primary-400 transition-colors">
                    <HiOutlinePlus size={18} className="text-gray-300" />
                    <span className="text-xs text-gray-400 mt-1">Agregar</span>
                    <input type="file" accept="video/*" multiple className="sr-only" onChange={handleAddVideos} />
                  </label>
                )}
              </div>
            </div>

            <div className="md:col-span-2 flex gap-3">
              <button type="submit" className="btn-primary" disabled={uploading}>
                {uploading ? 'Guardando...' : editing ? 'Guardar' : 'Crear'}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancelar</button>
            </div>
          </form>
        </div>
      )}

      {/* Table */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-gray-500">
              <th className="px-4 py-3 font-medium">Fotos</th>
              <th className="px-4 py-3 font-medium">Nombre</th>
              <th className="px-4 py-3 font-medium">Precio</th>
              <th className="px-4 py-3 font-medium">Stock</th>
              <th className="px-4 py-3 font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}><td colSpan={5} className="px-4 py-4"><div className="h-4 bg-gray-100 rounded animate-pulse" /></td></tr>
              ))
            ) : (data?.products || []).map((p) => (
              <tr key={p._id} className="border-b last:border-0 hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                      {p.imagenes?.[0]?.url ? (
                        <img src={p.imagenes[0].url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <HiOutlinePhotograph size={14} className="text-gray-400" />
                        </div>
                      )}
                    </div>
                    {p.imagenes?.length > 1 && (
                      <span className="text-xs text-gray-400">+{p.imagenes.length - 1}</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 font-medium max-w-[200px] truncate">{p.nombre}</td>
                <td className="px-4 py-3">
                  {p.ventaPorUnidad && Number(p.precio) > 0 ? (
                    <span>{formatCurrency(p.precioOferta || p.precio)}</span>
                  ) : (
                    <span className="text-xs text-gray-400">Solo pack</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {restockId === p._id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        value={restockQty}
                        onChange={(e) => setRestockQty(e.target.value)}
                        className="w-16 text-xs border border-gray-300 rounded-lg px-2 py-1"
                        placeholder="Cant."
                        autoFocus
                      />
                      <button onClick={() => handleRestock(p)} className="text-xs px-2 py-1 rounded-lg bg-green-600 text-white hover:bg-green-700">OK</button>
                      <button onClick={() => { setRestockId(null); setRestockQty(''); }} className="text-xs px-2 py-1 rounded-lg bg-gray-100 hover:bg-gray-200">✕</button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className={`badge text-xs ${p.stock > 5 ? 'bg-green-100 text-green-700' : p.stock > 0 ? 'bg-yellow-100 text-yellow-700' : 'bg-primary-100 text-primary-600'}`}>
                        {p.stock}
                      </span>
                      {p.needsStockAssignment && (
                        <span className="text-[10px] text-amber-600 font-medium" title="Podés asignar stock por talle/color al editar">
                          total
                        </span>
                      )}
                      {p.stock <= 5 && (
                        <button
                          onClick={() => {
                            if (hasRealVariantStock(p)) {
                              handleEdit(p);
                              toast('Editá el stock por talle/color en la grilla');
                              return;
                            }
                            setRestockId(p._id);
                            setRestockQty('');
                          }}
                          title={hasRealVariantStock(p) ? 'Editar stock por talle/color' : 'Reponer stock'}
                          className="p-1 rounded-lg hover:bg-orange-50 text-orange-400"
                        >
                          <HiOutlineRefresh size={13} />
                        </button>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button onClick={() => handleEdit(p)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
                      <HiOutlinePencil size={14} />
                    </button>
                    <button onClick={() => handleDelete(p._id)} className="p-1.5 rounded-lg hover:bg-primary-50 text-primary-400">
                      <HiOutlineTrash size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {data && data.pages > 1 && (
        <div className="flex justify-center gap-2 mt-6">
          {Array.from({ length: data.pages }).map((_, i) => (
            <button key={i} onClick={() => setPage(i + 1)}
              className={`w-9 h-9 rounded-lg text-sm font-medium transition-colors ${page === i + 1 ? 'bg-primary-600 text-white' : 'bg-white border hover:bg-gray-50'}`}>
              {i + 1}
            </button>
          ))}
        </div>
      )}
    </AdminLayout>
  );
};

export default ProductsAdmin;
