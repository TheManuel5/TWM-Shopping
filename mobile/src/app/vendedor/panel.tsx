import { AuthGuard } from '@/features/auth/AuthGuard';
import { SellerDashboardScreen } from '@/features/publishing/SellerDashboardScreen';

export default function SellerDashboardRoute() {
  return (
    <AuthGuard requireSeller screenTitle="Panel de control">
      <SellerDashboardScreen />
    </AuthGuard>
  );
}
