import React from 'react';
import { useDispatch } from 'react-redux';
import { HiX, HiOutlineTrash, HiOutlineShoppingBag } from 'react-icons/hi';
import { Link } from 'react-router-dom';
import { closeCart, selectCartIsOpen } from '../../features/cart/cartSlice';
import { useSelector } from 'react-redux';
import useCart from '../../hooks/useCart';
import { formatCurrency } from '../../utils/formatCurrency';
import { useGetPacksQuery } from '../../services/packsApi';
import { useGetSiteSettingsQuery } from '../../services/siteSettingsApi';
import { minimumPurchaseMessage, minimumPurchaseStatus } from '../../utils/minimoUnidades';

const PackUpsell = ({ items, onGo }) => {
  const { data } = useGetPacksQuery({ activo: 'true' });
  const packs = (data?.data || []).filter((p) => p.activo !== false);
  if (!packs.length) return null;

  const counts = {};
  items.forEach((item) => {
    if (item.isPack) return;
    const cat = item.producto?.categoria?._id || item.producto?.categoria;
    if (!cat) return;
    counts[String(cat)] = (counts[String(cat)] || 0) + (item.cantidad || 1);
  });

  const offer = packs
    .map((pack) => {
      const catId = String(pack.categoria?._id || pack.categoria);
      const have = counts[catId] || 0;
      if (have <= 0 || have >= pack.cantidadUnidades) return null;
      return { pack, missing: pack.cantidadUnidades - have };
    })
    .filter(Boolean)
    .sort((a, b) => a.missing - b.missing)[0];

  if (!offer) return null;

  return (
    <Link
      to={`/packs/${offer.pack._id}`}
      onClick={onGo}
      className="block mx-5 mb-3 rounded-xl bg-primary-50 border border-primary-100 p-3 text-xs"
    >
      <p className="font-bold text-primary-800">
        Te faltan {offer.missing} para el pack de {offer.pack.cantidadUnidades}
      </p>
      <p className="text-primary-600 mt-0.5">Armalo y pagás el precio de pack →</p>
    </Link>
  );
};

