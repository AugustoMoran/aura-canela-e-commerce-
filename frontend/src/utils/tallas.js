export const TALLAS_LETRAS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const TALLAS_NUMEROS = ['1', '2', '3', '4', '5', '6', '7', '8'];
export const TALLAS_ADULTAS = Array.from({ length: 52 - 34 + 1 }, (_, i) => String(34 + i));

const RANK = new Map(
  [...TALLAS_LETRAS, ...TALLAS_NUMEROS, ...TALLAS_ADULTAS].map((talla, index) => [talla, index])
);

export const sortTallas = (list = []) =>
  [...list].sort((a, b) => (RANK.get(String(a)) ?? 1000) - (RANK.get(String(b)) ?? 1000));
