export type PurchaseProduct = {
  id: string;
  dbId?: number;
  name: string;
  detail: string;
  price: number;
  qty: number;
  sku?: string;
  type?: 'Producto' | 'Servicio';
  seller?: string;
  sellerRut?: string;
  image?: string;
};

export type CartItem = {
  /** Key única por publicación + variante (p. ej. "P-1-20000001-3::12" o "S-2-20000001-3"). */
  key: string;
  /** ID completo del catálogo en PostgreSQL ("P-ID-RUT" o "S-ID-RUT"). */
  id: string;
  dbId?: number;
  sku?: string;
  quoteId?: string;
  name: string;
  detail: string;
  price: number;
  vendor: string;
  sellerRut?: string;
  emoji: string;
  color: string;
  image?: string;
  quantity: number;
  stock?: number | null;
  type?: 'Producto' | 'Servicio';
  category?: string;
  originalPrice?: number;
  savedAt?: number;
};

export type PurchaseAddress = {
  id: string;
  label: string;
  region: string;
  province: string;
  commune: string;
  communeId?: number;
  street: string;
  number: string;
  department: string;
  reference: string;
  primary?: boolean;
};

export type DeliveryMode = 'Despacho' | 'Retiro';
export type PaymentMethod = 'Tarjeta' | 'Transferencia';

export type CheckoutPreview = {
  subtotal: number;
  discount: number;
  net: number;
  iva: number;
  shipping: number;
  total: number;
};

export type PurchaseOrder = {
  id: string;
  dbId?: number;
  date: string;
  createdAt: string;
  customerRut?: string;
  sellerRut?: string;
  store: string;
  status: string;
  products: PurchaseProduct[];
  total: number;
  net?: number;
  iva?: number;
  discount?: number;
  subtotal?: number;
  shipping: number;
  payment: string;
  cardLast4?: string;
  transferCode?: string;
  address: string;
  dispatch: {
    carrier?: string;
    tracking?: string;
    status?: string;
  };
  history: { date: string; status: string }[];
};

export type ReturnStatus =
  | 'Solicitada'
  | 'Aprobada'
  | 'Rechazada'
  | 'Finalizada';

export type ReturnRequest = {
  id: string;
  orderId: string;
  itemKey: string;
  productId: string;
  sku?: string;
  product: string;
  qty: number;
  price: number;
  reason: string;
  date: string;
  status: ReturnStatus;
  customerRut?: string;
  sellerRut?: string;
  images: string[];
  history: { date: string; status: ReturnStatus }[];
};

export type QuoteStatus =
  | 'Solicitada'
  | 'Respondida'
  | 'Aceptada por el cliente'
  | 'Expirada';

export type QuoteItem = {
  id: string;
  dbId?: number;
  sku?: string;
  name: string;
  detail: string;
  unitPrice: number;
  qty: number;
  type?: 'Producto' | 'Servicio';
};

export type QuoteHistory = {
  date: string;
  total: number;
  reason: string;
};

export type Quote = {
  id: string;
  dbId?: number;
  customerRut?: string;
  sellerRut?: string;
  vendor: string;
  createdAt?: string;
  emittedDate: string;
  validUntil: string;
  status: QuoteStatus;
  total: number;
  items: QuoteItem[];
  history: QuoteHistory[];
};
