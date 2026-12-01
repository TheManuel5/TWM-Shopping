import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors as c } from "@/theme/shopping";

export function Button({
  title,
  onPress,
  outline,
  disabled,
}: {
  title: string;
  onPress: () => void;
  outline?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        outline && s.outline,
        (pressed || disabled) && { opacity: 0.55 },
      ]}
    >
      <Text style={[s.buttonText, outline && { color: c.primary }]}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Chip({
  title,
  active,
  onPress,
}: {
  title: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={[s.chip, active && s.activeChip]}
    >
      <Text
        style={{
          fontSize: 12,
          fontWeight: "600",
          color: active ? c.primary : c.muted,
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function SearchField({ onSearch, ...props }: TextInputProps & { onSearch?: () => void }) {
  return (
    <View style={[s.search, s.headerContent]}>
      <Ionicons name="search-outline" color={c.muted} size={20} />
      <TextInput
        accessibilityLabel={props.placeholder || "Buscar"}
        placeholderTextColor={c.muted}
        {...props}
        style={s.input}
      />
      {onSearch && (
        <Pressable accessibilityRole="button" onPress={onSearch} style={s.searchButton}>
          <Text style={s.searchButtonText}>Buscar</Text>
        </Pressable>
      )}
    </View>
  );
}
export function Heading({
  children,
  action,
  onPress,
}: {
  children: ReactNode;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={s.heading}>
      <Text style={s.h2}>{children}</Text>
      {action && (
        <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10}>
          <Text style={s.link}>{action} →</Text>
        </Pressable>
      )}
    </View>
  );
}
export function Header({
  title,
  subtitle,
  back,
  search,
  onBack,
  storefront,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  search?: ReactNode;
  onBack?: () => void;
  storefront?: boolean;
}) {
  return (
    <View style={[s.header, storefront && s.storefront]}>
      <View style={[s.headerLine, s.headerContent]}>
        {back && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver"
            hitSlop={12}
            onPress={
              onBack ||
              (() => (router.canGoBack() ? router.back() : router.replace("/")))
            }
          >
            <Ionicons name="chevron-back" size={27} color="white" />
          </Pressable>
        )}
        {!back && (
          <View style={[s.logo, storefront && s.storefrontLogo]}>
            <Ionicons name="bag-handle-outline" size={25} color="white" />
          </View>
        )}
        <View style={{ flex: 1 }}>
          {subtitle && <Text style={s.subtitle}>{subtitle}</Text>}
          <Text accessibilityRole="header" numberOfLines={2} style={s.headerTitle}>{title}</Text>
        </View>
        {storefront && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mis favoritos"
            onPress={() => router.push({ pathname: "/purchases", params: { tab: "favorites" } })}
            style={s.headerAction}
          >
            <Ionicons name="heart-outline" color="white" size={23} />
          </Pressable>
        )}
        {!back && <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notificaciones"
          onPress={() => router.push("/notificaciones")}
          hitSlop={storefront ? undefined : 12}
          style={storefront ? s.headerAction : undefined}
        >
          <Ionicons name="notifications-outline" color="white" size={22} />
        </Pressable>}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Carrito"
          onPress={() => router.push("/carrito")}
          hitSlop={storefront ? undefined : 12}
          style={storefront ? s.headerAction : undefined}
        >
          <Ionicons name="cart-outline" color="white" size={24} />
        </Pressable>
      </View>
      {search}
    </View>
  );
}
export function Page({ children, storefront }: { children: ReactNode; storefront?: boolean }) {
  return (
    <SafeAreaView edges={["top"]} style={[s.page, storefront && s.storefrontPage]}>
      {children}
    </SafeAreaView>
  );
}
export function Message({
  title,
  detail,
  action,
  onPress,
  busy,
}: {
  title: string;
  detail?: string;
  action?: string;
  onPress?: () => void;
  busy?: boolean;
}) {
  return (
    <View style={s.message}>
      {busy ? (
        <ActivityIndicator size="large" color={c.primary} />
      ) : (
        <Text style={s.messageIcon}>◇</Text>
      )}
      <Text style={s.h2}>{title}</Text>
      {detail && <Text style={s.body}>{detail}</Text>}
      {action && onPress && <Button title={action} onPress={onPress} />}
    </View>
  );
}
export function ModuleEntry({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Page>
      <Header title={title} />
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <Message
          title={title}
          detail={description}
          action="Explorar catálogo"
          onPress={() => router.push("/catalogo")}
        />
      </ScrollView>
    </Page>
  );
}
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.surface },
  storefrontPage: { backgroundColor: c.ink },
  storefront: {
    backgroundColor: c.ink,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderBottomWidth: 3,
    borderBottomColor: c.primary,
    paddingHorizontal: 14,
  },
  storefrontLogo: { backgroundColor: c.primary },
  headerAction: { width: 38, minHeight: 44, alignItems: "center", justifyContent: "center" },
  header: {
    backgroundColor: c.primary,
    padding: 18,
    gap: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerLine: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerContent: { width: "100%", maxWidth: 1068, alignSelf: "center" },
  logo: {
    backgroundColor: "#FFFFFF30",
    width: 34,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: { fontSize: 23, color: "white", fontWeight: "900" },
  headerTitle: { fontSize: 20, fontWeight: "800", color: "white" },
  subtitle: { fontSize: 11, color: "#DDD2FF", marginBottom: 3 },
  back: { fontSize: 36, color: "white", lineHeight: 38 },
  account: { color: "white", fontSize: 29 },
  search: {
    backgroundColor: "white",
    borderRadius: 14,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: c.border,
    minHeight: 46,
  },
  input: { flex: 1, minWidth: 0, paddingVertical: 11, color: c.ink, fontSize: 14 },
  searchButton: {
    backgroundColor: c.primary, borderRadius: 9, paddingHorizontal: 12,
    minHeight: 36, justifyContent: "center",
  },
  searchButtonText: { color: c.surface, fontSize: 13, fontWeight: "800" },
  button: {
    backgroundColor: c.primary,
    borderRadius: 13,
    paddingHorizontal: 18,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "white", fontWeight: "700", fontSize: 13 },
  outline: { backgroundColor: "white", borderWidth: 1, borderColor: c.primary },
  chip: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "white",
  },
  activeChip: { backgroundColor: c.primarySoft, borderColor: c.primary },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginVertical: 18,
  },
  h2: { fontSize: 18, fontWeight: "800", color: c.ink },
  link: { fontSize: 12, fontWeight: "700", color: c.primary },
  body: { color: c.muted, fontSize: 14, lineHeight: 22 },
  message: { padding: 25, alignItems: "center", gap: 16 },
  messageIcon: { fontSize: 45, color: c.primary },
});
