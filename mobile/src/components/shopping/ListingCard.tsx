import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { Listing } from "@/features/catalog/types";
import { gallery } from "@/features/catalog/images";
import { discount } from "@/features/catalog/model";
import { colors as c, money } from "@/theme/shopping";

export function openListing(item: Listing) {
  router.push({
    pathname: item.tipo === "Servicio" ? "/servicio/[id]" : "/producto/[id]",
    params: { id: item.id },
  });
}
export function ListingCard({ item, favorite, favoriteBusy, onFavorite }: {
  item: Listing;
  favorite?: boolean;
  favoriteBusy?: boolean;
  onFavorite?: () => void;
}) {
  const photo = gallery(item);
  const offer = discount(item);
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ver ${item.nombre}, ${money(item.precio)}`}
        onPress={() => openListing(item)}
        style={({ pressed }) => [styles.link, pressed && { opacity: 0.7 }]}
      >
        <View style={styles.photo}>
          {photo.sources.length ? (
            <Image
              source={photo.sources[0]}
              style={styles.image}
              contentFit="cover"
              accessibilityLabel={item.nombre}
            />
          ) : (
            <Text style={styles.placeholder}>Sin fotografía</Text>
          )}
          {offer > 0 && <Text style={styles.offer}>−{offer}%</Text>}
        </View>
        {photo.reference && (
          <Text style={styles.reference}>Imagen referencial</Text>
        )}
        <View style={styles.content}>
          <Text style={styles.name} numberOfLines={2}>
            {item.nombre}
          </Text>
          <Text style={styles.vendor} numberOfLines={1}>
            por {item.vendedor}
          </Text>
          <Text style={styles.rating}>
            {item.rating
              ? `★ ${item.rating.toFixed(1)} · ${item.reviews || 0} opiniones`
              : "Sin valoraciones"}
          </Text>
          <Text style={styles.location} numberOfLines={1}>
            {item.comuna || item.categoria}
          </Text>
          <View style={styles.priceRow}>
            <Text style={styles.price}>{money(item.precio)}</Text>
            <View style={styles.arrow} accessible={false}>
              <Ionicons name="arrow-forward" color={c.primary} size={15} />
            </View>
          </View>
        </View>
      </Pressable>
      {onFavorite && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favorite ? `Quitar ${item.nombre} de favoritos` : `Guardar ${item.nombre} en favoritos`}
          accessibilityState={{ selected: favorite, disabled: favoriteBusy }}
          disabled={favoriteBusy}
          onPress={onFavorite}
          style={styles.favorite}
        >
          <Ionicons name={favorite ? "heart" : "heart-outline"} color={c.primary} size={20} />
        </Pressable>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "white",
  },
  link: { flex: 1 },
  favorite: {
    position: "absolute", top: 8, right: 8, width: 42, height: 42,
    borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: c.surface,
  },
  photo: {
    height: 140,
    backgroundColor: c.background,
    justifyContent: "center",
    alignItems: "center",
  },
  image: { width: "100%", height: "100%" },
  placeholder: { color: c.muted, fontSize: 12 },
  reference: { fontSize: 9, color: c.muted, paddingLeft: 10, marginTop: 5 },
  content: { padding: 11, gap: 5, flex: 1 },
  name: { fontSize: 13, fontWeight: "700", color: c.ink, minHeight: 34 },
  vendor: { color: c.muted, fontSize: 10 },
  rating: { fontSize: 10, color: "#986000" },
  price: { fontSize: 18, fontWeight: "800", color: c.ink, flexShrink: 1 },
  location: { fontSize: 10, color: c.primary },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: "auto",
    paddingTop: 5,
    gap: 4,
  },
  arrow: {
    backgroundColor: c.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  offer: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: c.primary,
    color: "white",
    padding: 5,
    borderRadius: 6,
    fontSize: 11,
  },
});
