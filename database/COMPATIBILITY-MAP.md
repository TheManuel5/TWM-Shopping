# Mapa de compatibilidad: base entregada y proyecto actual

Inventario y estado de adaptación entre los cuatro TXT entregados y el modelo esperado por la app. Las definiciones originales se conservan; las extensiones están en `database/migrations/`.

## Resumen

- Entrega: 38 tablas y 183 funciones en `funciones.txt`.
- Proyecto actual: 41 tablas y 291 funciones en `database/funciones.sql`.
- La entrega define funciones CRUD por tabla; el backend actual tiene un resolvedor que admite firmas JSONB antiguas y parámetros tipados de la entrega.
- Las funciones CRUD entregadas reciben parámetros por columna. El backend resuelve estas firmas y las variantes JSONB de la app; las escrituras a tablas `public` se enrutan por funciones.
- `triggers.txt` define 25 funciones `tg_*`; las migraciones de compatibilidad añaden siete funciones `shopping_ui.sync_*`. La base activa expone cinco auxiliares y 32 funciones trigger conectadas a 35 asociaciones. El panel excluye CRUD, consultas parametrizadas y vistas.
- Las migraciones 004 y 007 añaden tablas/vistas de compatibilidad y sincronizan relaciones app con tablas originales mediante funciones CRUD. La carga inicial respondió correctamente; los flujos principales se comprobaron en una copia E2E local.
- El archivo entregado `create_tables.txt` define 38 tablas; las migraciones añaden seis tablas públicas (`Comprar`, `Contratar`, `DesearP`, `DesearS`, `TieneDirEmpresa`, `Cotizacion`), para un total de 44. Las 41 tablas corresponden al esquema anterior `database/create_tables.sql`, no a los TXT entregados.
- Los TXT originales solo recibieron comentarios de instalación en `create_tables.txt`, `funciones.txt` y `triggers.txt`; no se cambiaron definiciones SQL ni inserts. `inserts.txt` coincide byte por byte con el ZIP entregado.

## Diferencias de modelo que afectan la integración

| Tema | Entrega | Proyecto actual / adaptación |
|---|---|---|
| Compras | `ComprarP` y `ComprarS` | Migración 004 añade `Comprar`/`Contratar`; 007 refleja relaciones en las tablas entregadas |
| Favoritos | `Desear` | Migración 004 añade `DesearP`/`DesearS`; 007 refleja favoritos de producto |
| Categoría | `Categoria` | Vista `Categoría` en migración 004 |
| Dirección | PK `CPostal`; contacto de empresa/emprendedor en la fila | Migración 004 añade `id`/`cliente_id`; se conserva la relación original `Registrar` |
| Envío | `Direccion_id` y `FechaLlegada` obligatorias | Columnas de app añadidas por migración 004; checkout verificado con tarifa o dimensiones configuradas |
| Venta | No guarda `Cliente_id` ni `Emprendedor_id` en la fila | Vista de líneas permite derivar comprador/vendedor; `Venta` se mantiene inmutable |
| Medio de pago | No guarda dueño ni código de transferencia | Extensiones de app añadidas por migración 004; flujo de checkout verificado en copia aislada |
| Producto/servicio | Menos campos de estado/edad y descripción TEXT | Columnas de app JSONB/estado añadidas por migraciones 004 y 006 |
| Cotizaciones | No hay tabla `Cotizacion` | Tabla y CRUD de app añadidos en migración 002 |
| Credenciales | `Passwd CHAR(32)` validado como hexadecimal | Migraciones 003/005 admiten BCrypt y transición de hashes legacy |
| Cliente | `fn_crud_update_cliente` exige todos los campos y no cambia RUN | Migración 001 añade función parcial; se actualizan solo campos enviados y RUN sigue inmutable |

