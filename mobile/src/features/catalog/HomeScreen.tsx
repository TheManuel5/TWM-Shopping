import { useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { Button, Header, Heading, Message, Page, SearchField } from "@/components/shopping/ui";
import { ListingCard } from "@/components/shopping/ListingCard";
import { colors as c } from "@/theme/shopping";
import { useCatalog } from "./CatalogProvider";
import { discount, filterCatalog } from "./model";
import type { Listing } from "./types";
import { useListingFavorites } from "./useListingFavorites";

const productsRoute = { pathname: "/catalogo", params: { type: "Producto" } } as const;
const servicesRoute = { pathname: "/catalogo", params: { type: "Servicio" } } as const;
const offersRoute = { pathname: "/catalogo", params: { type: "Producto", offer: "1" } } as const;
const PAGE_SIZE = 8;
const quantity = new Intl.NumberFormat("es-CL");

function HomeRail({ title, subtitle, items, columns, href, wishlist }: {
  title: string;
  subtitle: string;
  items: Listing[];
  columns: number;
  href: Href;
  wishlist: ReturnType<typeof useListingFavorites>;
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  if (!items.length) return null;
  return (
    <View style={styles.rail}>
      <View style={styles.railHeading}>
        <Heading action="Ver todo" onPress={() => router.push(href)}>{title}</Heading>
        <Text style={styles.railCopy}>{subtitle}</Text>
      </View>
      <View style={styles.grid}>
        {items.slice(0, visible).map((item) => (
          <View key={item.id} style={{ width: `${100 / columns}%`, padding: 6 }}>
            <ListingCard item={item} favorite={wishlist.favorites.has(item.id)}
              favoriteBusy={wishlist.busy} onFavorite={() => void wishlist.toggle(item)} />
          </View>
        ))}
      </View>
      {visible < items.length && (
        <View style={styles.more}>
          <Button outline title="Ver más" onPress={() => setVisible(visible + PAGE_SIZE)} />
        </View>
      )}
    </View>
  );
}

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const columns = wide ? 4 : width < 340 ? 1 : 2;
  const { snapshot, loading, error, refresh } = useCatalog();
  const wishlist = useListingFavorites();
  const [query, setQuery] = useState("");
  const search = () => router.push({ pathname: "/catalogo", params: { q: query.trim() } });
  const catalog = snapshot?.collections.catalog;
  const home = useMemo(() => {
    const published = (catalog ?? []).filter((row) => row.estado !== "Borrador");
    const services = filterCatalog(published, { type: "Servicio", sort: "rating" });
    const products = filterCatalog(published, { type: "Producto", available: true, sort: "rating" });
    const offers = products
      .filter((row) => discount(row) > 0)
      .sort((a, b) => discount(b) - discount(a));
    return {
      products,
      services,
      offers,
      productCount: published.length - services.length,
      sellerCount: new Set(published.map((row) => row.ownerRut || row.vendedor).filter(Boolean)).size,
    };
  }, [catalog]);
  const stats = [
    ["cube-outline", home.productCount, "Productos"],
    ["build-outline", home.services.length, "Servicios"],
    ["storefront-outline", home.sellerCount, "Vendedores"],
  ] as const;

  return (
    <Page storefront>
      <Header
        title="Shopping"
        storefront
        search={
          <SearchField
            placeholder="¿Qué estás buscando?"
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={search}
            onSearch={search}
          />
        }
      />
      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={loading && !!snapshot} onRefresh={refresh} tintColor={c.primary} />}
        contentContainerStyle={styles.content}
      >
        <View style={[styles.hero, wide && styles.heroWide]}>
          <View style={[styles.heroContent, wide && styles.heroContentWide]}>
            <Text accessibilityRole="header" style={[styles.heroTitle, wide && styles.heroTitleWide]}>
              Todo lo que buscas, en un solo lugar
            </Text>
            <Text style={styles.heroBody}>
              Compra productos y contrata servicios directamente a emprendedores.
            </Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" onPress={() => router.push("/catalogo")} style={styles.heroButton}>
                <Text style={styles.heroButtonText}>Explorar catálogo</Text>
                <Ionicons name="arrow-forward" size={16} color={c.primary} />
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push(servicesRoute)} style={[styles.heroButton, styles.heroOutline]}>
                <Text style={styles.outlineText}>Ver servicios</Text>
              </Pressable>
            </View>
            {snapshot && (
              <View style={styles.stats}>
                {stats.map(([icon, count, label]) => (
                  <View key={label} style={styles.stat}>
                    {wide && <Ionicons name={icon} size={21} color={c.primarySoft} />}
                    <View>
                      <Text style={styles.statValue}>{quantity.format(count)}</Text>
                      <Text style={styles.statLabel}>{label}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
          <Image
            source={require("../../../assets/catalog/hero_devices.png")}
            contentFit="contain"
            style={wide ? styles.heroImageWide : styles.heroImage}
          />
        </View>
        {loading && !snapshot && <Message busy title="Cargando catálogo…" />}
        {error ? <Message title="No pudimos actualizar la tienda" detail={error} action="Reintentar" onPress={refresh} /> : null}
        {wishlist.error ? <Text accessibilityRole="alert" style={styles.error}>{wishlist.error}</Text> : null}
        {snapshot && (
          <>
            <HomeRail title="Ofertas del momento" subtitle="Publicaciones con precio rebajado"
              items={home.offers} columns={columns} href={offersRoute} wishlist={wishlist} />
            <HomeRail title="Productos destacados" subtitle="Los mejor valorados por los compradores"
              items={home.products} columns={columns} href={productsRoute} wishlist={wishlist} />
            <HomeRail title="Servicios" subtitle="Profesionales y emprendedores disponibles"
              items={home.services} columns={columns} href={servicesRoute} wishlist={wishlist} />
            {!home.products.length && !home.services.length && <Message title="No hay publicaciones disponibles" />}
          </>
        )}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  scroll: { backgroundColor: c.background },
  content: { width: "100%", maxWidth: 1100, alignSelf: "center", padding: 16, paddingBottom: 34, gap: 25 },
  hero: {
    backgroundColor: c.primary,
    backgroundImage: "linear-gradient(120deg, #4520C7 0%, #602FF7 55%, #7C4DFF 100%)",
    borderRadius: 22,
    padding: 18,
    gap: 8,
    overflow: "hidden",
  },
  heroWide: { flexDirection: "row", minHeight: 320, alignItems: "center", padding: 36, gap: 28 },
  heroContent: { gap: 12 },
  heroContentWide: { flex: 1, minWidth: 0, gap: 16 },
  heroTitle: { color: "white", fontSize: 28, lineHeight: 32, fontWeight: "900", letterSpacing: -0.65 },
  heroTitleWide: { fontSize: 42, lineHeight: 45 },
  heroBody: { color: "#F1EEFF", fontSize: 14, lineHeight: 21, maxWidth: 420 },
  heroImage: { width: "100%", height: 99 },
  heroImageWide: { width: "44%", height: 220 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  heroButton: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: "white", gap: 7, minHeight: 44, borderRadius: 24, paddingHorizontal: 13,
  },
  heroButtonText: { color: c.primary, fontWeight: "800", fontSize: 13 },
  heroOutline: { backgroundColor: "transparent", borderWidth: 1, borderColor: "#FFFFFFA0" },
  outlineText: { color: "white", fontWeight: "800", fontSize: 13 },
  stats: { flexDirection: "row", gap: 10, marginTop: 4 },
  stat: { flex: 1, flexDirection: "row", alignItems: "center", gap: 7 },
  statLabel: { color: "#F1EEFF", fontSize: 11 },
  statValue: { color: "white", fontWeight: "900", fontSize: 19 },
  rail: { gap: 8 },
  railHeading: { borderLeftWidth: 3, borderLeftColor: c.primary, paddingLeft: 10 },
  railCopy: { color: c.muted, fontSize: 13, paddingTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 },
  more: { alignItems: "center", marginTop: 3 },
  error: { color: c.danger, fontSize: 13 },
});
