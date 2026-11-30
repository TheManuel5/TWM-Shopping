import { AuthGuard } from '@/features/auth/AuthGuard';
import { InventoryScreen } from '@/features/publishing/InventoryScreen';

export default function InventoryRoute() {
  return (
    <AuthGuard requireSeller screenTitle="Inventario">
      <InventoryScreen />
    </AuthGuard>
  );
}
