import { apiGet, apiPost, apiPut, type GeographyCollection } from '@/services/api';
import type { Listing } from '@/features/catalog/types';
import type {
  CartItem,
  CheckoutPreview,
  DeliveryMode,
  PaymentMethod,
  PurchaseAddress,
  PurchaseOrder,
  Quote,
  QuoteItem,
  QuoteStatus,
  ReturnRequest,
  ReturnStatus,
} from '../purchaseTypes';

type RawRecord = Record<string, unknown>;

export interface RawStateSnapshot {
  revision: number;
  isAuthenticated: boolean;
  partial?: boolean;
  collections: Record<string, unknown>;
}

export interface PurchasesSnapshotData {
  revision: number;
  catalog: Listing[];
  cart: CartItem[];
  wishlist: CartItem[];
  orders: PurchaseOrder[];
  sellerOrders: PurchaseOrder[];
  returns: ReturnRequest[];
  quotes: Quote[];
  sellerQuotes: Quote[];
  addresses: PurchaseAddress[];
  selectedVendor: string;
  geography: GeographyCollection;
  userPhones: string[];
}

const SWATCH_COLORS = ['#F0E7D9', '#E8E9F5', '#E7F4EE', '#F3E9DF', '#EAEAF0', '#EFEAFF'];

function str(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function num(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function swatchFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return SWATCH_COLORS[Math.abs(hash) % SWATCH_COLORS.length];
}

function emojiFor(type?: string, category?: string): string {
  if (type === 'Servicio') return '🛠️';
  const cat = (category || '').toLowerCase();
  if (cat.includes('tecnolog') || cat.includes('comput')) return '💻';
  if (cat.includes('celular')) return '📱';
  if (cat.includes('ropa') || cat.includes('vestuario') || cat.includes('calzado')) return '👕';
  if (cat.includes('aliment')) return '🥗';
  if (cat.includes('libro') || cat.includes('educa')) return '📚';
  if (cat.includes('hogar') || cat.includes('cocina')) return '🏠';
  return '🛍️';
}

export function makeCartKey(id: string, sku?: string, quoteId?: string): string {
  return [id, sku || '', quoteId || ''].join('::');
}

export function parseDbId(catalogId: string, fallback?: number): number | undefined {
  if (fallback && Number.isFinite(fallback)) return fallback;
  const parts = catalogId.split('-');
  if (parts.length >= 2) {
    const parsed = Number(parts[1]);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export function buildCartItemFromListing(
  listing: Listing,
  options: { sku?: string; quantity?: number; quoteId?: string; overridePrice?: number } = {},
): CartItem {
  const isService = listing.tipo === 'Servicio';
  const variant = !isService
    ? listing.variantes?.find((v) => v.sku === options.sku) ||
      listing.variantes?.find((v) => v.stock > 0) ||
      listing.variantes?.[0]
    : undefined;
  const sku = isService ? '' : variant?.sku || options.sku || '';
  const price = options.overridePrice ?? variant?.price ?? listing.precio;
  const detailParts = isService
    ? [listing.modalidad, listing.duracion, listing.categoria].filter(Boolean)
    : [
        variant?.size ? `Talla ${variant.size}` : listing.talla ? `Talla ${listing.talla}` : '',
        variant?.color || listing.color || '',
        listing.marca || '',
      ].filter(Boolean);
  const regularPrice =
    variant?.regularPrice && variant.regularPrice > price
      ? variant.regularPrice
      : listing.oferta && listing.precio > listing.oferta.precio
        ? listing.precio
        : undefined;

  return {
    key: makeCartKey(listing.id, sku, options.quoteId),
    id: listing.id,
    dbId: parseDbId(listing.id),
    sku: sku || undefined,
    quoteId: options.quoteId || undefined,
    name: listing.nombre,
    detail: detailParts.join(' · ') || listing.categoria || listing.tipo,
    price,
    originalPrice: regularPrice,
    vendor: listing.vendedor,
    sellerRut: listing.ownerRut,
    emoji: emojiFor(listing.tipo, listing.categoria),
    color: swatchFor(listing.id),
    image: listing.imagen,
    quantity: Math.max(1, Math.floor(options.quantity ?? 1)),
    stock: isService ? null : (variant?.stock ?? listing.stock),
    type: isService ? 'Servicio' : 'Producto',
    category: listing.categoria,
  };
}

function mapRawCartItem(raw: unknown, catalogMap: Map<string, Listing>): CartItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as RawRecord;
  const id = str(row.id);
  if (!id) return null;
  const listing = catalogMap.get(id);
  const sku = str(row.sku);
  const quoteId = str(row.quoteId);
  const qty = Math.max(1, Math.floor(num(row.qty ?? row.quantity, 1)));
  const rawPrice = num(row.price ?? row.precio, -1);

  if (listing) {
    const built = buildCartItemFromListing(listing, {
      sku: sku || undefined,
      quantity: qty,
      quoteId: quoteId || undefined,
      overridePrice: quoteId && rawPrice >= 0 ? rawPrice : undefined,
    });
    return built;
  }

  const type = str(row.type ?? row.tipo) === 'Servicio' ? 'Servicio' : 'Producto';
  const vendor = str(row.seller ?? row.vendedor ?? row.vendor, 'Vendedor');
  const category = str(row.categoria ?? row.category);
  return {
    key: makeCartKey(id, sku, quoteId),
    id,
    dbId: parseDbId(id, num(row.dbId, 0) || undefined),
    sku: sku || undefined,
    quoteId: quoteId || undefined,
    name: str(row.name ?? row.nombre, `Artículo ${id}`),
    detail: str(row.detail, category || type),
    price: rawPrice >= 0 ? rawPrice : 0,
    vendor,
    sellerRut: str(row.sellerRut ?? row.ownerRut) || undefined,
    emoji: emojiFor(type, category),
    color: swatchFor(id),
    image: str(row.image ?? row.imagen) || undefined,
    quantity: qty,
    type,
    category: category || undefined,
  };
}

export function serializeCartItem(item: CartItem): RawRecord {
  return {
    id: item.id,
    dbId: item.dbId ?? parseDbId(item.id) ?? 0,
    sku: item.sku ?? '',
    quoteId: item.quoteId ?? '',
    name: item.name,
    detail: item.detail,
    price: item.price,
    qty: item.quantity,
    quantity: item.quantity,
    seller: item.vendor,
    vendedor: item.vendor,
    sellerRut: item.sellerRut ?? '',
    type: item.type ?? 'Producto',
    tipo: item.type ?? 'Producto',
    image: item.image ?? '',
  };
}

function mapRawWishlistItem(
  raw: unknown,
  catalogMap: Map<string, Listing>,
  index: number,
): CartItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as RawRecord;
  const id = str(row.id);
  if (!id) return null;
  const listing = catalogMap.get(id);
  if (listing) {
    return {
      ...buildCartItemFromListing(listing, { quantity: 1 }),
      savedAt: index,
    };
  }
  const type = str(row.tipo ?? row.type) === 'Servicio' ? 'Servicio' : 'Producto';
  const category = str(row.categoria ?? row.category);
  return {
    key: makeCartKey(id),
    id,
    dbId: parseDbId(id, num(row.dbId, 0) || undefined),
    name: str(row.nombre ?? row.name, `Artículo ${id}`),
    detail: str(row.descripcion ?? row.detail, category || type),
    price: num(row.precio ?? row.price, 0),
    vendor: str(row.vendedor ?? row.seller ?? row.vendor, 'Vendedor'),
    sellerRut: str(row.ownerRut ?? row.sellerRut) || undefined,
    emoji: emojiFor(type, category),
    color: swatchFor(id),
    image: str(row.imagen ?? row.image) || undefined,
    quantity: 1,
    type,
    category: category || undefined,
    savedAt: index,
  };
}

export function serializeWishlistItem(item: CartItem, catalogMap: Map<string, Listing>): RawRecord {
  const listing = catalogMap.get(item.id);
  if (listing) {
    return {
      ...listing,
      dbId: item.dbId ?? parseDbId(listing.id) ?? 0,
    };
  }
  return {
    id: item.id,
    dbId: item.dbId ?? parseDbId(item.id) ?? 0,
    nombre: item.name,
    tipo: item.type ?? 'Producto',
    type: item.type ?? 'Producto',
    categoria: item.category ?? '',
    precio: item.price,
    vendedor: item.vendor,
    ownerRut: item.sellerRut ?? '',
    imagen: item.image ?? '',
  };
}

function mapRawOrder(raw: unknown): PurchaseOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as RawRecord;
  const id = str(row.id);
  if (!id) return null;
  const dispatchRaw = row.dispatch && typeof row.dispatch === 'object' ? (row.dispatch as RawRecord) : null;
  const products = arr(row.products).map((entry) => {
    const p = (entry || {}) as RawRecord;
    return {
      id: str(p.id),
      dbId: num(p.dbId, 0) || undefined,
      name: str(p.name, 'Artículo'),
      detail: str(p.detail),
      price: num(p.price ?? p.unitPrice, 0),
      qty: num(p.qty, 1),
      sku: str(p.sku) || undefined,
      type: str(p.type) === 'Servicio' ? ('Servicio' as const) : ('Producto' as const),
      seller: str(p.seller) || undefined,
      sellerRut: str(p.sellerRut) || undefined,
      image: str(p.image) || undefined,
    };
  });
  const history = arr(row.history)
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const h = entry as RawRecord;
      return {
        date: str(h.date, str(row.createdAt)),
        status: str(h.status, str(row.status)),
      };
    })
    .filter((item): item is { date: string; status: string } => Boolean(item));

  return {
    id,
    dbId: num(row.dbId, 0) || undefined,
    date: str(row.date, str(row.createdAt)),
    createdAt: str(row.createdAt, str(row.date)),
    customerRut: str(row.customerRut) || undefined,
    sellerRut: str(row.sellerRut) || undefined,
    store: str(row.store, 'Vendedor'),
    status: str(row.status, 'Recibido'),
    products,
    total: num(row.total, 0),
    net: row.net !== undefined ? num(row.net, 0) : undefined,
    iva: row.iva !== undefined ? num(row.iva, 0) : undefined,
    discount: row.discount !== undefined ? num(row.discount, 0) : undefined,
    subtotal: row.subtotal !== undefined ? num(row.subtotal, 0) : undefined,
    shipping: num(row.shipping, 0),
    payment: str(row.payment, 'Pago registrado'),
    cardLast4: str(row.cardLast4) || undefined,
    transferCode: str(row.transferCode) || undefined,
    address: str(row.address, 'Retiro en tienda'),
    dispatch: dispatchRaw
      ? {
          carrier: str(dispatchRaw.carrier) || undefined,
          tracking: str(dispatchRaw.tracking) || undefined,
          status: str(dispatchRaw.status) || undefined,
        }
      : {},
    history,
  };
}

