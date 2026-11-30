import { AuthGuard } from '@/features/auth/AuthGuard';
import { PublishProductScreen } from '@/features/publishing/PublishProductScreen';

export default function PublishProductRoute() {
  return (
    <AuthGuard requireSeller screenTitle="Publicar producto">
      <PublishProductScreen />
    </AuthGuard>
  );
}
