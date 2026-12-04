import AccountDashboard from '../pages/AccountDashboard/AccountDashboard'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import AnalyticsReportsPage from '../pages/AnalyticsReports/AnalyticsReportsPage'
import CartPage from '../pages/Cart/CartPage'
import CatalogPage from '../pages/Catalog/CatalogPage'
import CheckoutPage from '../pages/Checkout/CheckoutPage'
import Home from '../pages/Home/Home'
import InventoryOffersPage from '../pages/InventoryOffers/InventoryOffersPage'
import FuncionesSqlPage from '../pages/FuncionesSql/FuncionesSqlPage'
import Login from '../pages/Login/LoginPage'
import ManageCompaniesPage from '../pages/ManageCompanies/ManageCompaniesPage'
import ManageUsersPage from '../pages/ManageUsers/ManageUsersPage'
import MessagesPage from '../pages/Messages/MessagesPage'
import Orders from '../pages/Orders/Orders'
import OrdersReturnsPage from '../pages/OrdersReturns/OrdersReturnsPage'
import OrderTrackingPage from '../pages/OrderTracking/OrderTrackingPage'
import ProductDetailPage from '../pages/ProductDetail/ProductDetailPage'
import ProductsPage from '../pages/Products/ProductsPage'
import PublishProductPage from '../pages/PublishProduct/PublishProductPage'
import PublishServicePage from '../pages/PublishService/PublishServicePage'
import QuotesPage from '../pages/Quotes/QuotesPage'
import Register from '../pages/Register/Register'
import RegisterSuccess from '../pages/Register/RegisterSuccess'
import SellerDashboardPage from '../pages/SellerDashboard/SellerDashboardPage'
import ServiceDetailPage from '../pages/ServiceDetail/ServiceDetailPage'
import Settings from '../pages/Settings/Settings'
import ShippingRatesPage from '../pages/ShippingRates/ShippingRatesPage'
import UserProfile from '../pages/UserProfile/UserProfile'
import WishlistPage from '../pages/Wishlist/WishlistPage'
import { GuestOnlyRoute, ProtectedRoute } from './RouteGuards'

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Rutas de Autenticación (P09 y Login) */}
        <Route element={<GuestOnlyRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/register-success" element={<RegisterSuccess />} />
        </Route>

        {/* Layout Principal con Navbar + Mega-Menú (P02) + Sidebar Dinámico */}
        <Route element={<AppLayout />}>
          {/* Storefront Público (P01 a P07 y P23) */}
          <Route path="/" element={<Navigate to="/inicio" replace />} />
          <Route path="/inicio" element={<Home />} />
          <Route path="/catalogo" element={<CatalogPage />} />
          <Route path="/producto/:id" element={<ProductDetailPage />} />
          <Route path="/servicio/:id" element={<ServiceDetailPage />} />
          <Route path="/carrito" element={<CartPage />} />

          {/* Panel Mi Cuenta (Cliente P08 - P14) */}
          <Route path="/favoritos" element={<WishlistPage />} />

          {/* Rutas Protegidas y Paneles de Gestión / Administración (P15 - P22) */}
          <Route element={<ProtectedRoute />}>
            <Route path="/mi-panel" element={<AccountDashboard />} />
            <Route path="/mis-compras" element={<OrdersReturnsPage />} />
            <Route path="/cotizaciones" element={<QuotesPage />} />
            <Route path="/mensajes" element={<MessagesPage />} />
            <Route path="/pedido/:id" element={<OrderTrackingPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/perfil" element={<UserProfile />} />
            <Route path="/configuracion" element={<Settings />} />

            {/* Rutas existentes del equipo (P18 Gestión de Pedidos y CRUD Catálogo) */}
            <Route path="/crud-1" element={<Orders />} />
            <Route path="/crud-2" element={<ProductsPage />} />

            {/* Vistas del Emprendedor / Vendedor (P15, P16, P17, P21, P22) */}
            <Route path="/vendedor/empresa" element={<ManageCompaniesPage />} />
            <Route path="/vendedor/dashboard" element={<SellerDashboardPage />} />
            <Route path="/vendedor/usuarios" element={<ManageUsersPage />} />
            <Route path="/vendedor/publicar-producto" element={<PublishProductPage />} />
            <Route path="/vendedor/publicar-servicio" element={<PublishServicePage />} />
            <Route path="/vendedor/inventario" element={<InventoryOffersPage />} />
            <Route path="/vendedor/despachos" element={<ShippingRatesPage />} />

            {/* Vistas del Administrador (P19, P20 y Módulo Analítico Etapa 11) */}
            <Route path="/admin/dashboard" element={<AccountDashboard global />} />
            <Route path="/admin/usuarios" element={<ManageUsersPage />} />
            <Route path="/admin/empresas" element={<ManageCompaniesPage />} />
            <Route path="/admin/reportes" element={<AnalyticsReportsPage />} />
            <Route path="/admin/funciones-sql" element={<FuncionesSqlPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/inicio" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
