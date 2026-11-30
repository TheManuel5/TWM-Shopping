import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { testBackendConnection } from '@/services/api';
import { colors as c } from '@/theme/shopping';
import { useAuth } from './AuthProvider';

export function BackendUrlCard() {
  const { backendUrl, updateBackendUrl, restoreDefaultBackendUrl } = useAuth();
  const [draft, setDraft] = useState(backendUrl);
  const [lastSyncedUrl, setLastSyncedUrl] = useState(backendUrl);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  if (backendUrl !== lastSyncedUrl) {
    setLastSyncedUrl(backendUrl);
    setDraft(backendUrl);
  }

  async function handleTest() {
    setTesting(true);
    setFeedback(null);
    try {
      const result = await testBackendConnection(draft);
      setDraft(result.url);
      setFeedback({
        kind: result.dbOk ? 'ok' : 'error',
        text: `${result.message} (${result.url})`,
      });
    } catch (cause) {
      setFeedback({
        kind: 'error',
        text: cause instanceof Error ? cause.message : 'No se pudo conectar con la API.',
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setFeedback(null);
    try {
      await updateBackendUrl(draft);
      setFeedback({
        kind: 'ok',
        text: 'Dirección del backend guardada y sesión verificada.',
      });
    } catch (cause) {
      setFeedback({
        kind: 'error',
        text: cause instanceof Error ? cause.message : 'No se pudo guardar la dirección.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setSaving(true);
    setFeedback(null);
    try {
      await restoreDefaultBackendUrl();
      setFeedback({
        kind: 'ok',
        text: 'Se restauró la dirección predeterminada del backend.',
      });
    } catch (cause) {
      setFeedback({
        kind: 'error',
        text: cause instanceof Error ? cause.message : 'No se pudo restaurar la dirección.',
      });
    } finally {
      setSaving(false);
    }
  }

  const busy = testing || saving;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.iconBox}>
          <Ionicons name="server-outline" size={20} color={c.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Dirección del backend</Text>
          <Text style={styles.subtitle}>
            Activa: {backendUrl || 'Sin configurar'}
          </Text>
        </View>
      </View>

      <TextInput
        accessibilityLabel="URL del backend"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
        keyboardType="url"
        onChangeText={setDraft}
        placeholder="http://192.168.1.50:5156/api"
        placeholderTextColor={c.muted}
        style={styles.input}
        value={draft}
      />

      {feedback && (
        <View
          style={[
            styles.feedbackBox,
            feedback.kind === 'ok' ? styles.feedbackOk : styles.feedbackErr,
          ]}
        >
          <Text
            style={[
              styles.feedbackText,
              { color: feedback.kind === 'ok' ? c.success : c.danger },
            ]}
          >
            {feedback.text}
          </Text>
        </View>
      )}

      <View style={styles.actionsRow}>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={handleTest}
          style={({ pressed }) => [styles.outlineBtn, (pressed || busy) && styles.disabled]}
        >
          {testing ? (
            <ActivityIndicator size="small" color={c.primary} />
          ) : (
            <Text style={styles.outlineText}>Probar</Text>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={handleSave}
          style={({ pressed }) => [styles.primaryBtn, (pressed || busy) && styles.disabled]}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryText}>Guardar URL</Text>
          )}
        </Pressable>
      </View>

      <Pressable disabled={busy} onPress={handleReset} hitSlop={8}>
        <Text style={styles.resetText}>Restaurar dirección automática</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.border,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: c.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: c.ink,
  },
  subtitle: {
    fontSize: 12,
    color: c.muted,
    marginTop: 2,
  },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE2EE',
    backgroundColor: c.surface,
    paddingHorizontal: 14,
    fontSize: 14,
    color: c.ink,
  },
  feedbackBox: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  feedbackOk: {
    backgroundColor: '#EAF7F2',
  },
  feedbackErr: {
    backgroundColor: '#FDECEE',
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  outlineBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: {
    color: c.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1.4,
    height: 42,
    borderRadius: 10,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.55,
  },
  resetText: {
    fontSize: 12,
    fontWeight: '600',
    color: c.primary,
    textAlign: 'center',
  },
});
