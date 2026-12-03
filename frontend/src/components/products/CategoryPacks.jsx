import React, { useEffect, useMemo, useState } from 'react';
import { useGetPacksByCategoryQuery } from '../../services/packsApi';
import { useGetProductsQuery } from '../../services/productsApi';
import { useAddToCartMutation } from '../../services/cartApi';
import { useDispatch, useSelector } from 'react-redux';
import { addItem, openCart } from '../../features/cart/cartSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { formatCurrency } from '../../utils/formatCurrency';
import toast from 'react-hot-toast';
import { HiOutlineSearch, HiX } from 'react-icons/hi';
import { variantStock, usesVariants } from '../../utils/productStock';
import { sortTallas } from '../../utils/tallas';

const lineKey = (productId, talla, color) => `${productId}::${talla || ''}::${color || ''}`;
const PAGE_SIZE = 100;

const enabledColorNames = (product) =>
  (product.colores || []).filter((color) => color.habilitado !== false).map((color) => color.nombre);

const defaultInStockVariant = (product) => {
  const tallas = sortTallas(product.tallas?.habilitadas || []);
  const colores = enabledColorNames(product);

  if (tallas.length && colores.length) {
    for (const talla of tallas) {
      for (const color of colores) {
        if (variantStock(product, talla, color) > 0) return { talla, color };
      }
    }
    return { talla: tallas[0], color: colores[0] };
  }
  if (tallas.length) {
    return {
      talla: tallas.find((talla) => variantStock(product, talla, null) > 0) || tallas[0],
      color: null,
    };
  }
  if (colores.length) {
    return {
      talla: null,
      color: colores.find((color) => variantStock(product, null, color) > 0) || colores[0],
    };
  }
  return { talla: null, color: null };
};

const sizeHasStock = (product, talla, colores) => {
  if (!colores.length) return variantStock(product, talla, null) > 0;
  return colores.some((color) => variantStock(product, talla, color) > 0);
};

