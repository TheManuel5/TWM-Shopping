# TODO — Integración con la base entregada

> **Estado:** implementación parcial aplicada y probada solo en PostgreSQL local aislado. No se eliminó ni sustituyó la base anterior; las dos bases locales siguen separadas. No se ha cambiado ninguna base compartida o de producción.

## Cambios de base de datos previstos y situación

- [x] Mantener intactas las definiciones originales y aplicar los cambios propios como migraciones explícitas `001`–`007`.
- [x] Añadir compatibilidad del modelo, tablas auxiliares `shopping_ui`, cotizaciones, funciones CRUD JSONB, contraseñas BCrypt y relaciones espejo.
- [x] Añadir actualización parcial de Cliente: modificar solo los campos recibidos y rechazar cambios de RUN.
- [x] Aplicar las migraciones en las bases locales aisladas `twm_shopping_entrega_test` y `twm_shopping_integrated_test`; validar instalación nueva con los cuatro TXT.
- [ ] Antes de usar otra instancia, respaldarla y aplicar las migraciones explícitamente; revisar checksum y compatibilidad primero.

## Datos: dónde guardarlos

- **Actual:** instancia y datos locales en `%LOCALAPPDATA%\TWM-Shopping`; no forman parte del repositorio ni se comparten entre compañeros.
- **Recomendación para el equipo:** PostgreSQL de desarrollo compartido y separado de producción; cada persona usa su `.env` local ignorado por Git. Acordar responsable de backups y permisos.
- **Alternativa reproducible:** Docker Compose con volumen persistente, si el equipo quiere que todos levanten la misma versión local.
- **Evitar:** subir `.env`, contraseñas, archivos del clúster o copias con datos personales a GitHub.
- [ ] Acordar con el equipo si se usará PostgreSQL compartido o Docker; preparar esa configuración después de la decisión.

## Checklist

- [x] **1. `Entrega_Informe_y_4_TXT_20261203/`:** cargar los cuatro TXT en PostgreSQL aislado, en orden `create_tables` → `funciones` → `inserts` → `triggers`; preservar los datos y la base anterior.
- [x] **2. `database/COMPATIBILITY-MAP.md`:** inventariar las 38 tablas entregadas, 41 del modelo actual, columnas y claves principales.
- [ ] **2. Comparación del esquema:** completar diferencias de restricciones, índices, defaults, datos semilla, firmas de funciones y asociación exacta de todos los triggers.
- [x] **3. `database/migrations/001–007`:** implementar migraciones propias con versión/checksum, sin borrar ni renombrar objetos originales.
  - [x] Añadir función de actualización parcial de Cliente; mantener RUN inmutable.
  - [x] Añadir tablas auxiliares de app, cotizaciones, compatibilidad, credenciales BCrypt y relaciones espejo.
  - [x] Aplicar las migraciones a las dos bases aisladas; verificar escrituras representativas con `ROLLBACK`.
  - [ ] Documentar y practicar la restauración desde backup de la instancia local.
- [x] **4. `backend/TWM.API/.env`, `DatabaseService.cs`, `backend/scripts/`:** configurar la conexión local, inicio/parada de PostgreSQL y aplicación explícita de migraciones. La API valida esquema al arrancar sin DDL automático.
- [ ] **5. `backend/TWM.API/src/Services/`, `Controllers/`, `Dtos/`:** completar y verificar equivalencias del modelo entregado.
  - [x] Adaptar carga inicial de estado, claves geográficas, direcciones, teléfonos y relaciones de pedidos para la base nueva.
  - [x] Evitar inventar precio: ocultar productos sin variante/oferta con precio disponible.
  - [ ] Validar de extremo a extremo catálogo, direcciones, compra, checkout, envíos, devoluciones, mensajes, reportes y cotizaciones.
  - [ ] Documentar limitaciones: venta inmutable, teléfono entero y datos de origen sin equivalencia.
