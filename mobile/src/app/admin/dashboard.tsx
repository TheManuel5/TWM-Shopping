import { AuthGuard } from '@/features/auth/AuthGuard';
import AdminDashboardScreen from '@/features/administration/AdminDashboardScreen';

export default function AdminDashboardRoute() {
  return (
    <AuthGuard requireAdmin screenTitle="Estadísticas generales">
      <AdminDashboardScreen />
    </AuthGuard>
  );
}
