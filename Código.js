const HOJA_PQD = 'PQD_Eventos';
const CABECERAS_PQD = ['operacion', 'fecha', 'accion', 'locacion', 'datos'];
const ESTADOS_PQD = ['Sin iniciar', 'En preparación', 'En ejecución', 'Finalizada', 'Detenida'];
const PROPIEDAD_LIBRO_PQD = 'PQD_SPREADSHEET_ID';
const HOJA_CONFIG_PQD = 'PQD_Config';
const EJECUTA_POR_DEFECTO = ['TP', 'CD', 'VH', 'AG'];
const INICIALES_PQD = {
  loc: ['texto', 120, true], clasificacion: ['opcion', ['Simple', 'Doble', 'Triple', 'S', 'D', 'T']],
  distrito: ['texto', 40], tipo: ['opcion', ['Corte', 'Relleno', 'Mixto', 'C', 'R', 'M']],
  superficie: ['numero'], corte: ['numero'], relleno: ['numero'], camino: ['numero'],
  datosProyecto: ['opcion', ['Proy', 'Final']], diasOperativos: ['entero'],
  activa: ['opcion', ['SI', 'NO']], mesCertificacion: ['fecha']
};
const SUPERVISION_PQD = {
  ejecuta: ['texto', 120], fechaInicio: ['fecha'], diasNoOperativos: ['entero'],
  avanceCorte: ['porcentaje'], avanceRelleno: ['porcentaje'], fechaFin: ['fecha'],
  ripioCamino: ['opcion', ['SI', 'NO']], ripioLocacion: ['opcion', ['SI', 'NO']],
  ripioInicio: ['fecha'], ripioDiasNoOperativos: ['entero'], ripioFin: ['fecha'],
  cantera: ['texto', 200], achiqueLocacion: ['opcion', ['SI', 'NO']],
  otrosTrabajos: ['texto', 2000], observaciones: ['texto', 2000],
  salidaGuia: ['fecha'], salidaPerforador: ['fecha']
};

// Ejecutar una vez desde el proyecto vinculado a la planilla.
function inicializarSeguimiento() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  if (!libro) throw new Error('El proyecto debe estar vinculado a una planilla de Google.');
  let hoja = libro.getSheetByName(HOJA_PQD);
  if (hoja) {
    verificarHoja_(hoja);
  } else {
    hoja = libro.insertSheet(HOJA_PQD);
    hoja.appendRow(CABECERAS_PQD);
    hoja.setFrozenRows(1);
  }
  let config = libro.getSheetByName(HOJA_CONFIG_PQD);
  if (!config) {
    config = libro.insertSheet(HOJA_CONFIG_PQD);
    config.clear();
    config.getRange(1, 1, 1, 2).setValues([['Ejecuta', 'Uso']]);
    config.getRange(2, 1, EJECUTA_POR_DEFECTO.length, 1).setValues(EJECUTA_POR_DEFECTO.map(function (valor) { return [valor]; }));
    config.setFrozenRows(1);
  }
  PropertiesService.getScriptProperties().setProperty(PROPIEDAD_LIBRO_PQD, libro.getId());
}

function leerOpcionesEjecuta_(libro) {
  const config = libro.getSheetByName(HOJA_CONFIG_PQD);
  if (!config || typeof config.getLastRow !== 'function') return EJECUTA_POR_DEFECTO;
  const ultima = config.getLastRow();
  if (ultima < 2) return EJECUTA_POR_DEFECTO;
  const valores = config.getRange(2, 1, ultima - 1, 1).getValues()
    .map(function (fila) { return String(fila[0] || '').trim(); })
    .filter(function (valor) { return valor; });
  return valores.length ? valores.filter(function (valor, indice, lista) { return lista.indexOf(valor) === indice; }) : EJECUTA_POR_DEFECTO;
}