Las migraciones 001–007 se aplicaron a las dos bases locales aisladas. 001 implementa actualización parcial de Cliente; 002 añade `shopping_ui` y cotizaciones; 003/005 adaptan credenciales; 004 añade compatibilidad y CRUD JSONB; 006 completa defaults y descripciones; 007 sincroniza relaciones. La migración 008 configura dos cuentas sintéticas locales con hashes BCrypt y está registrada en `twm_shopping_integrated_test`. El Emprendedor `20.000.001-3`, que sí está en los TXT entregados, se conserva y tiene permisos de vendedor/Admin en la base local. La antigua base no se eliminó.

Los volcados `--schema-only` de `twm_shopping_entrega_test` y `twm_shopping_integrated_test` coinciden exactamente al ignorar los tokens aleatorios de `pg_dump`. Ambas tienen 44 tablas, 8 vistas, 254 columnas, 358 restricciones, 47 índices, 45 defaults, 328 funciones en `public` y 35 triggers públicos. Esta igualdad entre las dos bases locales no sustituye la comparación pendiente con el modelo antiguo del proyecto.

Se reconstruyó temporalmente el esquema anterior desde `database/create_tables.sql`, `database/funciones.sql` y `database/triggers.sql` (sin cargar sus inserts) y se compararon los recuentos con la base integrada:

| Objeto en `public` | Modelo anterior | Base integrada | Diferencia |
|---|---:|---:|---:|
| Tablas | 41 | 44 | +3 |
| Vistas | 14 | 8 | -6 |
| Columnas | 237 | 254 | +17 |
| Restricciones | 392 | 358 | -34 |
| Índices | 77 | 47 | -30 |
| Defaults | 48 | 45 | -3 |
| Funciones | 291 | 328 | +37 |
| Triggers asociados | 39 | 35 | -4 |

Comparación exacta de definiciones en `public` (incluye expresiones de default, DDL de restricciones/índices, cuerpos y firmas de funciones, y asociaciones de triggers):

| Objeto | Añadidos | Retirados | Definición cambiada |
|---|---:|---:|---:|
| Tablas | 7 | 4 | 0 |
| Vistas | 6 | 12 | 2 |
| Columnas | 39 | 22 | 79 |
| Restricciones | 128 | 162 | 24 |
| Índices | 10 | 40 | 10 |
| Funciones | 206 | 169 | 118 |
| Triggers | 35 | 39 | 0 |

Entre los nombres que cambian están `Categoría`/`categoria`, `Mensajeria`/`mesajeria` y `Pregunta`/`preguntas`; `TieneDire` no tiene una tabla homónima en la base integrada. También aparecen las tablas de compatibilidad `ComprarP`, `ComprarS`, `Devolver` y `Desear`. La base integrada tiene 45 defaults frente a 48 en el modelo antiguo; los defaults se compararon como parte de la definición de cada columna. Los triggers se recrean con otros nombres: por eso no hay claves de trigger idénticas aunque ambas bases tengan reglas equivalentes.

Se cargó `database/inserts.sql` con triggers habilitados en una base temporal, sin errores, y se compararon recuentos exactos de filas por nombre de tabla. De 37 nombres coincidentes, 18 mantienen el recuento y 19 difieren; hay cuatro tablas antiguas sin equivalente directo (`categoría`, `mensajeria`, `pregunta`, `tienedire`) y siete tablas nuevas (`categoria`, `comprarp`, `comprars`, `desear`, `devolver`, `mesajeria`, `preguntas`). Los recuentos distintos son:

| Tabla | Seed antiguo | Base integrada |
|---|---:|---:|
| `calificacion` | 10.000 | 1.000 |
| `calificarp` | 5.000 | 1.001 |
| `calificars` | 5.000 | 1.000 |
| `caracteristicas` | 4.016 | 1.000 |
| `comprar` | 16.114 | 3.264 |
| `comunicarp` | 2.167 | 1.000 |
| `comunicars` | 2.167 | 1.000 |
| `contratar` | 12.000 | 2.000 |
| `cotizacion` | 1.000 | 0 |
| `desearp` | 1.500 | 1.000 |
| `desears` | 1.500 | 0 |
| `direccion` | 4.000 | 3.000 |
| `oferta` | 2.000 | 1.000 |
| `ofrecerp` | 5.016 | 1.002 |
| `poseer` | 4.016 | 1.000 |
| `producto` | 1.004 | 1.000 |
| `registrar` | 2.000 | 1.000 |
| `vender` | 12.000 | 1.000 |
| `venta` | 12.000 | 2.000 |

