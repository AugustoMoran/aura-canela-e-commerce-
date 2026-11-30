import { createSlice } from '@reduxjs/toolkit';

const loadFromStorage = () => {
  try {
    return JSON.parse(localStorage.getItem('guestCart') || '[]');
  } catch {
    return [];
  }
};

const saveToStorage = (items) => {
  localStorage.setItem('guestCart', JSON.stringify(items));
};

const variantKey = (talla, color) => `${talla || ''}::${color || ''}`;

const isSameLine = (item, productoId, talla, color) => {
  if (item.isPack) return false;
  const id = item.producto?._id || item.producto;
  return String(id) === String(productoId) && variantKey(item.talla, item.color) === variantKey(talla, color);
};

const initialState = {
  items: loadFromStorage(),
  isOpen: false,
};

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addItem: (state, action) => {
      if (action.payload.isPack) {
        state.items.push({
          isPack: true,
          cantidad: action.payload.cantidad || 1,
          packInfo: action.payload.packInfo,
          _cartKey: `pack-${action.payload.packInfo?.packId}-${Date.now()}`,
        });
        saveToStorage(state.items);
        return;
      }
      const { producto, cantidad = 1, talla, color } = action.payload;
      const productoId = producto._id || producto;
      const existing = state.items.find((i) => isSameLine(i, productoId, talla, color));
      if (existing) {
        existing.cantidad += cantidad;
      } else {
        state.items.push({ producto, cantidad, talla, color });
      }
      saveToStorage(state.items);
    },
    removeItem: (state, action) => {
      const payload = action.payload;
      if (payload && typeof payload === 'object') {
        const { productoId, talla, color } = payload;
        state.items = state.items.filter((i) => !isSameLine(i, productoId, talla, color));
      } else {
        const key = payload;
        state.items = state.items.filter((i) => {
          if (i.isPack) return i._cartKey !== key && String(i.packInfo?.packId || '') !== String(key);
          return String(i.producto?._id || i.producto) !== String(key);
        });
      }
      saveToStorage(state.items);
    },
    updateQuantity: (state, action) => {
      const { productoId, cantidad, talla, color } = action.payload;
      const item = state.items.find((i) => isSameLine(i, productoId, talla, color));
      if (!item) return;
      if (cantidad <= 0) {
        state.items = state.items.filter((i) => !isSameLine(i, productoId, talla, color));
      } else {
        item.cantidad = cantidad;
      }
      saveToStorage(state.items);
    },
    clearGuestCart: (state) => {
      state.items = [];
      localStorage.removeItem('guestCart');
    },
    setItems: (state, action) => {
      state.items = action.payload;
      saveToStorage(state.items);
    },
    openCart: (state) => { state.isOpen = true; },
    closeCart: (state) => { state.isOpen = false; },
    toggleCart: (state) => { state.isOpen = !state.isOpen; },
  },
});

export const { addItem, removeItem, updateQuantity, clearGuestCart, setItems, openCart, closeCart, toggleCart } = cartSlice.actions;
export default cartSlice.reducer;

// Selectors
export const selectCartItems = (state) => state.cart.items;
export const selectCartIsOpen = (state) => state.cart.isOpen;
export const selectCartCount = (state) =>
  state.cart.items.reduce((sum, i) => sum + i.cantidad, 0);
export const selectCartTotal = (state) =>
  state.cart.items.reduce((sum, i) => {
    if (i.isPack) return sum + (Number(i.packInfo?.precioPack) || 0) * (i.cantidad || 1);
    const price = i.producto?.precioOferta || i.producto?.precio || 0;
    return sum + price * i.cantidad;
  }, 0);
