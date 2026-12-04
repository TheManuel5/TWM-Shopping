import { Box } from '@mui/material'
import { Fab, Tooltip } from '@mui/material'
import FunctionsOutlined from '@mui/icons-material/FunctionsOutlined'
import { useState } from 'react'
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import Sidebar, { drawerWidth } from './Sidebar'
import { headerOffset } from './layoutConstants'
import useAuth from '../../contexts/AuthContext/useAuth'

// En Figma (P01-P07 y P23), las vistas de tienda ocupan el ancho completo sin Sidebar lateral
const FULL_WIDTH_PATHS = [
  '/',
  '/inicio',
  '/catalogo',
  '/producto',
  '/servicio',
  '/carrito',
  '/checkout',
]

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { pathname } = useLocation()
  const { user } = useAuth()

  const isStorefrontView = FULL_WIDTH_PATHS.some(
    (prefix) => pathname === prefix || (prefix !== '/' && pathname.startsWith(prefix)),
  )
  const showSidebar = !isStorefrontView
  const showFunctionsShortcut =
    user?.canAdmin && user.role === 'Admin' && pathname.startsWith('/admin') && pathname !== '/admin/funciones-sql'

  const toggleMobileDrawer = () => {
    setMobileOpen((currentValue) => !currentValue)
  }

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <Navbar
        onMenuClick={toggleMobileDrawer}
        showSidebarToggle={showSidebar}
      />
      {showSidebar && (
        <Sidebar
          mobileOpen={mobileOpen}
          onClose={() => setMobileOpen(false)}
        />
      )}

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { md: showSidebar ? `calc(100% - ${drawerWidth}px)` : '100%' },
          minWidth: 0,
          p: { xs: 1.5, sm: 2.5, lg: 3.5 },
        }}
      >
        <Box aria-hidden="true" sx={{ height: headerOffset }} />
        <Outlet />
      </Box>
      {showFunctionsShortcut && (
        <Tooltip title="Funciones Olga" placement="left">
          <Fab
            component={RouterLink}
            to="/admin/funciones-sql"
            color="primary"
            size="medium"
            aria-label="Abrir Funciones Olga"
            sx={{
              position: 'fixed',
              right: { xs: 16, sm: 28 },
              bottom: { xs: 16, sm: 28 },
              zIndex: (theme) => theme.zIndex.drawer + 1,
              boxShadow: 3,
            }}
          >
            <FunctionsOutlined />
          </Fab>
        </Tooltip>
      )}
    </Box>
  )
}
