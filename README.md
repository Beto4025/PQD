# PQD

## Seguimiento de Locaciones

Aplicación web basada en las columnas A a AI de la hoja **CARGA** del archivo de referencia «Locaciones - Seguimiento Prueba.xlsm».

- **Topografía:** carga y actualiza los datos iniciales en una ventana independiente: locación, clasificación (Simple, Doble o Triple), distrito, tipo (Corte, Relleno o Mixto), superficies y volúmenes, camino, datos proyectados/finales, días operativos, actividad y fecha de certificación.
- **Supervisión:** actualiza construcción, avances de corte y relleno, ripio, Achique de locación, cantera, otros trabajos, observaciones y salidas de equipos en una ventana independiente. Cada actualización conserva una copia de los datos en el historial.
- Los indicadores de construcción se basan únicamente en la presencia de las fechas de inicio y fin; el de ripio, en la fecha de fin. Los porcentajes de corte y relleno se ingresan de 0 a 100 y permanecen independientes.
- El número se asigna automáticamente en el orden de registro. Los campos vacíos se conservan como no informados; solo la locación es obligatoria.
- El panel permite filtrar por año y/o mes de certificación, intervalo de fechas inclusivo o registros sin fecha. Se usa la fecha exacta de certificación. Los indicadores y el listado responden al período; el gráfico permite seleccionar un mes. Las sumas solo incluyen valores informados y muestran cuántas locaciones aportan datos.
- El filtro de distrito se combina con el período para todos los indicadores y gráficos. La superficie de locación y el ripio calculado se muestran como estimaciones, no como cantidades ejecutadas; incluyen todas las locaciones con superficie informada, independientemente de su estado de ripio. El listado muestra, por locación, el estado y volumen estimado de ripio de locación y de camino, y la cantera o lugar de retiro registrado. El gráfico por locación compara los volúmenes registrados de corte y relleno, sin calcular m³ ejecutados a partir de los porcentajes.

Se reproducen las fórmulas de la hoja: ripio de camino = camino × 8 × 0,1; ripio de locación = superficie × 0,1; fecha fin estimada = fecha inicio + días operativos + días no operativos − 1; diferencia = fecha fin real − fecha estimada. Mientras falte una medida necesaria, su ripio se muestra sin informar. Para la fecha estimada, los días no operativos vacíos equivalen a cero, como en la fórmula de Excel.

Las listas de clasificación, tipo y datos proyectados/finales son Simple/Doble/Triple, Corte/Relleno/Mixto y Proy/Final. El desplegable «Ejecuta» se carga desde la hoja editable PQD_Config. No se importan automáticamente los registros existentes del Excel ni se escriben en su hoja CARGA.

### Privacidad y permisos

**Esta versión no tiene autenticación ni control de roles.** Los nombres de los sectores solo identifican quién carga la información. La URL del servicio es pública porque está incluida en el código de la página: cualquier persona puede leer y modificar los registros, aun sin usar la interfaz. **No usar con datos sensibles ni como solución segura para producción.** Antes de usarla con información real se debe implementar autenticación y autorización adecuadas.

### Configuración de Google Sheets y Apps Script

1. Abrí la planilla **Seguimiento de Locaciones** y entrá a **Extensiones → Apps Script**. El proyecto debe estar vinculado a esa planilla.
2. Copiá el contenido de `Código.js` al proyecto de Apps Script y guardá. Si ya hay código en ese proyecto, revisalo antes de reemplazarlo.
3. Seleccioná la función `inicializarSeguimiento` y ejecutala una vez desde el editor. Aceptá los permisos solicitados por Google. Se creará la hoja **PQD_Eventos**, sin modificar las hojas existentes, y se guardará el identificador de la planilla en las propiedades del proyecto. Si ya existe con otra estructura, se informará un error y no se modificará.
La inicialización también crea la hoja editable **PQD_Config**. En su columna «Ejecuta», podés agregar, quitar o reemplazar los valores que aparecerán en el desplegable de supervisión.
4. En **Implementar → Nueva implementación**, elegí **Aplicación web**. Seleccioná ejecutar como **vos** y acceso **Cualquier usuario**. Confirmá la implementación y copiá la URL terminada en `/exec`.
5. Si modificás el código más adelante, actualizá la implementación a una nueva versión desde **Administrar implementaciones**.

La hoja `PQD_Eventos` es el registro de eventos de esta aplicación, no una importación de la planilla original ni una copia de la hoja CARGA. No edites ni borres sus filas o encabezados: el panel y el historial se reconstruyen a partir de ellas. Hacé copias de seguridad de la planilla. La aplicación no borra locaciones. Los registros de la versión anterior se conservan y sus campos anteriores se muestran en el detalle; los campos nuevos quedan sin informar hasta que se completen.

### Publicación en GitHub Pages

1. Subí `index.html`, `styles.css`, `certification.js` y `app.js` al repositorio, conservando los cuatro en la misma carpeta.
2. En la configuración del repositorio, habilitá **Pages** y elegí la rama y carpeta donde estén esos archivos.
3. La página se conecta automáticamente mediante `APPS_SCRIPT_URL` en `app.js`, sin configuración por usuario. Si se crea una implementación con una URL diferente, actualizá esa constante y volvé a publicar la página.
4. Cargá una locación de prueba desde Topografía y registrá una novedad desde Supervisión. Verificá ambas en el panel y en la hoja `PQD_Eventos`.

El sitio usa solicitudes JSONP para consultar Apps Script y una solicitud simple para guardar; confirma cada guardado consultando el identificador de operación. Si aparece un aviso de guardado no confirmado, actualizá y comprobá el historial antes de volver a enviar para evitar duplicados. Si otra persona actualiza una locación al mismo tiempo, se rechazará la edición desactualizada: actualizá la lista y volvé a cargar la novedad.

### Validación local

Con Node.js instalado, ejecutá `node --test tests\backend.test.js tests\certification.test.js`. Las pruebas del servicio simulan Apps Script; la prueba final de permisos y conexión debe hacerse con la implementación real de Google.