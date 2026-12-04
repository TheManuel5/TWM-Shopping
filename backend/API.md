# API relacional local

Base `http://localhost:5156/api`. JSON UTF-8, cookie HttpOnly `shopping.session`, SameSite Strict; frontend con `credentials: include`. CORS localhost/127.0.0.1 en 5173 y 5174. OpenAPI en Development: `/openapi/v1.json`.

| Método | Ruta | Contrato |
|---|---|---|
| GET | `/health`, `/health/database` | Salud del proceso y conexión PostgreSQL |
| POST | `/auth/register` | rut, nombre, email, password, telefono, direccion, fechaNacimiento, rol y address con street/number/communeId. 201, sin Admin |
| POST | `/auth/login` | rut, password, remember; perfil y cookie |
| GET | `/auth/me` | Perfil público, sin hash |
| POST | `/auth/logout` | 204 |
| PUT | `/auth/password` | current, next; bcrypt y revocación de otras sesiones |
| GET | `/state` | revision, source=`public`, dataMode=`relational`, collections filtradas por identidad. Envía Content-Length y se sirve desde memoria mientras la base no cambie |
| PUT | `/state/transaction` | revision, changes, delta opcional y deleted opcional; validación y transacción. Si solo cambian cart, wishlist, selectedVendor o comuna responde `partial: true` con esas colecciones y la nueva revisión |
| GET | `/{recurso}` o `/{recurso}/{id}` | revision e items/item |
| POST | `/{recurso}` | Objeto de creación; If-Match con revision |
| PUT | `/{recurso}/{id}` | Objeto actualizado completo; If-Match |
| DELETE | `/{recurso}/{id}` | If-Match; restricciones del dominio y SQL |
| POST | `/ventas/preview` | items, vendor, address, deliveryMode, payment; cálculo servidor |
| POST | `/ventas/checkout` | Mismo cuerpo más requestId único; stock/venta/líneas/envío/pago en una transacción |
| GET | `/reportes/ventas`, `/reportes/clientes`, `/reportes/logistica` | from, to, q, carrier; Admin o vendedor con datos propios |
| GET | `/admin/database/tables` | Tablas permitidas, solo Admin |
| GET/POST/PUT/DELETE | `/admin/database/tables/{tabla}` | Lectura hasta 100 filas; mutaciones con fields y key JSON; nunca devuelve passwd |
| GET | `/admin/database/queries` | Firmas de funciones analíticas verificadas |
| POST | `/admin/database/queries/{id}` | Array de parámetros, tipos validados; resultado SQL |
| GET | `/admin/database/functions` | Solo funciones auxiliares de RUN/RUT y correo, más rutinas conectadas a triggers; solo Admin |
| POST | `/admin/database/functions/{id}` | Ejecuta una función auxiliar permitida y revierte la transacción; devuelve filas sin `passwd` |
| GET | `/admin/database/functions/{id}/trigger-sample` | Prepara clave y datos de ejemplo para el trigger seleccionado |
| POST | `/admin/database/functions/{id}/trigger-demo` | Ejecuta el trigger asociado a la fila de ejemplo y revierte la transacción |
| PUT | `/admin/database/accounts/{rut}/password` | next; solo Admin |

Recursos: `catalogo`, `productos`, `servicios`, `usuarios`, `empresas`, `pedidos`, `cotizaciones`, `devoluciones`, `tarifas`, `categorias`, `mensajes`, `conversaciones`. Categorías jerárquicas se modifican mediante `/state/transaction`. Los IDs de catálogo tienen formato `P-ID-RUT` o `S-ID-RUT`: distinguen tipo y vendedor.

El cuerpo de checkout utiliza `items:[{id,dbId,sku,qty,price}]`, `vendor`, `address` perteneciente a la sesión, `deliveryMode` (Despacho/Retiro), `payment` y, cuando corresponde, cardLast4/transferCode. No enviar números completos de tarjeta. Los precios, IVA, descuentos, edad, stock y cotización se verifican en servidor. Un requestId repetido devuelve la misma compra.