function normalizeReturnStatus(value: string): ReturnStatus {
  if (value === 'Aprobada' || value === 'Rechazada' || value === 'Finalizada') return value;
  return 'Solicitada';
}

function mapRawReturn(raw: unknown): ReturnRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as RawRecord;
  const id = str(row.id);
  if (!id) return null;
  const status = normalizeReturnStatus(str(row.status, 'Solicitada'));
  const date = str(row.date);
  const history = arr(row.history).map((entry) => {
    if (typeof entry === 'string') {
      return { date: date || new Date().toISOString(), status: normalizeReturnStatus(entry) };
    }
    const h = (entry || {}) as RawRecord;
    return {
      date: str(h.date, date || new Date().toISOString()),
      status: normalizeReturnStatus(str(h.status, status)),
    };
  });

  return {
    id,
    orderId: str(row.orderId),
    itemKey: str(row.itemKey),
    productId: str(row.productId),
    sku: str(row.sku) || undefined,
    product: str(row.product, 'Producto'),
    qty: num(row.qty, 1),
    price: num(row.price, 0),
    reason: str(row.reason, 'Devolución solicitada'),
    date,
    status,
    customerRut: str(row.customerRut) || undefined,
    sellerRut: str(row.sellerRut) || undefined,
    images: arr(row.images).map((item) => str(item)).filter(Boolean),
    history: history.length ? history : [{ date: date || new Date().toISOString(), status }],
  };
}