function verificarHoja_(hoja) {
  if (hoja.getLastColumn() !== CABECERAS_PQD.length ||
      hoja.getLastRow() < 1 ||
      hoja.getRange(1, 1, 1, CABECERAS_PQD.length).getValues()[0].join('|') !== CABECERAS_PQD.join('|')) {
    throw new Error('La hoja PQD_Eventos no tiene la estructura esperada. No se modificó.');
  }
}

function obtenerHoja_() {
  const id = PropertiesService.getScriptProperties().getProperty(PROPIEDAD_LIBRO_PQD);
  if (!id) throw new Error('Ejecutá inicializarSeguimiento en Apps Script antes de usar la aplicación.');
  const libro = SpreadsheetApp.openById(id);
  const hoja = libro.getSheetByName(HOJA_PQD);
  if (!hoja) throw new Error('Ejecutá inicializarSeguimiento en Apps Script antes de usar la aplicación.');
  verificarHoja_(hoja);
  garantizarConfiguracion_(libro);
  return hoja;
}

function garantizarConfiguracion_(libro) {
  let config = libro.getSheetByName(HOJA_CONFIG_PQD);
  if (config) return config;
  config = libro.insertSheet(HOJA_CONFIG_PQD);
  config.clear();
  config.getRange(1, 1, 1, 2).setValues([['Ejecuta', 'Uso']]);
  config.getRange(2, 1, EJECUTA_POR_DEFECTO.length, 1).setValues(EJECUTA_POR_DEFECTO.map(function (valor) { return [valor]; }));
  config.setFrozenRows(1);
  return config;
}

function leerEventos_(hoja) {
  if (hoja.getLastRow() < 2) return [];
  return hoja.getRange(2, 1, hoja.getLastRow() - 1, CABECERAS_PQD.length).getValues().map(function (fila) {
    return {
      operacion: String(fila[0]), fecha: String(fila[1]), accion: String(fila[2]),
      locacion: String(fila[3]), datos: JSON.parse(String(fila[4]))
    };
  });
}

function reconstruir_(eventos) {
  const locaciones = {};
  eventos.forEach(function (evento) {
    if (evento.accion === 'crear') {
      locaciones[evento.locacion] = Object.assign({}, evento.datos, {
        id: evento.locacion, creada: evento.fecha, actualizada: evento.fecha,
        estado: 'Sin iniciar', avance: 0, supervisor: '', version: 1, historial: [],
        inicial: { loc: evento.datos.nombre }, supervision: {},
        anterior: Object.assign({}, evento.datos)
      });
    } else if (evento.accion === 'actualizar' && locaciones[evento.locacion]) {
      const locacion = locaciones[evento.locacion];
      locacion.estado = evento.datos.estado;
      locacion.avance = evento.datos.avance;
      locacion.supervisor = evento.datos.supervisor;
      locacion.actualizada = evento.fecha;
      locacion.version += 1;
      locacion.historial.push(Object.assign({ fecha: evento.fecha, sector: 'Versión anterior' }, evento.datos));
    } else if (evento.accion === 'crear_carga') {
      locaciones[evento.locacion] = {
        id: evento.locacion, creada: evento.fecha, actualizada: evento.fecha, version: 1,
        inicial: evento.datos, supervision: {}, historial: []
      };
    } else if ((evento.accion === 'topografia_carga' || evento.accion === 'supervision_carga') && locaciones[evento.locacion]) {
      const locacion = locaciones[evento.locacion];
      const sector = evento.accion === 'topografia_carga' ? 'Topografía' : 'Supervisión';
      if (sector === 'Topografía') locacion.inicial = evento.datos;
      else locacion.supervision = evento.datos;
      locacion.actualizada = evento.fecha;
      locacion.version += 1;
      locacion.historial.push({ fecha: evento.fecha, sector: sector, datos: evento.datos });
    }
  });
  return Object.keys(locaciones).map(function (id) { return locaciones[id]; });
}

