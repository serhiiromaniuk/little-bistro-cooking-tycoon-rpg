// Sums are kept in kopiykas and shown in hryvnias. Free of runtime imports, as content is.
export const money = (minor: number) => `${new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(minor / 100)} ₴`;
