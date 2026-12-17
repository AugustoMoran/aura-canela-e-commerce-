import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  addItem,
  removeItem,
  updateQuantity,
  clearGuestCart,
  toggleCart,
  setItems,
  selectCartItems,
  selectCartCount,
  selectCartTotal,
  selectCartIsOpen,
} from '../features/cart/cartSlice';
import {
  useAddToCartMutation,
  useRemoveFromCartMutation,
  useUpdateCartItemMutation,
  useClearCartMutation,
} from '../services/cartApi';
import { selectCurrentUser } from '../features/auth/authSlice';

const useCart = () => {
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);
  const items = useSelector(selectCartItems);
  const count = useSelector(selectCartCount);
  const total = useSelector(selectCartTotal);
  const isOpen = useSelector(selectCartIsOpen);
  const [addToCartApi] = useAddToCartMutation();
  const [removeFromCartApi] = useRemoveFromCartMutation();
  const [updateCartItemApi] = useUpdateCartItemMutation();
  const [clearCartApi] = useClearCartMutation();

  const handleAddToCart = async (producto, cantidad = 1, talla, color) => {
    const unitPrice = Number(producto?.precioOferta || producto?.precio || 0);
    if (!producto?.isPack && !producto?.packInfo && (!producto?.ventaPorUnidad || !(unitPrice > 0))) {
      toast.error('Este producto solo se vende por pack');
      return false;
    }
    if (user) {
      try {
        const result = await addToCartApi({ productoId: producto._id, cantidad, talla, color }).unwrap();
        if (result?.items) dispatch(setItems(result.items));
        toast.success('Agregado al carrito', { duration: 1500 });
        return true;
      } catch (err) {
        toast.error(err?.data?.message || 'Error al agregar al carrito');
        return false;
      }
    }
    dispatch(addItem({ producto, cantidad, talla, color }));
    toast.success('Agregado al carrito', { duration: 1500 });
    return true;
  };

  const handleRemove = async (productoId, talla, color) => {
    const byVariant = arguments.length > 1;
    if (byVariant) {
      if (user) {
        try {
          const result = await removeFromCartApi({ productoId, talla, color }).unwrap();
          if (result?.items) dispatch(setItems(result.items));
          return;
        } catch {
          /* el carrito local conserva el talle si la API falla */
        }
      }
      dispatch(removeItem({ productoId, talla, color }));
      return;
    }
    dispatch(removeItem(productoId));
  };

  const handleUpdate = async (productoId, cantidad, talla, color) => {
    if (user) {
      try {
        if (cantidad <= 0) {
          const result = await removeFromCartApi({ productoId, talla, color }).unwrap();
          if (result?.items) dispatch(setItems(result.items));
        } else {
          const result = await updateCartItemApi({ productoId, cantidad, talla, color }).unwrap();
          if (result?.items) dispatch(setItems(result.items));
        }
        return;
      } catch {
        /* el carrito local conserva el talle si la API falla */
      }
    }
    dispatch(updateQuantity({ productoId, cantidad, talla, color }));
  };

  const handleClear = async () => {
    if (user) {
      try {
        await clearCartApi().unwrap();
      } catch { /* continue to clear local state */ }
    }
    dispatch(clearGuestCart());
  };

  return {
    items,
    count,
    total,
    isOpen,
    addToCart: handleAddToCart,
    removeFromCart: handleRemove,
    updateQuantity: handleUpdate,
    clearCart: handleClear,
    toggleCart: () => dispatch(toggleCart()),
  };
};

export default useCart;