function responder_(datos, callback) {
  const json = JSON.stringify(datos).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  if (callback && /^pqdCallback_[a-zA-Z0-9_]+$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const parametros = (e && e.parameter) || {};
  try {
    const hoja = obtenerHoja_();
    const eventos = leerEventos_(hoja);
    let ejecutaOpciones = EJECUTA_POR_DEFECTO;
    const id = PropertiesService.getScriptProperties().getProperty(PROPIEDAD_LIBRO_PQD);
    if (id) ejecutaOpciones = leerOpcionesEjecuta_(SpreadsheetApp.openById(id));
    if (parametros.operacion) {
      const evento = eventos.find(function (item) { return item.operacion === parametros.operacion; });
      return responder_({ ok: true, resultado: evento ? {
        ok: evento.accion !== 'error', mensaje: evento.datos.mensaje || '', locacion: evento.locacion
      } : null }, parametros.callback);
    }
    return responder_({ ok: true, locaciones: reconstruir_(eventos), ejecutaOpciones: ejecutaOpciones }, parametros.callback);
  } catch (error) {
    return responder_({ ok: false, error: String(error.message || error) }, parametros.callback);
  }
}

function texto_(valor, nombre, obligatorio, maximo) {
  if (typeof valor !== 'string') throw new Error('El campo ' + nombre + ' no es válido.');
  const texto = valor.trim();
  if (obligatorio && !texto) throw new Error('Completá el campo ' + nombre + '.');
  if (texto.length > maximo) throw new Error('El campo ' + nombre + ' es demasiado largo.');
  return texto;
}

function validarCampos_(datos, esquema) {
  const resultado = {};
  Object.keys(esquema).forEach(function (clave) {
    const regla = esquema[clave];
    const valor = datos[clave];
    if (valor === '' || valor === null || valor === undefined) {
      if (regla[2]) throw new Error('Completá el campo ' + clave + '.');
      resultado[clave] = ['numero', 'entero', 'porcentaje', 'mes', 'anio'].indexOf(regla[0]) >= 0 ? null : '';
      return;
    }
    if (regla[0] === 'texto') {
      resultado[clave] = texto_(valor, clave, Boolean(regla[2]), regla[1]);
    } else if (regla[0] === 'opcion') {
      if (regla[1].indexOf(valor) === -1) throw new Error('Valor no válido en ' + clave + '.');
      if (clave === 'clasificacion') {
        resultado[clave] = { S: 'Simple', D: 'Doble', T: 'Triple' }[valor] || valor;
      } else if (clave === 'tipo') {
        resultado[clave] = { C: 'Corte', R: 'Relleno', M: 'Mixto' }[valor] || valor;
      } else {
        resultado[clave] = valor;
      }
    } else if (regla[0] === 'fecha') {
      if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) throw new Error('Fecha no válida en ' + clave + '.');
      const fecha = new Date(valor + 'T00:00:00Z');
      if (isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== valor) throw new Error('Fecha no válida en ' + clave + '.');
      resultado[clave] = valor;
    } else {
      if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 ||
          (['entero', 'mes', 'anio'].indexOf(regla[0]) >= 0 && !Number.isInteger(valor)) ||
          (regla[0] === 'porcentaje' && valor > 100) ||
          (regla[0] === 'mes' && (valor < 1 || valor > 12)) ||
          (regla[0] === 'anio' && valor > 9999)) throw new Error('Número no válido en ' + clave + '.');
      resultado[clave] = valor;
    }
  });
  return resultado;
}