function normalizeQuoteStatus(value: string): QuoteStatus {
  if (
    value === 'Respondida' ||
    value === 'Aceptada por el cliente' ||
    value === 'Expirada'
  ) {
    return value;
  }
  return 'Solicitada';
}

function mapRawQuote(raw: unknown): Quote | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as RawRecord;
  const id = str(row.id);
  if (!id) return null;
  const items: QuoteItem[] = arr(row.items).map((entry) => {
    const item = (entry || {}) as RawRecord;
    return {
      id: str(item.id),
      dbId: num(item.dbId, 0) || undefined,
      sku: str(item.sku) || undefined,
      name: str(item.name, 'Artículo'),
      detail: str(item.detail),
      unitPrice: num(item.unitPrice ?? item.price, 0),
      qty: num(item.qty, 1),
      type: str(item.type) === 'Servicio' ? 'Servicio' : 'Producto',
    };
  });
  const emittedDate = str(row.emittedDate, str(row.createdAt));
  const total = num(row.total, items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0));
  const history = arr(row.history)
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const h = entry as RawRecord;
      return {
        date: str(h.date, emittedDate),
        total: num(h.total, total),
        reason: str(h.reason, 'Actualización de cotización'),
      };
    })
    .filter((item): item is { date: string; total: number; reason: string } => Boolean(item));

  return {
    id,
    dbId: num(row.dbId, 0) || undefined,
    customerRut: str(row.customerRut) || undefined,
    sellerRut: str(row.sellerRut) || undefined,
    vendor: str(row.vendor, 'Vendedor'),
    createdAt: str(row.createdAt) || undefined,
    emittedDate,
    validUntil: str(row.validUntil),
    status: normalizeQuoteStatus(str(row.status, 'Solicitada')),
    total,
    items,
    history: history.length
      ? history
      : [{ date: emittedDate, total, reason: 'Solicitud emitida en plataforma' }],
  };
}

