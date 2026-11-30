import { AuthGuard } from '@/features/auth/AuthGuard';
import { CompaniesScreen } from '@/features/administration/CompaniesScreen';

export default function AdminCompaniesRoute() {
  return (
    <AuthGuard requireAdmin screenTitle="Empresas">
      <CompaniesScreen />
    </AuthGuard>
  );
}
