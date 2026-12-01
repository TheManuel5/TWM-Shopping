import { useAuth } from '@/features/auth/AuthProvider';
import AccountScreen from '@/features/auth/AccountScreen';
import PurchasesScreen from '@/features/purchases/purchases-screen';

export default function AccountRoute() {
  const { status, user } = useAuth();
  if (status === 'authenticated' && user) {
    return <PurchasesScreen initialScreen="home" />;
  }
  return <AccountScreen />;
}
