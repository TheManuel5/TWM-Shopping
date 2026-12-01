import { colors as shoppingColors } from '@/theme/shopping';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PasswordChangeModal from '@/features/auth/PasswordChangeModal';
import { useAuth } from '@/features/auth/AuthProvider';
import { adminLinks, salesLinks } from '@/features/administration/management-links';
import { useCatalog } from '@/features/catalog/CatalogProvider';
import type { Listing } from '@/features/catalog/types';
import { ApiError } from '@/services/api';
import AddressesScreen from './profile/AddressesScreen';
import CartScreen from './cart/CartScreen';
import CheckoutScreen from './checkout/CheckoutScreen';
import PurchaseSuccessScreen from './checkout/PurchaseSuccessScreen';
import FavoritesScreen from './favorites/FavoritesScreen';
import PurchaseHistoryScreen from './history/PurchaseHistoryScreen';
import ProfileScreen from './profile/ProfileScreen';
import SellerSalesScreen from './profile/SellerSalesScreen';
import QuotationsScreen from './quotations/QuotationsScreen';
import ReturnsScreen from './returns/ReturnsScreen';
import {
  AppText,
  DashboardStat,
  MenuRow,
  OutlineButton,
  PrimaryButton,
  purchaseTextScale,
  SectionTitle,
} from './components/PurchaseUi';
import type {
  CartItem,
  CheckoutPreview,
  DeliveryMode,
  PaymentMethod,
  PurchaseAddress,
  PurchaseOrder,
  Quote,
  ReturnRequest,
} from './purchaseTypes';
import { addFavoriteToCart, removeFavorite } from './services/favoritesApi';
import {
  acceptQuoteInServer,
  buildCartItemFromListing,
  createQuoteInServer,
  createReturnInServer,
  extractPurchasesSnapshot,
  fetchPurchasesState,
  generateRequestId,
  previewCheckout,
  saveAddressesInServer,
  saveCartState,
  saveProfileInServer,
  saveWishlistState,
  submitCheckout,
  type PurchasesSnapshotData,
  type RawStateSnapshot,
} from './services/purchasesApi';

export type PurchasesSubScreen =
  | 'home'
  | 'favorites'
  | 'cart'
  | 'checkout'
  | 'confirmation'
  | 'orders'
  | 'returns'
  | 'quotes'
  | 'profile'
  | 'addresses';

export interface PurchasesScreenProps {
  initialScreen?: PurchasesSubScreen;
  incomingProductId?: string;
  incomingSku?: string;
  incomingQuantity?: number;
}

const purple = shoppingColors.primary;
const muted = '#77768A';

function getErrorMessage(cause: unknown, fallback: string): string {
  if (cause instanceof Error && cause.message) return cause.message;
  return fallback;
}