function mapRawAddress(raw: unknown): PurchaseAddress | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as RawRecord;
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    label: str(row.name ?? row.label, `Dirección ${id}`),
    region: str(row.region),
    province: str(row.province),
    commune: str(row.commune),
    communeId: num(row.communeId, 0) || undefined,
    street: str(row.street),
    number: str(row.number),
    department: str(row.department),
    reference: str(row.reference),
    primary: Boolean(row.primary),
  };
}

export function extractPurchasesSnapshot(
  snapshot: RawStateSnapshot,
  userRut: string,
): PurchasesSnapshotData {
  const collections = snapshot.collections || {};
  const catalog = arr(collections.catalog) as Listing[];
  const catalogMap = new Map(catalog.map((item) => [item.id, item]));

  const cart = arr(collections.cart)
    .map((row) => mapRawCartItem(row, catalogMap))
    .filter((item): item is CartItem => Boolean(item));

  const wishlist = arr(collections.wishlist)
    .map((row, index) => mapRawWishlistItem(row, catalogMap, index))
    .filter((item): item is CartItem => Boolean(item));

  const allOrders = arr(collections.orders)
    .map(mapRawOrder)
    .filter((item): item is PurchaseOrder => Boolean(item));

  const orders = allOrders.filter((order) => !userRut || order.customerRut === userRut);
  const sellerOrders = allOrders.filter((order) => Boolean(userRut && order.sellerRut === userRut));

  const allReturns = arr(collections.returns)
    .map(mapRawReturn)
    .filter((item): item is ReturnRequest => Boolean(item));
  const returns = allReturns.filter((req) => !userRut || req.customerRut === userRut);

  const allQuotes = arr(collections.quotes)
    .map(mapRawQuote)
    .filter((item): item is Quote => Boolean(item));
  const quotes = allQuotes.filter((q) => !userRut || q.customerRut === userRut);
  const sellerQuotes = allQuotes.filter((q) => Boolean(userRut && q.sellerRut === userRut));

  const addressKey = userRut ? `addresses:${userRut}` : '';
  const addresses = (addressKey ? arr(collections[addressKey]) : [])
    .map(mapRawAddress)
    .filter((item): item is PurchaseAddress => Boolean(item));

  const geoRaw = (collections.geography || {}) as Partial<GeographyCollection>;
  const geography: GeographyCollection = {
    regions: Array.isArray(geoRaw.regions) ? geoRaw.regions : [],
    provinces: Array.isArray(geoRaw.provinces) ? geoRaw.provinces : [],
    communes: Array.isArray(geoRaw.communes) ? geoRaw.communes : [],
  };

  const users = arr(collections.users) as RawRecord[];
  const myUser = users.find((u) => str(u.rut) === userRut);
  const userPhones = arr(myUser?.phones)
    .map((p) => str(p))
    .filter(Boolean);

  return {
    revision: snapshot.revision,
    catalog,
    cart,
    wishlist,
    orders,
    sellerOrders,
    returns,
    quotes,
    sellerQuotes,
    addresses,
    selectedVendor: str(collections.selectedVendor),
    geography,
    userPhones,
  };
}

export function fetchPurchasesState(): Promise<RawStateSnapshot> {
  return apiGet<RawStateSnapshot>('/state');
}

export function commitStateTransaction(
  revision: number,
  changes: Record<string, unknown>,
  options: { delta?: boolean; deleted?: Record<string, string[]> } = {},
): Promise<RawStateSnapshot> {
  return apiPut<RawStateSnapshot>('/state/transaction', {
    revision,
    changes,
    delta: Boolean(options.delta),
    ...(options.deleted ? { deleted: options.deleted } : {}),
  });
}

export function saveCartState(
  revision: number,
  cart: CartItem[],
  selectedVendor?: string,
): Promise<RawStateSnapshot> {
  const changes: Record<string, unknown> = {
    cart: cart.map(serializeCartItem),
  };
  if (selectedVendor !== undefined) {
    changes.selectedVendor = selectedVendor;
  }
  return commitStateTransaction(revision, changes);
}

