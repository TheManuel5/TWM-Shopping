import { useEffect } from "react";
import { Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { DetailTabBar } from "@/components/shopping/DetailTabBar";
import { AuthProvider, useAuth } from "@/features/auth/AuthProvider";
import { CatalogProvider, useCatalog } from "@/features/catalog/CatalogProvider";

function CatalogAuthBridge() {
  const { registerCatalogRefresh } = useAuth();
  const { refresh } = useCatalog();

  useEffect(() => {
    registerCatalogRefresh(refresh);
    return () => registerCatalogRefresh(null);
  }, [refresh, registerCatalogRefresh]);

  return null;
}

export default function RootLayout() {
  const path = usePathname();
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <CatalogProvider>
          <CatalogAuthBridge />
          <StatusBar style={path === "/" ? "light" : "dark"} />
          <View style={{ flex: 1 }}>
            <Stack screenOptions={{ headerShown: false }} />
            <DetailTabBar />
          </View>
        </CatalogProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