- [x] **6. `RelationalWrites.cs`, `AccountService.cs`, `CommerceService.cs`:** enrutar escrituras a tablas `public` por las funciones CRUD de la base; usar funciones insert/update/delete y transacciones para operaciones compuestas.
  - [x] Cubrir firmas CRUD JSONB y tipadas; sincronizar relaciones app con las tablas entregadas mediante funciones.
  - [x] Revisar que el backend no ejecute `INSERT`/`UPDATE`/`DELETE` directos sobre tablas `public`.
  - [ ] Completar comprobación de cada tabla y cada payload contra la base limpia.
- [x] **7. Cliente:** conectar actualización parcial en API y conservar valores omitidos; RUN no se actualiza.
  - [x] Verificar en transacción que cambiar solo apellido conserva nombre, fecha y contraseña, y que cambiar RUN falla (`ROLLBACK`).
- [x] **8. `AccountService.cs` y credenciales:** habilitar BCrypt y transición de hashes legacy; preparar scripts locales de Admin/contraseña.
  - [x] Asignar rol Admin de prueba únicamente en la base aislada.
  - [ ] Definir contraseña local y verificar inicio de sesión Admin en navegador.
- [x] **9. `DatabaseAdminController.cs`:** exponer catálogo de funciones, parámetros y resultados; llamadas directas no-trigger dentro de transacción con rollback.
  - [x] Conectar operaciones CRUD asociadas para activar triggers sin invocarlos directamente.
  - [ ] Verificar manualmente la página con Admin y completar la cobertura de las funciones que admitan datos válidos.
  - [ ] Registrar funciones que no sean seguras o posibles de ejecutar como demostración y el motivo.
- [x] **10. `frontend/src/pages/FuncionesSql/`, `src/routes/`, `src/components/layout/`:** crear «Funciones Olga», acceso solo Admin y botón flotante discreto desde pantallas de administración.
  - [x] Hacer que la ruta de funciones pueda abrirse sin descargar el estado completo de la tienda.
  - [ ] Verificar acceso, invocación, resultados, errores y progreso de cobertura en navegador.
- [ ] **11. `frontend/src/services/` y `mobile/src/services/`:** confirmar que web y móvil siguen usando la API adaptada, sin conectarse directamente a PostgreSQL.
  - [x] Compilar frontend web.
  - [ ] Revisar sesión Admin, contrato y errores en móvil.
- [x] **12. `README.md`, `backend/API.md`, `database/COMPATIBILITY-MAP.md` y TXT:** documentar migraciones y orden de instalación; anotar cambios en tres TXT sin tocar los inserts ni cambiar el esquema fuente.
- [ ] **13. Revisión final:** completar revisión funcional, documental y de datos.
  - [x] Arrancar API con la base limpia y comprobar `GET /api/state` (200); endpoint Admin sin sesión responde 401.
  - [x] Probar en transacción actualización parcial, rechazo de RUN e inserciones representativas con `ROLLBACK`.
  - [x] Compilar frontend; compilación correcta, con aviso de bundle principal >500 kB.
  - [x] Compilar backend con el SDK .NET 10.0.404 en una salida aislada: 0 errores, 0 advertencias.
  - [ ] Completar flujos integrales y revisar diff, logs y cobertura de funciones.

## Notas de operación y límites conocidos

- La base original no se eliminó. Se conserva para comparación; la nueva instalación se cargó desde los cuatro TXT en una base separada.
- La API no cambia automáticamente el esquema al arrancar. Para migrar una instancia hay que respaldarla y ejecutar `backend/scripts/Apply-DatabaseMigrations.ps1` de forma explícita.
- Las funciones trigger se prueban mediante CRUD asociado. La cobertura completa no está terminada; algunas funciones necesitan filas relacionadas válidas.
- `public.Venta` conserva su inmutabilidad; cambios de estado de la app se guardan en `shopping_ui.order_events`.
- En el esquema entregado `Telefono` es entero; el backend normaliza prefijos `+56` y formatos locales compatibles.
