import type { PurchaseOrder, ReturnRequest } from './purchaseTypes';

// Sin datos mockeados: el módulo de compras lee exclusivamente desde la API REST (.NET / PostgreSQL).
export const initialOrders: PurchaseOrder[] = [];
export const initialReturns: ReturnRequest[] = [];
