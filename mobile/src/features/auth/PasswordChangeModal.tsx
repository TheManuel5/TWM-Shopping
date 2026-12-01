import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors as c } from '@/theme/shopping';
import { useAuth } from './AuthProvider';

type Props = {
  visible: boolean;
  onClose: () => void;
};

export default function PasswordChangeModal({ visible, onClose }: Props) {
  const { updatePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const close = () => {
    if (busy) return;
    setCurrentPassword('');
    setNextPassword('');
    setError('');
    setSuccess('');
    onClose();
  };

  const changePassword = async () => {
    setError('');
    setSuccess('');
    if (!currentPassword || nextPassword.length < 8) {
      setError('Ingresa tu contraseña actual y una nueva de al menos 8 caracteres.');
      return;
    }

    setBusy(true);
    try {
      await updatePassword({ current: currentPassword, next: nextPassword });
      setCurrentPassword('');
      setNextPassword('');
      setSuccess('Contraseña actualizada correctamente.');
      setTimeout(close, 700);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal animationType="slide" onRequestClose={close} transparent visible={visible}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Cambiar contraseña</Text>
            <Pressable accessibilityLabel="Cerrar" disabled={busy} onPress={close} hitSlop={10}>
              <Ionicons name="close" size={22} color={c.ink} />
            </Pressable>
          </View>

          <TextInput
            accessibilityLabel="Contraseña actual"
            autoCapitalize="none"
            onChangeText={setCurrentPassword}
            placeholder="Contraseña actual"
            placeholderTextColor={c.muted}
            secureTextEntry
            style={styles.input}
            value={currentPassword}
          />
          <TextInput
            accessibilityLabel="Nueva contraseña"
            autoCapitalize="none"
            onChangeText={setNextPassword}
            placeholder="Nueva contraseña (mínimo 8 caracteres)"
            placeholderTextColor={c.muted}
            secureTextEntry
            style={styles.input}
            value={nextPassword}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {success ? <Text style={styles.success}>{success}</Text> : null}

          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={changePassword}
            style={({ pressed }) => [styles.submit, (pressed || busy) && styles.disabled]}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Guardar contraseña</Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 12, 46, 0.45)',
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: c.ink,
  },
  input: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE2EE',
    paddingHorizontal: 14,
    fontSize: 14,
    color: c.ink,
  },
  error: {
    color: c.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  success: {
    color: c.success,
    fontSize: 13,
    fontWeight: '600',
  },
  submit: {
    height: 46,
    borderRadius: 12,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.55,
  },
});
