export const normalizeMinimoUnidades = (value) => {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(999, n);
};

/** Prendas del carrito. Un pack suma las unidades que incluye. */
export const countCartUnits = (items) =>
  (items || []).reduce((sum, item) => {
    const selected = item?.packInfo?.productosSeleccionados;
    const isPack = Boolean(item?.isPack || item?.packInfo?.packId);
    if (isPack && Array.isArray(selected) && selected.length) {
      return sum + selected.reduce((acc, product) => acc + (Number(product.cantidad) || 0), 0);
    }
    if (isPack) {
      return sum + (Number(item.packInfo?.cantidadUnidades) || 0) * (Number(item.cantidad) || 1);
    }
    return sum + (Number(item?.cantidad) || 0);
  }, 0);

export const minimumPurchaseStatus = (items, minimo) => {
  const required = normalizeMinimoUnidades(minimo);
  const units = countCartUnits(items);
  const missing = Math.max(0, required - units);
  return { required, units, missing, ok: units >= required };
};

export const minimumPurchaseMessage = ({ units, required, missing }) => {
  if (!missing) return '';
  const verb = missing === 1 ? 'falta' : 'faltan';
  return `Llevás ${units} de ${required} prendas. Te ${verb} ${missing} para poder comprar.`;
};
