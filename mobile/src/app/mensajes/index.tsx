import { AuthGuard } from '@/features/auth/AuthGuard';
import { useLocalSearchParams } from 'expo-router';
import InboxScreen from '../../features/sales/messages/InboxScreen';

export default function MessagesRoute() {
    const { productId } = useLocalSearchParams<{ productId?: string }>();
    return (
        <AuthGuard screenTitle="Mensajes"
            loginHref={productId ? { pathname: '/login', params: { contactProduct: productId } } : '/login'}>
            <InboxScreen />
        </AuthGuard>
    );
}
