import { useState } from 'react';
import { Text, View } from 'react-native';
import { AuthGuard } from '@/features/auth/AuthGuard';
import { exportPdfDocument } from '@/features/purchases/services/pdfExport';
import { ActionButton, Card, Field, OptionPickerModal, ScreenShell, SectionTitle, StateGate, styles } from '@/features/publishing/ui';
import { useData } from '@/features/sales/ui';
import { apiGet, apiPost } from '@/services/api';

type Query = {
  id: string;
  name: string;
  parameters: { name: string; type: string; optional: boolean }[];
};
type Row = Record<string, unknown>;
const loadQueries = () => apiGet<Query[]>('/admin/database/queries');
const format = (value: unknown) => value == null ? '—' :
  typeof value === 'object' ? JSON.stringify(value) : String(value);

function QueriesScreen() {
  const catalog = useData(loadQueries);
  const [id, setId] = useState('');
  const [parameters, setParameters] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>();
  const [shown, setShown] = useState(20);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const selected = catalog.data?.find((query) => query.id === id);

  async function run() {
    if (!selected || busy) return;
    setError('');
    setRows(undefined);
    setShown(20);
    setBusy(true);
    try {
      const args = selected.parameters.map((parameter, index) => {
        const input = parameters[index]?.trim();
        if (!input) {
          if (!parameter.optional) throw new Error(`Completa ${parameter.name}.`);
          return null;
        }
        if (parameter.type !== 'jsonb' && !parameter.type.endsWith('[]')) return input;
        try {
          const parsed: unknown = JSON.parse(input);
          if (parameter.type.endsWith('[]') && !Array.isArray(parsed)) throw new Error();
          return parsed;
        } catch {
          throw new Error(`Revisa el formato JSON de ${parameter.name}.`);
        }
      });
      setRows(await apiPost<Row[]>(`/admin/database/queries/${encodeURIComponent(selected.id)}`, args));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo ejecutar la consulta.');
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (!rows?.length || exporting) return;
    setExporting(true);
    setError('');
    try {
      await exportPdfDocument({
        title: 'Consulta analítica de Shopping',
        fileName: 'consulta-shopping',
        details: rows.map((row, index) => ({
          label: `Resultado ${index + 1}`,
          value: Object.entries(row).map(([key, value]) => `${key} · ${format(value)}`).join(' | '),
        })),
        items: [],
        summary: [],
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo exportar la consulta.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <ScreenShell title="Consultas analíticas" subtitle="Funciones de PostgreSQL disponibles para administradores">
      <StateGate loading={catalog.loading} error={catalog.error} onRetry={catalog.reload}>
        <Card>
          <OptionPickerModal label="Consulta" value={id} disabled={busy || exporting}
            options={(catalog.data ?? []).map((query) => ({ label: query.name, value: query.id }))}
            onSelect={(value) => {
              const query = catalog.data?.find((item) => item.id === value);
              setId(value);
              setRows(undefined);
              setError('');
              setParameters(query?.parameters.map((parameter) => parameter.type === 'jsonb' ? '{}' : '') ?? []);
            }} />
          {selected?.parameters.map((parameter, index) => (
            <Field key={parameter.name}
              label={`${parameter.name} (${parameter.type})${parameter.optional ? ' · opcional' : ''}`}
              value={parameters[index] ?? ''} editable={!busy}
              onChangeText={(value) => setParameters((current) => current.map((entry, i) => i === index ? value : entry))} />
          ))}
          <ActionButton label="Ejecutar consulta" loading={busy} disabled={!selected || exporting} onPress={() => void run()} />
        </Card>
        {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
        {rows && (
          <>
            <SectionTitle title={`${rows.length} resultados`} />
            {!!rows.length && <ActionButton label="Exportar PDF" variant="outline" loading={exporting} onPress={() => void download()} />}
            {rows.slice(0, shown).map((row, index) => (
              <Card key={index}>
                {Object.entries(row).map(([name, value]) => (
                  <View key={name}>
                    <Text style={styles.fieldLabel}>{name}</Text>
                    <Text style={styles.hintText} selectable>{format(value)}</Text>
                  </View>
                ))}
              </Card>
            ))}
            {shown < rows.length && <ActionButton label="Ver más" variant="outline" onPress={() => setShown(shown + 20)} />}
          </>
        )}
      </StateGate>
    </ScreenShell>
  );
}

export default function AdminQueriesRoute() {
  return <AuthGuard requireAdmin screenTitle="Consultas analíticas"><QueriesScreen /></AuthGuard>;
}