const CartDrawer = () => {
  const dispatch = useDispatch();
  const isOpen = useSelector(selectCartIsOpen);
  const { items, total, removeFromCart, updateQuantity, clearCart } = useCart();
  const { data: settings } = useGetSiteSettingsQuery();
  const purchase = minimumPurchaseStatus(items, settings?.minimoUnidades);
  const purchaseMessage = minimumPurchaseMessage(purchase);

  return (
    <>
      {/* Overlay */}
      <div
        className={`fixed inset-0 z-50 bg-black/50 transition-opacity duration-300 ${isOpen ? 'opacity-100 visible' : 'opacity-0 invisible'}`}
        onClick={() => dispatch(closeCart())}
      />

      {/* Drawer */}
      <div
        className={`fixed top-0 right-0 h-full w-full max-w-sm bg-white z-50 shadow-2xl flex flex-col transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <HiOutlineShoppingBag size={20} />
            <span className="font-bold text-lg">Carrito</span>
            {items.length > 0 && (
              <span className="badge bg-primary-100 text-primary-700">{items.length}</span>
            )}
          </div>
          <button onClick={() => dispatch(closeCart())} className="p-1.5 rounded-lg hover:bg-gray-100">
            <HiX size={20} />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center text-gray-400 gap-3">
              <HiOutlineShoppingBag size={48} className="opacity-30" />
              <p className="text-sm">Tu carrito está vacío</p>
              <Link
                to="/productos"
                onClick={() => dispatch(closeCart())}
                className="btn-primary text-sm"
              >
                Ver productos
              </Link>
            </div>
          ) : (
            <ul className="space-y-4">
              {items.map((item) => {
                if (item.isPack) {
                  const packName = item.packInfo?.nombrePack || 'Pack';
                  const packPrice = Number(item.packInfo?.precioPack) || 0;
                  const packKey = item._cartKey || item.packInfo?.packId;
                  return (
                    <li key={packKey} className="flex gap-3">
                      <div className="w-16 h-16 rounded-lg overflow-hidden bg-primary-50 flex-shrink-0 flex items-center justify-center text-2xl">
                        📦
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium line-clamp-2 mb-1">{packName}</p>
                        <p className="text-xs text-gray-500 mb-1">
                          {item.packInfo?.cantidadUnidades} unidades · {formatCurrency(packPrice)}
                        </p>
                        <ul className="text-[11px] text-gray-500 space-y-0.5">
                          {(item.packInfo?.productosSeleccionados || []).map((p, idx) => (
                            <li key={idx}>
                              {p.cantidad}x {p.nombre}
                              {p.talla ? ` (${p.talla})` : ''}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex flex-col items-end justify-between">
                        <button
                          onClick={() => removeFromCart(packKey)}
                          className="text-gray-400 hover:text-primary-600 transition-colors p-1"
                        >
                          <HiOutlineTrash size={16} />
                        </button>
                        <span className="text-sm font-bold">{formatCurrency(packPrice * (item.cantidad || 1))}</span>
                      </div>
                    </li>
                  );
                }

                const producto = item.producto;
                const id = producto?._id || producto;
                const price = Number(producto?.precioOferta || producto?.precio || 0) || 0;
                const imagen = producto?.imagenes?.[0]?.url || '';
                const nombre = producto?.nombre || item.nombre || 'Producto sin nombre';

                return (
                  <li key={`${id}-${item.talla || ''}-${item.color || ''}`} className="flex gap-3">
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                      {imagen && <img src={imagen} alt={nombre} className="w-full h-full object-cover" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium line-clamp-2 mb-1">{nombre}</p>
                      <div className="text-xs text-gray-500 mb-2 space-y-0.5">
                        <p>{formatCurrency(price)} c/u</p>
                        {item.talla && <p>Talla: <span className="font-medium">{item.talla}</span></p>}
                        {item.color && <p>Color: <span className="font-medium">{item.color}</span></p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => updateQuantity(id, item.cantidad - 1, item.talla, item.color)}
                          className="w-6 h-6 rounded-full border border-gray-300 flex items-center justify-center text-sm hover:bg-gray-100"
                        >
                          -
                        </button>
                        <span className="text-sm font-medium w-5 text-center">{item.cantidad}</span>
                        <button
                          onClick={() => updateQuantity(id, item.cantidad + 1, item.talla, item.color)}
                          className="w-6 h-6 rounded-full border border-gray-300 flex items-center justify-center text-sm hover:bg-gray-100"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-col items-end justify-between">
                      <button
                        onClick={() => removeFromCart(id, item.talla, item.color)}
                        className="text-gray-400 hover:text-primary-600 transition-colors p-1"
                      >
                        <HiOutlineTrash size={16} />
                      </button>
                      <span className="text-sm font-bold">{formatCurrency(price * item.cantidad)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {items.length > 0 && <PackUpsell items={items} onGo={() => dispatch(closeCart())} />}

        {/* Footer */}
        {items.length > 0 && (
          <div className="px-5 py-4 border-t border-gray-100 space-y-3">
            <div className="flex justify-between items-center">
              <span className="font-medium text-gray-600">Total</span>
              <span className="font-bold text-xl">{formatCurrency(total)}</span>
            </div>
            {purchaseMessage && (
              <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {purchaseMessage}
              </p>
            )}
            <Link
              to="/checkout"
              onClick={() => dispatch(closeCart())}
              className="btn-primary block text-center w-full"
            >
              Finalizar compra
            </Link>
            <button
              onClick={() => clearCart()}
              className="w-full py-2 px-4 rounded-lg border border-primary-300 text-primary-600 hover:bg-primary-50 transition-colors font-medium text-sm"
            >
              Vaciar carrito
            </button>
          </div>
        )}
      </div>
    </>
  );
};

export default CartDrawer;
