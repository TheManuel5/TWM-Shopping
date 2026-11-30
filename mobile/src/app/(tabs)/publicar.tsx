import { AuthGuard } from '@/features/auth/AuthGuard';
import { SellerHubScreen } from '@/features/publishing/SellerHubScreen';

export default function PublishRoute() {
  return (
    <AuthGuard requireSeller screenTitle="Publicar">
      <SellerHubScreen />
    </AuthGuard>
  );
}