El seed antiguo no se copió a la base integrada. La nueva base usa los inserts entregados; sus cotizaciones empiezan vacías porque el esquema entregado no trae esa tabla con datos. No se compararon valores fila a fila ni se mezclaron semillas.

La comprobación de metadatos encontró funciones CRUD de insert, update y delete para las 44 tablas públicas (132/132 nombres). Esto confirma que cada tabla tiene un punto de entrada por función; no equivale a ejecutar todos los payloads posibles. Los 35 bindings de trigger sí tuvieron una demostración aislada con rollback.

En una copia temporal se llamó la función de actualización con un campo sin cambios en una fila de cada tabla con datos: 42/42 actualizaciones pasaron y se revirtieron. `cotizacion` y `desears` están vacías en la base integrada y no tenían fila de ejemplo. Las inserciones y eliminaciones por cada tabla aún requieren casos de payload específicos.

## Tablas y columnas de la entrega

### Entrega (38 tablas)

- **Region** — `ID` INTEGER NOT NULL, `Nombre` VARCHAR(100) NOT NULL, `Superficie` INTEGER NOT NULL. PK: `ID`.
- **Provincia** — `ID` INTEGER NOT NULL, `Nombre` VARCHAR(100) NOT NULL, `Superficie` INTEGER NOT NULL, `Region_id` INTEGER NOT NULL. PK: `ID`.
- **Comuna** — `ID` INTEGER NOT NULL, `Nombre` VARCHAR(100) NOT NULL, `Superficie` INTEGER NOT NULL, `Provincia_id` INTEGER NOT NULL. PK: `ID`.
- **Empresa** — `RUT` VARCHAR(12) NOT NULL, `Nombre` VARCHAR(30) NOT NULL, `Giro` VARCHAR(30) NOT NULL. PK: `RUT`.
- **Cliente** — `RUN` VARCHAR(10) NOT NULL, `Nombre` VARCHAR(30) NOT NULL, `Apellido` VARCHAR(30) NOT NULL, `FechaNac` DATE NOT NULL, `Passwd` CHAR(32) NOT NULL. PK: `RUN`.
- **Emprendedor** — `RUN` VARCHAR(10) NOT NULL, `Nombre` VARCHAR(30) NOT NULL, `Apellido` VARCHAR(30) NOT NULL, `FechaNac` DATE NOT NULL, `Passwd` CHAR(32) NOT NULL, `Web` VARCHAR(50), `Empresa_id` VARCHAR(12) NOT NULL. PK: `RUN`.
- **Direccion** — `CPostal` INTEGER NOT NULL, `Calle` VARCHAR(30) NOT NULL, `Numero` INTEGER, `Pasaje` VARCHAR(30), `Sector` VARCHAR(30), `Comuna_id` INTEGER NOT NULL, `Emprendedor_id` VARCHAR(10), `Empresa_id` VARCHAR(12). PK: `CPostal`.
- **Envio** — `Seguimiento` INTEGER NOT NULL, `FechaSalida` DATE NOT NULL, `FechaLlegada` DATE NOT NULL, `Empresa` VARCHAR(30) NOT NULL, `Valor` INTEGER NOT NULL, `Peso` DECIMAL(4,1), `Altura` DECIMAL(4,1), `Ancho` DECIMAL(4,1), `Fondo` DECIMAL(4,1), `Direccion_id` INTEGER NOT NULL. PK: `Seguimiento`.
- **Venta** — `ID` INTEGER NOT NULL, `ValorBruto` INTEGER NOT NULL, `IVA` DECIMAL(5,2) NOT NULL, `Descuento` INTEGER, `Total` INTEGER NOT NULL, `Despacho` BOOLEAN, `Descripcion` TEXT, `Envio_id` INTEGER, `Estado` VARCHAR(30). PK: `ID`.
- **Telefono** — `Telefono` INTEGER NOT NULL, `Cliente_id` VARCHAR(10), `Emprendedor_id` VARCHAR(10), `Empresa_id` VARCHAR(12). PK: `Telefono`.
- **Correo** — `Correo` VARCHAR(255) NOT NULL, `Cliente_id` VARCHAR(10), `Emprendedor_id` VARCHAR(10), `Empresa_id` VARCHAR(12). PK: `Correo`.
- **MedioPago** — `ID` INTEGER NOT NULL, `Tipo` VARCHAR(30) NOT NULL, `Marca` VARCHAR(30), `Digitos` SMALLINT. PK: `ID`.
- **Categoria** — `ID` INTEGER NOT NULL, `Nombre` VARCHAR(100) NOT NULL, `Categoria_id` INTEGER. PK: `ID`.
- **Producto** — `ID` INTEGER NOT NULL, `Nombre` VARCHAR(50) NOT NULL, `Restriccion` VARCHAR(30), `Descripcion` TEXT, `Categoria_id` INTEGER NOT NULL. PK: `ID`.
- **Servicio** — `ID` INTEGER NOT NULL, `Nombre` VARCHAR(50) NOT NULL, `Restriccion` VARCHAR(30), `Duracion` TIMESTAMP, `Precio` INTEGER NOT NULL, `Descripcion` TEXT, `Categoria_id` INTEGER NOT NULL. PK: `ID`.
- **Caracteristicas** — `ID` INTEGER NOT NULL, `Peso` DECIMAL(4,2), `Color` VARCHAR(30), `Marca` VARCHAR(30), `Material` VARCHAR(30), `Medidas` VARCHAR(30), `Talla` VARCHAR(30). PK: `ID`.
- **Oferta** — `ID` INTEGER NOT NULL, `Precio` INTEGER NOT NULL. PK: `ID`.
- **Preguntas** — `ID` INTEGER NOT NULL, `Texto` TEXT NOT NULL, `Tiempo` TIMESTAMP NOT NULL. PK: `ID`.
- **Mesajeria** — `ID` INTEGER NOT NULL, `Texto` TEXT NOT NULL, `Tiempo` TIMESTAMP NOT NULL. PK: `ID`.
- **Calificacion** — `ID` INTEGER NOT NULL, `Puntaje` SMALLINT, `Comentario` TEXT. PK: `ID`.
- **Devolucion** — `ID` INTEGER NOT NULL, `Valor` INTEGER NOT NULL, `Medio` TEXT. PK: `ID`.
- **Vender** — `Venta_id` INTEGER NOT NULL, `MedioPago_id` INTEGER NOT NULL, `Fecha` DATE NOT NULL. PK: `Venta_id, MedioPago_id`.
- **Poseer** — `Caracteristicas_id` INTEGER NOT NULL, `Producto_id` INTEGER NOT NULL, `Precio` INTEGER NOT NULL. PK: `Caracteristicas_id, Producto_id`.
- **OfertarP** — `Producto_id` INTEGER NOT NULL, `Oferta_id` INTEGER NOT NULL, `FechaInicio` DATE NOT NULL, `FechaFin` DATE. PK: `Producto_id, Oferta_id`.
- **OfertarS** — `Servicio_id` INTEGER NOT NULL, `Oferta_id` INTEGER NOT NULL, `FechaInicio` DATE NOT NULL, `FechaFin` DATE. PK: `Servicio_id, Oferta_id`.
- **ComprarP** — `Producto_id` INTEGER NOT NULL, `Venta_id` INTEGER NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL. PK: `Producto_id, Venta_id, Cliente_id`.
- **ComprarS** — `Servicio_id` INTEGER NOT NULL, `Venta_id` INTEGER NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL. PK: `Servicio_id, Venta_id, Cliente_id`.
- **PreguntarP** — `Pregunta_id` INTEGER NOT NULL, `Producto_id` INTEGER NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Pregunta_id, Producto_id, Emprendedor_id, Cliente_id`.
- **ComunicarP** — `Producto_id` INTEGER NOT NULL, `Mensaje_id` INTEGER NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Producto_id, Mensaje_id, Cliente_id, Emprendedor_id`.
- **CalificarP** — `Producto_id` INTEGER NOT NULL, `Calificacion_id` INTEGER NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Producto_id, Calificacion_id, Cliente_id`.
- **PreguntarS** — `Pregunta_id` INTEGER NOT NULL, `Servicio_id` INTEGER NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Pregunta_id, Servicio_id, Emprendedor_id, Cliente_id`.
- **ComunicarS** — `Servicio_id` INTEGER NOT NULL, `Mensaje_id` INTEGER NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Servicio_id, Mensaje_id, Cliente_id, Emprendedor_id`.
- **CalificarS** — `Servicio_id` INTEGER NOT NULL, `Calificacion_id` INTEGER NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Servicio_id, Calificacion_id, Cliente_id`.
- **OfrecerP** — `Producto_id` INTEGER NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `FechaInicio` DATE NOT NULL, `FechaFin` DATE, `Stock` INTEGER NOT NULL. PK: `Producto_id, Emprendedor_id`.
- **OfrecerS** — `Servicio_id` INTEGER NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `FechaInicio` DATE NOT NULL, `FechaFin` DATE. PK: `Servicio_id, Emprendedor_id`.
- **Registrar** — `Cliente_id` VARCHAR(10) NOT NULL, `Direccion_id` INTEGER NOT NULL. PK: `Cliente_id, Direccion_id`.
- **Desear** — `Producto_id` INTEGER NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Lista` VARCHAR(30). PK: `Producto_id, Cliente_id`.
- **Devolver** — `Venta_id` INTEGER NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Devolucion_id` INTEGER NOT NULL, `Estado` VARCHAR(30), `Fecha` DATE NOT NULL, `Motivo` TEXT. PK: `Venta_id, Devolucion_id`.

