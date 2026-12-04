# TODO — Integración con la base entregada

> **Estado (04-12-2026):** integración y pruebas funcionales hechas en PostgreSQL local aislado. La API activa en `localhost:5156` usa `twm_shopping_integrated_test`; los flujos de escritura se probaron en la copia temporal `twm_shopping_e2e_20261204`. La base anterior sigue intacta. No se ha cambiado ninguna base compartida ni de producción. La validación visual en navegador y el acceso Admin a la base integrada quedan pendientes.

## Cambios de base de datos previstos y situación

- [x] Mantener intactas las definiciones originales y aplicar los cambios propios como migraciones explícitas `001`–`007`.
- [x] Añadir compatibilidad del modelo, tablas auxiliares `shopping_ui`, cotizaciones, funciones CRUD JSONB, contraseñas BCrypt y relaciones espejo.
- [x] Añadir actualización parcial de Cliente: modificar solo los campos recibidos y rechazar cambios de RUN.
- [x] Aplicar las migraciones en las bases locales aisladas `twm_shopping_entrega_test` y `twm_shopping_integrated_test`; validar instalación nueva con los cuatro TXT.
- [ ] Antes de usar otra instancia compartida, respaldarla y aplicar las migraciones explícitamente; revisar checksum y compatibilidad primero.

## Datos: dónde guardarlos

- **Actual:** instancia y datos locales en `%LOCALAPPDATA%\TWM-Shopping`; no forman parte del repositorio ni se comparten entre compañeros.
- **Recomendación para el equipo:** PostgreSQL de desarrollo compartido y separado de producción; cada persona usa su `.env` local ignorado por Git. Acordar responsable de backups y permisos.
- **Alternativa reproducible:** Docker Compose con volumen persistente, si el equipo quiere que todos levanten la misma versión local.
- **Evitar:** subir `.env`, contraseñas, archivos del clúster o copias con datos personales a GitHub.
- [ ] Acordar con el equipo si se usará PostgreSQL compartido o Docker; preparar esa configuración después de la decisión.

## Checklist

- [x] **1. `Entrega_Informe_y_4_TXT_20261203/`:** cargar los cuatro TXT en PostgreSQL aislado, en orden `create_tables` → `funciones` → `inserts` → `triggers`; preservar los datos y la base anterior.
- [x] **2. `database/COMPATIBILITY-MAP.md`:** inventariar las 38 tablas entregadas, 41 del modelo actual, columnas y claves principales.
- [x] **2b. `twm_shopping_entrega_test` vs `twm_shopping_integrated_test`:** los volcados de esquema coinciden exactamente (ignorando tokens aleatorios de `pg_dump`); 44 tablas, 8 vistas, 254 columnas, 358 restricciones, 47 índices, 45 defaults, 328 funciones y 35 triggers públicos.
- [ ] **2c. Comparación con el modelo antiguo:** completar diferencias por objeto de restricciones, índices, defaults, datos semilla, firmas de funciones y asociación exacta de todos los triggers.
  - [x] Reconstruir el esquema antiguo desde `database/create_tables.sql`, `database/funciones.sql` y `database/triggers.sql` en una base temporal; comparar los recuentos estructurales.
  - [x] Comparar definiciones exactas de tablas, vistas, columnas/defaults, restricciones, índices, funciones y triggers; resumen en `database/COMPATIBILITY-MAP.md`.
  - [x] Cargar `database/inserts.sql` en una base temporal y comparar recuentos: 37 tablas con el mismo nombre, 18 con el mismo total y 19 con diferencias.
  - [ ] Comparar registros fila a fila si se decide trasladar la semilla antigua; las dos semillas son distintas y no se copiaron datos entre bases.
- [x] **3. `database/migrations/001–007`:** implementar migraciones propias con versión/checksum, sin borrar ni renombrar objetos originales.
  - [x] Añadir función de actualización parcial de Cliente; mantener RUN inmutable.
  - [x] Añadir tablas auxiliares de app, cotizaciones, compatibilidad, credenciales BCrypt y relaciones espejo.
  - [x] Aplicar las migraciones a las dos bases aisladas; verificar escrituras representativas con `ROLLBACK`.
  - [x] Practicar backup y restauración en una base temporal; verificar tablas y datos y retirar el archivo/base de prueba.
