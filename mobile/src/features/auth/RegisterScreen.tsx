import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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
import { DatePickerField } from '@/components/shopping/DatePickerField';
import { fetchGeography, type GeographyCollection } from '@/services/api';
import { colors as c } from '@/theme/shopping';
import { useAuth } from './AuthProvider';
import {
  formatRut,
  limitChileanPhone,
  normalizeRut,
  validateRegisterStep1,
  validateRegisterStep2,
  validateRegisterStep3,
} from './validation';

type PickerTarget = 'region' | 'province' | 'commune' | null;

const STEP_LABELS: Record<1 | 2 | 3, { left: string; right: string }> = {
  1: { left: '1 · Tu cuenta', right: 'Datos y despacho después' },
  2: { left: '2 · Datos personales', right: 'RUT, teléfono y nacimiento' },
  3: { left: '3 · Dirección inicial', right: 'Comuna y calle de despacho' },
};

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [rol, setRol] = useState<'cliente' | 'vendedor'>('cliente');
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [rut, setRut] = useState('');
  const [telefono, setTelefono] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('');

  const [geo, setGeo] = useState<GeographyCollection>({
    regions: [],
    provinces: [],
    communes: [],
  });
  const [geoLoading, setGeoLoading] = useState(true);
  const [geoError, setGeoError] = useState('');
  const [regionId, setRegionId] = useState<number | null>(null);
  const [provinceId, setProvinceId] = useState<number | null>(null);
  const [communeId, setCommuneId] = useState<number | null>(null);
  const [street, setStreet] = useState('');
  const [streetNumber, setStreetNumber] = useState('');
  const [picker, setPicker] = useState<PickerTarget>(null);

  const [submittedStep, setSubmittedStep] = useState<number>(0);
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');

  function markTouched(field: string) {
    setTouchedFields((current) => ({ ...current, [field]: true }));
  }

  function shouldShowError(field: string, fieldStep: number) {
    return submittedStep >= fieldStep || touchedFields[field];
  }

  async function loadGeography() {
    setGeoLoading(true);
    setGeoError('');
    try {
      const next = await fetchGeography();
      setGeo(next);
    } catch (cause) {
      setGeoError(
        cause instanceof Error
          ? cause.message
          : 'No se pudieron cargar las comunas desde el servidor.',
      );
    } finally {
      setGeoLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchGeography()
      .then((next) => {
        if (!active) return;
        setGeo(next);
        setGeoError('');
      })
      .catch((cause) => {
        if (!active) return;
        setGeoError(
          cause instanceof Error
            ? cause.message
            : 'No se pudieron cargar las comunas desde el servidor.',
        );
      })
      .finally(() => {
        if (active) setGeoLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const provincesForRegion = useMemo(
    () =>
      regionId == null
        ? []
        : geo.provinces.filter((item) => item.id_region === regionId),
    [geo.provinces, regionId],
  );

  const communesForProvince = useMemo(
    () =>
      provinceId == null
        ? []
        : geo.communes.filter((item) => item.id_provincia === provinceId),
    [geo.communes, provinceId],
  );

  const selectedRegion = geo.regions.find((item) => item.id === regionId);
  const selectedProvince = geo.provinces.find((item) => item.id === provinceId);
  const selectedCommune = geo.communes.find((item) => item.id === communeId);

  const step1Errors = validateRegisterStep1({ rol, nombre, email, password });
  const step2Errors = validateRegisterStep2({ rut, telefono, fechaNacimiento });
  const step3Errors = validateRegisterStep3({ communeId, street, streetNumber });

  function handleBack() {
    setApiError('');
    if (step > 1) {
      setStep((prev) => (prev === 3 ? 2 : 1));
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/login');
  }

  function handleNext() {
    setApiError('');
    if (step === 1) {
      setSubmittedStep(1);
      if (Object.keys(step1Errors).length > 0) return;
      setStep(2);
      return;
    }
    if (step === 2) {
      setSubmittedStep(2);
      if (Object.keys(step2Errors).length > 0) return;
      if (geo.regions.length === 0 && !geoLoading) {
        void loadGeography();
      }
      setStep(3);
    }
  }

  async function handleSubmit() {
    setSubmittedStep(3);
    setApiError('');
    if (Object.keys(step3Errors).length > 0 || !communeId) return;

    const cleanNumber = Number(streetNumber.trim());
    const cleanStreet = street.trim();
    const formattedRut = normalizeRut(rut);

    setSubmitting(true);
    try {
      await signUp({
        rut: formattedRut,
        nombre: nombre.trim(),
        email: email.trim(),
        password,
        telefono: telefono.trim(),
        direccion: `${cleanStreet} ${cleanNumber}`,
        fechaNacimiento: fechaNacimiento.trim(),
        rol,
        address: {
          street: cleanStreet,
          number: cleanNumber,
          communeId,
        },
      });
      router.replace('/cuenta');
    } catch (cause) {
      setApiError(
        cause instanceof Error ? cause.message : 'No se pudo crear la cuenta.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const pickerItems =
    picker === 'region'
      ? geo.regions
      : picker === 'province'
        ? provincesForRegion
        : picker === 'commune'
          ? communesForProvince
          : [];

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View style={styles.topHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver"
            hitSlop={10}
            onPress={handleBack}
            style={styles.headerBack}
          >
            <Ionicons name="chevron-back" size={22} color="#030C2E" />
          </Pressable>
          <View style={styles.brandSquare}>
            <Ionicons name="bag-handle-outline" size={18} color="#FFFFFF" />
          </View>
          <Text style={styles.brandWord}>Shopping</Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.welcome}>
            <Text style={styles.title}>Crea tu cuenta</Text>
            <Text style={styles.subtitle}>
              Completa tus datos para registrarte.
            </Text>
          </View>

          <View style={styles.progressBlock}>
            <View style={styles.progressLabels}>
              <Text style={styles.stepActive}>{STEP_LABELS[step].left}</Text>
              <Text style={styles.stepHint}>{STEP_LABELS[step].right}</Text>
            </View>
            <View style={styles.progressTrack}>
              {[1, 2, 3].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.progressBar,
                    idx <= step ? styles.progressBarOn : styles.progressBarOff,
                  ]}
                />
              ))}
            </View>
          </View>

          {step === 1 && (
            <View style={styles.stepBody}>
              <View style={styles.roleBlock}>
                <Text style={styles.sectionLabel}>Tipo de cuenta</Text>
                <View style={styles.roleRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: rol === 'cliente' }}
                    onPress={() => {
                      setRol('cliente');
                      markTouched('rol');
                    }}
                    style={[
                      styles.roleCard,
                      rol === 'cliente' && styles.roleCardActive,
                    ]}
                  >
                    <Ionicons
                      name="bag-handle-outline"
                      size={20}
                      color={rol === 'cliente' ? c.primary : c.muted}
                    />
                    <Text
                      style={[
                        styles.roleText,
                        rol === 'cliente' && styles.roleTextActive,
                      ]}
                    >
                      Cliente
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: rol === 'vendedor' }}
                    onPress={() => {
                      setRol('vendedor');
                      markTouched('rol');
                    }}
                    style={[
                      styles.roleCard,
                      rol === 'vendedor' && styles.roleCardActive,
                    ]}
                  >
                    <Ionicons
                      name="pricetag-outline"
                      size={20}
                      color={rol === 'vendedor' ? c.primary : c.muted}
                    />
                    <Text
                      style={[
                        styles.roleText,
                        rol === 'vendedor' && styles.roleTextActive,
                      ]}
                    >
                      Vendedor
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Nombre completo *</Text>
                <View
                  style={[
                    styles.inputBox,
                    shouldShowError('nombre', 1) && step1Errors.nombre && styles.inputError,
                  ]}
                >
                  <TextInput
                    accessibilityLabel="Nombre completo"
                    onBlur={() => markTouched('nombre')}
                    onChangeText={setNombre}
                    placeholder="Ej. Juan Pérez"
                    placeholderTextColor={c.muted}
                    style={styles.input}
                    value={nombre}
                  />
                </View>
                {shouldShowError('nombre', 1) && step1Errors.nombre && (
                  <Text style={styles.errorText}>{step1Errors.nombre}</Text>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Correo electrónico *</Text>
                <View
                  style={[
                    styles.inputBox,
                    shouldShowError('email', 1) && step1Errors.email && styles.inputError,
                  ]}
                >
                  <TextInput
                    accessibilityLabel="Correo electrónico"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    onBlur={() => markTouched('email')}
                    onChangeText={setEmail}
                    placeholder="tu@correo.cl"
                    placeholderTextColor={c.muted}
                    style={styles.input}
                    value={email}
                  />
                </View>
                {shouldShowError('email', 1) && step1Errors.email && (
                  <Text style={styles.errorText}>{step1Errors.email}</Text>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Contraseña *</Text>
                <View
                  style={[
                    styles.inputBox,
                    shouldShowError('password', 1) && step1Errors.password && styles.inputError,
                  ]}
                >
                  <TextInput
                    accessibilityLabel="Contraseña"
                    autoCapitalize="none"
                    autoCorrect={false}
                    onBlur={() => markTouched('password')}
                    onChangeText={setPassword}
                    placeholder="Mínimo 8 caracteres"
                    placeholderTextColor={c.muted}
                    secureTextEntry={!showPassword}
                    style={styles.input}
                    value={password}
                  />
                  <Pressable
                    accessibilityRole="button"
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
                {shouldShowError('password', 1) && step1Errors.password && (
                  <Text style={styles.errorText}>{step1Errors.password}</Text>
                )}
              </View>
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepBody}>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>RUT *</Text>
                <View
                  style={[
                    styles.inputBox,
                    shouldShowError('rut', 2) && step2Errors.rut && styles.inputError,
                  ]}
                >
                  <TextInput
                    accessibilityLabel="RUT"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    onBlur={() => markTouched('rut')}
                    onChangeText={(value) => setRut(formatRut(value))}
                    placeholder="12.345.678-9"
                    placeholderTextColor={c.muted}
                    style={styles.input}
                    value={rut}
                  />
                </View>
                {shouldShowError('rut', 2) && step2Errors.rut && (
                  <Text style={styles.errorText}>{step2Errors.rut}</Text>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Teléfono *</Text>
                <View
                  style={[
                    styles.inputBox,
                    shouldShowError('telefono', 2) && step2Errors.telefono && styles.inputError,
                  ]}
                >
                  <TextInput
                    accessibilityLabel="Teléfono"
                    keyboardType="phone-pad"
                    onBlur={() => markTouched('telefono')}
                    onChangeText={(value) => setTelefono(limitChileanPhone(value))}
                    placeholder="+56 9 1234 5678"
                    placeholderTextColor={c.muted}
                    style={styles.input}
                    value={telefono}
                  />
                </View>
                {shouldShowError('telefono', 2) && step2Errors.telefono && (
                  <Text style={styles.errorText}>{step2Errors.telefono}</Text>
                )}
              </View>

              <DatePickerField
                label="Fecha de nacimiento *"
                accessibilityLabel="Fecha de nacimiento"
                value={fechaNacimiento}
                onChange={(value) => {
                  setFechaNacimiento(value);
                  markTouched('fechaNacimiento');
                }}
                maxDate={new Date()}
                error={shouldShowError('fechaNacimiento', 2)
                  ? step2Errors.fechaNacimiento
                  : undefined}
              />
            </View>
          )}

          {step === 3 && (
            <View style={styles.stepBody}>
              {geoError ? (
                <View style={styles.alertError}>
                  <Text style={styles.alertErrorText}>{geoError}</Text>
                  <Pressable onPress={() => void loadGeography()}>
                    <Text style={styles.linkBold}>Reintentar</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Región *</Text>
                <Pressable
                  disabled={geoLoading || geo.regions.length === 0}
                  onPress={() => setPicker('region')}
                  style={styles.pickerBox}
                >
                  <Text
                    style={
                      selectedRegion ? styles.pickerValue : styles.pickerPlaceholder
                    }
                  >
                    {geoLoading
                      ? 'Cargando regiones…'
                      : selectedRegion?.nombre || 'Selecciona una región'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={c.muted} />
                </Pressable>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Provincia *</Text>
                <Pressable
                  disabled={!regionId || provincesForRegion.length === 0}
                  onPress={() => setPicker('province')}
                  style={styles.pickerBox}
                >
                  <Text
                    style={
                      selectedProvince
                        ? styles.pickerValue
                        : styles.pickerPlaceholder
                    }
                  >
                    {selectedProvince?.nombre || 'Selecciona una provincia'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={c.muted} />
                </Pressable>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Comuna *</Text>
                <Pressable
                  disabled={!provinceId || communesForProvince.length === 0}
                  onPress={() => setPicker('commune')}
                  style={[
                    styles.pickerBox,
                    shouldShowError('communeId', 3) && step3Errors.communeId && styles.inputError,
                  ]}
                >
                  <Text
                    style={
                      selectedCommune
                        ? styles.pickerValue
                        : styles.pickerPlaceholder
                    }
                  >
                    {selectedCommune?.nombre || 'Selecciona una comuna'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={c.muted} />
                </Pressable>
                {shouldShowError('communeId', 3) && step3Errors.communeId && (
                  <Text style={styles.errorText}>{step3Errors.communeId}</Text>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Dirección (calle) *</Text>
                <View
                  style={[
                    styles.inputBox,
                    shouldShowError('street', 3) && step3Errors.street && styles.inputError,
                  ]}
                >
                  <TextInput
                    accessibilityLabel="Dirección"
                    onBlur={() => markTouched('street')}
                    onChangeText={setStreet}
                    placeholder="Ej. Av. Manuel Rodríguez"
                    placeholderTextColor={c.muted}
                    style={styles.input}
                    value={street}
                  />
                </View>
                {shouldShowError('street', 3) && step3Errors.street && (
                  <Text style={styles.errorText}>{step3Errors.street}</Text>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Número de la dirección *</Text>
                <View
                  style={[
                    styles.inputBox,
                    shouldShowError('streetNumber', 3) &&
                      step3Errors.streetNumber &&
                      styles.inputError,
                  ]}
                >
                  <TextInput
                    accessibilityLabel="Número de dirección"
                    keyboardType="number-pad"
                    onBlur={() => markTouched('streetNumber')}
                    onChangeText={(value) =>
                      setStreetNumber(value.replace(/\D/g, ''))
                    }
                    placeholder="Ej. 1234"
                    placeholderTextColor={c.muted}
                    style={styles.input}
                    value={streetNumber}
                  />
                </View>
                {shouldShowError('streetNumber', 3) && step3Errors.streetNumber && (
                  <Text style={styles.errorText}>
                    {step3Errors.streetNumber}
                  </Text>
                )}
              </View>
            </View>
          )}

          {apiError ? (
            <View style={[styles.alertError, { marginTop: 14 }]}>
              <Ionicons name="alert-circle-outline" size={18} color={c.danger} />
              <Text style={styles.alertErrorText}>{apiError}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            {step < 3 ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleNext}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.disabled]}
              >
                <Text style={styles.primaryText}>Continuar</Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={submitting}
                onPress={handleSubmit}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  (pressed || submitting) && styles.disabled,
                ]}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryText}>Registrarse</Text>
                )}
              </Pressable>
            )}

            <View style={styles.loginRow}>
              <Text style={styles.loginMuted}>¿Ya tienes una cuenta?</Text>
              <Pressable onPress={() => router.replace('/login')} hitSlop={8}>
                <Text style={styles.linkBold}>Iniciar sesión</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        animationType="slide"
        onRequestClose={() => setPicker(null)}
        transparent
        visible={picker !== null}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {picker === 'region'
                  ? 'Selecciona región'
                  : picker === 'province'
                    ? 'Selecciona provincia'
                    : 'Selecciona comuna'}
              </Text>
              <Pressable onPress={() => setPicker(null)} hitSlop={10}>
                <Ionicons name="close" size={22} color={c.ink} />
              </Pressable>
            </View>

            <FlatList
              data={pickerItems}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    if (picker === 'region') {
                      setRegionId(item.id);
                      setProvinceId(null);
                      setCommuneId(null);
                    } else if (picker === 'province') {
                      setProvinceId(item.id);
                      setCommuneId(null);
                    } else if (picker === 'commune') {
                      setCommuneId(item.id);
                    }
                    setPicker(null);
                  }}
                  style={styles.optionRow}
                >
                  <Text style={styles.optionText}>{item.nombre}</Text>
                </Pressable>
              )}
              style={{ maxHeight: 360 }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topHeader: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
  },
  headerBack: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandSquare: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandWord: {
    fontSize: 20,
    fontWeight: '800',
    color: '#030C2E',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 20,
  },
  welcome: {
    gap: 6,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#071136',
  },
  subtitle: {
    fontSize: 15,
    color: '#66708A',
  },
  progressBlock: {
    gap: 10,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepActive: {
    fontSize: 13,
    fontWeight: '700',
    color: c.primary,
  },
  stepHint: {
    fontSize: 12,
    color: '#66708A',
  },
  progressTrack: {
    flexDirection: 'row',
    gap: 6,
  },
  progressBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  progressBarOn: {
    backgroundColor: c.primary,
  },
  progressBarOff: {
    backgroundColor: '#EBEDF5',
  },
  stepBody: {
    gap: 16,
  },
  roleBlock: {
    gap: 10,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#030C2E',
  },
  roleRow: {
    flexDirection: 'row',
    gap: 12,
  },
  roleCard: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE2EE',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  roleCardActive: {
    backgroundColor: '#F0EBFF',
    borderColor: c.primary,
  },
  roleText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#030C2E',
  },
  roleTextActive: {
    color: c.primary,
  },
  fieldGroup: {
    gap: 7,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#030C2E',
  },
  inputBox: {
    height: 50,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DCE2EE',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pickerBox: {
    height: 50,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DCE2EE',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerValue: {
    fontSize: 15,
    color: '#030C2E',
  },
  pickerPlaceholder: {
    fontSize: 15,
    color: '#66708A',
  },
  inputError: {
    borderColor: c.danger,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: '#030C2E',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: c.danger,
  },
  alertError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FDECEE',
    borderRadius: 10,
    padding: 12,
  },
  alertErrorText: {
    flex: 1,
    fontSize: 13,
    color: c.danger,
    fontWeight: '600',
  },
  actions: {
    marginTop: 'auto',
    paddingTop: 12,
    gap: 16,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 8,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  loginMuted: {
    fontSize: 14,
    color: '#66708A',
  },
  linkBold: {
    fontSize: 14,
    fontWeight: '700',
    color: c.primary,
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
  optionRow: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  optionText: {
    fontSize: 15,
    color: c.ink,
  },
});
