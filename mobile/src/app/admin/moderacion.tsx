import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { AuthGuard } from '@/features/auth/AuthGuard';
import { useCatalog } from '@/features/catalog/CatalogProvider';
import type { Question } from '@/features/catalog/types';
import { Action, Screen, styles } from '@/features/sales/ui';
import { apiPost } from '@/services/api';

type MessageRow = {
  id: string;
  conversationId: string;
  customerRut: string;
  senderRut: string;
  createdAt: string;
  text: string;
};

const pendingAge = 48 * 60 * 60 * 1000;

function ModerationContent() {
  const { snapshot, loading, error, refresh } = useCatalog();
  const [visible, setVisible] = useState(20);
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState('');
  const [threshold, setThreshold] = useState(() => Date.now() - pendingAge);
  const collections = snapshot?.collections;
  const products = collections?.catalog.flatMap((item) => {
    const questions = collections[`questions:${item.id}`];
    if (!Array.isArray(questions)) return [];
    return (questions as Question[])
      .filter((row) => !row.answer && Date.parse(row.date) < threshold)
      .map((row) => ({
        id: `${item.id}:${row.id}`, title: item.nombre, text: row.question, date: row.date,
        open: () => router.push({ pathname: '/resenas/[id]', params: { id: item.id, tab: 'questions' } }),
      }));
  }) ?? [];
  const latest = new Map<string, MessageRow>();
  if (Array.isArray(collections?.messages)) {
    for (const row of collections.messages as MessageRow[]) {
      const previous = latest.get(row.conversationId);
      if (row.createdAt && (!previous || row.createdAt >= previous.createdAt)) {
        latest.set(row.conversationId, row);
      }
    }
  }
  const threads = [...latest.values()]
    .filter((row) => row.senderRut === row.customerRut && Date.parse(row.createdAt) < threshold)
    .map((row) => ({
      id: row.conversationId, title: 'Conversación pendiente', text: row.text, date: row.createdAt,
      open: () => router.push({ pathname: '/mensajes/[id]', params: { id: row.conversationId } }),
    }));
  const pending = [...products, ...threads].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  async function maintainQuotes() {
    setRunning(true);
    setNotice('');
    try {
      await apiPost('/cotizaciones/mantenimiento');
      setNotice('Vigencia y precios revisados.');
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'No se pudieron revisar las cotizaciones.');
    } finally {
      setRunning(false);
      setConfirming(false);
    }
  }

  return (
    <Screen title="Moderación">
      <View style={styles.card}>
        <Text style={styles.strong}>Vigencia de cotizaciones</Text>
        <Text style={styles.secondary}>
          La revisión actualiza los precios según la antigüedad y elimina las cotizaciones que cumplen 45 días.
        </Text>
        {confirming ? (
          <View style={[styles.row, { flexWrap: 'wrap' }]}>
            <Action label={running ? 'Revisando…' : 'Confirmar revisión'} active disabled={running}
              onPress={() => void maintainQuotes()} />
            <Action label="Cancelar" disabled={running} onPress={() => setConfirming(false)} />
          </View>
        ) : (
          <Action label="Revisar vigencia" onPress={() => setConfirming(true)} />
        )}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.secondary}>{notice}</Text> : null}
      </View>
      <Text accessibilityRole="header" style={styles.title}>Interacciones pendientes</Text>
      <Text style={styles.secondary}>Preguntas y mensajes sin respuesta durante más de 48 horas.</Text>
      <Action label={loading ? 'Actualizando…' : 'Actualizar pendientes'} disabled={loading}
        onPress={() => {
          setThreshold(Date.now() - pendingAge);
          void refresh();
        }} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!loading && !error && !pending.length && <Text style={styles.secondary}>No hay interacciones pendientes.</Text>}
      {pending.slice(0, visible).map((entry) => (
        <View key={entry.id} style={styles.card}>
          <Text style={styles.strong}>{entry.title}</Text>
          <Text style={styles.secondary} numberOfLines={3}>{entry.text}</Text>
          <Action label="Revisar" onPress={entry.open} />
        </View>
      ))}
      {visible < pending.length && <Action label="Ver más" onPress={() => setVisible(visible + 20)} />}
    </Screen>
  );
}

export default function ModerationRoute() {
  return <AuthGuard requireAdmin screenTitle="Moderación"><ModerationContent /></AuthGuard>;
}
