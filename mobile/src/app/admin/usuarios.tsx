import { AuthGuard } from '@/features/auth/AuthGuard';
import { UsersScreen } from '@/features/administration/UsersScreen';

export default function AdminUsersRoute() {
  return (
    <AuthGuard requireAdmin screenTitle="Gestión de usuarios">
      <UsersScreen />
    </AuthGuard>
  );
}