401 sin sesión, 403 sin permisos, 400 al violar reglas, 409 ante revisión obsoleta, 429 por límite de autenticación. Los errores no devuelven conexiones ni contraseñas. La cuenta importada se consulta en Cliente/Emprendedor; shopping_ui guarda permisos y versiones de sesión. No hay semilla de cuentas de aplicación.

## DTOs

Cada endpoint recibe y devuelve un DTO definido en `backend/TWM.API/src/Dtos`. El JSON usa nombres en camelCase y es el mismo que antes de introducir los DTOs.

| Área | Entrada | Salida |
|---|---|---|
| Autenticación | `RegisterRequest` (con `RegisterAddressRequest`), `LoginRequest`, `ChangePasswordRequest` | `UserProfileResponse` (sin hash ni versión de sesión) |
| Compras | `CheckoutRequest` con `CheckoutItemRequest` y `CheckoutAddressRequest` | `CheckoutPreviewResponse`, `CheckoutResponse` |
| Estado | `StateTransactionRequest` | `StateSnapshotResponse` (`partial: true` en guardados rápidos) |
| Recursos | Objeto del recurso + If-Match | `ResourceListResponse`, `ResourceItemResponse`, `StateSnapshotResponse` |
| Reportes | `ReportQuery` (from, to, q, carrier) | `ReportRowResponse[]` |
| Administración | `AdminPasswordRequest`, `TableMutationRequest` | `TableInfoResponse[]`, `QueryInfoResponse[]`, `StatusResponse` |
| Salud | — | `HealthResponse`, `DatabaseHealthResponse` |
| Errores | — | `ErrorResponse`: `message`, `traceId` y, en validaciones, `errors` por campo |

Un DTO inválido responde 400 con `ErrorResponse` y mensajes en español; por ejemplo `{"message":"Indica el RUT.","errors":{"Rut":["Indica el RUT."]}}`. Los identificadores (`id`, `sku`, `quoteId`) se aceptan como texto o número, y las cantidades y precios también como texto numérico.

Las filas de las colecciones (productos, pedidos, cotizaciones…) y los resultados de las tablas y funciones SQL siguen viajando como JSON, porque sus columnas dependen de cada tabla o función; los envoltorios que las contienen sí son DTOs.

## Base entregada y migraciones

Configura `ConnectionStrings__PostgreConnection` en `backend/TWM.API/.env` para apuntar a la base que contiene los cuatro SQL entregados. Ejecuta las migraciones explícitamente desde PowerShell:

```powershell
.\backend\scripts\Apply-DatabaseMigrations.ps1
```

El comando registra versión y checksum en `twm_meta.schema_migrations`. La API solo valida los objetos requeridos al arrancar; no crea ni modifica el esquema de forma automática. Las migraciones propias están en `database/migrations/` y preservan los cuatro archivos fuente.

### Cuentas de prueba locales

Después de cargar `database/inserts.sql` y aplicar las migraciones, se pueden usar estas cuentas sintéticas. La migración `008_local_test_accounts.sql` actualiza sus hashes BCrypt y permisos sin crear filas nuevas:

| Perfil | RUT | Contraseña |
| --- | --- | --- |
| Comprador | `10.000.101-2` | `ClienteTWM2026!` |
| Vendedor/Admin | `20.000.001-3` | `AdminVendedorTWM2026!` |

Estas credenciales son solo para desarrollo y pruebas locales; no las uses en producción. Al hacer `pull`, cada integrante debe ejecutar `backend/scripts/Apply-DatabaseMigrations.ps1` contra su base de pruebas para aplicar la migración `008`.

