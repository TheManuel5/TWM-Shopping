import { AuthGuard } from '@/features/auth/AuthGuard';
import { PublishServiceScreen } from '@/features/publishing/PublishServiceScreen';

export default function PublishServiceRoute() {
  return (
    <AuthGuard requireSeller screenTitle="Publicar servicio">
      <PublishServiceScreen />
    </AuthGuard>
  );
}
