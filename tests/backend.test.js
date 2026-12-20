const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function setup() {
  const rows = [];
  const sheets = {};
  const sheet = {
    appendRow(row) { rows.push([...row]); },
    getLastRow() { return rows.length; },
    getLastColumn() { return rows[0]?.length || 0; },
    getRange(row, column, height, width) {
      return { getValues: () => rows.slice(row - 1, row - 1 + height).map((value) => value.slice(column - 1, column - 1 + width)) };
    },
    setFrozenRows() {},
    clear() { rows.length = 0; },
    getName() { return 'PQD_Eventos'; }
  };
  sheets['PQD_Eventos'] = sheet;
  let eventExists = false;
  const book = {
    getId() { return 'spreadsheet-id'; },
    getSheetByName(name) {
      if (name === 'PQD_Eventos') return eventExists ? sheet : null;
      return sheets[name] || null;
    },
    insertSheet(name) {
      if (name === 'PQD_Eventos') { eventExists = true; return sheet; }
      const configRows = [];
      const config = {
        appendRow(row) { configRows.push([...row]); },
        getLastRow() { return configRows.length; },
        getLastColumn() { return configRows[0]?.length || 0; },
        getRange(row, column, height, width) {
          return {
            getValues: () => configRows.slice(row - 1, row - 1 + height).map((value) => value.slice(column - 1, column - 1 + width)),
            setValues(values) { values.forEach((value, index) => { configRows[row - 1 + index] = [...value]; }); }
          };
        },
        clear() { configRows.length = 0; },
        setFrozenRows() {}
      };
      sheets[name] = config;
      return config;
    }
  };
  let locked = false;
  const properties = {};
  const lock = {
    waitLock() { locked = true; },
    hasLock() { return locked; },
    releaseLock() { locked = false; }
  };
  const context = vm.createContext({
    SpreadsheetApp: {
      getActiveSpreadsheet: () => book,
      openById(id) { assert.equal(id, 'spreadsheet-id'); return book; },
      flush() {}
    },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (key) => properties[key] || null,
      setProperty: (key, value) => { properties[key] = value; }
    }) },
    LockService: { getScriptLock: () => lock },
    ContentService: {
      MimeType: { JAVASCRIPT: 'javascript', JSON: 'json' },
      createTextOutput(text) { return { text, setMimeType() { return this; } }; }
    },
    console
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Código.js'), 'utf8'), context);
  const post = (body) => context.doPost({ postData: { contents: JSON.stringify(body) } });
  const get = (parameter = {}) => JSON.parse(context.doGet({ parameter }).text);
  return { context, rows, post, get };
}

const initial = {
  nombre: 'LOC-001', proyecto: 'Proyecto A', ubicacion: 'Zona norte', coordenadas: '',
  topografo: 'Ana', fechaRelevamiento: '2026-01-20', observaciones: 'Relevada'
};
const update = { estado: 'En ejecución', avance: 50, supervisor: 'Luis', comentario: 'Avance de obra' };
const createId = '11111111-1111-4111-8111-111111111111';
const updateId = '22222222-2222-4222-8222-222222222222';
const conflictId = '33333333-3333-4333-8333-333333333333';

test('registra una locación, su avance e historial sin repetir operaciones', () => {
  const { context, post, get, rows } = setup();
  context.inicializarSeguimiento();
  post({ operacion: createId, accion: 'crear', datos: initial });
  post({ operacion: updateId, accion: 'actualizar', locacion: createId, version: 1, datos: update });
  post({ operacion: updateId, accion: 'actualizar', locacion: createId, version: 1, datos: update });
  const result = get();
  assert.equal(result.locaciones.length, 1);
  assert.equal(result.locaciones[0].estado, 'En ejecución');
  assert.equal(result.locaciones[0].avance, 50);
  assert.equal(result.locaciones[0].version, 2);
  assert.equal(result.locaciones[0].historial[0].comentario, 'Avance de obra');
  assert.equal(rows.length, 3);
  assert.equal(get({ operacion: updateId }).resultado.ok, true);
});

test('rechaza avances inválidos y cambios desactualizados sin alterar la locación', () => {
  const { context, post, get } = setup();
  context.inicializarSeguimiento();
  post({ operacion: createId, accion: 'crear', datos: initial });
  post({ operacion: updateId, accion: 'actualizar', locacion: createId, version: 1, datos: update });
  post({ operacion: conflictId, accion: 'actualizar', locacion: createId, version: 1, datos: update });
  assert.match(get({ operacion: conflictId }).resultado.mensaje, /cambió/);
  const invalidId = '44444444-4444-4444-8444-444444444444';
  post({ operacion: invalidId, accion: 'actualizar', locacion: createId, version: 2, datos: { ...update, avance: 101 } });
  assert.match(get({ operacion: invalidId }).resultado.mensaje, /avance/);
  assert.equal(get().locaciones[0].version, 2);
  assert.equal(get().locaciones[0].historial.length, 1);
});