El panel **Funciones Olga** se abre en `/admin/funciones-sql`, solo para Admin. Esa ruta puede cargar sin descargar el estado completo de la tienda. El selector muestra las cinco funciones auxiliares de RUN/RUT y correo, y las rutinas asociadas a triggers de tablas `public`. No muestra funciones CRUD, consultas parametrizadas ni vistas. Los parámetros de ejemplo aparecen rellenados al elegir una función; los triggers cargan una fila y una operación de ejemplo. Las demostraciones se ejecutan dentro de una transacción revertida.

La actualización de Cliente requiere `key: { "run": "..." }` y `fields` con uno o más de `nombre`, `apellido` o `fechanac`. Se actualizan solo los campos enviados; el RUN es inmutable y no se admite cambiarlo. Ejemplo: `fields: { "apellido": "Flores" }` conserva nombre, fecha de nacimiento y contraseña.

## Verificación de la base entregada

La API activa se verificó contra `twm_shopping_integrated_test`: salud de PostgreSQL y `/api/state` responden 200, cargando 1.202 artículos; las rutas Admin sin sesión responden 401. En una copia E2E aislada se validaron el CRUD de catálogo, dirección, checkout, cotizaciones, devoluciones, mensajería y reportes; además, las 35 demostraciones de trigger terminaron con rollback. El selector contiene cinco auxiliares y las 32 funciones trigger asociadas a 35 bindings.

El checkout de retiro reduce stock y la cancelación lo restaura una sola vez sin modificar `Venta`; una compra cancelada no se puede reactivar. El despacho requiere una tarifa para la comuna o peso y dimensiones positivos. Los TXT entregados no aportan esos valores de forma suficiente, así que hay que completar esa configuración en las publicaciones o tarifas del vendedor.

La contraseña Admin de la copia E2E no coincide con la de `twm_shopping_integrated_test`; no se restableció ninguna contraseña durante la verificación. La prueba visual del panel requiere una sesión Admin válida y un navegador local disponible. Consulta `TODO.md` para las comprobaciones restantes.

## Actualización para entrega_mejorada

API v4. La base de entrega local es shopping_twm_local; las pruebas usan shopping_verificacion_v2. GET /admin/database/queries devuelve parameters con name, type y optional. POST recibe un array posicional: los filtros jsonb se envían como objetos, el límite como entero o null. Por ejemplo fn_catalogo_unificado: [null,{},10]. Un parámetro opcional null/vacío omite el argumento y utiliza DEFAULT de PostgreSQL. Las listas como p_marcas se envían como arrays JSON, por ejemplo ["Visa","MasterCard"]. Las funciones conservan las reglas de negocio del SQL mejorado. Los errores de concurrencia 409 requieren recuperar revision antes de reintentar.

## Evidencia de protección de credenciales

POST `/auth/login` y POST `/auth/register` incluyen en el perfil `credentialProtection` con `algorithm: bcrypt`, `cost`, `format` (por ejemplo `$2a$12$[contenido oculto]`) y `valueExposed: false`. Es metadata de la verificación/generación ejecutada en servidor; no es el hash almacenado. No se devuelve el secreto ni el hash completo. El directorio de usuarios incluye el booleano `canAdmin`, sin permitir que una cuenta común se conceda ese permiso.

### Formato de contraseña en tránsito y migración

El navegador convierte la contraseña en un digest bcrypt con un salt fijo de la aplicación antes de enviarla. El servidor guarda bcrypt sobre el valor canónico (el digest). Las cuentas antiguas guardadas con bcrypt sobre la contraseña original entran con la contraseña original y se convierten al formato canónico en ese mismo inicio de sesión. Para convertir en lote las cuentas cuya contraseña original puede reconstruirse con la carga importada, ejecutar desde la raíz del proyecto:

```bash
dotnet run --project backend/TWM.API -- --migrate-transport-hashes --dry-run
dotnet run --project backend/TWM.API -- --migrate-transport-hashes
```

El comando muestra cuántas cuentas convirtió, cuántas ya estaban en formato canónico y los RUT que no pudo verificar. Esas cuentas no cambian; si no pueden entrar, el administrador les asigna una nueva contraseña desde Administración.
