import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, Header, Message, Page } from '@/components/shopping/ui';
import { AuthGuard } from '@/features/auth/AuthGuard';
import { exportPdfDocument } from '@/features/purchases/services/pdfExport';
import { apiGet } from '@/services/api';
import { colors as c, money } from '@/theme/shopping';

const reports = [
  { key: 'ventas', label: 'Ventas' },
  { key: 'clientes', label: 'Clientes' },
  { key: 'logistica', label: 'Logística' },
] as const;

type Report = (typeof reports)[number];
type ReportRow = {
  id: string;
  titular: string;
  detalle: string;
  valor: number | string | null;
  estado: string;
};

function formatValue(value: ReportRow['valor']) {
  return typeof value === 'number' ? money(value) : value || '—';
}

function ReportsContent() {
  const [report, setReport] = useState<Report>(reports[0]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [query, setQuery] = useState('');
  const [carrier, setCarrier] = useState('');
  const [result, setResult] = useState<{ label: string; rows: ReportRow[] }>();
  const [visible, setVisible] = useState(20);
  const [pending, setPending] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  async function search() {
    const start = from.trim();
    const end = to.trim();
    const isDate = (value: string) => {
      if (!value) return true;
      const date = new Date(`${value}T00:00:00Z`);
      return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
    };
    if (!isDate(start) || !isDate(end)) {
      setError('Usa fechas válidas en formato AAAA-MM-DD.');
      return;
    }
    if (start && end && start > end) {
      setError('La fecha inicial debe ser anterior o igual a la final.');
      return;
    }
    setPending(true);
    setError('');
    setResult(undefined);
    setVisible(20);
    const params = new URLSearchParams({ from: start, to: end, q: query.trim(), carrier: carrier.trim() });
    try {
      const rows = await apiGet<ReportRow[]>(`/reportes/${report.key}?${params}`);
      setResult({ label: report.label, rows });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cargar el reporte.');
    } finally {
      setPending(false);
    }
  }

  async function exportReport() {
    if (!result?.rows.length || exporting) return;
    setExporting(true);
    setError('');
    try {
      await exportPdfDocument({
        title: `Reporte de ${result.label.toLowerCase()}`,
        fileName: `reporte-${result.label.toLowerCase()}`,
        details: result.rows.map((row) => ({
          label: `${row.id} · ${row.titular}`,
          value: [row.detalle, formatValue(row.valor), row.estado].filter(Boolean).join(' · '),
        })),
        items: [],
        summary: [],
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo exportar el reporte.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <Page>
      <Header title="Reportes" back />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <View style={s.row}>
            {reports.map((option) => (
              <Chip key={option.key} title={option.label} active={option.key === report.key}
                onPress={() => {
                  if (pending || exporting || report.key === option.key) return;
                  setReport(option);
                  setResult(undefined);
                  setError('');
                }} />
            ))}
          </View>
          <View style={s.row}>
            <View style={s.field}>
              <Text style={s.label}>Desde</Text>
              <TextInput accessibilityLabel="Fecha desde" placeholder="AAAA-MM-DD" placeholderTextColor={c.muted}
                value={from} onChangeText={setFrom} maxLength={10} style={s.input} />
            </View>
            <View style={s.field}>
              <Text style={s.label}>Hasta</Text>
              <TextInput accessibilityLabel="Fecha hasta" placeholder="AAAA-MM-DD" placeholderTextColor={c.muted}
                value={to} onChangeText={setTo} maxLength={10} style={s.input} />
            </View>
          </View>
          <Text style={s.label}>Cliente, producto o tienda</Text>
          <TextInput accessibilityLabel="Cliente, producto o tienda" value={query} onChangeText={setQuery}
            maxLength={100} style={s.input} />
          <Text style={s.label}>Transportista</Text>
          <TextInput accessibilityLabel="Transportista" value={carrier} onChangeText={setCarrier}
            placeholder="Todos" placeholderTextColor={c.muted} maxLength={80} style={s.input} />
          <Button title={pending ? 'Consultando…' : 'Consultar reporte'}
            disabled={pending || exporting} onPress={() => void search()} />
        </View>
        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        {result && (
          <>
            <Text accessibilityRole="header" style={s.title}>{result.label} · {result.rows.length} resultados</Text>
            {result.rows.length ? (
              <Button outline title={exporting ? 'Preparando PDF…' : 'Exportar PDF'}
                disabled={exporting} onPress={() => void exportReport()} />
            ) : <Message title="Sin resultados para estos filtros" />}
            {result.rows.slice(0, visible).map((row) => (
              <View key={row.id} style={s.card}>
                <Text style={s.title}>{row.titular || '—'}</Text>
                <Text style={s.meta}>{row.id} · {row.estado}</Text>
                {row.detalle ? <Text style={s.meta}>{row.detalle}</Text> : null}
                <Text style={s.label}>{formatValue(row.valor)}</Text>
              </View>
            ))}
            {visible < result.rows.length && (
              <Button outline title="Ver más resultados" onPress={() => setVisible(visible + 20)} />
            )}
          </>
        )}
      </ScrollView>
    </Page>
  );
}

export default function ReportsRoute() {
  return (
    <AuthGuard screenTitle="Reportes" requireSeller>
      <ReportsContent />
    </AuthGuard>
  );
}

const s = StyleSheet.create({
  content: { width: '100%', maxWidth: 660, alignSelf: 'center', padding: 16, gap: 12, paddingBottom: 28 },
  card: { padding: 16, gap: 9, borderWidth: 1, borderColor: c.border, borderRadius: 18, backgroundColor: c.surface },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { flex: 1, minWidth: 120, gap: 6 },
  input: { color: c.ink, borderWidth: 1, borderColor: c.border, borderRadius: 12, minHeight: 44, paddingHorizontal: 12 },
  title: { color: c.ink, fontSize: 16, fontWeight: '800' },
  label: { color: c.ink, fontWeight: '700' },
  meta: { color: c.muted },
  error: { color: c.danger },
});
