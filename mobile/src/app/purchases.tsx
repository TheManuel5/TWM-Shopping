import { useLocalSearchParams } from 'expo-router';
import { AuthGuard } from '@/features/auth/AuthGuard';
import PurchasesScreen, {
  type PurchasesSubScreen,
} from '@/features/purchases/purchases-screen';

const ALLOWED_SCREENS: PurchasesSubScreen[] = [
  'home',
  'cart',
  'favorites',
  'orders',
  'returns',
  'quotes',
  'profile',
  'addresses',
];

export default function PurchasesRoute() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const initialScreen = ALLOWED_SCREENS.includes(params.tab as PurchasesSubScreen)
    ? (params.tab as PurchasesSubScreen)
    : 'home';

  return (
    <AuthGuard
      screenTitle={initialScreen === 'favorites' ? 'Mis favoritos' : 'Mis compras'}
      loginHref={initialScreen === 'favorites' ? { pathname: '/login', params: { next: 'favorites' } } : '/login'}
    >
      <PurchasesScreen initialScreen={initialScreen} />
    </AuthGuard>
  );
}
