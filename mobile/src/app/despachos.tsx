import { AuthGuard } from '@/features/auth/AuthGuard';
import { commitStateTransaction, fetchPurchasesState } from '@/features/purchases/services/purchasesApi';
import { normalizeGeography, sameGeographyId } from '@/services/api/geography';
import { OptionPickerModal } from '@/features/publishing/ui';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import {
    deleteRate,
    list,
    request,
    save,
    type Order,
    type Profile,
} from '../features/sales/api';
import {
    Action,
    clp,
    LoadStatus,
    Screen,
    styles,
    useData,
} from '../features/sales/ui';

type Zone = {
    id: string | number;
    ownerRut: string;
    region: string;
    provincia: string;
    comuna: string;
    communeId?: number | string;
    rate: number;
};
type ShippingMethod = 'zona' | 'volumen';

type ZoneForm = {
    regionId: string;
    region: string;
    provinceId: string;
    provincia: string;
    communeId: string;
    comuna: string;
    rate: string;
};

const emptyForm: ZoneForm = {
    regionId: '',
    region: '',
    provinceId: '',
    provincia: '',
    communeId: '',
    comuna: '',
    rate: '',
};

const packageFields = [
    { key: 'weight', label: 'Peso real (g)' },
    { key: 'width', label: 'Ancho (cm)' },
    { key: 'height', label: 'Alto (cm)' },
    { key: 'depth', label: 'Fondo (cm)' },
] as const;

async function loadShipping() {
    const profile = await request<Profile>('/auth/me');
    if (!profile.canSell) {
        throw new Error('Se requiere una cuenta de vendedor.');
    }

    const snapshot = await fetchPurchasesState();
    const { zones, orders, shippingMethod } = snapshot.collections;
    const geography = normalizeGeography(snapshot.collections.geography);

    return {
        rut: profile.rut,
        revision: snapshot.revision,
        shippingMethod: shippingMethod === 'zona' || shippingMethod === 'volumen'
            ? shippingMethod : null,
        zones: (Array.isArray(zones) ? zones as Zone[] : []).filter((zone) => zone.ownerRut === profile.rut),
        geography,
        orders: (Array.isArray(orders) ? orders as Order[] : []).filter(
            (order) => order.sellerRut === profile.rut && order.dispatch !== null,
        ),
    };
}

