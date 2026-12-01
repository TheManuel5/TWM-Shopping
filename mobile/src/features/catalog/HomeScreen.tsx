import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import {
  Header,
  Heading,
  Message,
  Page,
  SearchField,
} from "@/components/shopping/ui";
import { ListingCard } from "@/components/shopping/ListingCard";
import { colors as c } from "@/theme/shopping";
import { useCatalog } from "./CatalogProvider";
import { filterCatalog } from "./model";

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const columns = width >= 760 ? 4 : width < 340 ? 1 : 2;
  const { snapshot, loading, error, refresh } = useCatalog();
  const [query, setQuery] = useState("");
  const items = filterCatalog(snapshot?.collections.catalog || [], {
    sort: "rating",
  }).slice(0, 8);
  return (
    <Page>
      <Header
        title="Shopping"
        subtitle="Compra, vende y descubre"
        search={
          <SearchField
            placeholder="Buscar productos y servicios…"
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={() =>
              router.push({ pathname: "/catalogo", params: { q: query } })
            }
          />
        }
      />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={loading && !!snapshot}
            onRefresh={refresh}
            tintColor={c.primary}
          />
        }
        contentContainerStyle={styles.content}
      >
        <View style={styles.hero}>
          <View style={{ flex: 1, gap: 10 }}>
            <Text accessibilityRole="header" style={styles.heroTitle}>
              Todo lo que buscas, más cerca de ti.
            </Text>
            <Text style={styles.heroBody}>
              Productos y servicios de emprendedores.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/catalogo")}
              style={styles.heroButton}
            >
              <Text style={styles.heroButtonText}>Explorar catálogo →</Text>
            </Pressable>
          </View>
          <Image
            source={require("../../../assets/catalog/hero_devices.png")}
            contentFit="contain"
            style={styles.heroImage}
          />
        </View>
        {loading && !snapshot ? (
          <Message
            busy
            title="Preparando tu tienda"
            detail="Estamos cargando el catálogo."
          />
        ) : error ? (
          <Message
            title="No pudimos actualizar la tienda"
            detail={error}
            action="Reintentar"
            onPress={refresh}
          />
        ) : null}
        {snapshot && (
          <>
            <Heading
              action="Ver todos"
              onPress={() => router.push("/catalogo")}
            >
              Para descubrir
            </Heading>
            <View style={styles.grid}>
              {items.map((item) => (
                <View key={item.id} style={{ width: `${100 / columns}%`, padding: 6 }}>
                  <ListingCard item={item} />
                </View>
              ))}
            </View>
            {!items.length && (
              <Message
                title="El catálogo está vacío"
                detail="Las nuevas publicaciones aparecerán aquí."
              />
            )}
            <View style={styles.banner}>
              <Text style={styles.heroTitle}>También hay servicios</Text>
              <Text style={styles.heroBody}>
                Encuentra profesionales para lo que necesitas.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: "/catalogo",
                    params: { type: "Servicio" },
                  })
                }
              >
                <Text style={styles.link}>Explorar servicios →</Text>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </Page>
  );
}
const styles = StyleSheet.create({
  content: {
    width: "100%",
    maxWidth: 1100,
    alignSelf: "center",
    padding: 16,
    paddingBottom: 30,
  },
  hero: {
    backgroundColor: c.primarySoft,
    padding: 20,
    borderRadius: 22,
    flexDirection: "row",
    minHeight: 184,
    alignItems: "center",
    gap: 8,
    overflow: "hidden",
  },
  heroTitle: { color: c.ink, fontSize: 23, lineHeight: 28, fontWeight: "900" },
  heroBody: { fontSize: 12, color: c.muted, lineHeight: 18 },
  heroImage: { width: "35%", height: 126, alignSelf: "center" },
  heroButton: {
    alignSelf: "flex-start",
    backgroundColor: c.primary,
    borderRadius: 20,
    padding: 12,
  },
  heroButtonText: { color: "white", fontWeight: "700", fontSize: 13 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 },
  banner: {
    gap: 12,
    backgroundColor: c.primarySoft,
    padding: 20,
    borderRadius: 18,
    marginTop: 24,
  },
  link: { color: c.primary, fontWeight: "700" },
});