- [x] **4. `backend/TWM.API/.env`, `DatabaseService.cs`, `backend/scripts/`:** configurar la conexión local a `twm_shopping_integrated_test`, inicio/parada de PostgreSQL y aplicación explícita de migraciones. La API valida esquema al arrancar sin DDL automático.
- [ ] **5. `backend/TWM.API/src/Services/`, `Controllers/`, `Dtos/`:** completar y verificar equivalencias del modelo entregado.
  - [x] Adaptar carga inicial de estado, claves geográficas, direcciones, teléfonos y relaciones de pedidos para la base nueva.
  - [x] Evitar inventar precio: ocultar productos sin variante/oferta con precio disponible.
  - [x] Validar en la copia temporal catálogo, direcciones, checkout, envío configurado, devolución, mensajes, reportes y cotizaciones.
  - [x] Verificar checkout, stock, cancelación única y rechazo de reactivación; mantener inmutable `Venta`.
  - [x] Documentar límites: teléfonos enteros y productos entregados sin dimensiones ni tarifa de despacho por defecto.
  - [ ] Completar comprobación de todos los payloads y tablas en una base limpia.
- [x] **6. `RelationalWrites.cs`, `AccountService.cs`, `CommerceService.cs`:** enrutar escrituras a tablas `public` por las funciones CRUD de la base; usar funciones insert/update/delete y transacciones para operaciones compuestas.
  - [x] Cubrir firmas CRUD JSONB y tipadas; sincronizar relaciones app con las tablas entregadas mediante funciones.
  - [x] Comprobar cobertura CRUD: las 44 tablas públicas tienen función de insert, update y delete (132/132 nombres presentes).
  - [x] Probar una actualización de ejemplo por función en copia temporal: 42/42 tablas con filas aceptaron el payload; `cotizacion` y `desears` están vacías. Todo se revirtió.
  - [x] Revisar que el backend no ejecute `INSERT`/`UPDATE`/`DELETE` directos sobre tablas `public`.
  - [ ] Completar comprobación de cada tabla y cada payload contra la base limpia.
- [x] **7. Cliente:** conectar actualización parcial en API y conservar valores omitidos; RUN no se actualiza.
  - [x] Verificar en transacción que cambiar solo apellido conserva nombre, fecha y contraseña, y que cambiar RUN falla (`ROLLBACK`).
- [x] **8. `AccountService.cs` y credenciales:** habilitar BCrypt y transición de hashes legacy; preparar scripts locales de Admin/contraseña.
  - [x] Asignar rol Admin al cliente semilla `10.000.001-6` en la base aislada nueva; eliminar el principal de prueba huérfano `20.000.001-3` que no existe en la entrega.
  - [x] Establecer contraseña temporal local y verificar inicio de sesión Admin en navegador. Cambiarla antes de compartir el equipo.
- [x] **9. `DatabaseAdminController.cs`:** limitar «Funciones Olga» a auxiliares y triggers; CRUD, consultas parametrizadas y vistas quedan fuera.
  - [x] Incluir validación/formato de RUN/RUT y correo, más auditoría de RUT (`fn_auditar_ruts`).
  - [x] Cargar descripción y ejemplos iniciales para las funciones auxiliares.
  - [x] Añadir carga automática de ejemplos y ejecución de triggers dentro de una transacción revertida.
  - [x] Ejecutar las 35 demostraciones de trigger sobre la base aislada; 35/35 preparan datos y terminan con rollback.
- [x] **10. `frontend/src/pages/FuncionesSql/`, `src/routes/`, `src/components/layout/`:** crear «Funciones Olga», acceso solo Admin y botón flotante discreto desde pantallas de administración.
  - [x] Hacer que la ruta de funciones pueda abrirse sin descargar el estado completo de la tienda.
  - [x] Verificar la ruta y el control de acceso Admin; el catálogo acotado devuelve 5 auxiliares y 32 funciones trigger con 35 asociaciones.
  - [x] Separar auxiliares de triggers y mostrar entradas de ejemplo ya rellenadas, explicación y respuesta.
  - [x] Reiniciar la API activa con la compilación corregida; `/admin/funciones-sql` responde 200 y los endpoints Admin sin sesión responden 401.
  - [ ] Comprobar visualmente selector, botón flotante y respuestas en navegador; el navegador local no está disponible en esta sesión.
