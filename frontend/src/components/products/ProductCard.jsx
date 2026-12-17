import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { HiOutlineHeart, HiHeart, HiOutlineShoppingCart, HiX } from 'react-icons/hi';
import { formatCurrency } from '../../utils/formatCurrency';
import useCart from '../../hooks/useCart';
import { useToggleFavoriteMutation, useGetMeQuery } from '../../services/authApi';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '../../features/auth/authSlice';
import toast from 'react-hot-toast';
import { usesVariants, sellableStock, variantStock } from '../../utils/productStock';
import { sortTallas } from '../../utils/tallas';

const stop = (e) => {
  e.preventDefault();
  e.stopPropagation();
};

const ProductCard = ({ product }) => {
  const { addToCart } = useCart();
  const user = useSelector(selectCurrentUser);
  const { data: me } = useGetMeQuery(undefined, { skip: !user });
  const [toggleFavorite] = useToggleFavoriteMutation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [talla, setTalla] = useState('');
  const [color, setColor] = useState('');

  const isFavorite = me?.favoritos?.includes(product._id);
  const image = product.imagenes?.[0]?.url || 'https://via.placeholder.com/400x400?text=Sin+imagen';
  const sellsByUnit = Boolean(product.ventaPorUnidad) && Number(product.precio) > 0;
  const displayPrice = product.precioOferta || product.precio;
  const hasDiscount = sellsByUnit && product.precioOferta && product.precioOferta < product.precio;
  const inStock = sellableStock(product) > 0;
  const tallas = sortTallas(product.tallas?.habilitadas || []);
  const colores = (product.colores || []).filter((item) => item.habilitado !== false);
  const needsTalla = tallas.length > 0;
  const needsColor = colores.length > 0;
  const canAdd = inStock && sellsByUnit;

  const handleFavorite = async (e) => {
    stop(e);
    if (!user) { toast.error('Iniciá sesión para agregar favoritos'); return; }
    try {
      await toggleFavorite(product._id).unwrap();
    } catch (_) {}
  };

  const addDirect = async (e, chosenTalla, chosenColor) => {
    stop(e);
    if (!canAdd) return;
    if (needsTalla && !chosenTalla) {
      toast.error('Elegí un talle');
      return;
    }
    if (needsColor && !chosenColor) {
      toast.error('Elegí un color');
      return;
    }
    if ((needsTalla || needsColor) && variantStock(product, chosenTalla, chosenColor) <= 0) {
      toast.error('Sin stock de esa combinación');
      return;
    }
    const added = await addToCart(product, 1, chosenTalla || undefined, chosenColor || undefined);
    if (added) setPickerOpen(false);
  };

  const handleCartClick = (e) => {
    stop(e);
    if (!canAdd) return;
    if (usesVariants(product)) {
      setPickerOpen(true);
      return;
    }
    addDirect(e);
  };

  return (
    <Link to={`/productos/${product._id}`} className="bg-white rounded-xl sm:rounded-2xl overflow-hidden group shadow-sm hover:shadow-xl transition-all duration-500 flex flex-col h-full border border-natural-dark">
      <div className="relative overflow-hidden aspect-[4/5] bg-natural/30">
        <img
          src={image}
          alt={product.nombre}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
        />
        {hasDiscount && (
          <span className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-primary-600 text-white font-black text-[10px] px-2 py-1 rounded-full uppercase tracking-widest shadow-lg">
            -{Math.round(((product.precio - product.precioOferta) / product.precio) * 100)}% OFF
          </span>
        )}

        <button
          type="button"
          onClick={handleFavorite}
          className="absolute top-2 right-2 sm:top-3 sm:right-3 w-8 h-8 sm:w-9 sm:h-9 bg-white/80 backdrop-blur-md rounded-full shadow-lg flex items-center justify-center transition-all hover:bg-white hover:scale-110 z-10"
          aria-label="Favorito"
        >
          {isFavorite ? (
            <HiHeart size={18} className="text-primary-600" />
          ) : (
            <HiOutlineHeart size={18} className="text-ink" />
          )}
        </button>

        {pickerOpen && (
          <div
            className="absolute inset-x-0 bottom-0 z-20 max-h-[88%] overflow-y-auto bg-white p-2.5 sm:p-3 border-t border-natural-dark"
            onClick={stop}
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink">Elegí para agregar</p>
              <button type="button" onClick={(e) => { stop(e); setPickerOpen(false); }} className="text-gray-400 hover:text-ink" aria-label="Cerrar">
                <HiX size={16} />
              </button>
            </div>
            {needsTalla && (
              <div className="mb-2">
                <p className="text-[10px] font-bold text-gray-500 mb-1">TALLE</p>
                <div className="flex flex-wrap gap-1">
                  {tallas.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={(e) => { stop(e); setTalla(size); }}
                      className={`min-w-7 px-1.5 py-1 rounded-md text-[11px] font-bold border ${
                        talla === size
                          ? 'bg-ink text-white border-ink'
                          : 'bg-white text-ink border-gray-200'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {needsColor && (
              <div className="mb-2">
                <p className="text-[10px] font-bold text-gray-500 mb-1">COLOR</p>
                <div className="flex flex-wrap gap-1.5">
                  {colores.map((item) => (
                    <button
                      key={item.codigo || item.nombre}
                      type="button"
                      title={item.nombre}
                      onClick={(e) => { stop(e); setColor(item.nombre); }}
                      className={`w-6 h-6 rounded-full border-2 ${
                        color === item.nombre ? 'border-ink ring-2 ring-offset-1 ring-ink' : 'border-gray-200'
                      }`}
                      style={{ backgroundColor: item.codigo || '#ddd' }}
                    />
                  ))}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={(e) => addDirect(e, talla, color)}
              className="w-full mt-1 bg-ink hover:bg-primary-600 text-white text-[11px] font-black py-2 rounded-lg uppercase tracking-wider"
            >
              Agregar
            </button>
          </div>
        )}

        {!inStock && (
          <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px] flex items-center justify-center">
            <span className="text-white font-black text-xs bg-ink/80 px-4 py-2 rounded-full uppercase tracking-[0.2em]">Agotado</span>
          </div>
        )}
      </div>

      <div className="p-2.5 sm:p-4 flex-1 flex flex-col bg-white">
        <p className="text-[10px] text-primary-600 font-bold mb-1 uppercase tracking-widest truncate">{product.categoria?.nombre || 'General'}</p>
        <h3 className="font-bold text-[13px] sm:text-sm line-clamp-2 mb-2 sm:mb-3 text-ink group-hover:text-primary-600 transition-colors flex-1 leading-tight">
          {product.nombre}
        </h3>
        {sellsByUnit ? (
          <div className="flex flex-col gap-0.5">
            {hasDiscount && (
              <span className="text-xs text-gray-400 line-through font-medium">{formatCurrency(product.precio)}</span>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-base sm:text-xl text-primary-700 tracking-tighter">
                {formatCurrency(displayPrice)}
              </span>
              {canAdd && (
                <button
                  type="button"
                  onClick={handleCartClick}
                  aria-label="Agregar al carrito"
                  className="w-9 h-9 rounded-full bg-ink text-white flex items-center justify-center shrink-0 hover:bg-primary-600 transition-colors"
                >
                  <HiOutlineShoppingCart size={18} />
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-gray-500 font-medium">Disponible en packs</p>
        )}
      </div>
    </Link>
  );
};

export default ProductCard;
