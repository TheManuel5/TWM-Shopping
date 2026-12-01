import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Header, Page } from '@/components/shopping/ui';
import { AuthGuard } from '@/features/auth/AuthGuard';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  extractPurchasesSnapshot,
  fetchPurchasesState,
} from '@/features/purchases/services/purchasesApi';
import { colors as c } from '@/theme/shopping';

interface NotificationItem {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  meta: string;
  href: Href;
}

function NotificationsContent() {
  const { user } = useAuth();
  const rut = user?.rut ?? '';
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const buildNotifications = useCallback(async () => {
    const raw = await fetchPurchasesState();
    const parsed = extractPurchasesSnapshot(raw, rut);
    const list: NotificationItem[] = [];

    for (const order of parsed.orders.slice(0, 6)) {
      list.push({
        id: `order-${order.id}`,
        icon: 'bag-check-outline',
        title: `Pedido #${order.id} · ${order.status}`,
        body: `${order.store} · ${order.dispatch.tracking ? `Seguimiento ${order.dispatch.tracking}` : order.address}`,
        meta: order.date,
        href: { pathname: '/purchases', params: { tab: 'orders' } },
      });
    }

    for (const quote of parsed.quotes.slice(0, 5)) {
      list.push({
        id: `quote-${quote.id}`,
        icon: 'document-text-outline',
        title: `Cotización #${quote.id} · ${quote.status}`,
        body: `${quote.vendor} · Válida hasta ${quote.validUntil}`,
        meta: quote.emittedDate,
        href: { pathname: '/purchases', params: { tab: 'quotes' } },
      });
    }

    for (const ret of parsed.returns.slice(0, 5)) {
      list.push({
        id: `return-${ret.id}`,
        icon: 'return-down-back-outline',
        title: `Devolución #${ret.id} · ${ret.status}`,
        body: `${ret.product} (Pedido #${ret.orderId}) · ${ret.reason}`,
        meta: ret.date,
        href: { pathname: '/purchases', params: { tab: 'returns' } },
      });
    }

    if (user?.canSell || user?.canAdmin) {
      const pendingSellerOrders = parsed.sellerOrders.filter(
        (order) => order.status !== 'Entregado' && order.status !== 'Cancelado',
      );
      if (pendingSellerOrders.length) {
        list.unshift({
          id: 'seller-pending-orders',
          icon: 'storefront-outline',
          title: `${pendingSellerOrders.length} pedido(s) por gestionar`,
          body: 'Tienes ventas pendientes de preparación o despacho en tu tienda.',
          meta: 'Vendedor',
          href: '/pedidos-vendedor',
        });
      }

      const lowStock = parsed.catalog.filter(
        (item) => item.ownerRut === rut && item.tipo === 'Producto' && item.stock < 10,
      );
      if (lowStock.length) {
        list.unshift({
          id: 'seller-low-stock',
          icon: 'alert-circle-outline',
          title: `Alerta de inventario crítico (${lowStock.length})`,
          body: `${lowStock[0].nombre}${lowStock.length > 1 ? ` y ${lowStock.length - 1} más` : ''} con menos de 10 unidades.`,
          meta: 'Inventario',
          href: '/vendedor/inventario',
        });
      }
    }

    return list;
  }, [rut, user?.canAdmin, user?.canSell]);

  useEffect(() => {
    if (!rut) return;
    let active = true;
    buildNotifications()
      .then((list) => {
        if (!active) return;
        setItems(list);
        setError('');
      })
      .catch((cause) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las notificaciones.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildNotifications, rut]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      setItems(await buildNotifications());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las notificaciones.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Page>
      <Header title="Notificaciones" subtitle="Actividad reciente" back />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={c.primary} />
        }
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={c.primary} />
            <Text style={styles.muted}>Consultando actualizaciones en PostgreSQL…</Text>
          </View>
        ) : error ? (
          <View style={styles.card}>
            <Text style={styles.error}>{error}</Text>
            <Pressable onPress={() => void handleRefresh()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Reintentar</Text>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="notifications-off-outline" size={38} color={c.primary} />
            <Text style={styles.title}>Sin notificaciones recientes</Text>
            <Text style={styles.muted}>
              Cuando realices compras, cotizaciones o devoluciones aparecerán aquí.
            </Text>
          </View>
        ) : (
          items.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => router.push(item.href)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.75 }]}
            >
              <View style={styles.iconBox}>
                <Ionicons name={item.icon} size={20} color={c.primary} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.muted}>{item.body}</Text>
                {item.meta ? <Text style={styles.meta}>{item.meta}</Text> : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.muted} />
            </Pressable>
          ))
        )}
      </ScrollView>
    </Page>
  );
}

export default function NotificationsRoute() {
  return (
    <AuthGuard screenTitle="Notificaciones">
      <NotificationsContent />
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.border,
    padding: 14,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: c.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 14, fontWeight: '700', color: c.ink },
  muted: { fontSize: 12, color: c.muted, lineHeight: 18 },
  meta: { fontSize: 11, color: c.primary, fontWeight: '600', marginTop: 2 },
  error: { color: c.danger, fontSize: 13, fontWeight: '600', flex: 1 },
  retryBtn: {
    backgroundColor: c.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  retryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
