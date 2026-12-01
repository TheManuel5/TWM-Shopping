import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors as c } from '@/theme/shopping';
import { useAuth } from './AuthProvider';
import { BackendUrlCard } from './BackendUrlCard';

export default function AccountScreen() {
  const {
    status,
    user,
    error,
    refreshSession,
    signOut,
    updatePassword,
  } = useAuth();

  const [verifyingMe, setVerifyingMe] = useState(false);
  const [meNotice, setMeNotice] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  const [pwdModal, setPwdModal] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [nextPwd, setNextPwd] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');

  async function handleVerifyMe() {
    setVerifyingMe(true);
    setMeNotice('');
    try {
      const profile = await refreshSession();
      if (profile) {
        setMeNotice(`Perfil verificado en /api/auth/me (${profile.rut}).`);
      } else {
        setMeNotice('No hay sesión activa en el servidor.');
      }
    } finally {
      setVerifyingMe(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    setMeNotice('');
    try {
      await signOut();
    } catch (cause) {
      setMeNotice(
        cause instanceof Error ? cause.message : 'No se pudo cerrar la sesión.',
      );
    } finally {
      setLoggingOut(false);
    }
  }

  async function handleChangePassword() {
    setPwdError('');
    setPwdSuccess('');
    if (!currentPwd || nextPwd.length < 8) {
      setPwdError('Ingresa tu contraseña actual y una nueva de al menos 8 caracteres.');
      return;
    }
    setPwdBusy(true);
    try {
      await updatePassword({ current: currentPwd, next: nextPwd });
      setCurrentPwd('');
      setNextPwd('');
      setPwdSuccess('Contraseña actualizada correctamente.');
      setTimeout(() => setPwdModal(false), 700);
    } catch (cause) {
      setPwdError(
        cause instanceof Error ? cause.message : 'No se pudo cambiar la contraseña.',
      );
    } finally {
      setPwdBusy(false);
    }
  }

  const protectedLinks: {
    label: string;
    href: Href;
    icon: keyof typeof Ionicons.glyphMap;
    visible: boolean;
  }[] = [
    {
      label: 'Mi carrito',
      href: '/carrito',
      icon: 'cart-outline',
      visible: Boolean(user?.canBuy),
    },
    {
      label: 'Mis compras',
      href: { pathname: '/purchases', params: { tab: 'orders' } },
      icon: 'bag-check-outline',
      visible: Boolean(user?.canBuy),
    },
    {
      label: 'Cotizaciones',
      href: { pathname: '/purchases', params: { tab: 'quotes' } },
      icon: 'document-text-outline',
      visible: Boolean(user?.canBuy),
    },
    {
      label: 'Favoritos',
      href: { pathname: '/purchases', params: { tab: 'favorites' } },
      icon: 'heart-outline',
      visible: Boolean(user?.canBuy),
    },
    {
      label: 'Devoluciones',
      href: { pathname: '/purchases', params: { tab: 'returns' } },
      icon: 'return-down-back-outline',
      visible: Boolean(user?.canBuy),
    },
    {
      label: 'Perfil y direcciones',
      href: { pathname: '/purchases', params: { tab: 'profile' } },
      icon: 'location-outline',
      visible: true,
    },
    {
      label: 'Mensajes',
      href: '/mensajes',
      icon: 'chatbubble-ellipses-outline',
      visible: true,
    },
    {
      label: 'Panel vendedor',
      href: '/vendedor',
      icon: 'storefront-outline',
      visible: Boolean(user?.canSell || user?.canAdmin),
    },
    {
      label: 'Pedidos vendedor',
      href: '/pedidos-vendedor',
      icon: 'receipt-outline',
      visible: Boolean(user?.canSell || user?.canAdmin),
    },
    {
      label: 'Despachos y tarifas',
      href: '/despachos',
      icon: 'cube-outline',
      visible: Boolean(user?.canSell || user?.canAdmin),
    },
    {
      label: 'Gestión de usuarios',
      href: '/admin/usuarios',
      icon: 'people-outline',
      visible: Boolean(user?.canAdmin),
    },
    {
      label: 'Empresas',
      href: '/admin/empresas',
      icon: 'business-outline',
      visible: Boolean(user?.canAdmin),
    },
  ];

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerBadge}>
            <Ionicons name="person-outline" size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerSub}>
              {user ? `Mi cuenta · ${user.nombre}` : 'Mi cuenta · Shopping'}
            </Text>
            <Text style={styles.headerTitle}>
              {user ? 'Mi perfil y sesión' : 'Acceso a Shopping'}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {status === 'loading' ? (
          <View style={styles.card}>
            <ActivityIndicator size="large" color={c.primary} />
            <Text style={styles.centerMuted}>Verificando sesión actual…</Text>
          </View>
        ) : status === 'authenticated' && user ? (
          <>
            <View style={styles.card}>
              <View style={styles.profileTop}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {user.nombre.slice(0, 2).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.profileName}>{user.nombre}</Text>
                  <Text style={styles.profileRut}>RUT: {user.rut}</Text>
                </View>
              </View>

              <View style={styles.badgesRow}>
                {user.canBuy && (
                  <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>Comprador</Text>
                  </View>
                )}
                {user.canSell && (
                  <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>Vendedor</Text>
                  </View>
                )}
                {user.canAdmin && (
                  <View style={[styles.rolePill, { backgroundColor: '#EAF7F2' }]}>
                    <Text style={[styles.rolePillText, { color: c.success }]}>
                      Administrador
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.infoList}>
                <Text style={styles.infoItem}>
                  Correo: <Text style={styles.infoValue}>{user.email || '—'}</Text>
                </Text>
                <Text style={styles.infoItem}>
                  Teléfono:{' '}
                  <Text style={styles.infoValue}>{user.telefono || '—'}</Text>
                </Text>
                <Text style={styles.infoItem}>
                  Dirección:{' '}
                  <Text style={styles.infoValue}>{user.direccion || '—'}</Text>
                </Text>
                {user.fechaNacimiento ? (
                  <Text style={styles.infoItem}>
                    Nacimiento:{' '}
                    <Text style={styles.infoValue}>{user.fechaNacimiento}</Text>
                  </Text>
                ) : null}
              </View>

              <Pressable
                accessibilityRole="button"
                disabled={verifyingMe}
                onPress={handleVerifyMe}
                style={({ pressed }) => [
                  styles.outlineBtn,
                  (pressed || verifyingMe) && styles.disabled,
                ]}
              >
                {verifyingMe ? (
                  <ActivityIndicator size="small" color={c.primary} />
                ) : (
                  <Text style={styles.outlineBtnText}>
                    Consultar perfil (/api/auth/me)
                  </Text>
                )}
              </Pressable>

              {meNotice ? <Text style={styles.noticeText}>{meNotice}</Text> : null}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Accesos de sesión</Text>
              <Text style={styles.cardSubtitle}>
                Estas rutas requieren sesión activa y quedan bloqueadas al cerrar sesión.
              </Text>
              <View style={styles.linksGrid}>
                {protectedLinks
                  .filter((item) => item.visible)
                  .map((item) => (
                    <Pressable
                      key={item.label}
                      onPress={() => router.push(item.href)}
                      style={({ pressed }) => [
                        styles.shortcutChip,
                        pressed && styles.disabled,
                      ]}
                    >
                      <Ionicons name={item.icon} size={16} color={c.primary} />
                      <Text style={styles.shortcutText}>{item.label}</Text>
                    </Pressable>
                  ))}
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.securityRow}>
                <View style={styles.securityIcon}>
                  <Ionicons name="lock-closed-outline" size={20} color={c.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Seguridad</Text>
                  <Text style={styles.cardSubtitle}>
                    Mantén tu cuenta segura con una contraseña robusta.
                  </Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setPwdError('');
                  setPwdSuccess('');
                  setPwdModal(true);
                }}
                style={({ pressed }) => [styles.outlineBtn, pressed && styles.disabled]}
              >
                <Text style={styles.outlineBtnText}>Cambiar contraseña</Text>
              </Pressable>
            </View>

            <BackendUrlCard />

            <Pressable
              accessibilityRole="button"
              disabled={loggingOut}
              onPress={handleLogout}
              style={({ pressed }) => [
                styles.logoutBtn,
                (pressed || loggingOut) && styles.disabled,
              ]}
            >
              {loggingOut ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.logoutText}>Cerrar sesión</Text>
                </>
              )}
            </Pressable>
          </>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Inicia sesión en Shopping</Text>
              <Text style={styles.cardSubtitle}>
                Accede con tu RUT para ver tu perfil, publicar productos, enviar mensajes o gestionar pedidos.
              </Text>

              {error ? (
                <View style={styles.alertError}>
                  <Text style={styles.alertErrorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/login')}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.disabled]}
              >
                <Text style={styles.primaryBtnText}>Iniciar sesión</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/registro')}
                style={({ pressed }) => [styles.outlineBtn, pressed && styles.disabled]}
              >
                <Text style={styles.outlineBtnText}>Crear cuenta nueva</Text>
              </Pressable>
            </View>

            <BackendUrlCard />

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Comprobar bloqueo sin sesión</Text>
              <Text style={styles.cardSubtitle}>
                Si intentas entrar a una pantalla protegida sin iniciar sesión, el acceso se bloquea automáticamente.
              </Text>
              <View style={styles.linksGrid}>
                <Pressable
                  onPress={() => router.push('/mensajes')}
                  style={styles.shortcutChip}
                >
                  <Ionicons name="lock-closed-outline" size={15} color={c.primary} />
                  <Text style={styles.shortcutText}>Probar /mensajes</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/vendedor')}
                  style={styles.shortcutChip}
                >
                  <Ionicons name="lock-closed-outline" size={15} color={c.primary} />
                  <Text style={styles.shortcutText}>Probar /vendedor</Text>
                </Pressable>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <Modal
        animationType="slide"
        onRequestClose={() => setPwdModal(false)}
        transparent
        visible={pwdModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Cambiar contraseña</Text>
              <Pressable onPress={() => setPwdModal(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={c.ink} />
              </Pressable>
            </View>

            <TextInput
              accessibilityLabel="Contraseña actual"
              autoCapitalize="none"
              onChangeText={setCurrentPwd}
              placeholder="Contraseña actual"
              placeholderTextColor={c.muted}
              secureTextEntry
              style={styles.modalInput}
              value={currentPwd}
            />
            <TextInput
              accessibilityLabel="Nueva contraseña"
              autoCapitalize="none"
              onChangeText={setNextPwd}
              placeholder="Nueva contraseña (mínimo 8 caracteres)"
              placeholderTextColor={c.muted}
              secureTextEntry
              style={styles.modalInput}
              value={nextPwd}
            />

            {pwdError ? (
              <Text style={{ color: c.danger, fontSize: 13, fontWeight: '600' }}>
                {pwdError}
              </Text>
            ) : null}
            {pwdSuccess ? (
              <Text style={{ color: c.success, fontSize: 13, fontWeight: '600' }}>
                {pwdSuccess}
              </Text>
            ) : null}

            <Pressable
              disabled={pwdBusy}
              onPress={handleChangePassword}
              style={({ pressed }) => [
                styles.primaryBtn,
                (pressed || pwdBusy) && styles.disabled,
              ]}
            >
              {pwdBusy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Guardar contraseña</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: c.background,
  },
  header: {
    backgroundColor: c.primary,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 18,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  scroll: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.border,
    padding: 16,
    gap: 12,
  },
  centerMuted: {
    textAlign: 'center',
    color: c.muted,
    fontSize: 14,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: c.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 17,
    fontWeight: '800',
    color: c.primary,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '800',
    color: c.ink,
  },
  profileRut: {
    fontSize: 13,
    color: c.muted,
    marginTop: 2,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rolePill: {
    backgroundColor: c.primarySoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: c.primary,
  },
  infoList: {
    gap: 6,
  },
  infoItem: {
    fontSize: 13,
    color: c.muted,
  },
  infoValue: {
    color: c.ink,
    fontWeight: '600',
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '600',
    color: c.success,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: c.ink,
  },
  cardSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: c.muted,
  },
  linksGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  shortcutChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.primarySoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  shortcutText: {
    fontSize: 13,
    fontWeight: '700',
    color: c.primary,
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  securityIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: c.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    height: 46,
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
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.primary,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {
    color: c.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  logoutBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: c.danger,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  alertError: {
    backgroundColor: '#FDECEE',
    borderRadius: 10,
    padding: 12,
  },
  alertErrorText: {
    color: c.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.55,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 12, 46, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: c.ink,
  },
  modalInput: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE2EE',
    paddingHorizontal: 14,
    fontSize: 14,
    color: c.ink,
  },
});
