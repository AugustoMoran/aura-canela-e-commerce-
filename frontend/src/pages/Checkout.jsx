import React, { useState, useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { selectCartItems, selectCartTotal, clearGuestCart } from '../features/cart/cartSlice';
import { useCreateOrderMutation, useValidateCouponMutation } from '../services/ordersApi';
import { useGetSiteSettingsQuery } from '../services/siteSettingsApi';
import { useClearCartMutation } from '../services/cartApi';
import { useQuoteShippingMutation } from '../services/shippingApi';
import { selectCurrentUser } from '../features/auth/authSlice';
import { formatCurrency } from '../utils/formatCurrency';
import { generateWhatsAppLink } from '../utils/generateWhatsAppLink';
import { STORE } from '../config/storeContact';
import { minimumPurchaseMessage, minimumPurchaseStatus } from '../utils/minimoUnidades';
import toast from 'react-hot-toast';
import { FaWhatsapp, FaCreditCard, FaTruck, FaUniversity } from 'react-icons/fa';

const REQUIRED_GUEST_FIELDS = ['nombre', 'apellido', 'email', 'telefono'];

/** Cotizador Correo Argentino: apagado por ahora; reactivar poniendo true. */
const ENABLE_SHIPPING_QUOTE = false;

const LOCAL_SHIPPING = [
  { servicioCode: 'RETIRO', tipo: 'retiro', nombre: 'Retiro en sucursal', costo: 0, diasEntregaEstimados: STORE.addressShort },
  { servicioCode: 'WHATSAPP', tipo: 'whatsapp', nombre: 'Envío a domicilio', costo: 0, diasEntregaEstimados: 'Se coordina por WhatsApp una vez hecho el pago' },
];

const Checkout = () => {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedMethod = searchParams.get('metodo');
  const appliedMethod = useRef(false);
  const user = useSelector(selectCurrentUser);
  const items = useSelector(selectCartItems);
  const total = useSelector(selectCartTotal);
  const [createOrder, { isLoading }] = useCreateOrderMutation();
  const { data: settings } = useGetSiteSettingsQuery();
  const [clearCartApi] = useClearCartMutation();
  const [validateCoupon] = useValidateCouponMutation();

  const [guestData, setGuestData] = useState({ nombre: '', apellido: '', email: '', telefono: '', direccion: '' });
  const [couponCode, setCouponCode] = useState('');
  const [couponResult, setCouponResult] = useState(null);
  const [payMethod, setPayMethod] = useState('mercadopago');

  useEffect(() => {
    if (!settings || appliedMethod.current) return;
    const enabled = Boolean(settings.transferenciaActiva && settings.transferenciaAlias?.trim());
    if (requestedMethod === 'transferencia' && enabled) setPayMethod('transferencia');
    appliedMethod.current = true;
  }, [settings, requestedMethod]);

  useEffect(() => {
    const enabled = Boolean(settings?.transferenciaActiva && settings?.transferenciaAlias?.trim());
    if (payMethod === 'transferencia' && settings && !enabled) setPayMethod('mercadopago');
  }, [payMethod, settings]);
  // Lógica de cotización conservada (desuso mientras ENABLE_SHIPPING_QUOTE = false)
  const [quoteShipping, { isLoading: isQuoting }] = useQuoteShippingMutation();
  const [zipCode, setZipCode] = useState('');
  const [shippingOptions, setShippingOptions] = useState([]);
  const [selectedShipping, setSelectedShipping] = useState(null);

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <p className="text-gray-500 mb-4">Tu carrito está vacío.</p>
        <button onClick={() => navigate('/productos')} className="btn-primary">Ver productos</button>
      </div>
    );
  }

  const orderItems = items.flatMap((i) => {
    if (i.isPack && i.packInfo?.productosSeleccionados?.length) {
      return i.packInfo.productosSeleccionados.map((p) => ({
        producto: p.producto?._id || p.producto,
        cantidad: p.cantidad,
        talla: p.talla || null,
        color: p.color || null,
        packId: i.packInfo.packId,
      }));
    }
    return [{
      producto: i.producto?._id || i.producto,
      cantidad: i.cantidad,
      talla: i.talla || null,
      color: i.color || null,
    }];
  });

  const handleQuoteShipping = async () => {
    if (!ENABLE_SHIPPING_QUOTE) return;
    if (!zipCode || zipCode.trim().length !== 4) {
      toast.error('Ingrese un Código Postal válido (4 dígitos).');
      return;
    }

    try {
      const res = await quoteShipping({
        destinationZip: zipCode.trim(),
        items,
      }).unwrap();

      const quoted = (res.data.opciones || []).map((opt) => ({ ...opt, tipo: 'correo' }));
      setShippingOptions(quoted);
      if (quoted.length > 0) {
        setSelectedShipping(quoted[0]);
        toast.success('Opciones de envío obtenidas');
      }
    } catch (err) {
      toast.error(err?.data?.message || 'Error al cotizar envío con Correo Argentino');
    }
  };

  const shippingCost = selectedShipping ? selectedShipping.costo : 0;
  const transferEnabled = Boolean(settings?.transferenciaActiva && settings?.transferenciaAlias?.trim());
  const transferPct = transferEnabled
    ? Math.min(100, Math.max(0, Number(settings.transferenciaDescuento) || 0))
    : 0;
  const couponDiscount = couponResult?.descuento || 0;
  const afterCoupon = Math.max(0, total - couponDiscount);
  const transferDiscount = payMethod === 'transferencia'
    ? Math.round(afterCoupon * (transferPct / 100))
    : 0;
  const finalTotal = afterCoupon - transferDiscount + shippingCost;

  const handleApplyCoupon = async () => {
    try {
      const result = await validateCoupon({ codigo: couponCode, subtotal: total }).unwrap();
      setCouponResult(result);
      toast.success(`Cupón aplicado: -${formatCurrency(result.descuento)}`);
    } catch (err) {
      toast.error(err?.data?.message || 'Cupón inválido');
      setCouponResult(null);
    }
  };

  const purchase = minimumPurchaseStatus(items, settings?.minimoUnidades);
  const purchaseMessage = minimumPurchaseMessage(purchase);

  const handleOrder = async (metodoPago) => {
    if (!purchase.ok) {
      toast.error(purchaseMessage);
      return;
    }

    if (!user) {
      for (const field of REQUIRED_GUEST_FIELDS) {
        if (!guestData[field]) {
          toast.error(`El campo "${field}" es requerido`);
          return;
        }
      }
    }

    if (!selectedShipping) {
      toast.error('Elegí cómo recibir el pedido');
      return;
    }

    if (ENABLE_SHIPPING_QUOTE && selectedShipping.tipo === 'correo' && guestData.direccion === '' && !user) {
      toast.error('Completá la dirección de entrega');
      return;
    }

    const missingSize = items.find((item) => {
      if (item.isPack || item.packInfo?.packId) return false;
      return item.producto?.tallas?.habilitadas?.length > 0 && !item.talla;
    });
    if (missingSize) {
      toast.error(`Elegí el talle de ${missingSize.producto?.nombre || 'un producto'} antes de confirmar`);
      return;
    }

    try {
      const payload = {
        items: orderItems,
        metodoPago,
        cuponCodigo: couponResult ? couponCode : undefined,
        shipping: {
          tipo: selectedShipping.tipo || 'whatsapp',
          servicio: selectedShipping.nombre,
          servicioCode: selectedShipping.servicioCode,
          costo: selectedShipping.costo || 0,
          codigoPostal: ENABLE_SHIPPING_QUOTE ? zipCode.trim() : '',
          direccion: guestData.direccion || '',
        },
        ...(user ? {} : { guestData }),
      };

      const result = await createOrder(payload).unwrap();

      if (metodoPago === 'mercadopago' && result.mpData?.initPoint) {
        // Cart is cleared by the webhook once MP confirms the payment
        window.location.href = result.mpData.initPoint;
        return;
      }

      if (metodoPago === 'whatsapp' || metodoPago === 'transferencia') {
        if (user) {
          await clearCartApi().unwrap().catch(() => {});
        } else {
          dispatch(clearGuestCart());
        }
      }

      if (metodoPago === 'whatsapp') {
        const waLink = generateWhatsAppLink(items, finalTotal);
        window.open(waLink, '_blank');
      }

      if (metodoPago === 'transferencia') {
        const pago = result.order.pagoTransferencia || {};
        const params = new URLSearchParams({
          order: result.order._id,
          codigo: result.order.codigo,
          status: 'success',
          metodo: 'transferencia',
          total: String(result.order.total),
          alias: pago.alias || '',
          titular: pago.titular || '',
          cbu: pago.cbu || '',
        });
        navigate(`/orden/confirmacion?${params.toString()}`);
        return;
      }

      navigate(`/orden/confirmacion?order=${result.order._id}&codigo=${result.order.codigo}&status=success`);
    } catch (err) {
      toast.error(err?.data?.message || 'Error al procesar la orden');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="text-2xl font-bold mb-8">Finalizar compra</h1>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Left: form */}
        <div className="lg:col-span-3 space-y-6">
          {/* Guest data form */}
          {!user && (
            <div className="card p-6">
              <h2 className="font-semibold text-lg mb-4">Tus datos</h2>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { name: 'nombre', label: 'Nombre', required: true },
                  { name: 'apellido', label: 'Apellido', required: true },
                  { name: 'email', label: 'Email', type: 'email', required: true },
                  { name: 'telefono', label: 'Teléfono', required: true },
                ].map(({ name, label, type = 'text', required }) => (
                  <div key={name} className={name === 'email' ? 'col-span-2' : ''}>
                    <label className="block text-sm font-medium mb-1">
                      {label} {required && <span className="text-primary-600">*</span>}
                    </label>
                    <input
                      type={type}
                      value={guestData[name]}
                      onChange={(e) => setGuestData({ ...guestData, [name]: e.target.value })}
                      className="input-field"
                      required={required}
                    />
                  </div>
                ))}
                {ENABLE_SHIPPING_QUOTE && (
                  <div className="col-span-2">
                    <label className="block text-sm font-medium mb-1">Dirección de entrega</label>
                    <input
                      type="text"
                      value={guestData.direccion}
                      onChange={(e) => setGuestData({ ...guestData, direccion: e.target.value })}
                      className="input-field"
                      placeholder="Calle, número, ciudad..."
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="card p-6">
            <h2 className="font-semibold text-lg mb-4 flex items-center gap-2">
              <FaTruck className="text-primary-600" /> ¿Cómo lo recibís? *
            </h2>
            <div className="space-y-3">
              {LOCAL_SHIPPING.map((opt) => (
                <label
                  key={opt.servicioCode}
                  className={`flex items-center justify-between p-3 rounded-xl border-2 cursor-pointer transition-all ${
                    selectedShipping?.servicioCode === opt.servicioCode
                      ? 'border-primary-500 bg-primary-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="shippingOption"
                      checked={selectedShipping?.servicioCode === opt.servicioCode}
                      onChange={() => setSelectedShipping(opt)}
                    />
                    <div>
                      <p className="font-medium text-sm text-gray-900">{opt.nombre}</p>
                      <p className="text-xs text-gray-500">{opt.diasEntregaEstimados}</p>
                    </div>
                  </div>
                  <span className="font-bold text-primary-600 text-sm">
                    {opt.tipo === 'retiro' ? 'Gratis' : 'A coordinar'}
                  </span>
                </label>
              ))}
            </div>

            {/* Cotizador Correo Argentino — desuso (ENABLE_SHIPPING_QUOTE) */}
            {ENABLE_SHIPPING_QUOTE && (
              <>
                <p className="text-xs font-semibold text-gray-700 mb-2 mt-6">O cotizá envío a domicilio</p>
                <div className="flex gap-2 mb-4">
                  <input
                    type="text"
                    value={zipCode}
                    onChange={(e) => setZipCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Código Postal (ej: 1406)"
                    maxLength={4}
                    className="input-field"
                  />
                  <button
                    type="button"
                    onClick={handleQuoteShipping}
                    disabled={isQuoting}
                    className="btn-secondary whitespace-nowrap disabled:opacity-50"
                  >
                    {isQuoting ? 'Cotizando...' : 'Calcular envío'}
                  </button>
                </div>

                {shippingOptions.length > 0 && (
                  <div className="space-y-3">
                    {shippingOptions.map((opt) => (
                      <label
                        key={opt.servicioCode}
                        className={`flex items-center justify-between p-3 rounded-xl border-2 cursor-pointer transition-all ${
                          selectedShipping?.servicioCode === opt.servicioCode
                            ? 'border-primary-500 bg-primary-50'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="shippingOption"
                            checked={selectedShipping?.servicioCode === opt.servicioCode}
                            onChange={() => setSelectedShipping(opt)}
                          />
                          <div>
                            <p className="font-medium text-sm text-gray-900">{opt.nombre}</p>
                            <p className="text-xs text-gray-500">{opt.diasEntregaEstimados}{opt.fuente === 'estimada' ? ' · estimado' : ''}</p>
                          </div>
                        </div>
                        <span className="font-bold text-primary-600 text-sm">
                          {formatCurrency(opt.costo)}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Coupon */}
          <div className="card p-6">
            <h2 className="font-semibold text-lg mb-4">Cupón de descuento</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="CODIGO2024"
                className="input-field uppercase"
              />
              <button onClick={handleApplyCoupon} className="btn-secondary whitespace-nowrap">
                Aplicar
              </button>
            </div>
            {couponResult && (
              <p className="text-green-600 text-sm mt-2">✓ Descuento: -{formatCurrency(couponResult.descuento)}</p>
            )}
          </div>

          {/* Payment method */}
          <div className="card p-6">
            <h2 className="font-semibold text-lg mb-4">Método de pago</h2>
            <div className="space-y-3">
              <label className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${payMethod === 'mercadopago' ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-gray-300'}`}>
                <input type="radio" value="mercadopago" checked={payMethod === 'mercadopago'} onChange={() => setPayMethod('mercadopago')} className="sr-only" />
                <FaCreditCard size={20} className={payMethod === 'mercadopago' ? 'text-primary-600' : 'text-gray-400'} />
                <div>
                  <p className="font-medium text-sm">Mercado Pago</p>
                  <p className="text-xs text-gray-500">Tarjeta, dinero en cuenta o efectivo</p>
                </div>
              </label>
              {transferEnabled && (
                <label className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${payMethod === 'transferencia' ? 'border-amber-500 bg-amber-50' : 'border-gray-200 hover:border-gray-300'}`}>
                  <input type="radio" value="transferencia" checked={payMethod === 'transferencia'} onChange={() => setPayMethod('transferencia')} className="sr-only" />
                  <FaUniversity size={20} className={`mt-0.5 ${payMethod === 'transferencia' ? 'text-amber-700' : 'text-gray-400'}`} />
                  <div className="min-w-0">
                    <p className="font-medium text-sm">Transferencia bancaria</p>
                    <p className="text-xs text-gray-500">
                      {transferPct > 0 ? `${transferPct}% de descuento sobre los productos. ` : ''}
                      Alias {settings.transferenciaAlias}
                      {settings.transferenciaTitular ? ` · ${settings.transferenciaTitular}` : ''}
                    </p>
                  </div>
                </label>
              )}
              <label className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${payMethod === 'whatsapp' ? 'border-green-500 bg-green-50' : 'border-gray-200 hover:border-gray-300'}`}>
                <input type="radio" value="whatsapp" checked={payMethod === 'whatsapp'} onChange={() => setPayMethod('whatsapp')} className="sr-only" />
                <FaWhatsapp size={20} className={payMethod === 'whatsapp' ? 'text-green-600' : 'text-gray-400'} />
                <div>
                  <p className="font-medium text-sm">WhatsApp</p>
                  <p className="text-xs text-gray-500">Coordiná el pago directamente</p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Right: order summary */}
        <div className="lg:col-span-2">
          <div className="card p-6 sticky top-20">
            <h2 className="font-semibold text-lg mb-4">Resumen</h2>
            <ul className="divide-y divide-gray-100 mb-4">
              {items.map((item, index) => {
                const isPack = Boolean(item.isPack || item.packInfo?.packId);
                const price = isPack
                  ? Number(item.packInfo?.precioPack) || 0
                  : Number(item.producto?.precioOferta || item.producto?.precio) || 0;
                const nombre = isPack
                  ? (item.packInfo?.nombrePack || 'Pack')
                  : (item.producto?.nombre || 'Producto');
                const qty = item.cantidad || 1;
                const key = isPack
                  ? (item._cartKey || item._id || item.packInfo?.packId || `pack-${index}`)
                  : `${item.producto?._id || item.producto || 'item'}-${item.talla || ''}-${item.color || ''}-${index}`;
                const variantLabel = !isPack
                  ? [item.talla ? `Talle ${item.talla}` : null, item.color].filter(Boolean).join(' · ')
                  : '';
                const packLines = isPack ? (item.packInfo?.productosSeleccionados || []) : [];
                return (
                  <li key={key} className="py-2 flex justify-between gap-3 text-sm">
                    <span className="text-gray-600 min-w-0">
                      <span className="line-clamp-2">{nombre}</span>
                      {variantLabel && <span className="block text-xs text-gray-500">{variantLabel}</span>}
                      {packLines.length > 0 && (
                        <span className="block text-xs text-gray-500 mt-1 space-y-0.5">
                          {packLines.map((p, lineIndex) => (
                            <span key={`${p.producto || p.nombre}-${lineIndex}`} className="block">
                              {p.cantidad}x {p.nombre}
                              {p.talla ? ` · Talle ${p.talla}` : ''}
                              {p.color ? ` · ${p.color}` : ''}
                            </span>
                          ))}
                        </span>
                      )}
                      <span className="text-gray-400">x{qty}</span>
                    </span>
                    <span className="font-medium shrink-0">{formatCurrency(price * qty)}</span>
                  </li>
                );
              })}
            </ul>

            {couponResult && (
              <div className="flex justify-between text-sm text-green-600 mb-2">
                <span>Descuento cupón</span>
                <span>-{formatCurrency(couponResult.descuento)}</span>
              </div>
            )}
            {transferDiscount > 0 && (
              <div className="flex justify-between text-sm text-amber-700 mb-2">
                <span>Descuento por transferencia ({transferPct}%)</span>
                <span>-{formatCurrency(transferDiscount)}</span>
              </div>
            )}
            {selectedShipping && (
              <div className="flex justify-between text-sm text-gray-600 mb-2">
                <span>{selectedShipping.nombre}</span>
                <span>{selectedShipping.costo ? formatCurrency(selectedShipping.costo) : 'Gratis'}</span>
              </div>
            )}

            <div className="flex justify-between font-bold text-lg border-t pt-3 mb-5">
              <span>Total</span>
              <span>{formatCurrency(finalTotal)}</span>
            </div>

            {purchaseMessage && (
              <p className="text-sm font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-4">
                {purchaseMessage}
              </p>
            )}

            {payMethod === 'transferencia' && (
              <p className="text-xs text-gray-500 mb-4">
                Al confirmar se crea el pedido con estado pendiente. Después transferís el total al alias y enviás el comprobante por WhatsApp.
              </p>
            )}

            <button
              onClick={() => handleOrder(payMethod)}
              disabled={isLoading || !purchase.ok}
              className={`w-full flex items-center justify-center gap-2 font-bold px-6 py-3 rounded-xl transition-all active:scale-95 disabled:opacity-50 ${
                payMethod === 'whatsapp'
                  ? 'bg-green-500 hover:bg-green-400 text-white'
                  : payMethod === 'transferencia'
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'btn-primary'
              }`}
            >
              {isLoading ? 'Procesando...' : payMethod === 'whatsapp' ? (
                <><FaWhatsapp size={18} /> Comprar por WhatsApp</>
              ) : payMethod === 'transferencia' ? (
                <><FaUniversity size={18} /> Confirmar pedido por transferencia</>
              ) : (
                <><FaCreditCard size={18} /> Pagar con Mercado Pago</>
              )}
            </button>

            {!user && (
              <p className="text-xs text-center text-gray-400 mt-3">
                ¿Tenés cuenta?{' '}
                <a href="/login" className="text-primary-600 hover:underline">Iniciá sesión</a> para guardar tu historial
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
