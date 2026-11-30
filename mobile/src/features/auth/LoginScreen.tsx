import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
import { formatRut, validateLogin } from './validation';

const shopIllustration = require('@/assets/auth/shop.png');

export default function LoginScreen() {
  const { signIn, status, user, backendUrl } = useAuth();
  const [rut, setRut] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');
  const [serverModal, setServerModal] = useState(false);

  const fieldErrors = validateLogin({ rut, password });

  async function handleSubmit() {
    setSubmitted(true);
    setApiError('');
    if (Object.keys(fieldErrors).length > 0) return;

    setSubmitting(true);
    try {
      await signIn({ rut, password, remember });
      router.replace('/cuenta');
    } catch (cause) {
      setApiError(
        cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topAccent} />

          <View style={styles.topRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver"
              hitSlop={10}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={styles.backBtn}
            >
              <Ionicons name="chevron-back" size={22} color={c.ink} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setServerModal(true)}
              style={styles.serverChip}
            >
              <Ionicons name="server-outline" size={14} color={c.primary} />
              <Text style={styles.serverChipText} numberOfLines={1}>
                API
              </Text>
            </Pressable>
          </View>

          <View style={styles.brandBlock}>
            <View style={styles.brandIcon}>
              <Ionicons name="bag-handle" size={32} color="#FFFFFF" />
            </View>
            <Text style={styles.brandTitle}>
              Shop<Text style={{ color: c.primary }}>ping</Text>
            </Text>
            <Text style={styles.tagline}>
              Compra, vende y descubre{'\n'}todo en un solo lugar.
            </Text>
          </View>

          {status === 'authenticated' && user && (
            <View style={styles.activeBanner}>
              <Text style={styles.activeBannerText}>
                Sesión iniciada como {user.nombre} ({user.rut}).
              </Text>
              <Pressable onPress={() => router.replace('/cuenta')}>
                <Text style={styles.linkText}>Ir a Mi cuenta →</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.form}>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>RUT</Text>
              <View style={[styles.inputBox, submitted && fieldErrors.rut && styles.inputError]}>
                <Ionicons name="person-outline" size={18} color={c.muted} />
                <TextInput
                  accessibilityLabel="RUT"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  editable={!submitting}
                  onChangeText={(value) => setRut(formatRut(value))}
                  placeholder="Ingresa tu RUT"
                  placeholderTextColor={c.muted}
                  style={styles.input}
                  value={rut}
                />
              </View>
              {submitted && fieldErrors.rut && (
                <Text style={styles.errorText}>{fieldErrors.rut}</Text>
              )}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Contraseña</Text>
              <View
                style={[styles.inputBox, submitted && fieldErrors.password && styles.inputError]}
              >
                <Ionicons name="lock-closed-outline" size={18} color={c.muted} />
                <TextInput
                  accessibilityLabel="Contraseña"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!submitting}
                  onChangeText={setPassword}
                  placeholder="Ingresa tu contraseña"
                  placeholderTextColor={c.muted}
                  secureTextEntry={!showPassword}
                  style={styles.input}
                  value={password}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  hitSlop={10}
                  onPress={() => setShowPassword((prev) => !prev)}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={c.muted}
                  />
                </Pressable>
              </View>
              {submitted && fieldErrors.password && (
                <Text style={styles.errorText}>{fieldErrors.password}</Text>
              )}
            </View>

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: remember }}
              onPress={() => setRemember((prev) => !prev)}
              style={styles.rememberRow}
            >
              <View style={[styles.checkbox, remember && styles.checkboxChecked]}>
                {remember && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
              </View>
              <Text style={styles.rememberLabel}>Recordar mi sesión</Text>
            </Pressable>

            {apiError ? (
              <View style={styles.alertError}>
                <Ionicons name="alert-circle-outline" size={18} color={c.danger} />
                <Text style={styles.alertErrorText}>{apiError}</Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={submitting}
              onPress={handleSubmit}
              style={({ pressed }) => [
                styles.submitBtn,
                (pressed || submitting) && styles.disabled,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>Iniciar sesión</Text>
              )}
            </Pressable>

            <View style={styles.footerRow}>
              <Text style={styles.footerMuted}>¿No tienes una cuenta?</Text>
              <Pressable onPress={() => router.push('/registro')} hitSlop={8}>
                <Text style={styles.linkText}>Regístrate</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.illustrationWrap}>
            <View style={styles.waveBack} />
            <Image
              source={shopIllustration}
              resizeMode="contain"
              style={styles.illustration}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        animationType="slide"
        onRequestClose={() => setServerModal(false)}
        transparent
        visible={serverModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Configurar servidor</Text>
              <Pressable onPress={() => setServerModal(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={c.ink} />
              </Pressable>
            </View>
            <Text style={styles.modalHint}>
              Actual: {backendUrl || 'Sin configurar'}
            </Text>
            <BackendUrlCard />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FBF9FF',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  topAccent: {
    position: 'absolute',
    top: -48,
    left: -56,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#977BFF',
    opacity: 0.75,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: c.primarySoft,
  },
  serverChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: c.primary,
  },
  brandBlock: {
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 22,
  },
  brandIcon: {
    width: 66,
    height: 66,
    borderRadius: 18,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: c.primary,
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  brandTitle: {
    marginTop: 10,
    fontSize: 34,
    fontWeight: '900',
    color: '#030C2E',
    letterSpacing: -0.8,
  },
  tagline: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: '#66708A',
    textAlign: 'center',
  },
  activeBanner: {
    backgroundColor: c.primarySoft,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    gap: 6,
  },
  activeBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.ink,
  },
  form: {
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#030C2E',
  },
  inputBox: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE2EE',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inputError: {
    borderColor: c.danger,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: '#030C2E',
  },
  errorText: {
    fontSize: 12,
    color: c.danger,
    fontWeight: '600',
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: c.primary,
    borderColor: c.primary,
  },
  rememberLabel: {
    fontSize: 13,
    color: '#030C2E',
    fontWeight: '500',
  },
  alertError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FDECEE',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  alertErrorText: {
    flex: 1,
    fontSize: 13,
    color: c.danger,
    fontWeight: '600',
  },
  submitBtn: {
    height: 48,
    borderRadius: 10,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: c.primary,
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
    marginTop: 4,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  footerMuted: {
    fontSize: 13,
    color: '#66708A',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: c.primary,
  },
  illustrationWrap: {
    marginTop: 22,
    alignItems: 'center',
    justifyContent: 'flex-end',
    minHeight: 150,
    overflow: 'hidden',
  },
  waveBack: {
    position: 'absolute',
    bottom: -30,
    width: '120%',
    height: 92,
    borderTopLeftRadius: 120,
    borderTopRightRadius: 120,
    backgroundColor: '#8B62FF',
    opacity: 0.25,
  },
  illustration: {
    width: 220,
    height: 150,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 12, 46, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: c.background,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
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
  modalHint: {
    fontSize: 12,
    color: c.muted,
  },
});
