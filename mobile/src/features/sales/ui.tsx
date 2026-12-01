import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Header } from '@/components/shopping/ui';
import { colors as c } from '@/theme/shopping';

export const violet = c.primary;

export const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 18, gap: 12, paddingBottom: 28 },
    title: { fontSize: 22, fontWeight: '800', color: c.ink },
    strong: { fontWeight: '700', color: c.ink },
    secondary: { color: c.muted },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#EEEAF5',
        padding: 14,
        gap: 6,
    },
    input: {
        backgroundColor: '#FFFFFF', borderColor: '#DCE0EC', borderWidth: 1,
        borderRadius: 12, padding: 12, color: '#030C2E',
    },
    button: { backgroundColor: c.primarySoft, borderRadius: 14, minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10 },
    active: { backgroundColor: violet },
    error: { color: '#A61B36' },
});

export const clp = new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
});

export function Action({
    label, onPress, active = false, disabled = false,
}: {
    label: string;
    onPress: () => void;
    active?: boolean;
    disabled?: boolean;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onPress}
            style={[styles.button, active && styles.active, disabled && { opacity: 0.5 }]}
        >
            <Text style={{ color: active ? '#FFFFFF' : violet, fontWeight: '700' }}>{label}</Text>
        </Pressable>
    );
}

export function Screen({
    title,
    subtitle = 'Shopping',
    children,
    footer,
}: {
    title: string;
    subtitle?: string;
    children: ReactNode;
    footer?: ReactNode;
}) {
    return (
        <SafeAreaView edges={footer ? ['top', 'bottom'] : ['top']} style={styles.screen}>
            <Header title={title} subtitle={subtitle} back />
            {footer ? (
                <KeyboardAvoidingView
                    style={{ flex: 1 }}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <ScrollView
                        style={{ flex: 1 }}
                        contentContainerStyle={styles.content}
                        keyboardShouldPersistTaps="handled"
                    >
                        {children}
                    </ScrollView>
                    {footer}
                </KeyboardAvoidingView>
            ) : (
                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    {children}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

export function useData<T>(load: () => Promise<T>) {
    const [data, setData] = useState<T>();
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);

    const reload = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            setData(await load());
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los datos.');
        } finally {
            setLoading(false);
        }
    }, [load]);

    useEffect(() => {
        let active = true;
        load()
            .then((result) => {
                if (!active) return;
                setData(result);
                setError('');
            })
            .catch((cause) => {
                if (!active) return;
                setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los datos.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [load]);

    return { data, error, loading, reload };
}

export function LoadStatus({
    loading, error, reload,
}: {
    loading: boolean;
    error: string;
    reload: () => void;
}) {
    if (loading) return <ActivityIndicator color={violet} />;
    if (!error) return null;

    return (
        <>
            <Text style={styles.error}>{error}</Text>
            <Action label="Reintentar" onPress={reload} />
        </>
    );
}
