# TWM Shopping

Marketplace de productos y servicios para compradores, vendedores y administradores. Proyecto del curso Tecnologías Web y Móviles (Universidad de Los Lagos).

| Capa | Tecnología |
| --- | --- |
| Frontend | React 19, Material UI, Vite |
| Backend | API .NET 10 con autenticación por cookie |
| Base de datos | PostgreSQL 15 o posterior |

## Contenido

- [Funcionalidad](#funcionalidad)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Requisitos](#requisitos)
- [Instalación](#instalación)
- [Ejecución](#ejecución)
- [Cuentas y permisos](#cuentas-y-permisos)
- [Base de datos](#base-de-datos)
- [Fotografías del catálogo](#fotografías-del-catálogo)
- [Verificación](#verificación)
- [Rendimiento](#rendimiento)
- [Seguridad](#seguridad)
- [Alcance y limitaciones](#alcance-y-limitaciones)
- [Entrega académica](#entrega-académica)

## Funcionalidad

- **Cuentas:** registro e inicio de sesión por RUT, perfil y múltiples direcciones.
- **Roles:** comprador, vendedor y administrador, con un «Modo de uso» para alternar entre ellos.
- **Navegación:** menú lateral de categorías por niveles, con vuelta al menú principal y accesos a la cuenta.
- **Catálogo:** jerárquico y paginado, con productos, servicios, variantes, stock, ofertas y relacionados.
- **Compra:** favoritos, carrito, cotizaciones y compra idempotente.
- **Postventa:** estados de pedido, seguimiento, devoluciones parciales, reseñas de compras entregadas, preguntas y respuestas, y mensajería.
- **Paneles:** panel personal de compras y ventas por cuenta, y panel de administración general con directorio de usuarios.
- **Reportes:** reportes comerciales, funciones SQL con parámetros y filtros JSON, exportación a PDF y administración de las tablas `public`.
- **Administración SQL:** auxiliares de RUN/RUT y correo, más triggers, en «Funciones Olga», disponible desde el acceso discreto para Admin.

La interfaz se adapta a móvil, muestra Skeleton durante la carga y mensajes visibles ante errores y conflictos.

## Estructura del repositorio

| Ruta | Contenido |
| --- | --- |
| `frontend/` | Aplicación React |
| `backend/TWM.API/` | API .NET |
| `backend/scripts/` | Scripts de base de datos y de verificación |
| `backend/API.md` | Contrato de rutas HTTP |
| `backend/Shopping.postman_collection.json` | Colección Postman |
| `database/` | Los cuatro SQL del equipo: tablas, funciones, triggers e inserts |
| `minuta/` | Minutas semanales |
| `backend/scripts/*.ps1` | Arranque de la instancia aislada, migraciones y administración local |

### Organización del backend

| Carpeta en `backend/TWM.API/src` | Contenido |
| --- | --- |
| `Config` | Lectura del archivo `.env` y SQL de compatibilidad web |
| `Controllers` | Endpoints HTTP; reciben y devuelven DTOs |
| `Dtos` | Contratos de entrada y salida de la API, con validaciones en español |
| `Middlewares` | Errores uniformes (`ErrorResponse`) y validación de DTOs |
| `Models` | Constantes del dominio, como los roles |
| `Routes` | Rutas mínimas de salud |
| `Services` | Lógica de negocio y acceso a PostgreSQL |
| `Utils` | Utilidades de sesión |

## Requisitos

- PostgreSQL 15 o posterior (esta máquina tiene una instancia portátil PostgreSQL 18.7 aislada)
- SDK de .NET 10
- Node.js 22.12 o superior
- Windows PowerShell (los scripts de la raíz son `.ps1`)

## Instalación

1. En este equipo, la instancia portátil está en `%LOCALAPPDATA%\TWM-Shopping`; la base nueva `twm_shopping_integrated_test` se cargó desde los cuatro TXT y el `.env` local apunta a ella. `twm_shopping_entrega_test` se conserva aparte para comparación.
2. Aplicar las migraciones explícitamente y preparar las dependencias del frontend:

```powershell
.\backend\scripts\Start-DeliveredDatabase.ps1
.\backend\scripts\Apply-DatabaseMigrations.ps1
npm --prefix frontend ci
```

Los archivos `.env` son privados y no se versionan.

## Ejecución

```powershell
.\backend\scripts\Start-LocalApi.ps1
```

En otra ventana de PowerShell:

```powershell
npm --prefix frontend run dev
```

| Servicio | Dirección |
| --- | --- |
| Aplicación | http://localhost:5173 |
| Estado de la API | http://localhost:5156/api/health |
| Estado de la base | http://localhost:5156/api/health/database |

- El cliente infiere el hostname actual para que la cookie de sesión funcione tanto con `localhost` como con `127.0.0.1`. Si configuras `VITE_API_BASE_URL`, usa el mismo hostname de la página.
- Para detener PostgreSQL cuando termines: `.\backend\scripts\Stop-DeliveredDatabase.ps1`.
- Si otra API ocupa el puerto 5156, cerrarla antes de iniciar.

## Cuentas y permisos

Las cuentas provienen de los SQL del equipo; la aplicación no crea cuentas de demostración.

- Una cuenta puede tener permiso de comprador y de vendedor a la vez.
- Administrador es un permiso adicional que se asigna expresamente.
- «Modo de uso» elige una sola vista y sus acciones; no crea cuentas ni otorga permisos.

El RUT **20.000.001-3** sí existe en los TXT entregados como Emprendedor y se conserva en la base local con permisos de vendedor/Admin. No se añadió una cuenta nueva. La contraseña temporal de pruebas se establece solo en el entorno local y no se guarda en el repositorio. Para habilitar otra cuenta, el RUT debe existir primero en Cliente o Emprendedor:

```powershell
.\backend\scripts\Set-LocalAdministrator.ps1 -Rut '20.000.001-3'
.\backend\scripts\Set-LocalPassword.ps1 -Rut '20.000.001-3'
```

El script pide la contraseña de forma privada. Para asignar administración a otro RUT existente:

```powershell
.\backend\scripts\Set-LocalAdministrator.ps1 -Rut RUT_EXISTENTE
```

El script de contraseña pide el valor sin mostrarlo y lo guarda con BCrypt. En cada base local hay que asignar Admin al RUT que exista en sus datos.

### Paneles

- **Panel personal** («Mi panel personal» en Modo de uso): compras, importes, estados y devoluciones para compradores; ventas, publicaciones e inventario para vendedores. Filtra por el RUT de la sesión y la API limita la visibilidad.
- **Administración general** (`/admin/dashboard`): estadísticas globales y lista de usuarios en `/admin/usuarios`, con búsqueda y filtros por rol y estado.

## Base de datos

- La API usa la base configurada en `backend/TWM.API/.env`; aquí apunta a `twm_shopping_integrated_test`, cargada desde los cuatro TXT y migrada.
- Las claves legacy se conservan. Si no se pueden verificar al iniciar sesión, el administrador puede asignar una contraseña nueva con el script local; no se crean ni se cambian contraseñas de otras cuentas.
- Al arrancar, la API valida el esquema con consultas de solo lectura. Para la base entregada, aplica los cambios de `database/migrations/` manualmente con `backend/scripts/Apply-DatabaseMigrations.ps1`; el arranque no ejecuta DDL.
- Las migraciones 001–008 preparan actualización parcial de Cliente (RUN inmutable), datos auxiliares, cotizaciones, compatibilidad del modelo, CRUD por funciones, credenciales BCrypt y cuentas sintéticas locales de prueba. La migración 008 configura un comprador y un vendedor/Admin existentes en los inserts; aplícala solo en bases de desarrollo. La base anterior se conserva. La API actual carga la base integrada; los flujos principales se probaron en una copia E2E temporal. El estado y las limitaciones de configuración están en `TODO.md`.
- Para despacho, configura una tarifa para la comuna o añade peso y dimensiones positivos al producto. El catálogo entregado no incluye estos datos de forma suficiente para todos los artículos.
- El arranque no ejecuta los inserts ni modifica los cuatro SQL originales.
- La equivalencia de precios y cotizaciones está implementada en la capa de compatibilidad; el ciclo completo aún requiere validación manual en `TODO.md`.

## Fotografías del catálogo

Los SQL importados no incluyen fotografías. Para las siete categorías sin fotos propias, el catálogo muestra imágenes referenciales de `frontend/public/catalog/referenciales/`, etiquetadas como tales. No representan el artículo exacto. Las fotos propias siempre tienen prioridad.

- Asociación por categoría: `frontend/src/utils/catalogImages.js`
- Fuentes y licencias: `frontend/public/catalog/referenciales/fuentes.json`

Para agregar fotos propias: Vendedor → Catálogo (CRUD) → editar la publicación → Fotos de la publicación → Seleccionar fotos → Guardar cambios. Se admiten hasta cinco imágenes JPG, PNG o WEBP de 5 MB cada una; la primera es la principal.

## Verificación

```powershell
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
dotnet build backend/TWM.API/TWM.API.csproj -c Release -p:UseSharedCompilation=false
```

- Las pruebas unitarias del frontend usan memoria y no tocan PostgreSQL.
- Las pruebas de escritura (`backend/scripts/relational-integration.cjs`, `roles-crud-check.cjs`, `service-verification.cjs`, `final-contract-check.cjs`) se ejecutan **solo** contra la base aislada `shopping_verificacion_v2`, con la API en el puerto 5157. No ejecutarlas sobre la base de entrega.
- `npm --prefix frontend run test:connected` recorre las pantallas en el navegador contra la API aislada; requiere Chrome y Playwright.
- Las evidencias quedan en `backend/test-results` y `frontend/test-results`.

### Pruebas de integración y de navegador

Ninguna contraseña está escrita en los scripts: se entregan por variables de entorno.

| Variable | Uso |
| --- | --- |
| `SHOPPING_TEST_PASSWORD` | Contraseña de la cuenta de administración de pruebas (obligatoria) |
| `SHOPPING_BUYER_PASSWORD`, `SHOPPING_SELLER_PASSWORD` | Cuentas solo comprador y solo vendedor, para `account-admin-check.cjs` |
| `PLAYWRIGHT_PATH` | Ruta de Playwright si no está instalado en el proyecto |

```powershell
# 1. API aislada en el puerto 5157 (base shopping_verificacion_v2)
dotnet build backend/TWM.API/TWM.API.csproj -c Release -o backend/build-check
.\backend\scripts\start-verification-current.ps1

# 2. En otra terminal
$env:SHOPPING_TEST_PASSWORD = 'la contraseña de la cuenta de pruebas'
node backend/scripts/relational-integration.cjs
node backend/scripts/roles-crud-check.cjs

# 3. Comprobaciones de navegador de solo lectura, contra la app en 5173
node frontend/scripts/category-reference-check.cjs
node frontend/scripts/polish-browser-check.cjs
```

`backend/Shopping.postman_collection.json` incluye las operaciones GET, POST, PUT y DELETE. La carpeta «CRUD con PUT y DELETE» crea, actualiza y retira un producto; úsala con `baseUrl` apuntando a la API aislada.

### Formato del código

El backend se formatea con CSharpier (herramienta local declarada en `backend/dotnet-tools.json`):

```powershell
dotnet tool restore --tool-manifest backend/dotnet-tools.json
dotnet csharpier format backend/TWM.API
```

## Rendimiento

- La API guarda en memoria el estado ya armado desde PostgreSQL y lo reutiliza mientras no cambien la revisión de la aplicación, la fecha ni el contador de filas modificadas de la base. Caduca a los dos minutos.
- Carrito, favoritos, vendedor y comuna elegidos se guardan por una vía rápida que no reconstruye el estado.
- Catálogo, pedidos, inventario, despachos, devoluciones, cotizaciones y mensajes se muestran por bloques con un botón «Ver más».
- La pantalla de carga y el inicio de sesión muestran el avance de 0 a 100 %: la descarga se mide en bytes reales y la espera del servidor se estima con la duración de la carga anterior.

Más detalle en [VERIFICACION-ENTREGA.md](VERIFICACION-ENTREGA.md) y [CAMBIOS-ENTREGA.md](CAMBIOS-ENTREGA.md).

## Seguridad

- Contraseñas almacenadas con bcrypt.
- Sesión en cookie HttpOnly con SameSite estricto.
- Límite de intentos en inicio de sesión y registro.
- Los logs omiten contraseñas, hashes, tokens y otros campos sensibles. El evento `[Shopping] Inicio de sesión` de la consola del navegador solo muestra el algoritmo, el costo y un formato enmascarado.

## Alcance y limitaciones

- Los cobros y reembolsos se **registran**; no hay pasarela bancaria.
- Los comprobantes PDF son documentos internos, no documentos tributarios.
- Los registros «Producto N» y «Cliente N» y las reseñas de la carga provienen de los SQL del equipo; la aplicación no agrega catálogo ficticio.
- El despliegue en Raspberry queda para la siguiente etapa.

## Entrega académica

- Referencia visual: `Tarea Grupa N°02.pdf` (Figma, 34 vistas). Se conserva la paleta violeta, la cabecera oscura y la composición de las pantallas. El PDF original pesa unos 131 MB y se entrega por separado si se solicita.
- `entrega/TWM-Shopping-local.zip` es una copia transportable de fuentes, SQL, scripts, documentación y evidencias. No incluye `.env`, claves, respaldos ni dependencias. Para usarla, extraerla en una carpeta nueva y seguir este README.
- Las minutas y la participación en Git reflejan el trabajo real del equipo.
