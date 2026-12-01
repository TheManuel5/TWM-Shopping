import { useMemo } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { Question, Review } from '@/features/catalog/types';
import { colors as c, money } from '@/theme/shopping';
import { ActionButton, Card, ScreenShell, SectionTitle, StateGate, StatCard } from '../publishing/ui';
import type { StateCollections } from '../publishing/types';
import { useSellerState } from '../publishing/useSellerState';

const counts = new Intl.NumberFormat('es-CL');
const months = new Intl.DateTimeFormat('es-CL', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const cancelled = new Set(['Cancelado', 'Anulada', 'Anulado']);
const completed = new Set(['Entregado', 'Recibido']);
const statusOrder = ['Recibido', 'En preparación', 'Enviado', 'En reparto', 'Entregado', 'Cancelado'];
type BarRow = { label: string; value: number };

function increment(map: Map<string, number>, label: string, amount = 1) {
  map.set(label, (map.get(label) ?? 0) + amount);
}


function rank(map: Map<string, number>, limit: number): BarRow[] {
  return [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es-CL'))
    .slice(0, limit).map(([label, value]) => ({ label, value }));
}

function dashboard(collections: Partial<StateCollections>) {
  const orders = collections.orders ?? [];
  const orderStates = new Map<string, number>();
  const salesByMonth = new Map<string, number>();
  const vendors = new Map<string, number>();
  const delivery = new Map<string, number>();
  const returnReasons = new Map<string, number>();
  const ratings = [0, 0, 0, 0, 0];
  let amount = 0;
  let sales = 0;
  let delivered = 0;
  let unanswered = 0;
  let reviews = 0;
  let stars = 0;

  for (const order of orders) {
    increment(orderStates, order.status || 'Sin estado');
    increment(delivery, order.dispatch?.carrier || ((order.shipping ?? 0) > 0
      ? 'Despacho sin transportista' : 'Retiro con vendedor'));
    if (completed.has(order.status)) delivered++;
    if (cancelled.has(order.status)) continue;
    const total = Number(order.total) || 0;
    amount += total;
    sales++;
    const seller = order.store || order.sellerRut;
    if (seller) increment(vendors, seller, total);
    const month = order.createdAt?.slice(0, 7);
    if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) increment(salesByMonth, month, total);
  }
  for (const row of collections.returns ?? []) increment(returnReasons, row.reason || 'Sin motivo');
  for (const [key, rows] of Object.entries(collections)) {
    if (!Array.isArray(rows)) continue;
    if (key.startsWith('reviews:')) {
      for (const review of rows as Review[]) {
        const rating = Math.round(Number(review.rating));
        if (rating >= 1 && rating <= 5) {
          ratings[rating - 1]++;
          stars += rating;
          reviews++;
        }
      }
    } else if (key.startsWith('questions:')) {
      unanswered += (rows as Question[]).filter((row) => !row.answer?.trim()).length;
    }
  }
  const statusRank = (status: string) => statusOrder.includes(status) ? statusOrder.indexOf(status) : statusOrder.length;
  return {
    orderCount: orders.length,
    userCount: collections.users?.length ?? 0,
    companyCount: collections.companies?.length ?? 0,
    publicationCount: collections.catalog?.length ?? 0,
    amount,
    ticket: sales ? amount / sales : 0,
    deliveryRate: orders.length ? Math.round(100 * delivered / orders.length) : 0,
    reviews,
    average: reviews ? (stars / reviews).toLocaleString('es-CL', { maximumFractionDigits: 1 }) : '—',
    unanswered,
    monthly: [...salesByMonth].sort(([a], [b]) => a.localeCompare(b)).slice(-12)
      .map(([key, value]) => ({ label: months.format(new Date(`${key}-01T00:00:00Z`)), value })),
    sellers: rank(vendors, 5),
    states: [...orderStates].sort(([a], [b]) => statusRank(a) - statusRank(b))
      .map(([label, value]) => ({ label, value })),
    carriers: rank(delivery, 6),
    ratings: ratings.map((value, index) => ({ label: `${index + 1} ★`, value })).reverse(),
    returns: rank(returnReasons, 5),
    recent: [...orders].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') ||
      b.id.localeCompare(a.id, 'es-CL', { numeric: true })).slice(0, 5),
  };
}

