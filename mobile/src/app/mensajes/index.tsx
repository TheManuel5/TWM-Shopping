import { AuthGuard } from '@/features/auth/AuthGuard';
import InboxScreen from '../../features/sales/messages/InboxScreen';

export default function MessagesRoute() {
    return (
        <AuthGuard screenTitle="Mensajes">
            <InboxScreen />
        </AuthGuard>
    );
}