## Tablas y columnas del proyecto actual

### Proyecto actual (41 tablas)

- **Region** — `ID` INT, `Nombre` VARCHAR(100) NOT NULL, `Superficie` INT NOT NULL. PK: `ID`.
- **Provincia** — `ID` INT, `Nombre` VARCHAR(100) NOT NULL, `Superficie` INT NOT NULL, `ID_Region` INT NOT NULL. PK: `ID`.
- **Comuna** — `ID` INT, `Nombre` VARCHAR(100) NOT NULL, `Superficie` INT NOT NULL, `ID_Provincia` INT NOT NULL. PK: `ID`.
- **Empresa** — `RUT` VARCHAR(11), `Nombre` VARCHAR(60) NOT NULL, `Giro` VARCHAR(60), `Web` VARCHAR(255). PK: `RUT`.
- **Emprendedor** — `RUN` VARCHAR(10), `Nombre` VARCHAR(60) NOT NULL, `Apellido` VARCHAR(60) NOT NULL, `FechaNac` DATE NOT NULL, `Passwd` TEXT NOT NULL, `Web` VARCHAR(255), `Empresa_id` VARCHAR(11), `FechaRegistro` DATE NOT NULL. PK: `RUN`.
- **Cliente** — `RUN` VARCHAR(10), `Nombre` VARCHAR(60) NOT NULL, `Apellido` VARCHAR(60) NOT NULL, `FechaNac` DATE NOT NULL, `Passwd` TEXT NOT NULL, `FechaRegistro` DATE NOT NULL. PK: `RUN`.
- **Calificacion** — `ID` INT, `Puntaje` SMALLINT NOT NULL, `Comentario` TEXT. PK: `ID`.
- **Direccion** — `ID` INT, `CodPostal` VARCHAR(12), `Calle` VARCHAR(80) NOT NULL, `Numero` INT NOT NULL, `Pasaje` VARCHAR(60), `Sector` VARCHAR(60), `Comuna_id` INT NOT NULL, `Emprendedor_id` VARCHAR(10), `Cliente_id` VARCHAR(10). PK: `ID`.
- **Telefono** — `Telefono` VARCHAR(20), `Empresa_id` VARCHAR(11), `Emprendedor_id` VARCHAR(10), `Cliente_id` VARCHAR(10). PK: `Telefono`.
- **Correo** — `Correo` VARCHAR(255), `Empresa_id` VARCHAR(11), `Emprendedor_id` VARCHAR(10), `Cliente_id` VARCHAR(10). PK: `Correo`.
- **Registrar** — `Cliente_id` VARCHAR(10) NOT NULL, `Direccion_id` INT NOT NULL. PK: `Cliente_id, Direccion_id`.
- **TieneDirEmpresa** — `Empresa_ID` VARCHAR(11) NOT NULL, `Direccion_id` INT NOT NULL. PK: `Empresa_ID, Direccion_id`.
- **TieneDirE** — `Emprendedor_id` VARCHAR(10) NOT NULL, `Direccion_id` INT NOT NULL. PK: `Emprendedor_id, Direccion_id`.
- **Envio** — `Seguimiento` INT, `Cliente_id` VARCHAR(10) NOT NULL, `Direccion_id` INT NOT NULL, `FechaSalida` DATE NOT NULL, `FechaLlegada` DATE, `Empresa` VARCHAR(60) NOT NULL, `Valor` NUMERIC(12,0) NOT NULL, `Peso` NUMERIC(10,2), `Altura` NUMERIC(10,2), `Ancho` NUMERIC(10,2), `Fondo` NUMERIC(10,2), `Estado` VARCHAR(30) NOT NULL. PK: `Seguimiento`.
- **Venta** — `ID` INT, `FechaHora` TIMESTAMP NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` DATE NOT NULL, `ValorBruto` INT NOT NULL, `IVA` NUMERIC(5,2) NOT NULL, `PorcentajeDescuento` NUMERIC(5,2) NOT NULL, `DescuentoManual` INT NOT NULL, `Descuento` INT NOT NULL, `TotalNeto` INT, `MontoIVA` INT, `Total` INT NOT NULL, `Descripcion` TEXT, `Despacho` INT, `Estado` VARCHAR(30) NOT NULL. PK: `ID`.
- **MedioPago** — `ID` INT, `Cliente_id` VARCHAR(10) NOT NULL, `Tipo` VARCHAR(30) NOT NULL, `Marca` VARCHAR(30), `Digitos` CHAR(4), `CodigoTransferencia` VARCHAR(80). PK: `ID`.
- **Oferta** — `ID` INT, `Precio` INT NOT NULL. PK: `ID`.
- **Categoría** — `ID` INT, `Nombre` VARCHAR(80) NOT NULL, `Categoria_id` INT. PK: `ID`.
- **Producto** — `ID` INT, `Nombre` VARCHAR(80) NOT NULL, `Restriccion` VARCHAR(60), `EdadMinima` INT NOT NULL, `Descripción` JSONB NOT NULL, `Categoria_id` INT NOT NULL, `Activo` BOOLEAN NOT NULL, `FechaRegistro` DATE NOT NULL, `UltimaVenta` DATE, `OcultoPorInactividad` BOOLEAN NOT NULL. PK: `ID`.
- **Servicio** — `ID` INT, `Nombre` VARCHAR(80) NOT NULL, `Restriccion` VARCHAR(60), `EdadMinima` INT NOT NULL, `Duracion` INTERVAL, `Precio` INT NOT NULL, `Descripcion` JSONB NOT NULL, `Categoria_id` INT NOT NULL, `Activo` BOOLEAN NOT NULL, `FechaRegistro` DATE NOT NULL, `UltimaVenta` DATE, `OcultoPorInactividad` BOOLEAN NOT NULL. PK: `ID`.
- **Caracteristicas** — `ID` INT, `Peso` NUMERIC(10,2) NOT NULL, `Color` VARCHAR(30), `Marca` VARCHAR(60), `Material` VARCHAR(40), `Medidas` VARCHAR(60), `Talla` VARCHAR(20). PK: `ID`.
- **Poseer** — `Caracteristicas_id` INT NOT NULL, `Producto_id` INT NOT NULL, `Precio` INT NOT NULL. PK: `Caracteristicas_id, Producto_id`.
- **OfrecerP** — `Producto_id` INT NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Caracteristicas_id` INT NOT NULL, `FechaInicio` DATE NOT NULL, `FechaFin` DATE, `Stock` INT NOT NULL, `Precio` INT NOT NULL. PK: `Producto_id, Emprendedor_id, Caracteristicas_id`.
- **OfrecerS** — `Servicio_id` INT NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `FechaInicio` DATE NOT NULL, `FechaFin` DATE. PK: `Servicio_id, Emprendedor_id`.
- **OfertarP** — `Producto_id` INT NOT NULL, `Oferta_id` INT NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Caracteristicas_id` INT NOT NULL, `Finicio` DATE NOT NULL, `Ffin` DATE. PK: `Producto_id, Emprendedor_id, Caracteristicas_id, Oferta_id, Finicio`.
- **OfertarS** — `Servicio_id` INT NOT NULL, `Oferta_id` INT NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Finicio` DATE NOT NULL, `Ffin` DATE. PK: `Servicio_id, Emprendedor_id, Oferta_id, Finicio`.
- **Devolucion** — `ID` INT, `Estado` VARCHAR(30) NOT NULL, `Valor` INT NOT NULL, `Medio` TEXT NOT NULL, `Motivo` TEXT NOT NULL. PK: `ID`.
- **Comprar** — `Producto_id` INT NOT NULL, `Caracteristicas_id` INT NOT NULL, `Venta_id` INT NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Cantidad` INT NOT NULL, `PrecioUnitario` INT NOT NULL, `EdadMinimaAplicada` INT NOT NULL, `Devolucion_id` INT, `EstadoDevolucion` VARCHAR(30), `FechaDevolucion` DATE, `CantidadDevuelta` INT NOT NULL. PK: `Producto_id, Caracteristicas_id, Venta_id`.
- **Contratar** — `Servicio_id` INT NOT NULL, `Venta_id` INT NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Cantidad` INT NOT NULL, `PrecioUnitario` INT NOT NULL, `EdadMinimaAplicada` INT NOT NULL, `Direccion_id` INT. PK: `Servicio_id, Venta_id`.
- **Vender** — `Venta_id` INT NOT NULL, `MedioPago_id` INT NOT NULL, `Fecha` DATE NOT NULL, `Monto` INT NOT NULL. PK: `Venta_id, MedioPago_id`.
- **Pregunta** — `ID` INT, `Texto` TEXT NOT NULL, `Tiempo` TIMESTAMP NOT NULL. PK: `ID`.
- **PreguntarP** — `Pregunta_id` INT, `Producto_id` INT NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Pregunta_id`.
- **PreguntarS** — `Pregunta_id` INT, `Servicio_id` INT NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Pregunta_id`.
- **Mensajeria** — `ID` INT, `Texto` TEXT NOT NULL, `Tiempo` TIMESTAMP NOT NULL, `Emisor` VARCHAR(20) NOT NULL, `RespuestaA` INT. PK: `ID`.
- **ComunicarP** — `Producto_id` INT NOT NULL, `Mensajeria_id` INT, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL, `Pregunta_id` INT. PK: `Mensajeria_id`.
- **ComunicarS** — `Servicio_id` INT NOT NULL, `Mensajeria_id` INT, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL, `Pregunta_id` INT. PK: `Mensajeria_id`.
- **CalificarP** — `Producto_id` INT NOT NULL, `Caracteristicas_id` INT NOT NULL, `Calificacion_id` INT, `Venta_id` INT NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Calificacion_id`.
- **CalificarS** — `Servicio_id` INT NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Calificacion_id` INT, `Venta_id` INT NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` TIMESTAMP NOT NULL. PK: `Calificacion_id`.
- **DesearP** — `Producto_id` INT NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Lista` VARCHAR(60), `Fecha` DATE NOT NULL. PK: `Producto_id, Cliente_id`.
- **DesearS** — `Servicio_id` INT NOT NULL, `Cliente_id` VARCHAR(10) NOT NULL, `Lista` VARCHAR(60), `Fecha` DATE NOT NULL. PK: `Servicio_id, Cliente_id`.
- **Cotizacion** — `ID` INT, `Cliente_id` VARCHAR(10) NOT NULL, `Emprendedor_id` VARCHAR(10) NOT NULL, `Fecha` DATE NOT NULL, `UltimoAjuste` DATE NOT NULL, `FechaExpiracion` DATE, `Detalle` JSONB NOT NULL, `Total` INT NOT NULL, `Estado` VARCHAR(30) NOT NULL. PK: `ID`.

