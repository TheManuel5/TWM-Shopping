import { AuthGuard } from '@/features/auth/AuthGuard';
import { SellerHubScreen } from '@/features/publishing/SellerHubScreen';

export default function SellerHubRoute() {
  return (
    <AuthGuard requireSeller screenTitle="Panel del vendedor">
      <SellerHubScreen />
    </AuthGuard>
  );
}
