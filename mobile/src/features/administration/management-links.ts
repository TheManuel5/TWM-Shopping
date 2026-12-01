import type { MaterialIcons } from '@expo/vector-icons';
import type { Href } from 'expo-router';

type ManagementLink = {
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  href: Href;
};

export const salesLinks: ManagementLink[] = [
  { label: 'Mi empresa', icon: 'business', href: '/vendedor/empresa' },
  { label: 'Panel de control', icon: 'dashboard', href: '/vendedor/panel' },
  { label: 'Publicar producto', icon: 'sell', href: '/vendedor/publicar-producto' },
  { label: 'Publicar servicio', icon: 'storefront', href: '/vendedor/publicar-servicio' },
  { label: 'Ventas y pedidos', icon: 'receipt-long', href: '/pedidos-vendedor' },
  { label: 'Inventario y ofertas', icon: 'inventory-2', href: '/vendedor/inventario' },
  { label: 'Gestionar publicaciones', icon: 'shopping-bag', href: '/vendedor/mis-productos' },
  { label: 'Despachos y tarifas', icon: 'local-shipping', href: '/despachos' },
  { label: 'Reportes', icon: 'assessment', href: '/reportes' },
];

export const adminLinks: ManagementLink[] = [
  { label: 'Estadísticas generales', icon: 'bar-chart', href: '/admin/dashboard' },
  { label: 'Gestión de usuarios', icon: 'group', href: '/admin/usuarios' },
  { label: 'Empresas registradas', icon: 'domain', href: '/admin/empresas' },
  { label: 'Administrar categorías', icon: 'category', href: '/admin/categorias' },
  { label: 'Consultas SQL', icon: 'query-stats', href: '/admin/consultas' },
  { label: 'Moderación', icon: 'shield', href: '/admin/moderacion' },
];
