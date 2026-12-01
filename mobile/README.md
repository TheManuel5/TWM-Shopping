# Shopping móvil

Aplicación React Native con Expo SDK 58 y Expo Router. La app móvil y la web de Shopping comparten la API .NET y los datos PostgreSQL.

## Ejecutar en Expo Go

Requisitos: Node.js 22.13 o posterior (verificado con Node 24), .NET 10, PostgreSQL con los datos del proyecto y Expo Go compatible con SDK 58.

Desde mobile:

```powershell
npm ci
```

En una terminal, detener cualquier API anterior que ocupe el mismo puerto e iniciar la API para la red local:

```powershell
.\scripts\start-backend.ps1
```

En otra terminal, desde mobile:

```powershell
npx expo start --go
```

Escanear el QR en Expo Go para Android. El teléfono y la computadora deben compartir red. La app deduce la dirección del servidor Expo y utiliza el puerto API 5156. Si Expo usa un túnel o la API está en otra computadora, crear .env.local con la IP real de la computadora del backend:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.100:5156/api
```

Reiniciar Expo después de cambiarla. La configuración de la API se lee al iniciar Expo. Para probar en un teléfono físico, usa la IP local del PC o deja que Expo la detecte si ambos dispositivos comparten red y el puerto 5156 está accesible. Las variables EXPO_PUBLIC se incluyen en la aplicación distribuida y deben contener únicamente valores públicos.

El script inicia la API con 0.0.0.0:5156 y permite el origen web http://localhost:8081 únicamente en su proceso. No edita Program.cs, appsettings ni el .env privado; restaura las variables al salir. Para otro puerto usar -Port 5158 y configurar ese puerto también en la app. La vista web se abre con npm run web; si Expo elige otro puerto, indicarlo al script con -WebPort.

## Catálogo y navegación

- Cinco accesos inferiores: Inicio, Categorías, Publicar, Mis productos y Mi cuenta.
- Inicio con búsqueda, publicaciones reales y acceso a servicios. La pestaña Categorías abre la navegación por categorías y subcategorías.
- Categorías y subcategorías a partir de IDs y children reales. Se conserva el grupo Productos o Servicios, incluso si comparten una categoría.
- Catálogo con búsqueda sin acentos, tipo, disponibilidad, rango de precios y orden. Se muestran bloques de 20 elementos. La API actual entrega el estado completo; la paginación de pantalla es local.
- Detalles de producto y servicio, galería, variantes, stock, cantidad, precio, vendedor y relacionados.
- Reseñas de compras entregadas, preguntas públicas y respuestas del vendedor. Los envíos requieren una sesión válida. Si hay un conflicto de revisión, la app recarga los datos y permite reintentar.
- Estados de carga, error, reintento, catálogo vacío y publicación inexistente.

Las imágenes de categoría reutilizadas de la web se identifican como referenciales; nombres, precios, stock y opiniones provienen del servidor. No se inventan ventas ni valoraciones.

## Rutas e integración

| Ruta                                          | Responsable o contrato                                                                                                     |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| / y /categorias                               | Jheferson                                                                                                                  |
| /categoria/[id]                               | Jheferson; recibe id y group                                                                                               |
| /catalogo                                     | Jheferson; recibe q, category (ID), group, type (Producto o Servicio)                                                      |
| /producto/[id], /servicio/[id], /resenas/[id] | Jheferson; ID completo como P-1-20000001-3                                                                                 |
| /cuenta                                       | Entrada para autenticación y perfil de Samuel y Gaby                                                                       |
| /carrito                                      | Entrada de Gaby; recibe productId, sku, quantity. El receptor valida contra servidor; navegar todavía no guarda una compra |
| /mensajes                                     | Bandeja de Rolando. Recibe productId al contactar desde una ficha y permite abrir la conversación con su vendedor          |
| /publicar y /mis-productos                    | Entradas de Manuel                                                                                                         |
| /pedidos-vendedor y /despachos                | Pedidos, seguimiento, zonas de envío y método de cálculo que aplica el carrito.                                             |
| /reportes                                     | Consultas de ventas, clientes y logística con PDF para vendedores y administradores.                                        |
| /admin/categorias y /admin/moderacion         | Gestión del catálogo, interacciones pendientes y vigencia de cotizaciones.                                                  |

src/app contiene rutas y layouts. Los detalles viven en el Stack raíz para mantener historial de navegación; las cinco pantallas principales están en (tabs). El contenido del catálogo está en src/features/catalog. Los componentes y colores comunes están en src/components/shopping y src/theme/shopping.ts.

El cliente común en src/services/api incluye credenciales para que la API reconozca la sesión. AuthProvider lo conecta al catálogo y actualiza los datos al iniciar o cerrar sesión.

Jheferson mantiene layouts y nombres de rutas. Los demás añaden implementaciones en sus carpetas de features y sustituyen su ruta de entrada. Coordinar dependencias y archivos compartidos antes de modificarlos.

## Comprobaciones

```powershell
npm run lint
npm run typecheck
npm test
npx expo-doctor
npx expo export --platform android --output-dir dist-android
```

Las pruebas automatizadas cubren autenticación, integración del catálogo, filtros, descuentos y validación de publicaciones. En Expo Go, comprobar la sesión, la compra y su seguimiento, el chat desde una ficha, la respuesta a una pregunta, la configuración de despachos y los reportes con cuentas de los roles correspondientes.
