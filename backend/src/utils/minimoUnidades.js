const normalizeMinimoUnidades = (value) => {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(999, n);
};

const parseMinimoUnidades = (value) => {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 1 || n > 999) return null;
  return n;
};

module.exports = { normalizeMinimoUnidades, parseMinimoUnidades };
