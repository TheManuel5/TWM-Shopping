import { AuthGuard } from '@/features/auth/AuthGuard';
import { useCallback, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { list, request, save, type Profile } from '../../features/sales/api';
import { LoadStatus, Screen, styles, useData, violet } from '../../features/sales/ui';

type Message = { id: string; conversationId: string; senderRut: string; text: string };
type Thread = { id: string; name: string; customerName: string; sellerRut: string };

function ConversationContent() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        const [profile, threads, messages] = await Promise.all([
            request<Profile>('/auth/me'),
            list<Thread>('conversaciones'),
            list<Message>('mensajes'),
        ]);
        const thread = threads.items.find((item) => item.id === id);
        if (!thread) throw new Error('No se encontró la conversación.');
        return {
            profile, thread,
            messages: messages.items.filter((item) => item.conversationId === id),
        };
    }, [id]);
    const query = useData(load);

    async function send() {
        const text = draft.trim();
        if (!id || !text || sending) return;
        setSending(true);
        setError('');
        try {
            const current = await list<Message>('mensajes');
            await save('mensajes', current.revision, { conversationId: id, text });
            setDraft('');
            await query.reload();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'No se pudo enviar el mensaje.');
        } finally {
            setSending(false);
        }
    }

    const data = query.data;
    const title = data
        ? (data.profile.rut === data.thread.sellerRut ? data.thread.customerName : data.thread.name)
        : 'Conversación';

    return (
        <Screen
            title={title}
            subtitle="Mensajes"
            footer={
                <View style={chat.composer}>
                    {error ? <Text style={styles.error}>{error}</Text> : null}
                    <View style={chat.composerRow}>
                        <TextInput
                            value={draft}
                            onChangeText={setDraft}
                            placeholder="Escribe un mensaje…"
                            placeholderTextColor="#8A8DA0"
                            accessibilityLabel="Escribir un mensaje"
                            style={chat.composerInput}
                            multiline
                            maxLength={500}
                            editable={!sending && Boolean(data) && !query.error}
                        />
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={sending ? 'Enviando mensaje' : 'Enviar mensaje'}
                            disabled={sending || !draft.trim() || !data || Boolean(query.error)}
                            onPress={() => void send()}
                            style={({ pressed }) => [
                                chat.sendButton,
                                (sending || !draft.trim() || !data || Boolean(query.error)) && chat.sendButtonDisabled,
                                pressed && chat.sendButtonPressed,
                            ]}
                        >
                            {sending ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                                <Ionicons name="send" size={18} color="#FFFFFF" />
                            )}
                        </Pressable>
                    </View>
                    <Text style={chat.composerHint}>Máximo 500 caracteres</Text>
                </View>
            }
        >
            <LoadStatus {...query} />
            {data && !query.error && data.messages.length === 0 ? (
                <View style={chat.emptyState}>
                    <View style={chat.emptyIcon}>
                        <Ionicons name="chatbubble-ellipses-outline" size={24} color={violet} />
                    </View>
                    <Text style={chat.emptyTitle}>Inicia la conversación</Text>
                    <Text style={chat.emptyText}>
                        Escribe tu primer mensaje para continuar por aquí.
                    </Text>
                </View>
            ) : null}
            {data && !query.error
                ? data.messages.map((message) => {
                    const mine = message.senderRut === data.profile.rut;
                    return (
                        <View
                            key={message.id}
                            style={[chat.messageRow, mine && chat.messageRowMine]}
                        >
                            {!mine ? (
                                <View style={chat.messageAvatar}>
                                    <Text style={chat.messageAvatarText}>
                                        {title.slice(0, 1).toUpperCase()}
                                    </Text>
                                </View>
                            ) : null}
                            <View style={[chat.bubble, mine ? chat.bubbleMine : chat.bubbleOther]}>
                                <Text style={[chat.messageText, mine && chat.messageTextMine]}>
                                    {message.text}
                                </Text>
                            </View>
                        </View>
                    );
                })
                : null}
        </Screen>
    );
}

const chat = StyleSheet.create({
    composer: {
        gap: 8,
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 10,
        borderTopWidth: 1,
        borderTopColor: '#EEEAF5',
        backgroundColor: '#FFFFFF',
    },
    composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
    composerInput: {
        flex: 1,
        minHeight: 48,
        maxHeight: 112,
        paddingHorizontal: 15,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#E5E1EF',
        borderRadius: 18,
        backgroundColor: '#FAF9FD',
        color: '#030C2E',
        fontSize: 14,
    },
    sendButton: {
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 16,
        backgroundColor: violet,
    },
    sendButtonDisabled: { backgroundColor: '#B9AEDF' },
    sendButtonPressed: { opacity: 0.8 },
    composerHint: { color: '#8A8DA0', fontSize: 10, textAlign: 'right' },
    emptyState: {
        alignItems: 'center',
        gap: 9,
        padding: 24,
        borderWidth: 1,
        borderColor: '#EEEAF5',
        borderRadius: 18,
        backgroundColor: '#FFFFFF',
    },
    emptyIcon: {
        width: 52,
        height: 52,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 26,
        backgroundColor: '#F0ECFF',
    },
    emptyTitle: { color: '#030C2E', fontSize: 15, fontWeight: '800', textAlign: 'center' },
    emptyText: { color: '#77768A', fontSize: 12, lineHeight: 18, textAlign: 'center' },
    messageRow: { width: '100%', flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    messageRowMine: { justifyContent: 'flex-end' },
    messageAvatar: {
        width: 28,
        height: 28,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 14,
        backgroundColor: '#F0ECFF',
    },
    messageAvatarText: { color: violet, fontSize: 11, fontWeight: '800' },
    bubble: {
        maxWidth: '82%',
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderWidth: 1,
        borderRadius: 18,
    },
    bubbleMine: {
        borderColor: violet,
        borderTopRightRadius: 6,
        borderBottomRightRadius: 5,
        backgroundColor: violet,
    },
    bubbleOther: {
        borderColor: '#EEEAF5',
        borderTopLeftRadius: 6,
        borderBottomLeftRadius: 5,
        backgroundColor: '#FFFFFF',
        shadowColor: '#39218F',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 5,
        elevation: 1,
    },
    messageText: { color: '#030C2E', fontSize: 14, lineHeight: 20 },
    messageTextMine: { color: '#FFFFFF' },
});

export default function ConversationScreen() {
    return (
        <AuthGuard screenTitle="Conversación">
            <ConversationContent />
        </AuthGuard>
    );
}