import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import {
  AppText,
  MenuRow,
  PrimaryButton,
  SectionTitle,
  purchaseTextScale,
} from '../components/PurchaseUi';

const purple = '#5B32EC';
const muted = '#77768A';

export default function SellerSalesScreen({
  salesCount,
  pendingOrdersCount,
  activeListingsCount,
  pendingQuotesCount,
  onSwitchToBuyer,
}: {
  salesCount: number;
  pendingOrdersCount: number;
  activeListingsCount: number;
  pendingQuotesCount: number;
  onSwitchToBuyer: () => void;
}) {
  return (
    <View style={styles.content}>
      <View style={styles.sectionIntro}>
        <SectionTitle title="Panel de vendedor" />
        <AppText style={styles.storeDescription}>
          Resumen comercial, publicaciones y operaciones de tu tienda desde PostgreSQL.
        </AppText>
      </View>

      <View style={styles.stats}>
        <SellerStat label="Ventas registradas" value={String(salesCount)} />
        <SellerStat label="Pedidos pendientes" value={String(pendingOrdersCount)} />
      </View>
      <View style={styles.stats}>
        <SellerStat label="Publicaciones activas" value={String(activeListingsCount)} />
        <SellerStat label="Cotizaciones por responder" value={String(pendingQuotesCount)} />
      </View>

      <View style={styles.panel}>
        <SectionTitle title="Gestión de vendedor" />
        <MenuRow
          icon="storefront"
          label="Panel completo de vendedor"
          detail="Resumen comercial e inventario"
          onPress={() => router.push('/vendedor')}
        />
        <MenuRow
          icon="receipt-long"
          label="Pedidos recibidos"
          detail={`${pendingOrdersCount} pendientes de gestionar`}
          onPress={() => router.push('/pedidos-vendedor')}
        />
        <MenuRow
          icon="local-shipping"
          label="Despachos y tarifas"
          detail="Configura envíos por comuna"
          onPress={() => router.push('/despachos')}
        />
        <MenuRow
          icon="inventory-2"
          label="Inventario y stock"
          detail="Controla variantes y stock crítico"
          onPress={() => router.push('/vendedor/inventario')}
          last
        />
      </View>

      <View style={styles.note}>
        <MaterialIcons name="info-outline" size={18} color={purple} />
        <AppText style={styles.noteText}>
          El panel muestra los indicadores reales de vendedor asociados a tu RUT.
        </AppText>
      </View>
      <PrimaryButton label="Cambiar a modo comprador" onPress={onSwitchToBuyer} />
    </View>
  );
}

function SellerStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statCard}>
      <AppText style={styles.statValue}>{value}</AppText>
      <AppText style={styles.statLabel}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 13, paddingBottom: 24, backgroundColor: '#FAF9FD' },
  sectionIntro: { gap: 5 },
  storeDescription: { color: muted, fontSize: purchaseTextScale.subtitle, lineHeight: 19 },
  stats: { flexDirection: 'row', gap: 9 },
  statCard: { flex: 1, minHeight: 75, alignItems: 'center', justifyContent: 'center', gap: 5, padding: 8, borderRadius: 13, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EEEAF5' },
  statValue: { color: purple, fontSize: purchaseTextScale.pageTitle, fontWeight: '800' },
  statLabel: { color: muted, fontSize: purchaseTextScale.body, textAlign: 'center' },
  panel: { paddingHorizontal: 14, paddingTop: 12, borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EEEAF5' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 12, borderRadius: 12, backgroundColor: '#F0EDFF' },
  noteText: { flex: 1, color: '#5E5973', fontSize: purchaseTextScale.body, lineHeight: 18 },
});
