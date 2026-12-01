import { useState } from 'react';
import { Link, router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useCatalog } from '@/features/catalog/CatalogProvider';
import { list, openProductThread, request, type Order, type Profile, type Thread } from '../api';
import { Action, LoadStatus, Screen, styles, useData, violet } from '../ui';

const filters = ['Todos', 'No leídos', 'Pedidos'] as const;

async function loadInbox() {
    const [profile, threads, orders] = await Promise.all([
        request<Profile>('/auth/me'),
        list<Thread>('conversaciones'),
        list<Order>('pedidos'),
    ]);
    return { profile, threads: threads.items, orders: orders.items };
}

export default function InboxScreen() {
    const { productId } = useLocalSearchParams<{ productId?: string }>();
    const { snapshot, loading: loadingCatalog } = useCatalog();
    const query = useData(loadInbox);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<(typeof filters)[number]>('Todos');
    const [visibleCount, setVisibleCount] = useState(20);
    const [opening, setOpening] = useState(false);
    const [openError, setOpenError] = useState('');
    const product = snapshot?.collections.catalog.find((row) => row.id === productId);
    const customerRut = query.data?.profile.rut;

    async function startConversation() {
        if (!product || !customerRut || opening) return;
        setOpening(true);
        setOpenError('');
        try {
            const id = await openProductThread(product, customerRut);
            router.push({ pathname: '/mensajes/[id]', params: { id } });
        } catch (cause) {
            setOpenError(cause instanceof Error ? cause.message : 'No se pudo abrir el chat.');
        } finally {
            setOpening(false);
        }
    }

    const visible = (query.data?.threads ?? []).flatMap((thread) => {
        const name = query.data?.profile.rut === thread.sellerRut
            ? thread.customerName : thread.name;
        const matchesText = `${name} ${thread.lastMsg}`.toLowerCase()
            .includes(search.trim().toLowerCase());
        const hasOrder = query.data?.orders.some(
            (order) =>
                order.customerRut === thread.customerRut &&
                order.sellerRut === thread.sellerRut,
        ) ?? false;
        if (!matchesText || (filter === 'No leídos' && !thread.unread)
            || (filter === 'Pedidos' && !hasOrder)) return [];

        return [{ ...thread, displayName: name }];
    });
    const displayedThreads = visible.slice(0, visibleCount);

    return (
        <Screen title="Mensajes">
            {productId && (
                <View style={styles.card}>
                    <Text style={styles.strong}>{product?.nombre || 'Contactar al vendedor'}</Text>
                    {product ? (
                        <>
                            <Text style={styles.secondary}>{product.vendedor}</Text>
                            {customerRut === product.ownerRut ? (
                                <Text style={styles.secondary}>Esta publicación pertenece a tu cuenta.</Text>
                            ) : (
                                <Action
                                    label={opening ? 'Abriendo conversación…' : 'Abrir conversación'}
                                    active
                                    disabled={!customerRut || opening}
                                    onPress={() => void startConversation()}
                                />
                            )}
                        </>
                    ) : (
                        <Text style={styles.secondary}>
                            {loadingCatalog ? 'Cargando publicación…' : 'La publicación ya no está disponible.'}
                        </Text>
                    )}
                    {openError ? <Text accessibilityLiveRegion="polite" style={styles.error}>{openError}</Text> : null}
                </View>
            )}
            <View style={inbox.intro}>
                <Text style={inbox.heading}>Tus conversaciones</Text>
                <Text style={styles.secondary}>
                    Habla directamente sobre tus pedidos y productos.
                </Text>
            </View>

            <View style={inbox.searchBox}>
                <Ionicons name="search-outline" size={19} color="#77768A" />
                <TextInput
                    accessibilityLabel="Buscar conversaciones"
                    placeholder="Buscar conversaciones"
                    placeholderTextColor="#8A8DA0"
                    value={search}
                    onChangeText={(value) => {
                        setSearch(value);
                        setVisibleCount(20);
                    }}
                    style={inbox.searchInput}
                    returnKeyType="search"
                />
                {search ? (
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Limpiar búsqueda"
                        onPress={() => {
                            setSearch('');
                            setVisibleCount(20);
                        }}
                        hitSlop={8}
                    >
                        <Ionicons name="close-circle" size={19} color="#8A8DA0" />
                    </Pressable>
                ) : null}
            </View>

            <View style={inbox.filterGroup}>
                {filters.map((label) => {
                    const selected = filter === label;
                    return (
                        <Pressable
                            key={label}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            onPress={() => {
                                setFilter(label);
                                setVisibleCount(20);
                            }}
                            style={({ pressed }) => [
                                inbox.filterTab,
                                selected && inbox.filterTabSelected,
                                pressed && inbox.pressedFilter,
                            ]}
                        >
                            <Text
                                numberOfLines={1}
                                style={[inbox.filterTabText, selected && inbox.filterTabTextSelected]}
                            >
                                {label}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
            <LoadStatus {...query} />
            {!query.loading && !query.error ? (
                <View style={inbox.listHeader}>
                    <Text style={inbox.listTitle}>Recientes</Text>
                    <Text style={inbox.count}>
                        {visible.length} {visible.length === 1 ? 'chat' : 'chats'}
                    </Text>
                </View>
            ) : null}
            {!query.loading && !query.error && visible.length === 0 ? (
                <View style={inbox.emptyState}>
                    <View style={inbox.emptyIcon}>
                        <Ionicons
                            name={search || filter !== 'Todos' ? 'search-outline' : 'chatbubbles-outline'}
                            size={26}
                            color={violet}
                        />
                    </View>
                    <Text style={inbox.emptyTitle}>
                        {search || filter !== 'Todos' ? 'No encontramos chats' : 'Aún no tienes conversaciones'}
                    </Text>
                    <Text style={inbox.emptyText}>
                        {search || filter !== 'Todos'
                            ? 'Prueba con otra búsqueda o cambia el filtro.'
                            : 'Cuando te escriban, tus conversaciones aparecerán aquí.'}
                    </Text>
                </View>
            ) : null}
            {!query.loading && !query.error && displayedThreads.length > 0 ? (
                <View style={inbox.threadList}>
                    {displayedThreads.map((thread, index) => (
                        <Link
                            key={thread.id}
                            href={{ pathname: '/mensajes/[id]', params: { id: thread.id } }}
                            asChild
                        >
                            <Pressable
                                accessibilityLabel={`${thread.displayName}. ${thread.lastMsg}`}
                                style={StyleSheet.flatten([
                                    inbox.threadCard,
                                    thread.unread > 0 && inbox.unreadCard,
                                    index < displayedThreads.length - 1 && inbox.threadDivider,
                                ])}
                            >
                                <View style={inbox.avatar}>
                                    <Text style={inbox.avatarText}>
                                        {getInitials(thread.displayName)}
                                    </Text>
                                </View>
                                <View style={inbox.threadContent}>
                                    <Text style={inbox.threadTitle} numberOfLines={1}>
                                        {thread.displayName}
                                    </Text>
                                    <Text style={inbox.preview} numberOfLines={1}>
                                        {thread.lastMsg || 'Abre la conversación para ver los mensajes'}
                                    </Text>
                                </View>
                                {thread.unread > 0 ? (
                                    <View style={inbox.unreadBadge}>
                                        <Text style={inbox.unreadText}>
                                            {thread.unread > 99 ? '99+' : thread.unread}
                                        </Text>
                                    </View>
                                ) : null}
                            </Pressable>
                        </Link>
                    ))}
                </View>
            ) : null}
            {!query.loading && !query.error && visibleCount < visible.length && (
                <Action
                    label={`Ver más (${Math.min(20, visible.length - visibleCount)} de ${visible.length - visibleCount} restantes)`}
                    onPress={() => setVisibleCount((n) => n + 20)}
                />
            )}
        </Screen>
    );
}

function getInitials(name: string) {
    const words = name
        .trim()
        .split(/\s+/)
        .filter((word) => /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(word));

    return words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('') || '?';
}

const inbox = StyleSheet.create({
    intro: { gap: 5, marginBottom: 2 },
    heading: { color: '#030C2E', fontSize: 18, fontWeight: '800' },
    searchBox: {
        minHeight: 50,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: '#E5E1EF',
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
    },
    searchInput: { flex: 1, minWidth: 0, paddingVertical: 12, color: '#030C2E' },
    filterGroup: {
        flexDirection: 'row',
        gap: 3,
        padding: 4,
        borderWidth: 1,
        borderColor: '#E6E0F5',
        borderRadius: 16,
        backgroundColor: '#F0ECFF',
    },
    filterTab: {
        flex: 1,
        minWidth: 0,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 5,
        borderRadius: 12,
    },
    filterTabSelected: {
        backgroundColor: violet,
        shadowColor: '#39218F',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.18,
        shadowRadius: 4,
        elevation: 2,
    },
    filterTabText: { color: '#625D78', fontSize: 12, fontWeight: '700' },
    filterTabTextSelected: { color: '#FFFFFF' },
    pressedFilter: { opacity: 0.78 },
    listHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 4,
    },
    listTitle: { color: '#030C2E', fontSize: 16, fontWeight: '800' },
    count: { color: '#77768A', fontSize: 12, fontWeight: '600' },
    threadList: {
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#EEEAF5',
        borderRadius: 18,
        backgroundColor: '#FFFFFF',
    },
    threadCard: {
        minHeight: 76,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: '#FFFFFF',
    },
    unreadCard: { backgroundColor: '#FCFAFF' },
    threadDivider: { borderBottomWidth: 1, borderBottomColor: '#F1EEF5' },
    avatar: {
        width: 46,
        height: 46,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 23,
        backgroundColor: violet,
    },
    avatarText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
    threadContent: { flex: 1, minWidth: 0, gap: 4 },
    threadTitle: { color: '#030C2E', fontSize: 15, fontWeight: '800' },
    preview: { color: '#77768A', fontSize: 12, lineHeight: 17 },
    unreadBadge: {
        minWidth: 22,
        height: 22,
        paddingHorizontal: 6,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 11,
        backgroundColor: violet,
    },
    unreadText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
    emptyState: {
        alignItems: 'center',
        gap: 9,
        padding: 24,
        borderWidth: 1,
        borderColor: '#EEEAF5',
        borderRadius: 18,
        backgroundColor: '#FFFFFF',
    },
    emptyIcon: {
        width: 54,
        height: 54,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 27,
        backgroundColor: '#F0ECFF',
    },
    emptyTitle: { color: '#030C2E', fontSize: 15, fontWeight: '800', textAlign: 'center' },
    emptyText: { color: '#77768A', fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
