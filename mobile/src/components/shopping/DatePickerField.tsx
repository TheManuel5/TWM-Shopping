import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { createElement, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors as c } from '@/theme/shopping';

type DatePickerFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  accessibilityLabel?: string;
  error?: string;
  maxDate?: Date;
  clearable?: boolean;
  style?: StyleProp<ViewStyle>;
};

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  return date.getFullYear() === Number(match[1])
    && date.getMonth() === Number(match[2]) - 1
    && date.getDate() === Number(match[3])
    ? date
    : null;
}

function toIsoDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function displayDate(value: string): string {
  const date = parseIsoDate(value);
  return date
    ? new Intl.DateTimeFormat('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date)
    : '';
}

const webInputStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  height: 46,
  boxSizing: 'border-box',
  padding: '0 12px',
  border: `1px solid ${c.border}`,
  borderRadius: 12,
  backgroundColor: c.surface,
  color: c.ink,
  fontFamily: 'inherit',
  fontSize: 15,
};

export function DatePickerField({
  label,
  value,
  onChange,
  accessibilityLabel,
  error,
  maxDate,
  clearable = false,
  style,
}: DatePickerFieldProps) {
  const [pickerVisible, setPickerVisible] = useState(false);
  const [draftDate, setDraftDate] = useState(
    () => parseIsoDate(value) ?? maxDate ?? new Date(),
  );
  const formattedDate = displayDate(value);

  function openPicker() {
    setDraftDate(parseIsoDate(value) ?? maxDate ?? new Date());
    setPickerVisible(true);
  }

  const field = Platform.OS === 'web'
    ? createElement('input', {
      type: 'date',
      value,
      max: maxDate ? toIsoDate(maxDate) : undefined,
      'aria-label': accessibilityLabel ?? label,
      onChange: (event) => onChange(event.currentTarget.value),
      style: error ? { ...webInputStyle, borderColor: c.danger } : webInputStyle,
    })
    : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        onPress={openPicker}
        style={[styles.trigger, error && styles.errorTrigger]}
      >
        <Ionicons name="calendar-outline" size={19} color={c.primary} />
        <Text style={formattedDate ? styles.value : styles.placeholder} numberOfLines={1}>
          {formattedDate || 'Seleccionar fecha'}
        </Text>
      </Pressable>
    );

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.controlRow}>
        {field}
        {clearable && value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Limpiar ${label.toLowerCase()}`}
            hitSlop={8}
            onPress={() => onChange('')}
            style={styles.clearButton}
          >
            <Ionicons name="close-circle" size={20} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {Platform.OS !== 'web' ? (
        <Modal
          animationType="slide"
          onRequestClose={() => setPickerVisible(false)}
          transparent
          visible={pickerVisible}
        >
          <View style={styles.modalRoot}>
            <Pressable
              accessibilityLabel="Cerrar selector de fecha"
              onPress={() => setPickerVisible(false)}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{label}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar"
                  hitSlop={8}
                  onPress={() => setPickerVisible(false)}
                >
                  <Ionicons name="close" size={22} color={c.ink} />
                </Pressable>
              </View>
              <DateTimePicker
                value={draftDate}
                mode="date"
                display="inline"
                presentation="inline"
                maximumDate={maxDate}
                locale="es-CL"
                accentColor={c.primary}
                onValueChange={(_event, date) => setDraftDate(date)}
                style={styles.nativePicker}
              />
              <View style={styles.actions}>
                <Pressable onPress={() => setPickerVisible(false)} style={styles.cancelButton}>
                  <Text style={styles.cancelText}>Cancelar</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    onChange(toIsoDate(draftDate));
                    setPickerVisible(false);
                  }}
                  style={styles.confirmButton}
                >
                  <Text style={styles.confirmText}>Confirmar</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  label: { color: c.ink, fontSize: 13, fontWeight: '700' },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trigger: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    backgroundColor: c.surface,
  },
  errorTrigger: { borderColor: c.danger },
  value: { flex: 1, color: c.ink, fontSize: 15 },
  placeholder: { flex: 1, color: c.muted, fontSize: 15 },
  clearButton: {
    width: 30,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { color: c.danger, fontSize: 12, fontWeight: '600' },
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(3,12,46,0.35)',
  },
  modalCard: {
    gap: 12,
    padding: 18,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: c.surface,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: { color: c.ink, fontSize: 16, fontWeight: '800' },
  nativePicker: { alignSelf: 'stretch' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelButton: { paddingHorizontal: 14, paddingVertical: 11 },
  cancelText: { color: c.muted, fontWeight: '700' },
  confirmButton: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: c.primary,
  },
  confirmText: { color: '#FFFFFF', fontWeight: '800' },
});
