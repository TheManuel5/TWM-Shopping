import { AuthGuard } from '@/features/auth/AuthGuard';
import { useCallback, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Text, TextInput, View } from 'react-native';
import { list, request, save, type Order, type Profile } from '../features/sales/api';
import { Action, clp, LoadStatus, Screen, styles, useData } from '../features/sales/ui';

const nextStatus: Record<string, string> = {
    'En preparación': 'Enviado',
    Enviado: 'Entregado',
};

async function loadOrders(global: boolean) {
    const profile = await request<Profile>('/auth/me');
    if (!profile.canSell && !profile.canAdmin) throw new Error('Se requiere una cuenta de vendedor.');
    const result = await list<Order>('pedidos');
    if (global && profile.canAdmin) return result.items;
    return result.items.filter((order) => order.sellerRut === profile.rut);
}

function SellerOrdersContent() {
    const { scope, orderId } = useLocalSearchParams<{ scope?: string; orderId?: string }>();
    const load = useCallback(() => loadOrders(scope === 'all'), [scope]);
    const query = useData(load);
    const [search, setSearch] = useState(orderId ?? '');
    const [status, setStatus] = useState('Todos');
    const [visibleCount, setVisibleCount] = useState(20);
    const [selected, setSelected] = useState(orderId ?? '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const orders = query.data ?? [];
    const states = ['Todos', ...new Set(orders.map((order) => order.status))];

    async function update(order: Order) {
        if (saving || !nextStatus[order.status]) return;
        setSaving(true);
        setError('');
        try {
            const current = await request<{ revision: number; item: Order }>(
                `/pedidos/${encodeURIComponent(order.id)}`,
            );
            const next = nextStatus[current.item.status];
            if (!next || current.item.status !== order.status) {
                throw new Error('El estado cambió. Actualiza la lista antes de continuar.');
            }
            await save('pedidos', current.revision, { ...current.item, status: next }, order.id);
            await query.reload();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'No se pudo actualizar el pedido.');
        } finally {
            setSaving(false);
        }
    }

    const visible = orders.filter((order) =>
        (status === 'Todos' || order.status === status)
        && `${order.id} ${order.customer}`.toLowerCase().includes(search.trim().toLowerCase()));

    return (
        <Screen title="Gestión de pedidos">
            <TextInput
                placeholder="N.º de pedido o cliente" accessibilityLabel="Buscar pedidos"
                value={search}
                onChangeText={(value) => {
                    setSearch(value);
                    setVisibleCount(20);
                }}
                style={styles.input}
            />
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
                {states.map((value) => (
                    <Action
                        key={value}
                        label={value}
                        active={value === status}
                        onPress={() => {
                            setStatus(value);
                            setVisibleCount(20);
                        }}
                    />
                ))}
            </View>
            <LoadStatus {...query} />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {!query.loading && !query.error && (
                <Text style={styles.secondary}>
                    Mostrando {Math.min(visibleCount, visible.length)} de {visible.length} pedidos
                </Text>
            )}
            {!query.loading && !query.error && visible.slice(0, visibleCount).map((order) => (
                <View key={order.id} style={styles.card}>
                    <Text style={styles.strong}>#{order.id} · {order.status}</Text>
                    <Text>{order.customer} · {order.date}</Text>
                    <Text style={styles.strong}>{clp.format(order.total)}</Text>
                    <Action label={selected === order.id ? 'Cerrar detalle' : 'Ver pedido'}
                        onPress={() => setSelected(selected === order.id ? '' : order.id)} />
                    {selected === order.id && (
                        <>
                            <Text>{order.dispatch
                                ? `${order.dispatch.carrier} · ${order.dispatch.tracking || 'Sin seguimiento'}`
                                : 'Sin despacho asociado'}</Text>
                            {nextStatus[order.status] && (
                                <Action label={`Cambiar a ${nextStatus[order.status]}`}
                                    onPress={() => update(order)} active disabled={saving} />
                            )}
                        </>
                    )}
                </View>
            ))}
            {!query.loading && !query.error && visibleCount < visible.length && (
                <Action
                    label={`Ver más (${Math.min(20, visible.length - visibleCount)} de ${visible.length - visibleCount} restantes)`}
                    onPress={() => setVisibleCount((n) => n + 20)}
                />
            )}
        </Screen>
    );
}

export default function SellerOrdersScreen() {
    return (
        <AuthGuard requireSeller screenTitle="Gestión de pedidos">
            <SellerOrdersContent />
        </AuthGuard>
    );
}
