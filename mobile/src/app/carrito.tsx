import { useLocalSearchParams } from "expo-router";
import { AuthGuard } from "@/features/auth/AuthGuard";
import PurchasesScreen, {
  type PurchasesSubScreen,
} from "@/features/purchases/purchases-screen";

const ALLOWED_SCREENS: PurchasesSubScreen[] = [
  "home",
  "cart",
  "favorites",
  "orders",
  "returns",
  "quotes",
  "profile",
  "addresses",
];

export default function CartRoute() {
  const params = useLocalSearchParams<{
    productId?: string;
    sku?: string;
    quantity?: string;
    tab?: string;
  }>();

  const requestedTab = ALLOWED_SCREENS.includes(params.tab as PurchasesSubScreen)
    ? (params.tab as PurchasesSubScreen)
    : "cart";
  const parsedQty = Number(params.quantity);

  return (
    <AuthGuard screenTitle="Mi carrito">
      <PurchasesScreen
        initialScreen={requestedTab}
        incomingProductId={params.productId || undefined}
        incomingSku={params.sku || undefined}
        incomingQuantity={Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : undefined}
      />
    </AuthGuard>
  );
}
