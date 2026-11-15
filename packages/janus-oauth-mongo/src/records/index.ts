// Each record is rebuilt field by field, never spread from a document: a
// spread would hand the server `_id` and the `id` getter `@softistx/mongo` adds,
// and the port's records are exactly what it declares. Lists and dates are
// copied in both directions, so neither side can reach the other's.

export * from './clients';
export * from './grants';
export * from './requests';
export * from './tokens';
