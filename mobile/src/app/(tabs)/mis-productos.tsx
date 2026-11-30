import { AuthGuard } from '@/features/auth/AuthGuard';
import { MyProductsScreen } from '@/features/publishing/MyProductsScreen';

export default function ProductsRoute() {
  return (
    <AuthGuard requireSeller screenTitle="Mis productos">
      <MyProductsScreen />
    </AuthGuard>
  );
}