- [x] **11. `frontend/src/services/` y `mobile/src/services/`:** revisar que web y móvil usan la API HTTP, no PostgreSQL directo; el cliente móvil consume `/auth` y `/state` desde el puerto 5156.
  - [x] Compilar frontend web.
  - [x] Ajustar el host API por defecto para que coincida con el hostname web y conservar las cookies Admin.
  - [x] Instalar dependencias móviles desde lockfile y pasar `npm run typecheck`.
  - [x] Ejecutar pruebas móviles: `npm test` pasa (15 pruebas).
  - [x] Ejecutar `npm run lint` en móvil.
  - [ ] Revisar sesión Admin, contrato y errores en móvil.
- [x] **12. `README.md`, `backend/API.md`, `database/COMPATIBILITY-MAP.md` y TXT:** documentar migraciones y orden de instalación; anotar cambios en tres TXT sin tocar los inserts ni cambiar el esquema fuente.
- [ ] **13. Revisión final:** completar revisión funcional, documental y de datos.
  - [x] Arrancar API actual contra `twm_shopping_integrated_test`; salud de PostgreSQL y `GET /api/state` responden 200 (1.202 artículos), Admin sin sesión responde 401.
  - [x] En la copia E2E, sesión Admin devuelve 37 rutinas (5 auxiliares, 32 trigger); 35 demostraciones de trigger y las cinco auxiliares probadas.
  - [x] Checkout de retiro reduce stock; cancelar lo restaura una sola vez; intentar reactivar devuelve 400.
  - [x] Sin dimensiones ni tarifa, el despacho devuelve un error claro; con dimensiones o tarifa configurada se verificó el envío.
  - [ ] Iniciar sesión Admin en `twm_shopping_integrated_test`; la contraseña de la copia E2E no coincide y no se cambió ninguna credencial.
  - [x] Probar en transacción actualización parcial, rechazo de RUN e inserciones representativas con `ROLLBACK`.
  - [x] Compilar frontend; compilación correcta, con aviso de bundle principal >500 kB.
  - [x] Compilar backend con el SDK .NET 10.0.404 en una salida aislada: 0 errores, 0 advertencias.
  - [x] Revisar flujos principales y logs de API; frontend `npm run check` pasa (16 pruebas), móvil `npm test` (15), `npm run lint` y `npm run typecheck` pasan.
  - [ ] Revisar visualmente la interfaz y terminar auditoría exhaustiva del esquema/datos.

## Notas de operación y límites conocidos

- La base original no se eliminó. Se conserva para comparación; la nueva instalación se cargó desde los cuatro TXT en una base separada.
- La API no cambia automáticamente el esquema al arrancar. Para migrar una instancia hay que respaldarla y ejecutar `backend/scripts/Apply-DatabaseMigrations.ps1` de forma explícita.
- El acceso de desarrollo usa el cliente semilla `10.000.001-6` y una contraseña temporal creada localmente; cambiarla con `backend/scripts/Set-LocalPassword.ps1` antes de compartir.
- Las 35 asociaciones de trigger tuvieron ejemplo y demostración con rollback; queda la auditoría exhaustiva de cada tabla/payload de escritura.
- `public.Venta` conserva su inmutabilidad; cambios de estado de la app se guardan en `shopping_ui.order_events`.
- En el esquema entregado `Telefono` es entero; el backend normaliza prefijos `+56` y formatos locales compatibles.
- El catálogo entregado no tiene peso y dimensiones positivos ni tarifa de despacho para cada comuna; el despacho requiere configurar uno de esos datos.
- Se corrigió la duplicación de mensajes al asignar IDs compuestos por tipo, publicación, partes e ID de base.
- Si el trigger de stock no está asociado a `public.comprar`, la API ajusta stock mediante la función CRUD de actualización ya entregada; cancelación y devolución aprobada también ajustan stock.
- `npm ci` en móvil reportó 4 vulnerabilidades en dependencias (3 moderadas y 1 crítica); no se aplicó una actualización automática del lockfile.
