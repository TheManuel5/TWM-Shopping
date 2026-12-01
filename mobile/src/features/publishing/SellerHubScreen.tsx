import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/features/auth/AuthProvider';
import { getSessionProfile } from './api';
import {
  palette,
  ScreenShell,
  SectionTitle,
  styles as uiStyles,
} from './ui';

type ModuleRoute = {
  title: string;
  description: string;
  route: Href;
  icon: keyof typeof Ionicons.glyphMap;
};

const SELLER_ROUTES: ModuleRoute[] = [
  {
    title: 'Mi empresa',
    description: 'Consulta y edita los datos de tu tienda.',
    route: '/vendedor/empresa',
    icon: 'business-outline',
  },
  {
    title: 'Panel de control',
    description: 'KPIs mensuales, gráfico de ventas diarias y alertas de tienda.',
    route: '/vendedor/panel',
    icon: 'bar-chart-outline',
  },
  {
    title: 'Mis productos y servicios',
    description: 'Listado, búsqueda, filtros por categoría, edición y eliminación.',
    route: '/vendedor/mis-productos',
    icon: 'bag-outline',
  },
  {
    title: 'Publicar producto',
    description: 'Formulario completo con variantes SKU, imágenes, oferta y envío.',
    route: '/vendedor/publicar-producto',
    icon: 'cube-outline',
  },
  {
    title: 'Publicar servicio',
    description: 'Modalidad, duración, comunas de cobertura y vista previa.',
    route: '/vendedor/publicar-servicio',
    icon: 'construct-outline',
  },
  {
    title: 'Inventario y ofertas',
    description: 'Stock por variante, alertas críticas (< 10) y ajustes con motivo.',
    route: '/vendedor/inventario',
    icon: 'layers-outline',
  },
  {
    title: 'Pedidos',
    description: 'Revisa pedidos y actualiza sus estados.',
    route: '/pedidos-vendedor',
    icon: 'receipt-outline',
  },
  {
    title: 'Despachos y tarifas',
    description: 'Consulta seguimientos y configura el costo de envío.',
    route: '/despachos',
    icon: 'cube-outline',
  },
  {
    title: 'Reportes',
    description: 'Consulta ventas, clientes y logística.',
    route: '/reportes',
    icon: 'stats-chart-outline',
  },
];

const ADMIN_ROUTES: ModuleRoute[] = [
  {
    title: 'Estadísticas generales',
    description: 'Ventas, operaciones y calificaciones de Shopping.',
    route: '/admin/dashboard',
    icon: 'analytics-outline',
  },
  {
    title: 'Consultas SQL',
    description: 'Ejecuta las consultas analíticas disponibles.',
    route: '/admin/consultas',
    icon: 'server-outline',
  },
  {
    title: 'Gestión de usuarios',
    description: 'Directorio de compradores, vendedores, edición y cambio de clave.',
    route: '/admin/usuarios',
    icon: 'people-outline',
  },
  {
    title: 'Empresas y emprendedores',
    description: 'Tiendas registradas, dueño, dirección física y permisos Admin.',
    route: '/admin/empresas',
    icon: 'business-outline',
  },
  {
    title: 'Administrar categorías',
    description: 'Edita las categorías y subcategorías del catálogo.',
    route: '/admin/categorias',
    icon: 'grid-outline',
  },
  {
    title: 'Moderación',
    description: 'Revisa conversaciones, preguntas y vigencia de cotizaciones.',
    route: '/admin/moderacion',
    icon: 'shield-checkmark-outline',
  },
];

export function SellerHubScreen() {
  const { signOut, user } = useAuth();
  const [checking, setChecking] = useState(true);
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSession = useCallback(async () => {
    setChecking(true);
    setAuthError('');
    try {
      await getSessionProfile();
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : '';
      if (msg && !msg.includes('Inicia sesión')) {
        setAuthError(msg);
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getSessionProfile()
      .then(() => {
        if (active) setAuthError('');
      })
      .catch((cause) => {
        if (!active) return;
        const msg = cause instanceof Error ? cause.message : '';
        if (msg && !msg.includes('Inicia sesión')) {
          setAuthError(msg);
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signOut();
    } catch (cause) {
      Alert.alert(
        'No se pudo cerrar sesión',
        cause instanceof Error ? cause.message : 'Inténtalo nuevamente.',
      );
    } finally {
      setBusy(false);
      router.replace('/cuenta');
    }
  };

  const renderTile = (item: ModuleRoute) => (
    <Pressable
      key={item.title}
      accessibilityRole="button"
      onPress={() => router.push(item.route)}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.tileIcon}>
        <Ionicons name={item.icon} size={22} color={palette.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.tileTitle}>{item.title}</Text>
        <Text style={uiStyles.hintText}>{item.description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={palette.muted} />
    </Pressable>
  );

  return (
    <ScreenShell
      title="Panel del vendedor"
      subtitle="Gestión de tienda y operaciones"
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar sesión"
          disabled={busy}
          onPress={() => void handleLogout()}
          style={({ pressed }) => [
            styles.logoutButton,
            (pressed || busy) && { opacity: 0.7 },
          ]}
        >
          <Ionicons name="log-out-outline" size={20} color="#FFFFFF" />
        </Pressable>
      }
      refreshing={checking}
      onRefresh={loadSession}
    >
      {authError ? <Text style={uiStyles.errorText}>{authError}</Text> : null}

      <SectionTitle title="Accesos del vendedor" />
      {SELLER_ROUTES.map(renderTile)}

      {user?.canAdmin && (
        <>
          <SectionTitle title="Administración" />
          {ADMIN_ROUTES.map(renderTile)}
        </>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  logoutButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: palette.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: palette.border,
  },
  tileIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: palette.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.ink,
  },
});