test('exige inicialización y protege una hoja existente incompatible', () => {
  const { context, rows, get } = setup();
  assert.match(get().error, /inicializarSeguimiento/);
  context.inicializarSeguimiento();
  rows[0][0] = 'otra columna';
  assert.throws(() => context.inicializarSeguimiento(), /estructura esperada/);
  assert.equal(rows[0][0], 'otra columna');
});

test('el callback JSONP es restringido y el contenido no cierra el script', () => {
  const { context, post } = setup();
  context.inicializarSeguimiento();
  post({ operacion: createId, accion: 'crear', datos: { ...initial, nombre: '</script>' } });
  const output = context.doGet({ parameter: { callback: 'pqdCallback_test' } }).text;
  assert.ok(output.startsWith('pqdCallback_test('));
  assert.ok(!output.includes('</script>'));
  const invalid = context.doGet({ parameter: { callback: 'alert(1)' } }).text;
  assert.ok(invalid.startsWith('{'));
});

test('guarda y actualiza datos de CARGA por sector sin perder valores ni historial', () => {
  const { context, post, get } = setup();
  context.inicializarSeguimiento();
  post({ operacion: createId, accion: 'crear_carga', datos: {
    loc: 'PZ-1', clasificacion: 'Simple', distrito: '3', tipo: 'Corte', superficie: 8836,
    corte: 33210, camino: 245, datosProyecto: 'Proy', diasOperativos: 31,
    activa: 'SI', mesCertificacion: '2020-01-01'
  } });
  post({ operacion: updateId, accion: 'supervision_carga', locacion: createId, version: 1, datos: {
    ejecuta: 'TP', fechaInicio: '2020-01-01', diasNoOperativos: 13,
    avanceCorte: 50, avanceRelleno: 0, ripioCamino: 'SI', achiqueLocacion: 'SI', cantera: '3024'
  } });
  const item = get().locaciones[0];
  assert.equal(item.inicial.clasificacion, 'Simple');
  assert.equal(item.inicial.tipo, 'Corte');
  assert.equal(item.inicial.relleno, null);
  assert.equal(item.supervision.avanceCorte, 50);
  assert.equal(item.supervision.avanceRelleno, 0);
  assert.equal(item.supervision.cantera, '3024');
  assert.equal(item.supervision.achiqueLocacion, 'SI');
  assert.equal(item.historial[0].sector, 'Supervisión');
  assert.equal(item.historial[0].datos.diasNoOperativos, 13);
  post({ operacion: conflictId, accion: 'topografia_carga', locacion: createId, version: 2, datos: {
    ...item.inicial, datosProyecto: 'Final'
  } });
  const updated = get().locaciones[0];
  assert.equal(updated.inicial.datosProyecto, 'Final');
  assert.equal(updated.supervision.avanceCorte, 50);
  assert.equal(updated.historial.length, 2);
});

test('rechaza valores de CARGA fuera de rango y versiones desactualizadas', () => {
  const { context, post, get } = setup();
  context.inicializarSeguimiento();
  post({ operacion: createId, accion: 'crear_carga', datos: { loc: 'PZ-1' } });
  post({ operacion: updateId, accion: 'supervision_carga', locacion: createId, version: 1, datos: { avanceCorte: 101 } });
  assert.equal(get({ operacion: updateId }).resultado.ok, false);
  post({ operacion: conflictId, accion: 'topografia_carga', locacion: createId, version: 0, datos: { loc: 'PZ-2' } });
  assert.match(get({ operacion: conflictId }).resultado.mensaje, /cambió/);
  assert.equal(get().locaciones[0].inicial.loc, 'PZ-1');
  assert.equal(get().locaciones[0].version, 1);
});

test('conserva los datos e historial registrados con la versión anterior', () => {
  const { context, post, get } = setup();
  context.inicializarSeguimiento();
  post({ operacion: createId, accion: 'crear', datos: initial });
  post({ operacion: updateId, accion: 'actualizar', locacion: createId, version: 1, datos: update });
  const item = get().locaciones[0];
  assert.equal(item.inicial.loc, 'LOC-001');
  assert.equal(item.anterior.proyecto, 'Proyecto A');
  assert.equal(item.historial[0].sector, 'Versión anterior');
  post({ operacion: conflictId, accion: 'supervision_carga', locacion: createId, version: 2, datos: { ejecuta: 'CD' } });
  assert.equal(get().locaciones[0].anterior.ubicacion, 'Zona norte');
  assert.equal(get().locaciones[0].historial.length, 2);
});
