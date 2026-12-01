import { useMemo, useRef, useState } from "react";
import { router } from "expo-router";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  buildCartItemFromListing,
  fetchPurchasesState,
  saveWishlistState,
} from "@/features/purchases/services/purchasesApi";
import { useCatalog } from "./CatalogProvider";
import type { Listing } from "./types";

function wishlistIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row: { id?: unknown } | null) =>
    typeof row?.id === "string" ? [row.id] : [],
  );
}

export function useListingFavorites() {
  const { status } = useAuth();
  const { snapshot, refresh } = useCatalog();
  const wishlist = snapshot?.collections.wishlist;
  const favorites = useMemo(() => new Set(wishlistIds(wishlist)), [wishlist]);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle(item: Listing) {
    if (status !== "authenticated") {
      router.push({ pathname: "/login", params: { next: "favorites" } });
      return;
    }
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const fresh = await fetchPurchasesState();
      const catalog = Array.isArray(fresh.collections.catalog)
        ? (fresh.collections.catalog as Listing[])
        : (snapshot?.collections.catalog ?? []);
      const byId = new Map(catalog.map((row) => [row.id, row]));
      const ids = new Set(wishlistIds(fresh.collections.wishlist));
      if (ids.has(item.id)) ids.delete(item.id);
      else {
        if (!byId.has(item.id)) throw new Error("La publicación ya no está disponible.");
        ids.add(item.id);
      }
      const items = [...ids].flatMap((id) => {
        const row = byId.get(id);
        return row ? [buildCartItemFromListing(row)] : [];
      });
      await saveWishlistState(fresh.revision, items, byId);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pudimos actualizar tus favoritos.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { favorites, busy, error, toggle };
}