export function saveWishlistState(
  revision: number,
  wishlist: CartItem[],
  catalogMap: Map<string, Listing>,
): Promise<RawStateSnapshot> {
  return commitStateTransaction(revision, {
    wishlist: wishlist.map((item) => serializeWishlistItem(item, catalogMap)),
  });
}

export function createQuoteInServer(
  revision: number,
  items: CartItem[],
): Promise<RawStateSnapshot> {
  const row = {
    id: `temp-${Date.now()}`,
    items: items.map((item) => ({
      id: item.id,
      dbId: item.dbId ?? parseDbId(item.id) ?? 0,
      sku: item.sku ?? '',
      qty: item.quantity,
      type: item.type ?? 'Producto',
      tipo: item.type ?? 'Producto',
    })),
  };
  return commitStateTransaction(revision, { quotes: [row] }, { delta: true });
}

export function acceptQuoteInServer(
  revision: number,
  quote: Quote,
): Promise<RawStateSnapshot> {
  const row = {
    id: quote.id,
    dbId: quote.dbId ?? Number(quote.id),
    customerRut: quote.customerRut ?? '',
    sellerRut: quote.sellerRut ?? '',
    vendor: quote.vendor,
    createdAt: quote.createdAt ?? quote.emittedDate,
    status: 'Aceptada por el cliente',
  };
  return commitStateTransaction(revision, { quotes: [row] }, { delta: true });
}

export function createReturnInServer(
  revision: number,
  payload: {
    orderId: string;
    productId: string;
    sku: string;
    qty: number;
    reason: string;
    images: string[];
  },
): Promise<RawStateSnapshot> {
  const row = {
    id: `temp-${Date.now()}`,
    orderId: payload.orderId,
    productId: payload.productId,
    sku: payload.sku,
    qty: payload.qty,
    reason: payload.reason,
    images: payload.images,
    status: 'Solicitada',
  };
  return commitStateTransaction(revision, { returns: [row] }, { delta: true });
}

export function saveAddressesInServer(
  revision: number,
  userRut: string,
  addresses: PurchaseAddress[],
  primaryId: string | null,
): Promise<RawStateSnapshot> {
  const rows = addresses.map((addr) => ({
    id: addr.id,
    name: addr.label,
    street: addr.street,
    number: addr.number,
    commune: addr.commune,
    communeId: addr.communeId ?? 0,
    province: addr.province,
    region: addr.region,
    department: addr.department,
    reference: addr.reference,
    primary: primaryId ? addr.id === primaryId : Boolean(addr.primary),
  }));
  return commitStateTransaction(revision, { [`addresses:${userRut}`]: rows });
}

export function saveProfileInServer(
  revision: number,
  userRut: string,
  payload: {
    fullName: string;
    email: string;
    birthDay: string;
    birthMonth: string;
    birthYear: string;
    phones: { number: string }[];
  },
): Promise<RawStateSnapshot> {
  return commitStateTransaction(revision, {
    [`profile:${userRut}`]: payload,
  });
}

export function generateRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-8${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

export interface CheckoutPayload {
  items: CartItem[];
  vendor: string;
  address?: PurchaseAddress;
  deliveryMode: DeliveryMode;
  paymentMethod?: PaymentMethod;
  cardLast4?: string;
  transferCode?: string;
  requestId: string;
}

function buildCheckoutBody(payload: CheckoutPayload) {
  return {
    items: payload.items.map((item) => ({
      id: item.id,
      sku: item.type === 'Servicio' ? null : (item.sku ?? null),
      qty: item.quantity,
      price: item.price,
      quoteId: item.quoteId ?? null,
    })),
    vendor: payload.vendor,
    address: payload.address ? { id: payload.address.id } : null,
    payment: payload.paymentMethod ?? 'Tarjeta',
    cardLast4: payload.paymentMethod === 'Tarjeta' ? payload.cardLast4 ?? '' : null,
    transferCode: payload.paymentMethod === 'Transferencia' ? payload.transferCode?.trim() ?? '' : null,
    deliveryMode: payload.deliveryMode,
    requestId: payload.requestId,
  };
}

export function previewCheckout(payload: CheckoutPayload): Promise<CheckoutPreview> {
  return apiPost<CheckoutPreview>('/ventas/preview', buildCheckoutBody(payload));
}

export interface CheckoutApiResponse {
  order: unknown;
  state: RawStateSnapshot;
}

export function submitCheckout(payload: CheckoutPayload): Promise<CheckoutApiResponse> {
  return apiPost<CheckoutApiResponse>('/ventas/checkout', buildCheckoutBody(payload));
}