function validarOperacion_(solicitud, eventos) {
  if (!solicitud || !/^[a-zA-Z0-9-]{16,80}$/.test(solicitud.operacion || '')) throw new Error('Identificador de operación inválido.');
  if (!solicitud.datos || typeof solicitud.datos !== 'object') throw new Error('Faltan los datos de la operación.');
  const datos = solicitud.datos;
  if (solicitud.accion === 'crear_carga') return validarCampos_(datos, INICIALES_PQD);
  if (solicitud.accion === 'topografia_carga' || solicitud.accion === 'supervision_carga') {
    const actual = reconstruir_(eventos).find(function (item) { return item.id === solicitud.locacion; });
    if (!actual) throw new Error('La locación no existe.');
    if (actual.version !== solicitud.version) throw new Error('La locación cambió mientras la editabas. Actualizá los datos y volvé a intentar.');
    const resultado = validarCampos_(datos, solicitud.accion === 'topografia_carga' ? INICIALES_PQD : SUPERVISION_PQD);
    if (solicitud.accion === 'supervision_carga' && resultado.ejecuta) {
      const id = PropertiesService.getScriptProperties().getProperty(PROPIEDAD_LIBRO_PQD);
      const opciones = id ? leerOpcionesEjecuta_(SpreadsheetApp.openById(id)) : EJECUTA_POR_DEFECTO;
      if (opciones.indexOf(resultado.ejecuta) === -1) throw new Error('Seleccioná un ejecutor válido en la hoja PQD_Config.');
    }
    return resultado;
  }
  if (solicitud.accion === 'crear') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fechaRelevamiento || '')) throw new Error('Ingresá una fecha de relevamiento válida.');
    return {
      nombre: texto_(datos.nombre, 'locación', true, 120),
      proyecto: texto_(datos.proyecto, 'proyecto', true, 120),
      ubicacion: texto_(datos.ubicacion, 'ubicación', true, 200),
      coordenadas: texto_(datos.coordenadas, 'coordenadas', false, 120),
      topografo: texto_(datos.topografo, 'responsable de topografía', true, 120),
      fechaRelevamiento: texto_(datos.fechaRelevamiento, 'fecha de relevamiento', true, 10),
      observaciones: texto_(datos.observaciones, 'observaciones', false, 2000)
    };
  }
  if (solicitud.accion !== 'actualizar') throw new Error('Acción desconocida.');
  const actual = reconstruir_(eventos).find(function (item) { return item.id === solicitud.locacion; });
  if (!actual) throw new Error('La locación no existe.');
  if (actual.version !== solicitud.version) throw new Error('La locación cambió mientras la editabas. Actualizá los datos y volvé a intentar.');
  if (ESTADOS_PQD.indexOf(datos.estado) === -1) throw new Error('Seleccioná un estado válido.');
  if (!Number.isInteger(datos.avance) || datos.avance < 0 || datos.avance > 100) throw new Error('El avance debe ser un número entero entre 0 y 100.');
  return {
    estado: datos.estado, avance: datos.avance,
    supervisor: texto_(datos.supervisor, 'responsable de supervisión', true, 120),
    comentario: texto_(datos.comentario, 'novedad', true, 2000)
  };
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  let solicitud;
  let hoja;
  try {
    solicitud = JSON.parse(e.postData.contents);
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(solicitud.operacion || '')) throw new Error('Identificador de operación inválido.');
    lock.waitLock(30000);
    hoja = obtenerHoja_();
    const eventos = leerEventos_(hoja);
    if (!eventos.some(function (item) { return item.operacion === solicitud.operacion; })) {
      let accion = solicitud.accion;
      let datos;
      try {
        datos = validarOperacion_(solicitud, eventos);
      } catch (error) {
        accion = 'error';
        datos = { mensaje: String(error.message || error) };
      }
      const id = (accion === 'crear' || accion === 'crear_carga') ? solicitud.operacion :
        (/^[a-zA-Z0-9-]{16,80}$/.test(solicitud.locacion || '') ? solicitud.locacion : '');
      hoja.appendRow([solicitud.operacion, new Date().toISOString(), accion, id, JSON.stringify(datos)]);
      SpreadsheetApp.flush();
    }
    return responder_({ ok: true });
  } catch (error) {
    console.error(error);
    return responder_({ ok: false, error: String(error.message || error) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
