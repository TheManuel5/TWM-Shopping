import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors as c } from '@/theme/shopping';
import { useAuth } from './AuthProvider';

interface AuthGuardProps {
  children: ReactNode;
  requireSeller?: boolean;
  requireAdmin?: boolean;
  screenTitle?: string;
}

export function AuthGuard({
  children,
  requireSeller = false,
  requireAdmin = false,
  screenTitle = 'Pantalla protegida',
}: AuthGuardProps) {
  const { status, user, error, refreshSession } = useAuth();

  if (status === 'loading') {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.card}>
          <ActivityIndicator size="large" color={c.primary} />
          <Text style={styles.title}>Verificando sesión…</Text>
          <Text style={styles.subtitle}>
            Comprobando tu acceso con el servidor de Shopping.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (status !== 'authenticated' || !user) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="lock-closed-outline" size={28} color={c.primary} />
          </View>
          <Text style={styles.badge}>SESIÓN REQUERIDA</Text>
          <Text style={styles.title}>{screenTitle}</Text>
          <Text style={styles.subtitle}>
            {error ||
              'Debes iniciar sesión en Shopping para acceder a esta pantalla.'}
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/login')}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.primaryBtnText}>Iniciar sesión</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/registro')}
            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
          >
            <Text style={styles.outlineBtnText}>Crear cuenta</Text>
          </Pressable>

          <View style={styles.linkRow}>
            <Pressable onPress={() => router.push('/cuenta')} hitSlop={10}>
              <Text style={styles.linkText}>Configurar servidor</Text>
            </Pressable>
            <Text style={styles.dot}>·</Text>
            <Pressable onPress={() => void refreshSession()} hitSlop={10}>
              <Text style={styles.linkText}>Reintentar</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (requireAdmin && !user.canAdmin) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.card}>
          <View style={[styles.iconCircle, { backgroundColor: '#FDECEE' }]}>
            <Ionicons name="shield-outline" size={28} color={c.danger} />
          </View>
          <Text style={styles.title}>Acceso restringido</Text>
          <Text style={styles.subtitle}>
            Tu cuenta ({user.rut}) no tiene permisos de administrador.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/cuenta')}
            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
          >
            <Text style={styles.outlineBtnText}>Volver a Mi cuenta</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (requireSeller && !user.canSell && !user.canAdmin) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.card}>
          <View style={[styles.iconCircle, { backgroundColor: '#FDECEE' }]}>
            <Ionicons name="storefront-outline" size={28} color={c.danger} />
          </View>
          <Text style={styles.title}>Cuenta de vendedor requerida</Text>
          <Text style={styles.subtitle}>
            Tu sesión actual ({user.rut}) es de comprador y no tiene habilitada la tienda de vendedor.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/cuenta')}
            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
          >
            <Text style={styles.outlineBtnText}>Ir a Mi cuenta</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.background,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.border,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: c.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: c.primary,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: c.ink,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: c.muted,
    textAlign: 'center',
    marginBottom: 6,
  },
  primaryBtn: {
    width: '100%',
    height: 48,
    borderRadius: 12,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  outlineBtn: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.primary,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {
    color: c.primary,
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.72,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.primary,
  },
  dot: {
    color: c.muted,
  },
});