## Funciones especiales a cubrir

- Catálogo de funciones: `Entrega_Informe_y_4_TXT_20261203/funciones.txt`.
- Funciones trigger del archivo `triggers.txt`: `tg_calificacion_validar`, `tg_caracteristicas_validar`, `tg_categoria_validar`, `tg_cliente_pendiente`, `tg_cliente_validar`, `tg_comuna_validar`, `tg_corregir_rut`, `tg_correo_validar`, `tg_devolucion_validar`, `tg_direccion_validar`, `tg_emprendedor_validar`, `tg_envio_validar`, `tg_mediopago_validar`, `tg_oferta_unica`, `tg_oferta_validar`, `tg_ofertarp_validar`, `tg_ofertars_validar`, `tg_ofrecerp_validar`, `tg_ofrecers_validar`, `tg_poseer_validar`, `tg_provincia_validar`, `tg_region_validar`, `tg_servicio_validar`, `tg_venta_inmutable`, `tg_venta_validar`.
- Funciones trigger de compatibilidad añadidas por migraciones: `sync_company_address`, `sync_comprar_to_entrega`, `sync_contratar_to_entrega`, `sync_desearp_to_entrega`, `sync_oferta_dates`, `sync_producto_description`, `sync_servicio_description`.
- CRUD de demostración en una base aislada: actualización parcial, inserciones representativas y flujos principales verificados; falta cubrir cada tabla y cada payload.
- La instancia PostgreSQL 18.7 está en `127.0.0.1:55438`; se cargaron los cuatro TXT en una base nueva. Migraciones 001–007 registradas en las bases locales de prueba; la 008 está registrada en `twm_shopping_integrated_test`.
- `GET /api/state` y la salud de PostgreSQL responden 200 en la base activa; Admin sin sesión responde 401. El catálogo Admin devuelve 37 rutinas: 5 auxiliares, 32 funciones trigger y 35 asociaciones.
- En la copia E2E se probaron las cinco auxiliares y las 35 demostraciones de trigger con rollback, además de checkout, stock, cancelación, devolución, cotizaciones, mensajes y reportes. La cancelación restaura stock una sola vez y no permite reactivar la compra.
- Falta la auditoría exhaustiva del modelo antiguo frente a la entrega y la cobertura de cada tabla/payload. Las dos bases locales migradas tienen el mismo esquema. La prueba visual del panel también queda pendiente.
- El backend conserva `Venta` inmutable y registra cambios de estado en `shopping_ui.order_events`. Productos sin variante/precio de vendedor no se muestran, para evitar inventar un precio. El tipo `Telefono` entero limita los formatos que admite la entrega.
- Los productos entregados carecen de dimensiones positivas y faltan tarifas de vendedor para despacho general; cada vendedor debe configurar tarifa por comuna o completar dimensiones/peso.
- Sigue pendiente la comparación exhaustiva de restricciones, índices, defaults y todas las firmas/triggers; consultar el paso 2 de `TODO.md`.