function ShippingContent() {
    const query = useData(loadShipping);
    const [tab, setTab] = useState<'Seguimiento' | 'Tarifas'>('Tarifas');
    const [visibleOrders, setVisibleOrders] = useState(20);
    const [visibleZones, setVisibleZones] = useState(20);
    const [editor, setEditor] = useState<Zone | 'new' | null>(null);
    const [form, setForm] = useState<ZoneForm>(emptyForm);
    const [zoneToDelete, setZoneToDelete] = useState<Zone | null>(null);
    const [saving, setSaving] = useState(false);
    const [methodNotice, setMethodNotice] = useState('');
    const [error, setError] = useState('');

    const [method, setMethod] = useState<'comuna' | 'dimensiones'>('comuna');
    const [destination, setDestination] = useState('');
    const [parcel, setParcel] = useState({
        weight: '', width: '', height: '', depth: '',
    });

    const geography = query.data?.geography ?? normalizeGeography(null);
    const regionOptions = geography.regions.map((region) => ({ label: region.nombre, value: String(region.id) }));
    const selectedRegion = geography.regions.find((region) => String(region.id) === form.regionId);
    const provincesForRegion = geography.provinces.filter((province) =>
        sameGeographyId(province.id_region, selectedRegion?.id));
    const provinceOptions = provincesForRegion.map((province) => ({ label: province.nombre, value: String(province.id) }));
    const selectedProvince = provincesForRegion.find((province) => String(province.id) === form.provinceId);
    const communesForProvince = geography.communes.filter((commune) =>
        sameGeographyId(commune.id_provincia, selectedProvince?.id));
    const communeOptions = communesForProvince.map((commune) => ({ label: commune.nombre, value: String(commune.id) }));
    const selectedCommune = communesForProvince.find((commune) => String(commune.id) === form.communeId);
    const zoneEstimate = query.data?.zones.find((zone) => String(zone.id) === destination);

    const [weight, width, height, depth] = packageFields.map(({ key }) =>
        Number(parcel[key].trim().replace(',', '.')),
    );
    const volume = width * height * depth;
    const validParcel = [weight, width, height, depth, volume].every(
        (value) => Number.isFinite(value) && value > 0,
    );

    const volumetricKg = volume / 5000;
    // Misma fórmula de estimación por dimensiones que usa la web.
    const dimensionalEstimate = Math.round(2000 + volume * 0.25);

    function openEditor(zone?: Zone) {
        setError('');
        setEditor(zone ?? 'new');
        if (!zone) {
            setForm(emptyForm);
            return;
        }
        const region = geography.regions.find((item) => item.nombre === zone.region);
        const province = geography.provinces.find((item) => item.nombre === zone.provincia
            && sameGeographyId(item.id_region, region?.id));
        const commune = geography.communes.find((item) => sameGeographyId(item.id, zone.communeId))
            ?? geography.communes.find((item) => item.nombre === zone.comuna
                && sameGeographyId(item.id_provincia, province?.id));
        setForm({
            regionId: region ? String(region.id) : '',
            region: region?.nombre ?? zone.region,
            provinceId: province ? String(province.id) : '',
            provincia: province?.nombre ?? zone.provincia,
            communeId: commune ? String(commune.id) : '',
            comuna: commune?.nombre ?? zone.comuna,
            rate: String(zone.rate),
        });
    }

    async function saveZone() {
        if (!editor || saving || !query.data) return;

        const region = selectedRegion?.nombre ?? '';
        const provincia = selectedProvince?.nombre ?? '';
        const comuna = selectedCommune?.nombre ?? '';
        const rate = Number(form.rate);

        if (!region || !provincia || !comuna || !selectedCommune) {
            setError('Completa la región, la provincia y la comuna.');
            return;
        }
        if (!/^\d+$/.test(form.rate.trim()) || !Number.isSafeInteger(rate)) {
            setError('Escribe una tarifa entera en pesos, desde 0.');
            return;
        }

        setSaving(true);
        setError('');

        try {
            const current = await list<Zone>('tarifas');
            const ownZones = current.items.filter(
                (zone) => zone.ownerRut === query.data?.rut,
            );
            const id = editor === 'new' ? undefined : String(editor.id);
            const fields = { region, provincia, comuna, communeId: selectedCommune.id, rate };

            if (ownZones.some((zone) => String(zone.id) !== id && (zone.communeId
                ? sameGeographyId(zone.communeId, selectedCommune.id)
                : zone.comuna === comuna && zone.provincia === provincia && zone.region === region))) {
                throw new Error('Ya hay una tarifa para esa comuna. Puedes editarla.');
            }

            if (editor === 'new') {
                await save('tarifas', current.revision, fields);
            } else {
                const latest = ownZones.find((zone) => String(zone.id) === id);

                if (!latest || latest.rate !== editor.rate ||
                    latest.comuna !== editor.comuna || latest.region !== editor.region ||
                    latest.provincia !== editor.provincia ||
                    String(latest.communeId ?? '') !== String(editor.communeId ?? '')) {
                    throw new Error('La zona cambió. Recarga la pantalla y selecciónala otra vez.');
                }

                await save('tarifas', current.revision, { ...latest, ...fields }, id);
            }

            setEditor(null);
            await query.reload();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'No se pudo guardar la zona.');
        } finally {
            setSaving(false);
        }
    }

    async function confirmDelete() {
        if (!zoneToDelete || saving || !query.data) return;

        setSaving(true);
        setError('');

        try {
            const current = await list<Zone>('tarifas');
            const latest = current.items.find(
                (zone) => String(zone.id) === String(zoneToDelete.id)
                    && zone.ownerRut === query.data?.rut,
            );

            if (!latest || latest.rate !== zoneToDelete.rate ||
                latest.comuna !== zoneToDelete.comuna || latest.region !== zoneToDelete.region ||
                latest.provincia !== zoneToDelete.provincia ||
                String(latest.communeId ?? '') !== String(zoneToDelete.communeId ?? '')) {
                throw new Error('La zona cambió. Recarga la pantalla y selecciónala otra vez.');
            }

            await deleteRate(latest.id, current.revision);
            setZoneToDelete(null);
            await query.reload();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'No se pudo eliminar la zona.');
        } finally {
            setSaving(false);
        }
    }

    async function saveShippingMethod(method: ShippingMethod) {
        if (!query.data || saving) return;
        setSaving(true);
        setError('');
        setMethodNotice('');
        try {
            await commitStateTransaction(query.data.revision, { shippingMethod: method });
            await query.reload();
            setMethodNotice('Método de envío guardado.');
        } catch (cause) {
            await query.reload();
            setError(cause instanceof Error ? cause.message : 'No se pudo guardar el método.');
        } finally {
            setSaving(false);
        }
    }

    const busy = saving || editor !== null || zoneToDelete !== null;

    return (
        <Screen title="Despachos y costos de envío">
            <View style={styles.row}>
                <Action
                    label="Seguimiento"
                    active={tab === 'Seguimiento'}
                    disabled={busy}
                    onPress={() => setTab('Seguimiento')}
                />
                <Action
                    label="Tarifas"
                    active={tab === 'Tarifas'}
                    disabled={busy}
                    onPress={() => setTab('Tarifas')}
                />
            </View>

            <LoadStatus {...query} />

            {!query.loading && !query.error && tab === 'Seguimiento' && (
                <>
                    {!query.data?.orders.length && (
                        <Text style={styles.secondary}>No hay pedidos con despacho.</Text>
                    )}
                    {!!query.data?.orders.length && (
                        <Text style={styles.secondary}>
                            Mostrando {Math.min(visibleOrders, query.data.orders.length)} de {query.data.orders.length} despachos
                        </Text>
                    )}
                    {query.data?.orders.slice(0, visibleOrders).map((order) => (
                        <View key={order.id} style={styles.card}>
                            <Text style={styles.strong}>Pedido #{order.id}</Text>
                            <Text>{order.customer}</Text>
                            <Text>{order.dispatch?.carrier} · {order.dispatch?.status}</Text>
                            <Text>{order.dispatch?.tracking || 'Sin código de seguimiento'}</Text>
                        </View>
                    ))}
                    {query.data && visibleOrders < query.data.orders.length && (
                        <Action
                            label={`Ver más (${Math.min(20, query.data.orders.length - visibleOrders)} restantes)`}
                            onPress={() => setVisibleOrders((n) => n + 20)}
                        />
                    )}
                </>
            )}

            {!query.loading && !query.error && tab === 'Tarifas' && (
                <>
                    <View style={styles.card}>
                        <Text style={styles.strong}>Método de cálculo en el carrito</Text>
                        <Text style={styles.secondary}>Elige cómo se cobrará el despacho de tus publicaciones.</Text>
                        <View style={[styles.row, { flexWrap: 'wrap' }]}>
                            <Action label="Por zona"
                                active={query.data?.shippingMethod === 'zona'}
                                disabled={busy || query.data?.shippingMethod === 'zona'}
                                onPress={() => void saveShippingMethod('zona')} />
                            <Action label="Por volumen"
                                active={query.data?.shippingMethod !== 'zona'}
                                disabled={busy || query.data?.shippingMethod === 'volumen'}
                                onPress={() => void saveShippingMethod('volumen')} />
                        </View>
                        {methodNotice ? <Text accessibilityLiveRegion="polite" style={styles.secondary}>{methodNotice}</Text> : null}
                    </View>
                    <Text style={styles.strong}>Zonas y tarifas</Text>
                    <Action
                        label="Agregar zona"
                        active
                        disabled={busy}
                        onPress={() => openEditor()}
                    />

                    {!query.data?.zones.length && (
                        <Text style={styles.secondary}>No hay zonas registradas para tu cuenta.</Text>
                    )}
                    {!!query.data?.zones.length && (
                        <Text style={styles.secondary}>
                            Mostrando {Math.min(visibleZones, query.data.zones.length)} de {query.data.zones.length} zonas
                        </Text>
                    )}
                    {query.data?.zones.slice(0, visibleZones).map((zone) => (
                        <View key={zone.id} style={styles.card}>
                            <Text style={styles.strong}>
                                {zone.comuna} · {clp.format(zone.rate)}
                            </Text>
                            <Text style={styles.secondary}>{zone.region} · {zone.provincia}</Text>
                            <View style={[styles.row, { flexWrap: 'wrap' }]}>
                                <Action
                                    label="Editar tarifa"
                                    disabled={busy}
                                    onPress={() => openEditor(zone)}
                                />
                                <Action
                                    label="Eliminar"
                                    disabled={busy}
                                    onPress={() => {
                                        setError('');
                                        setZoneToDelete(zone);
                                    }}
                                />
                            </View>
                        </View>
                    ))}
                    {query.data && visibleZones < query.data.zones.length && (
                        <Action
                            label={`Ver más (${Math.min(20, query.data.zones.length - visibleZones)} restantes)`}
                            onPress={() => setVisibleZones((n) => n + 20)}
                        />
                    )}

                    {editor && (
                        <View style={styles.card}>
                            <Text style={styles.strong}>
                                {editor === 'new' ? 'Nueva zona' : `Editar zona de ${editor.comuna}`}
                            </Text>
                            <OptionPickerModal
                                label="Región"
                                value={form.regionId}
                                options={regionOptions}
                                disabled={saving}
                                onSelect={(value) => {
                                    const region = geography.regions.find((item) => String(item.id) === value);
                                    const province = geography.provinces.find((item) => sameGeographyId(item.id_region, region?.id));
                                    const commune = geography.communes.find((item) => sameGeographyId(item.id_provincia, province?.id));
                                    setForm((previous) => ({
                                        ...previous,
                                        regionId: value,
                                        region: region?.nombre ?? '',
                                        provinceId: province ? String(province.id) : '',
                                        provincia: province?.nombre ?? '',
                                        communeId: commune ? String(commune.id) : '',
                                        comuna: commune?.nombre ?? '',
                                    }));
                                }}
                            />
                            <OptionPickerModal
                                label="Provincia"
                                value={form.provinceId}
                                options={provinceOptions}
                                disabled={saving || !form.regionId}
                                onSelect={(value) => {
                                    const province = provincesForRegion.find((item) => String(item.id) === value);
                                    const commune = geography.communes.find((item) => sameGeographyId(item.id_provincia, province?.id));
                                    setForm((previous) => ({
                                        ...previous,
                                        provinceId: value,
                                        provincia: province?.nombre ?? '',
                                        communeId: commune ? String(commune.id) : '',
                                        comuna: commune?.nombre ?? '',
                                    }));
                                }}
                            />
                            <OptionPickerModal
                                label="Comuna"
                                value={form.communeId}
                                options={communeOptions}
                                disabled={saving || !form.provinceId}
                                onSelect={(value) => {
                                    const commune = communesForProvince.find((item) => String(item.id) === value);
                                    setForm((previous) => ({
                                        ...previous,
                                        communeId: value,
                                        comuna: commune?.nombre ?? '',
                                    }));
                                }}
                            />
                            <TextInput
                                accessibilityLabel="Tarifa en pesos"
                                placeholder="Tarifa en pesos"
                                value={form.rate}
                                editable={!saving}
                                keyboardType="number-pad"
                                onChangeText={(rate) => setForm((previous) => ({ ...previous, rate }))}
                                style={styles.input}
                            />
                            {error ? <Text style={styles.error}>{error}</Text> : null}
                            <View style={[styles.row, { flexWrap: 'wrap' }]}>
                                <Action label="Cancelar" disabled={saving}
                                    onPress={() => setEditor(null)} />
                                <Action label={saving ? 'Guardando…' : 'Guardar zona'}
                                    active disabled={saving} onPress={saveZone} />
                            </View>
                        </View>
                    )}

                    {zoneToDelete && (
                        <View style={styles.card}>
                            <Text style={styles.strong}>
                                ¿Eliminar la tarifa de {zoneToDelete.comuna}?
                            </Text>
                            {error ? <Text style={styles.error}>{error}</Text> : null}
                            <View style={[styles.row, { flexWrap: 'wrap' }]}>
                                <Action label="Cancelar" disabled={saving}
                                    onPress={() => setZoneToDelete(null)} />
                                <Action label={saving ? 'Eliminando…' : 'Confirmar'}
                                    active disabled={saving} onPress={confirmDelete} />
                            </View>
                        </View>
                    )}

                    <View style={styles.card}>
                        <Text style={styles.strong}>Simulador de costo de envío</Text>
                        <View style={[styles.row, { flexWrap: 'wrap' }]}>
                            <Action label="Por comuna" active={method === 'comuna'}
                                onPress={() => setMethod('comuna')} />
                            <Action label="Por dimensiones" active={method === 'dimensiones'}
                                onPress={() => setMethod('dimensiones')} />
                        </View>

                        {method === 'comuna' ? (
                            <>
                                <OptionPickerModal
                                    label="Comuna de destino"
                                    value={destination}
                                    options={(query.data?.zones ?? []).map((zone) => ({
                                        label: [zone.comuna, zone.provincia, zone.region].filter(Boolean).join(' · '),
                                        value: String(zone.id),
                                    }))}
                                    onSelect={setDestination}
                                />
                                {destination.trim() ? (
                                    <Text style={styles.strong}>
                                        {zoneEstimate
                                            ? `Costo estimado: ${clp.format(zoneEstimate.rate)}`
                                            : 'Sin tarifa para esa comuna'}
                                    </Text>
                                ) : null}
                            </>
                        ) : (
                            <>
                                {packageFields.map(({ key, label }) => (
                                    <TextInput
                                        key={key}
                                        accessibilityLabel={label}
                                        placeholder={label}
                                        keyboardType="decimal-pad"
                                        value={parcel[key]}
                                        onChangeText={(value) =>
                                            setParcel((previous) => ({ ...previous, [key]: value }))
                                        }
                                        style={styles.input}
                                    />
                                ))}
                                {validParcel ? (
                                    <>
                                        <Text style={styles.secondary}>
                                            Peso real: {weight / 1000} kg · Peso volumétrico:{' '}
                                            {volumetricKg.toFixed(2)} kg
                                        </Text>
                                        <Text style={styles.strong}>
                                            Costo estimado: {clp.format(dimensionalEstimate)}
                                        </Text>
                                    </>
                                ) : (
                                    <Text style={styles.secondary}>
                                        Ingresa el peso y las tres medidas con valores mayores que cero.
                                    </Text>
                                )}
                            </>
                        )}
                    </View>
                </>
            )}
        </Screen>
    );
}

export default function ShippingScreen() {
    return (
        <AuthGuard requireSeller screenTitle="Despachos y tarifas">
            <ShippingContent />
        </AuthGuard>
    );
}
