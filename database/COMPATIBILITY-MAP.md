# Mapa de compatibilidad: base entregada y proyecto actual

Documento de trabajo para adaptar el backend sin cambiar los cuatro TXT originales. Las definiciones completas siguen en sus SQL fuente.

## Resumen

- Entrega: 38 tablas y 183 funciones en `funciones.txt`.
- Proyecto actual: 41 tablas y 291 funciones en `database/funciones.sql`.
- La entrega define funciones CRUD por tabla; el backend actual tiene un resolvedor que admite firmas JSONB antiguas y parámetros tipados de la entrega.
- Las funciones INSERT del proyecto actual reciben `p_datos JSONB`; las entregadas reciben un parámetro por columna. `RelationalStore.Insert` ya reconoce ambas firmas y llama a `fn_crud_insert_<tabla>`; los campos incompatibles aún requieren el mapeo del paso 5 del TODO.
- `triggers.txt` asocia 25 funciones trigger; se ejercitan mediante su operación de tabla.

## Diferencias de modelo que afectan la integración

| Tema | Entrega | Proyecto actual / adaptación |
|---|---|---|
| Compras | `ComprarP` y `ComprarS` | `Comprar` y `Contratar`; mapear relaciones y vendedor/cliente |
| Favoritos | `Desear` | `DesearP` y `DesearS`; acordar equivalencia para servicios |
| Categoría | `Categoria` | `Categoría` (con tilde en el esquema actual) |
| Dirección | PK `CPostal`; contacto de empresa/emprendedor en la fila | El backend usa `id`, `cliente_id` y tablas de relación |
| Envío | `Direccion_id` y `FechaLlegada` obligatorias | El backend espera propietario, estado y dirección distintos |
| Venta | No guarda `Cliente_id` ni `Emprendedor_id` en la fila | Los usa el backend en checkout e historial |
| Medio de pago | No guarda dueño ni código de transferencia | El checkout actual los envía |
| Producto/servicio | Menos campos de estado/edad y distinto tipo de descripción/precio | El backend usa JSONB y campos adicionales |
| Cotizaciones | No hay tabla `Cotizacion` | El backend y el checkout la requieren |
| Credenciales | `Passwd CHAR(32)` validado como hexadecimal | El backend guarda BCrypt; requiere migración y transición de hashes |
| Cliente | `fn_crud_update_cliente` exige todos los campos y no cambia RUN | Función parcial añadida en migración 001; RUN inmutable |

Las migraciones aplicadas en la base aislada están en `database/migrations/`: 001 agrega la función parcial de Cliente; 002 agrega `shopping_ui`, cotizaciones y `fn_crud_select`; 003 permite BCrypt y conserva hashes legacy. El RUT `20.000.001-3` tiene permiso Admin en esa base local.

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
- Funciones de trigger: `tg_calificacion_validar`, `tg_caracteristicas_validar`, `tg_categoria_validar`, `tg_cliente_pendiente`, `tg_cliente_validar`, `tg_comuna_validar`, `tg_corregir_rut`, `tg_correo_validar`, `tg_devolucion_validar`, `tg_direccion_validar`, `tg_emprendedor_validar`, `tg_envio_validar`, `tg_mediopago_validar`, `tg_oferta_unica`, `tg_oferta_validar`, `tg_ofertarp_validar`, `tg_ofertars_validar`, `tg_ofrecerp_validar`, `tg_ofrecers_validar`, `tg_poseer_validar`, `tg_provincia_validar`, `tg_region_validar`, `tg_servicio_validar`, `tg_venta_inmutable`, `tg_venta_validar`.
- Ejecutar CRUD de demostración en una base de trabajo aislada.
- La instancia PostgreSQL 18.7 aislada está activa en `127.0.0.1:55438`; los cuatro scripts originales se cargaron y contrastaron. Las migraciones 001 y 002 están aplicadas allí con registro de versión y checksum.
- La API aún no es compatible en conjunto con la entrega: el arranque y la autenticación Admin funcionan, y `/admin/funciones-sql` evita cargar el estado completo. `/state` y las operaciones de catálogo, compras, devoluciones, mensajes y reportes siguen usando consultas del modelo actual, incluidas vistas y columnas que no están en la entrega. El paso 5 del TODO debe completar esas equivalencias antes de usar el resto de la tienda.