function Bars({ title, rows, format = counts.format }: {
  title: string;
  rows: BarRow[];
  format?: (value: number) => string;
}) {
  const maximum = Math.max(1, ...rows.map(({ value }) => value));
  return (
    <Card>
      <SectionTitle title={title} />
      {rows.length === 0 && <Text style={styles.muted}>Sin registros</Text>}
      {rows.map(({ label, value }) => (
        <View key={label} style={styles.barItem}>
          <View style={styles.row}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.value}>{format(value)}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.bar, { width: `${100 * Math.max(0, value) / maximum}%` }]} />
          </View>
        </View>
      ))}
    </Card>
  );
}

export default function AdminDashboardScreen() {
  const { snapshot, loading, refreshing, error, reload, refresh } = useSellerState({ requireAdmin: true });
  const data = useMemo(() => dashboard(snapshot?.collections ?? {}), [snapshot]);
  return (
    <ScreenShell title="Estadísticas generales" subtitle="Administración de Shopping" refreshing={refreshing} onRefresh={refresh}>
      <StateGate loading={loading} error={error} onRetry={reload}>
        <View style={styles.stats}>
          <StatCard label="Usuarios registrados" value={counts.format(data.userCount)} />
          <StatCard label="Empresas registradas" value={counts.format(data.companyCount)} />
        </View>
        <View style={styles.stats}>
          <StatCard label="Pedidos registrados" value={counts.format(data.orderCount)} />
          <StatCard label="Publicaciones" value={counts.format(data.publicationCount)} />
        </View>
        <Card>
          <Text style={styles.muted}>Importe de ventas registradas</Text>
          <Text style={styles.amount}>{money(data.amount)}</Text>
          <Text style={styles.muted}>Ticket promedio {money(data.ticket)}</Text>
        </Card>
        <SectionTitle title="Análisis comercial" />
        <Bars title="Ingresos por mes" rows={data.monthly} format={money} />
        <Bars title="Vendedores con más ingresos" rows={data.sellers} format={money} />
        <SectionTitle title="Operaciones" subtitle={`${data.deliveryRate} % de pedidos entregados o recibidos`} />
        <Bars title="Pedidos por estado" rows={data.states} />
        <Bars title="Entregas por transportista" rows={data.carriers} />
        <SectionTitle title="Calidad" subtitle={`Promedio ${data.average} · ${data.unanswered} preguntas sin respuesta`} />
        <Bars title="Calificaciones" rows={data.reviews ? data.ratings : []} />
        <Bars title="Devoluciones por motivo" rows={data.returns} />
        <Card>
          <SectionTitle title="Pedidos más recientes" />
          {!data.recent.length && <Text style={styles.muted}>Sin pedidos registrados</Text>}
          {data.recent.map((order) => (
            <View key={order.id} style={styles.order}>
              <View style={styles.row}>
                <Text style={styles.label}>#{order.id} · {order.customer}</Text>
                <Text style={styles.value}>{money(order.total)}</Text>
              </View>
              <Text style={styles.muted}>{order.date} · {order.status}</Text>
              <ActionButton label="Ver pedido" variant="ghost" onPress={() => router.push({
                pathname: '/pedidos-vendedor', params: { scope: 'all', orderId: order.id },
              })} />
            </View>
          ))}
          <ActionButton label="Ver todos los pedidos" variant="outline" onPress={() => router.push({
            pathname: '/pedidos-vendedor', params: { scope: 'all' },
          })} />
        </Card>
        <SectionTitle title="Accesos de administración" />
        <ActionButton label="Gestión de usuarios" icon="people-outline" variant="outline" onPress={() => router.push('/admin/usuarios')} />
        <ActionButton label="Empresas registradas" icon="business-outline" variant="outline" onPress={() => router.push('/admin/empresas')} />
        <ActionButton label="Consultar reportes" icon="document-text-outline" variant="outline" onPress={() => router.push('/reportes')} />
      </StateGate>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 9 },
  amount: { color: c.ink, fontSize: 26, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  barItem: { gap: 5, marginTop: 6 },
  track: { height: 7, borderRadius: 5, backgroundColor: c.primarySoft, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 5, backgroundColor: c.primary },
  label: { flex: 1, color: c.ink, fontSize: 13 },
  muted: { color: c.muted, fontSize: 13 },
  value: { color: c.ink, fontWeight: '700', fontSize: 13 },
  order: { gap: 4, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border, paddingTop: 9 },
});