const CategoryPacks = ({ categoriaId, categoriaNombre, lockPackId }) => {
  const { data: packsData } = useGetPacksByCategoryQuery(categoriaId, { skip: !categoriaId });
  const [page, setPage] = useState(1);
  const [categoryProducts, setCategoryProducts] = useState([]);
  const [productSearch, setProductSearch] = useState('');
  const { currentData: productsData, isFetching } = useGetProductsQuery(
    { categoria: categoriaId, limit: PAGE_SIZE, page, sort: 'newest' },
    { skip: !categoriaId }
  );

  const [addToCart, { isLoading: isAdding }] = useAddToCartMutation();
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);

  const [selectedPack, setSelectedPack] = useState(null);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [variantByProduct, setVariantByProduct] = useState({});

  const packs = (packsData?.data || []).filter((pack) => !lockPackId || pack._id === lockPackId);
  const catalogReady = Boolean(productsData) && page >= (productsData.pages || 1) && !isFetching;
  const normalizedSearch = productSearch.trim().toLowerCase();
  const visibleProducts = useMemo(() => {
    const source = normalizedSearch
      ? categoryProducts.filter((product) => (product.nombre || '').toLowerCase().includes(normalizedSearch))
      : categoryProducts;
    return [...source].sort((a, b) =>
      (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' })
    );
  }, [categoryProducts, normalizedSearch]);

  useEffect(() => {
    setPage(1);
    setCategoryProducts([]);
    setProductSearch('');
  }, [categoriaId]);

  useEffect(() => {
    if (!productsData || productsData.page !== page) return;
    setCategoryProducts((prev) => {
      const incoming = productsData.products || [];
      if (productsData.page === 1) return incoming;
      const seen = new Set(prev.map((product) => product._id));
      return [...prev, ...incoming.filter((product) => !seen.has(product._id))];
    });
    if (productsData.page < productsData.pages) {
      setPage(productsData.page + 1);
    }
  }, [productsData, page]);

  useEffect(() => {
    if (lockPackId && packs.length && !selectedPack) {
      setSelectedPack(packs[0]);
    }
  }, [lockPackId, packs, selectedPack]);

  const currentQuantitySelected = useMemo(
    () => selectedProducts.reduce((sum, item) => sum + item.cantidad, 0),
    [selectedProducts]
  );
  const remainingQuantity = selectedPack
    ? Math.max(0, selectedPack.cantidadUnidades - currentQuantitySelected)
    : 0;

  if (!packs.length) return null;

  const handleSelectPack = (pack) => {
    if (selectedPack?._id === pack._id) return;
    setSelectedPack(pack);
    setSelectedProducts([]);
  };

  const getVariant = (product) => {
    const fallback = defaultInStockVariant(product);
    const saved = variantByProduct[product._id] || {};
    const chosen = {
      talla: saved.talla ?? fallback.talla,
      color: saved.color ?? fallback.color,
    };
    if (variantStock(product, chosen.talla, chosen.color) > 0) return chosen;
    if (variantStock(product, fallback.talla, fallback.color) > 0) return fallback;
    return chosen;
  };

  const setVariant = (product, field, value) => {
    setVariantByProduct((prev) => {
      const fallback = defaultInStockVariant(product);
      const next = { ...fallback, ...prev[product._id], [field]: value };
      const colores = enabledColorNames(product);
      const tallas = sortTallas(product.tallas?.habilitadas || []);
      if (field === 'talla' && colores.length && variantStock(product, next.talla, next.color) <= 0) {
        next.color = colores.find((color) => variantStock(product, next.talla, color) > 0) || next.color;
      }
      if (field === 'color' && tallas.length && variantStock(product, next.talla, next.color) <= 0) {
        next.talla = tallas.find((talla) => variantStock(product, talla, next.color) > 0) || next.talla;
      }
      return {
        ...prev,
        [product._id]: { talla: next.talla, color: next.color },
      };
    });
  };

  const takenForVariant = (product, talla, color) =>
    selectedProducts.reduce(
      (sum, item) =>
        lineKey(item.producto._id, item.talla, item.color) === lineKey(product._id, talla, color)
          ? sum + item.cantidad
          : sum,
      0
    );

  const addOneUnit = (product) => {
    if (!selectedPack) return;
    const { talla, color } = getVariant(product);
    if (usesVariants(product) && ((product.tallas?.habilitadas?.length && !talla) || (product.colores?.length && !color))) {
      return;
    }
    const available = variantStock(product, talla, color);
    const key = lineKey(product._id, talla, color);

    setSelectedProducts((prev) => {
      const total = prev.reduce((sum, item) => sum + item.cantidad, 0);
      if (total >= selectedPack.cantidadUnidades) return prev;

      const idx = prev.findIndex(
        (item) => lineKey(item.producto._id, item.talla, item.color) === key
      );
      if (idx >= 0) {
        if (prev[idx].cantidad + 1 > available) return prev;
        return prev.map((item, i) =>
          i === idx ? { ...item, cantidad: item.cantidad + 1 } : item
        );
      }
      if (available <= 0) return prev;
      return [
        ...prev,
        {
          producto: product,
          nombre: product.nombre,
          talla,
          color,
          cantidad: 1,
        },
      ];
    });
  };

  const changeLineQty = (index, delta) => {
    setSelectedProducts((prev) => {
      const max = selectedPack?.cantidadUnidades || 0;
      const total = prev.reduce((sum, item) => sum + item.cantidad, 0);
      const item = prev[index];
      if (!item) return prev;
      const nextQty = item.cantidad + delta;
      if (nextQty <= 0) return prev.filter((_, i) => i !== index);
      if (delta > 0 && total >= max) return prev;
      if (delta > 0 && nextQty > variantStock(item.producto, item.talla, item.color)) return prev;
      return prev.map((row, i) => (i === index ? { ...row, cantidad: nextQty } : row));
    });
  };

  const handleAddToCartPack = async () => {
    if (!selectedPack) return;
    if (currentQuantitySelected !== selectedPack.cantidadUnidades) {
      toast.error(`Seleccioná exactamente ${selectedPack.cantidadUnidades} unidades.`);
      return;
    }

    try {
      const packCartItem = {
        isPack: true,
        cantidad: 1,
        packInfo: {
          packId: selectedPack._id,
          nombrePack: selectedPack.nombre || `Pack de ${selectedPack.cantidadUnidades} u. (${categoriaNombre})`,
          categoriaId,
          precioPack: selectedPack.precio,
          cantidadUnidades: selectedPack.cantidadUnidades,
          productosSeleccionados: selectedProducts.map((p) => ({
            producto: p.producto._id,
            nombre: p.nombre,
            talla: p.talla,
            color: p.color,
            cantidad: p.cantidad,
          })),
        },
      };

      if (user) {
        await addToCart(packCartItem).unwrap();
      } else {
        dispatch(addItem(packCartItem));
      }
      dispatch(openCart());
      toast.success('¡Pack agregado al carrito!');
      setSelectedPack(null);
      setSelectedProducts([]);
    } catch (error) {
      toast.error(error?.data?.message || 'Error al agregar el pack al carrito.');
    }
  };

  return (
    <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-6 my-8 shadow-sm">
      {!lockPackId && (
      <div className="flex items-center gap-2 mb-4">
        <span className="text-2xl">📦</span>
        <div>
          <h3 className="text-xl font-bold text-gray-900">Comprar por Pack</h3>
          <p className="text-xs text-gray-600">
            Aprovechá los descuentos por cantidad en {categoriaNombre}. Armá tu combinación de a una unidad.
          </p>
        </div>
      </div>
      )}

      {!lockPackId && (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-6">
        {packs.map((pack) => {
          const isSelected = selectedPack?._id === pack._id;
          return (
            <button
              type="button"
              key={pack._id}
              onClick={() => handleSelectPack(pack)}
              className={`p-4 rounded-xl border-2 text-left transition-all ${
                isSelected
                  ? 'border-primary-600 bg-white shadow-md ring-2 ring-primary-500/20'
                  : 'border-amber-200 bg-white hover:border-primary-400'
              }`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="font-bold text-gray-800 text-sm">
                  {pack.nombre || `Pack ${pack.cantidadUnidades} Unidades`}
                </span>
                <span className="text-xs bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full">
                  Llevás {pack.cantidadUnidades} u.
                </span>
              </div>
              <p className="text-lg font-black text-primary-600">{formatCurrency(pack.precio)}</p>
            </button>
          );
        })}
      </div>
      )}

      {selectedPack && (
        <div className="bg-white rounded-xl p-5 border border-amber-300 shadow-inner space-y-4">
          <div className="flex justify-between items-center border-b pb-3">
            <div>
              <h4 className="font-bold text-gray-800 text-sm">
                Seleccioná {selectedPack.cantidadUnidades} unidades ({currentQuantitySelected}/{selectedPack.cantidadUnidades})
              </h4>
              <p className="text-xs text-gray-500">Cada toque suma 1 unidad. Usá + y − para ajustar.</p>
            </div>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full ${
                remainingQuantity === 0 ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {remainingQuantity === 0 ? '¡Pack completo!' : `Faltan ${remainingQuantity} u.`}
            </span>
          </div>

          {selectedProducts.length > 0 && (
            <div className="bg-gray-50 p-3 rounded-lg space-y-2">
              <span className="text-xs font-bold text-gray-700 block">Tu combinación:</span>
              {selectedProducts.map((item, idx) => (
                <div key={`${item.producto._id}-${idx}`} className="flex justify-between items-center text-xs text-gray-800 bg-white p-2 rounded border gap-2">
                  <span className="min-w-0 truncate">
                    {item.nombre}
                    {item.talla ? ` · ${item.talla}` : ''}
                    {item.color ? ` · ${item.color}` : ''}
                  </span>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => changeLineQty(idx, -1)}
                      className="w-6 h-6 rounded-full border font-bold hover:bg-gray-100"
                    >
                      −
                    </button>
                    <span className="w-5 text-center font-bold">{item.cantidad}</span>
                    <button
                      type="button"
                      onClick={() => changeLineQty(idx, 1)}
                      disabled={remainingQuantity <= 0 || item.cantidad >= variantStock(item.producto, item.talla, item.color)}
                      className="w-6 h-6 rounded-full border font-bold hover:bg-gray-100 disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="sticky top-16 z-10 bg-white pt-1">
          <div className="relative">
            <HiOutlineSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Buscar prenda por nombre"
              className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-9 pr-9 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-primary-400"
            />
            {productSearch && (
              <button
                type="button"
                onClick={() => setProductSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700"
                aria-label="Limpiar búsqueda"
              >
                <HiX size={16} />
              </button>
            )}
          </div>
          <p className="text-xs text-gray-500 py-2">
            {catalogReady
              ? `${visibleProducts.length} de ${categoryProducts.length} prendas`
              : 'Cargando prendas...'}
          </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-1">
            {catalogReady && visibleProducts.length === 0 && (
              <p className="sm:col-span-2 text-sm text-gray-500 py-6 text-center">
                {categoryProducts.length === 0
                  ? 'No hay prendas en esta categoría.'
                  : 'Ninguna prenda coincide con la búsqueda.'}
              </p>
            )}
            {visibleProducts.map((product) => {
              const variant = getVariant(product);
              const tallas = sortTallas(product.tallas?.habilitadas || []);
              const colores = (product.colores || []).filter((c) => c.habilitado !== false);
              const colorNames = colores.map((color) => color.nombre);
              const available = variantStock(product, variant.talla, variant.color);
              const left = Math.max(0, available - takenForVariant(product, variant.talla, variant.color));
              const packFull = remainingQuantity <= 0;
              const addLabel = packFull
                ? 'Pack completo'
                : left <= 0
                  ? (available <= 0 ? 'Sin stock' : 'Ya sumaste las que hay')
                  : `+ 1 unidad · quedan ${left}`;
              return (
                <div key={product._id} className="p-3 border rounded-lg bg-gray-50 space-y-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {product.imagenes?.[0]?.url && (
                      <img src={product.imagenes[0].url} alt="" className="w-10 h-10 rounded object-cover flex-shrink-0" />
                    )}
                    <span className="truncate font-medium text-gray-800 text-xs">{product.nombre}</span>
                  </div>
                  <div className="flex gap-2">
                    {tallas.length > 0 && (
                      <select
                        value={variant.talla || ''}
                        onChange={(e) => setVariant(product, 'talla', e.target.value)}
                        className="flex-1 text-xs border rounded px-1 py-1 bg-white"
                      >
                        {tallas.map((talla) => {
                          const inStock = sizeHasStock(product, talla, colorNames);
                          return (
                            <option key={talla} value={talla} disabled={!inStock}>
                              {inStock ? talla : `${talla} · sin stock`}
                            </option>
                          );
                        })}
                      </select>
                    )}
                    {colores.length > 0 && (
                      <select
                        value={variant.color || ''}
                        onChange={(e) => setVariant(product, 'color', e.target.value)}
                        className="flex-1 text-xs border rounded px-1 py-1 bg-white"
                      >
                        {colores.map((color) => {
                          const inStock = variantStock(product, variant.talla, color.nombre) > 0;
                          return (
                            <option key={color.nombre} value={color.nombre} disabled={!inStock}>
                              {inStock ? color.nombre : `${color.nombre} · sin stock`}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => addOneUnit(product)}
                    disabled={packFull || left <= 0}
                    className="w-full px-2.5 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded font-bold text-xs disabled:opacity-40"
                  >
                    {addLabel}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={handleAddToCartPack}
              disabled={isAdding || currentQuantitySelected !== selectedPack.cantidadUnidades}
              className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-bold text-sm rounded-xl shadow transition disabled:opacity-50"
            >
              {isAdding ? 'Agregando...' : `Agregar pack al carrito por ${formatCurrency(selectedPack.precio)}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CategoryPacks;