export default function PurchasesScreen({
  initialScreen = 'home',
  incomingProductId,
  incomingSku,
  incomingQuantity,
}: PurchasesScreenProps) {
  const { user, refreshSession, signOut, accountMode, setAccountMode } = useAuth();
  const { refresh: refreshCatalog } = useCatalog();
  const userRut = user?.rut ?? '';
  const sellerMode = (user?.canSell || user?.canAdmin) &&
    (accountMode === 'Vendedor' || user?.canBuy === false);

  const [screen, setScreen] = useState<PurchasesSubScreen>(initialScreen);
  const [prevInitialScreen, setPrevInitialScreen] = useState<PurchasesSubScreen>(initialScreen);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [catalog, setCatalog] = useState<Listing[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [favorites, setFavorites] = useState<CartItem[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [sellerOrders, setSellerOrders] = useState<PurchaseOrder[]>([]);
  const [returnRequests, setReturnRequests] = useState<ReturnRequest[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [sellerQuotes, setSellerQuotes] = useState<Quote[]>([]);
  const [addresses, setAddresses] = useState<PurchaseAddress[]>([]);
  const [geography, setGeography] = useState<PurchasesSnapshotData['geography']>({
    regions: [],
    provinces: [],
    communes: [],
  });
  const [userPhones, setUserPhones] = useState<string[]>([]);

  const [fullName, setFullName] = useState(user?.nombre ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [syncedUserKey, setSyncedUserKey] = useState(`${user?.rut ?? ''}|${user?.nombre ?? ''}|${user?.email ?? ''}`);
  const [selectedVendor, setSelectedVendor] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('Despacho');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tarjeta');
  const [cardLast4, setCardLast4] = useState('');
  const [transferCode, setTransferCode] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutPreview, setCheckoutPreview] = useState<CheckoutPreview | null>(null);
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [returnOrderId, setReturnOrderId] = useState<string | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [addressReturnScreen, setAddressReturnScreen] = useState<'profile' | 'checkout'>('profile');
  const [lastOrderTotal, setLastOrderTotal] = useState(0);
  const [lastOrderId, setLastOrderId] = useState('');
  const [quoteRequestError, setQuoteRequestError] = useState<string | null>(null);
  const [savingNotice, setSavingNotice] = useState<string | null>(null);
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);

  const incomingHandledRef = useRef<string>('');
  const checkoutRequestIdRef = useRef<string>(generateRequestId());

  if (initialScreen !== prevInitialScreen) {
    setPrevInitialScreen(initialScreen);
    setScreen(initialScreen);
  }

  const currentUserKey = `${user?.rut ?? ''}|${user?.nombre ?? ''}|${user?.email ?? ''}`;
  if (currentUserKey !== syncedUserKey) {
    setSyncedUserKey(currentUserKey);
    if (user?.nombre) setFullName(user.nombre);
    if (user?.email) setEmail(user.email);
  }

  const catalogMap = useMemo(
    () => new Map(catalog.map((item) => [item.id, item])),
    [catalog],
  );

  const applySnapshot = useCallback(
    (raw: RawStateSnapshot) => {
      if (raw.partial) {
        setRevision(raw.revision);
        return;
      }
      const parsed = extractPurchasesSnapshot(raw, userRut);
      setRevision(parsed.revision);
      setCatalog(parsed.catalog);
      setCart(parsed.cart);
      setFavorites(parsed.wishlist);
      setPurchaseOrders(parsed.orders);
      setSellerOrders(parsed.sellerOrders);
      setReturnRequests(parsed.returns);
      setQuotes(parsed.quotes);
      setSellerQuotes(parsed.sellerQuotes);
      setAddresses(parsed.addresses);
      setGeography(parsed.geography);
      setUserPhones(parsed.userPhones);
      setSelectedVendor((current) => {
        if (current && parsed.cart.some((item) => item.vendor === current)) return current;
        if (
          parsed.selectedVendor &&
          parsed.cart.some((item) => item.vendor === parsed.selectedVendor)
        ) {
          return parsed.selectedVendor;
        }
        return parsed.cart[0]?.vendor ?? '';
      });
      setSelectedAddressId((current) => {
        if (current && parsed.addresses.some((addr) => addr.id === current)) return current;
        const primary = parsed.addresses.find((addr) => addr.primary) ?? parsed.addresses[0];
        return primary?.id ?? null;
      });
    },
    [userRut],
  );

  const loadState = useCallback(
    async (silent = false) => {
      if (!userRut) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setLoadError(null);
      try {
        const snapshot = await fetchPurchasesState();
        applySnapshot(snapshot);
      } catch (cause) {
        setLoadError(getErrorMessage(cause, 'No se pudo cargar tu información desde el servidor.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applySnapshot, userRut],
  );

  useEffect(() => {
    if (!userRut) return;
    let active = true;
    fetchPurchasesState()
      .then((snapshot) => {
        if (!active) return;
        applySnapshot(snapshot);
        setLoadError(null);
      })
      .catch((cause) => {
        if (!active) return;
        setLoadError(getErrorMessage(cause, 'No se pudo cargar tu información desde el servidor.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applySnapshot, userRut]);

  const persistCart = useCallback(
    async (nextCart: CartItem[], vendorOverride?: string) => {
      setCart(nextCart);
      const nextVendor =
        vendorOverride ??
        (selectedVendor && nextCart.some((item) => item.vendor === selectedVendor)
          ? selectedVendor
          : nextCart[0]?.vendor ?? '');
      setSelectedVendor(nextVendor);

      const attempt = async (rev: number) => {
        const response = await saveCartState(rev, nextCart, nextVendor);
        setRevision(response.revision);
      };

      try {
        await attempt(revision);
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 409) {
          const fresh = await fetchPurchasesState();
          setRevision(fresh.revision);
          await attempt(fresh.revision);
          return;
        }
        setQuoteRequestError(getErrorMessage(cause, 'No se pudo guardar tu carrito en el servidor.'));
      }
    },
    [revision, selectedVendor],
  );

  // Si llegamos desde DetailScreen con productId/sku/quantity, agregamos el producto real al carrito.
  useEffect(() => {
    if (loading || !incomingProductId || !catalog.length) return;
    const signature = `${incomingProductId}|${incomingSku ?? ''}|${incomingQuantity ?? 1}`;
    if (incomingHandledRef.current === signature) return;
    const listing = catalogMap.get(incomingProductId);
    if (!listing) return;

    incomingHandledRef.current = signature;
    const qtyToAdd = Math.max(1, Math.floor(incomingQuantity ?? 1));
    const built = buildCartItemFromListing(listing, {
      sku: incomingSku || undefined,
      quantity: qtyToAdd,
    });
    const existing = cart.find((item) => item.key === built.key);
    const maxStock = built.stock ?? Infinity;
    const nextQty = existing
      ? Math.min(maxStock, existing.quantity + qtyToAdd)
      : Math.min(maxStock, qtyToAdd);
    const nextCart = existing
      ? cart.map((item) => (item.key === built.key ? { ...item, quantity: nextQty } : item))
      : [...cart, { ...built, quantity: nextQty }];

    let cancelled = false;
    saveCartState(revision, nextCart, built.vendor)
      .then((res) => {
        if (cancelled) return;
        setRevision(res.revision);
        setCart(nextCart);
        setSelectedVendor(built.vendor);
        setQuoteRequestError(null);
        setScreen('cart');
      })
      .catch(async (cause) => {
        if (cancelled) return;
        if (cause instanceof ApiError && cause.status === 409) {
          try {
            const fresh = await fetchPurchasesState();
            const retry = await saveCartState(fresh.revision, nextCart, built.vendor);
            if (!cancelled) {
              setRevision(retry.revision);
              setCart(nextCart);
              setSelectedVendor(built.vendor);
              setScreen('cart');
            }
            return;
          } catch {
            // Fall through to error message below
          }
        }
        setQuoteRequestError(getErrorMessage(cause, 'No se pudo agregar el producto al carrito.'));
      });
    return () => {
      cancelled = true;
    };
  }, [cart, catalog.length, catalogMap, incomingProductId, incomingQuantity, incomingSku, loading, revision]);

  const selectedAddress = addresses.find((address) => address.id === selectedAddressId);
  const cartGroups = useMemo(
    () =>
      Array.from(new Set(cart.map((item) => item.vendor))).map((vendor) => ({
        vendor,
        items: cart.filter((item) => item.vendor === vendor),
      })),
    [cart],
  );
  const activeGroup = cartGroups.find((group) => group.vendor === selectedVendor) ?? cartGroups[0];
  const activeItems = useMemo(() => activeGroup?.items ?? [], [activeGroup]);
  const canPreviewCheckout =
    screen === 'checkout' &&
    Boolean(activeGroup) &&
    activeItems.length > 0 &&
    (deliveryMode === 'Retiro' || Boolean(selectedAddress));

  // Calcular totales reales en el servidor cuando estamos en checkout.
  useEffect(() => {
    if (!canPreviewCheckout || !activeGroup) return;

    let active = true;
    previewCheckout({
      items: activeItems,
      vendor: activeGroup.vendor,
      address: selectedAddress,
      deliveryMode,
      paymentMethod,
      cardLast4,
      transferCode,
      requestId: checkoutRequestIdRef.current,
    })
      .then((result) => {
        if (!active) return;
        setCheckoutPreview(result);
        setCheckoutError(null);
      })
      .catch((cause) => {
        if (!active) return;
        setCheckoutPreview(null);
        setCheckoutError(getErrorMessage(cause, 'No se pudo calcular el total en el servidor.'));
      });

    return () => {
      active = false;
    };
  }, [
    activeGroup,
    activeItems,
    canPreviewCheckout,
    cardLast4,
    deliveryMode,
    paymentMethod,
    selectedAddress,
    transferCode,
  ]);

  const openAddressManager = (returnScreen: 'profile' | 'checkout') => {
    setAddressReturnScreen(returnScreen);
    setScreen('addresses');
  };

  const changeQuantity = (key: string, change: number) => {
    setQuoteRequestError(null);
    const target = cart.find((item) => item.key === key);
    if (!target) return;
    if (change > 0 && target.stock !== null && target.stock !== undefined && target.quantity + change > target.stock) {
      setQuoteRequestError(`Solo hay ${target.stock} unidades disponibles de ${target.name}.`);
      return;
    }
    const nextCart = cart
      .map((item) => (item.key === key ? { ...item, quantity: item.quantity + change } : item))
      .filter((item) => item.quantity > 0);
    void persistCart(nextCart);
  };

  const removeCartItem = (key: string) => {
    setQuoteRequestError(null);
    const nextCart = cart.filter((item) => item.key !== key);
    void persistCart(nextCart);
  };

  const persistWishlist = useCallback(
    async (nextFavorites: CartItem[]) => {
      setFavorites(nextFavorites);
      const attempt = async (rev: number) => {
        const response = await saveWishlistState(rev, nextFavorites, catalogMap);
        setRevision(response.revision);
      };
      try {
        await attempt(revision);
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 409) {
          const fresh = await fetchPurchasesState();
          setRevision(fresh.revision);
          await attempt(fresh.revision);
          return;
        }
        Alert.alert(
          'No se pudo actualizar favoritos',
          getErrorMessage(cause, 'Inténtalo nuevamente.'),
        );
      }
    },
    [catalogMap, revision],
  );

  const toggleCartFavorite = (item: CartItem) => {
    const next = favorites.some((fav) => fav.id === item.id)
      ? removeFavorite(favorites, item.id)
      : [...favorites, { ...item, quantity: 1, savedAt: Date.now() }];
    void persistWishlist(next);
  };

  const submitQuoteItems = async (items: CartItem[]) => {
    if (!items.length) {
      setQuoteRequestError('Selecciona al menos un artículo para cotizar.');
      return;
    }
    const owners = new Set(items.map((item) => item.sellerRut || item.vendor));
    if (owners.size !== 1) {
      setQuoteRequestError('La cotización debe incluir artículos de un solo vendedor.');
      return;
    }

    setQuoteRequestError(null);
    setSavingNotice('Registrando cotización…');
    try {
      let currentRev = revision;
      try {
        const updated = await createQuoteInServer(currentRev, items);
        applySnapshot(updated);
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 409) {
          const fresh = await fetchPurchasesState();
          currentRev = fresh.revision;
          const updated = await createQuoteInServer(currentRev, items);
          applySnapshot(updated);
        } else {
          throw cause;
        }
      }
      setScreen('quotes');
    } catch (cause) {
      setQuoteRequestError(getErrorMessage(cause, 'No se pudo solicitar la cotización.'));
    } finally {
      setSavingNotice(null);
    }
  };

  const requestQuoteFromCart = () => {
    if (!activeGroup || !activeItems.length) {
      setQuoteRequestError('Agrega por lo menos un producto antes de solicitar una cotización.');
      return;
    }
    void submitQuoteItems(activeItems);
  };

  const requestQuoteFromFavorites = (items: CartItem[]) => {
    void submitQuoteItems(items);
  };

  const acceptQuote = async (quote: Quote) => {
    if (quote.status === 'Expirada' || !quote.items.length) return;
    setSavingNotice('Aceptando cotización…');
    try {
      let currentRev = revision;
      if (quote.status !== 'Aceptada por el cliente') {
        try {
          const updated = await acceptQuoteInServer(currentRev, quote);
          applySnapshot(updated);
          currentRev = updated.revision;
        } catch (cause) {
          if (cause instanceof ApiError && cause.status === 409) {
            const fresh = await fetchPurchasesState();
            const updated = await acceptQuoteInServer(fresh.revision, quote);
            applySnapshot(updated);
            currentRev = updated.revision;
          } else {
            throw cause;
          }
        }
      }

      const quotedCartItems: CartItem[] = quote.items.map((qItem) => {
        const listing = catalogMap.get(qItem.id);
        if (listing) {
          return buildCartItemFromListing(listing, {
            sku: qItem.sku,
            quantity: qItem.qty,
            quoteId: quote.id,
            overridePrice: qItem.unitPrice,
          });
        }
        return {
          key: `${qItem.id}::${qItem.sku ?? ''}::${quote.id}`,
          id: qItem.id,
          dbId: qItem.dbId,
          sku: qItem.sku,
          quoteId: quote.id,
          name: qItem.name,
          detail: qItem.detail,
          price: qItem.unitPrice,
          vendor: quote.vendor,
          sellerRut: quote.sellerRut,
          emoji: qItem.type === 'Servicio' ? '🛠️' : '🛍️',
          color: '#EFEAFF',
          quantity: qItem.qty,
          type: qItem.type ?? 'Producto',
        };
      });

      const otherVendors = cart.filter((item) => item.vendor !== quote.vendor);
      const nextCart = [...otherVendors, ...quotedCartItems];
      await saveCartState(currentRev, nextCart, quote.vendor).then((res) => {
        setRevision(res.revision);
      });
      setCart(nextCart);
      setSelectedVendor(quote.vendor);
      checkoutRequestIdRef.current = generateRequestId();
      setCheckoutError(null);
      setAcceptedTerms(false);
      setScreen('checkout');
    } catch (cause) {
      Alert.alert(
        'No se pudo aceptar la cotización',
        getErrorMessage(cause, 'Inténtalo nuevamente.'),
      );
    } finally {
      setSavingNotice(null);
    }
  };

  const confirmPurchase = async () => {
    setCheckoutError(null);
    if (!activeGroup || !activeItems.length) {
      setCheckoutError('Tu carrito está vacío. Agrega artículos antes de continuar.');
      return;
    }
    if (deliveryMode === 'Despacho' && !selectedAddress) {
      setCheckoutError('Selecciona o agrega una dirección de despacho.');
      return;
    }
    if (!acceptedTerms) {
      setCheckoutError('Confirma que los datos de entrega y pago son correctos.');
      return;
    }
    if (paymentMethod === 'Tarjeta' && !/^\d{4}$/.test(cardLast4)) {
      setCheckoutError('Ingresa los últimos cuatro dígitos de la tarjeta.');
      return;
    }
    if (paymentMethod === 'Transferencia' && transferCode.trim().length < 5) {
      setCheckoutError('Ingresa un código de transferencia válido.');
      return;
    }

    setSubmittingCheckout(true);
    try {
      const response = await submitCheckout({
        items: activeItems,
        vendor: activeGroup.vendor,
        address: selectedAddress,
        deliveryMode,
        paymentMethod,
        cardLast4,
        transferCode,
        requestId: checkoutRequestIdRef.current,
      });
      applySnapshot(response.state);
      const created = response.order as { id?: string | number; total?: number } | null;
      setLastOrderId(created?.id ? `#${created.id}` : 'Confirmado');
      setLastOrderTotal(Number(created?.total ?? checkoutPreview?.total ?? 0));
      setCardLast4('');
      setTransferCode('');
      setAcceptedTerms(false);
      checkoutRequestIdRef.current = generateRequestId();
      void refreshCatalog();
      setScreen('confirmation');
    } catch (cause) {
      setCheckoutError(getErrorMessage(cause, 'No se pudo completar la compra en el servidor.'));
    } finally {
      setSubmittingCheckout(false);
    }
  };

  const handleCreateReturn = async (payload: {
    orderId: string;
    productId: string;
    sku: string;
    qty: number;
    reason: string;
    images: string[];
  }) => {
    try {
      const updated = await createReturnInServer(revision, payload);
      applySnapshot(updated);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        const fresh = await fetchPurchasesState();
        const updated = await createReturnInServer(fresh.revision, payload);
        applySnapshot(updated);
        return;
      }
      throw cause;
    }
  };

  const handleSaveAddresses = async (nextAddresses: PurchaseAddress[], primaryId: string | null) => {
    try {
      const updated = await saveAddressesInServer(revision, userRut, nextAddresses, primaryId);
      applySnapshot(updated);
      void refreshSession();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        const fresh = await fetchPurchasesState();
        const updated = await saveAddressesInServer(
          fresh.revision,
          userRut,
          nextAddresses,
          primaryId,
        );
        applySnapshot(updated);
        void refreshSession();
        return;
      }
      throw cause;
    }
  };

  const handleSaveProfile = async (payload: {
    fullName: string;
    email: string;
    birthDay: string;
    birthMonth: string;
    birthYear: string;
    phones: { number: string }[];
  }) => {
    try {
      const updated = await saveProfileInServer(revision, userRut, payload);
      applySnapshot(updated);
      await refreshSession();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        const fresh = await fetchPurchasesState();
        const updated = await saveProfileInServer(fresh.revision, userRut, payload);
        applySnapshot(updated);
        await refreshSession();
        return;
      }
      throw cause;
    }
  };

  const profileAddress = selectedAddress
    ? `${selectedAddress.street} ${selectedAddress.number}, ${selectedAddress.commune}`
    : user?.direccion || '';

  const sellerListingsCount = useMemo(
    () =>
      catalog.filter((item) => item.ownerRut === userRut && item.estado === 'Publicado').length,
    [catalog, userRut],
  );
  const sellerPendingOrders = useMemo(
    () =>
      sellerOrders.filter(
        (order) => order.status !== 'Entregado' && order.status !== 'Cancelado',
      ).length,
    [sellerOrders],
  );
  const sellerPendingQuotes = useMemo(
    () => sellerQuotes.filter((q) => q.status === 'Solicitada').length,
    [sellerQuotes],
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={purple} />
          <AppText style={styles.secondaryText}>Cargando tus compras y carrito…</AppText>
        </View>
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.centerBox}>
          <MaterialIcons name="cloud-off" size={38} color={purple} />
          <AppText style={styles.profileTitle}>No pudimos cargar tus datos</AppText>
          <AppText style={[styles.secondaryText, { textAlign: 'center' }]}>{loadError}</AppText>
          <View style={{ width: '100%', maxWidth: 260, gap: 10 }}>
            <PrimaryButton label="Reintentar" onPress={() => void loadState(false)} />
            <OutlineButton label="Volver al inicio" onPress={() => router.navigate('/')} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const displayName = fullName.trim() || user?.nombre || 'Usuario';
  const displayEmail = email.trim() || user?.email || '';
  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (cause) {
      Alert.alert('No se pudo cerrar sesión', getErrorMessage(cause, 'Inténtalo nuevamente.'));
    }
  };

  const homeScreen = (
    <View style={styles.homeScreen}>
      <View style={styles.welcomeCard}>
        {sellerMode && user?.canBuy ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver a modo comprador"
            onPress={() => setAccountMode('Comprador')}
            style={styles.sellerBackButton}
          >
            <MaterialIcons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <View style={styles.accountIdentity}>
            <MaterialIcons name="shopping-bag" size={15} color="#E5DEFF" />
            <AppText style={styles.accountEyebrow}>
              {sellerMode ? 'Panel de vendedor' : `Mi cuenta · ${userRut}`}
            </AppText>
          </View>
          <AppText style={styles.welcomeTitle} numberOfLines={1}>
            {sellerMode ? 'Panel de control' : `Hola, ${displayName}`}
          </AppText>
          <AppText style={styles.welcomeCopy}>
            {sellerMode
              ? 'Panel de ventas · Shopping'
              : user?.canAdmin ? 'Administración de Shopping' : 'Tu cuenta de Shopping'}
          </AppText>
        </View>
      </View>
      <ScrollView
        contentContainerStyle={styles.homeContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadState(true)}
            tintColor={purple}
          />
        }>
        <View style={styles.profileCard}>
          <View style={styles.profileCopy}>
            <AppText style={styles.profileTitle}>Tu perfil</AppText>
            <AppText style={styles.secondaryText}>
              {displayName}{displayEmail ? ` · ${displayEmail}` : ''}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" onPress={() => setScreen('profile')}>
            <AppText style={styles.linkText}>Editar ›</AppText>
          </Pressable>
        </View>
        {(user?.canAdmin || user?.canSell) && (
          <>
            <SectionTitle title={user.canAdmin ? 'Gestión y administración' : 'Gestión de vendedor'} />
            <View style={styles.menuCard}>
              {(user.canAdmin ? [...adminLinks, ...salesLinks] : salesLinks).map((link, index, links) => (
                <MenuRow key={link.label} icon={link.icon} label={link.label}
                  onPress={() => router.push(link.href)} last={index === links.length - 1} />
              ))}
            </View>
          </>
        )}
        {sellerMode ? (
          <SellerSalesScreen
            salesCount={sellerOrders.length}
            pendingOrdersCount={sellerPendingOrders}
            activeListingsCount={sellerListingsCount}
            pendingQuotesCount={sellerPendingQuotes}
          />
        ) : (
          <>
            <View style={styles.stats}>
              <DashboardStat
                label="Pedidos"
                value={purchaseOrders.length}
                onPress={() => setScreen('orders')}
              />
              <DashboardStat
                label="Favoritos"
                value={favorites.length}
                onPress={() => setScreen('favorites')}
              />
            </View>
            <SectionTitle title="Mis compras" />
            <View style={styles.menuCard}>
              <MenuRow
                icon="history"
                label="Historial de compras"
                detail="Consulta y sigue tus pedidos reales"
                onPress={() => setScreen('orders')}
              />
              <MenuRow
                icon="undo"
                label="Devoluciones"
                detail={`${returnRequests.length} solicitudes registradas`}
                onPress={() => {
                  setReturnOrderId(null);
                  setScreen('returns');
                }}
              />
              <MenuRow
                icon="description"
                label="Mis cotizaciones"
                detail={`${quotes.length} cotizaciones`}
                onPress={() => setScreen('quotes')}
                last
              />
            </View>
            <SectionTitle title="Mi actividad" />
            <View style={styles.menuCard}>
              <MenuRow
                icon="favorite-border"
                label="Mis favoritos"
                detail={`${favorites.length} productos guardados`}
                onPress={() => setScreen('favorites')}
              />
              <MenuRow
                icon="location-on"
                label="Mis direcciones"
                detail={`${addresses.length} direcciones registradas`}
                onPress={() => openAddressManager('profile')}
                last
              />
            </View>
          </>
        )}
        <SectionTitle title="Mi cuenta" />
        <View style={styles.menuCard}>
          <MenuRow
            icon="chat"
            label="Mensajes"
            detail="Consulta y responde tus conversaciones"
            onPress={() => router.push('/mensajes')}
          />
          <MenuRow
            icon="lock"
            label="Seguridad"
            detail="Cambia la contraseña de tu cuenta"
            onPress={() => setPasswordModalVisible(true)}
          />
          <MenuRow
            icon="logout"
            label="Cerrar sesión"
            detail="Salir de tu cuenta de Shopping"
            onPress={() => void handleSignOut()}
            last
          />
        </View>
        <PasswordChangeModal
          visible={passwordModalVisible}
          onClose={() => setPasswordModalVisible(false)}
        />
      </ScrollView>
    </View>
  );

  let content;
  switch (screen) {
    case 'favorites':
      content = (
        <FavoritesScreen
          accountName={displayName}
          favorites={favorites}
          quoteError={quoteRequestError}
          onAddToCart={(item) => {
            const next = addFavoriteToCart(cart, item);
            void persistCart(next, item.vendor);
            Alert.alert('Agregado al carrito', `${item.name} se guardó en tu carrito.`);
          }}
          onRemove={(id) => {
            void persistWishlist(removeFavorite(favorites, id));
          }}
          onBack={() => setScreen('home')}
          onExplore={() => router.navigate('/catalogo')}
          onRequestQuote={requestQuoteFromFavorites}
          onClearQuoteError={() => setQuoteRequestError(null)}
        />
      );
      break;
    case 'cart':
      content = (
        <CartScreen
          accountName={displayName}
          cart={cart}
          favoriteIds={favorites.map((item) => item.id)}
          selectedVendor={selectedVendor}
          quoteError={quoteRequestError}
          onSelectVendor={(vendor) => {
            setSelectedVendor(vendor);
            void persistCart(cart, vendor);
          }}
          onChangeQuantity={changeQuantity}
          onRemoveItem={removeCartItem}
          onToggleFavorite={toggleCartFavorite}
          onContinue={() => {
            checkoutRequestIdRef.current = generateRequestId();
            setCheckoutError(null);
            setAcceptedTerms(false);
            setScreen('checkout');
          }}
          onRequestQuote={requestQuoteFromCart}
          onContinueShopping={() =>
            router.canGoBack() ? router.back() : router.navigate('/catalogo')
          }
          onClearQuoteError={() => setQuoteRequestError(null)}
        />
      );
      break;
    case 'checkout':
      content = (
        <CheckoutScreen
          accountName={displayName}
          items={activeItems}
          vendor={activeGroup?.vendor ?? ''}
          selectedAddress={selectedAddress}
          deliveryMode={deliveryMode}
          paymentMethod={paymentMethod}
          cardLast4={cardLast4}
          transferCode={transferCode}
          acceptedTerms={acceptedTerms}
          error={checkoutError}
          shippingCost={canPreviewCheckout ? (checkoutPreview?.shipping ?? 0) : 0}
          preview={canPreviewCheckout ? checkoutPreview : null}
          submitting={submittingCheckout}
          onBack={() => setScreen('cart')}
          onManageAddresses={() => openAddressManager('checkout')}
          onDeliveryModeChange={(mode) => {
            setDeliveryMode(mode);
            setCheckoutError(null);
          }}
          onPaymentMethodChange={(method) => {
            setPaymentMethod(method);
            setCheckoutError(null);
          }}
          onCardLast4Change={(value) => setCardLast4(value.replace(/\D/g, '').slice(0, 4))}
          onTransferCodeChange={setTransferCode}
          onToggleTerms={() => setAcceptedTerms((accepted) => !accepted)}
          onConfirm={() => void confirmPurchase()}
        />
      );
      break;
    case 'confirmation':
      content = (
        <PurchaseSuccessScreen
          accountName={displayName}
          orderId={lastOrderId}
          total={lastOrderTotal}
          hasOtherItems={cart.length > 0}
          onBack={() => setScreen('home')}
          onViewOrders={() => setScreen('orders')}
          onViewCart={() => setScreen('cart')}
          onHome={() => router.navigate('/')}
        />
      );
      break;
    case 'orders':
      content = (
        <PurchaseHistoryScreen
          accountName={displayName}
          orders={purchaseOrders}
          onBack={() => setScreen('home')}
          onRequestReturn={(order) => {
            setReturnOrderId(order.id);
            setScreen('returns');
          }}
        />
      );
      break;
    case 'returns':
      content = (
        <ReturnsScreen
          accountName={displayName}
          orders={purchaseOrders}
          requests={returnRequests}
          initialOrderId={returnOrderId}
          onCreateReturn={handleCreateReturn}
          onBack={() => {
            if (returnOrderId) {
              setReturnOrderId(null);
              setScreen('orders');
            } else {
              setScreen('home');
            }
          }}
        />
      );
      break;
    case 'quotes':
      content = (
        <QuotationsScreen
          accountName={displayName}
          quotes={quotes}
          onBack={() => setScreen('home')}
          onGoToCart={() => setScreen('cart')}
          onAcceptQuote={(quote) => void acceptQuote(quote)}
        />
      );
      break;
    case 'profile':
      content = (
        <ProfileScreen
          rut={userRut}
          fullName={fullName}
          onFullNameChange={setFullName}
          email={email}
          onEmailChange={setEmail}
          initialPhones={
            userPhones.length ? userPhones : user?.telefono ? [user.telefono] : []
          }
          birthDate={user?.fechaNacimiento}
          canSell={Boolean(user?.canSell || user?.canAdmin)}
          addressSummary={profileAddress || 'Agrega una dirección'}
          hasSelectedAddress={Boolean(selectedAddress)}
          role={accountMode === 'Vendedor' ? 'Vender' : 'Comprar'}
          onRoleChange={(role) => {
            setAccountMode(role === 'Vender' ? 'Vendedor' : 'Comprador');
            if (role === 'Vender') setScreen('home');
          }}
          onSaveProfile={handleSaveProfile}
          onBack={() => setScreen('home')}
          onAddresses={() => openAddressManager('profile')}
        />
      );
      break;
    case 'addresses':
      content = (
        <AddressesScreen
          accountName={displayName}
          addresses={addresses}
          geography={geography}
          selectedAddressId={selectedAddressId}
          returnToCheckout={addressReturnScreen === 'checkout'}
          onSaveAddresses={handleSaveAddresses}
          onSelectAddress={(id) => {
            setSelectedAddressId(id);
            if (id) {
              void handleSaveAddresses(addresses, id).catch(() => {});
            }
          }}
          onBack={() => setScreen(addressReturnScreen)}
          onUseSelectedAddress={() => setScreen('checkout')}
        />
      );
      break;
    default:
      content = homeScreen;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.screen}>
        {content}
        {savingNotice ? (
          <View style={styles.savingToast}>
            <ActivityIndicator size="small" color="#FFFFFF" />
            <AppText style={styles.savingToastText}>{savingNotice}</AppText>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FAF9FD' },
  screen: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FAF9FD',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  homeScreen: { flex: 1, backgroundColor: '#FAF9FD' },
  welcomeCard: {
    minHeight: 103,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 19,
    paddingVertical: 16,
    backgroundColor: purple,
    borderBottomLeftRadius: 19,
    borderBottomRightRadius: 19,
  },
  sellerBackButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  accountIdentity: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  accountEyebrow: { color: '#E5DEFF', fontSize: purchaseTextScale.caption, fontWeight: '600' },
  welcomeTitle: { color: '#FFFFFF', fontSize: purchaseTextScale.pageTitle, fontWeight: '800' },
  welcomeCopy: { color: '#E5DEFF', fontSize: purchaseTextScale.subtitle, marginTop: 2 },
  homeContent: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: 17, gap: 12, paddingBottom: 28 },
  profileCard: {
    minHeight: 67,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 13,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EEEAF5',
  },
  profileCopy: { flex: 1, gap: 4 },
  profileTitle: { color: '#25243A', fontSize: purchaseTextScale.sectionTitle, fontWeight: '700' },
  secondaryText: { color: muted, fontSize: purchaseTextScale.body, lineHeight: 18 },
  linkText: { color: purple, fontSize: purchaseTextScale.body, fontWeight: '600' },
  stats: { flexDirection: 'row', gap: 9 },
  menuCard: {
    paddingHorizontal: 13,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEEAF5',
  },
  savingToast: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#25243A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  savingToastText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
