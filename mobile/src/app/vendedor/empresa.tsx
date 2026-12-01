import { AuthGuard } from '@/features/auth/AuthGuard';
import { AdminDirectoryScreen } from '@/features/administration/AdminDirectoryScreen';

export default function SellerCompanyRoute() {
  return (
    <AuthGuard requireSeller screenTitle="Mi empresa">
      <AdminDirectoryScreen kind="companies" ownCompany />
    </AuthGuard>
  );
}
