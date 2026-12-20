const test = require('node:test');
const assert = require('node:assert/strict');
const { period, totals, monthly, districts, byDistrict, gravel, volumes } = require('../certification.js');

const records = [
  { inicial: { mesCertificacion: '2020-01-01', superficie: 10, corte: 0, camino: 2 } },
  { inicial: { mesCertificacion: '2020-01-31', superficie: 20, corte: null, camino: 3 } },
  { inicial: { mesCertificacion: '2020-02-01', superficie: null, corte: 4, camino: 5 } },
  { inicial: { mesCertificacion: '2021-01-01', superficie: 40 } },
  { inicial: { mesCertificacion: '', superficie: 50 } }
];
const filters = { mode: 'all', year: '', month: '', from: '', to: '' };

test('filtra por año y mes y mantiene los otros meses del año en el gráfico', () => {
  const result = period(records, { ...filters, mode: 'month', year: '2020', month: '01' });
  assert.equal(result.filtered.length, 2);
  assert.deepEqual(monthly(result.chart), [['2020-02', 1], ['2020-01', 2]]);
  assert.equal(period(records, { ...filters, mode: 'month', month: '01' }).filtered.length, 3);
  assert.equal(period(records, { ...filters, mode: 'month', year: '2020' }).filtered.length, 3);
});

test('incluye ambos extremos del intervalo y señala fechas invertidas', () => {
  const result = period(records, { ...filters, mode: 'range', from: '2020-01-31', to: '2020-02-01' });
  assert.equal(result.filtered.length, 2);
  assert.equal(period(records, { ...filters, mode: 'range', from: '2021-01-01' }).filtered.length, 1);
  const invalid = period(records, { ...filters, mode: 'range', from: '2020-02-02', to: '2020-02-01' });
  assert.equal(invalid.invalid, true);
  assert.equal(invalid.filtered.length, 0);
});

test('distingue sin fecha y suma solo los valores informados, incluido cero', () => {
  assert.equal(period(records, { ...filters, mode: 'undated' }).filtered.length, 1);
  assert.equal(period(records, filters).filtered.length, 5);
  const result = totals(records.slice(0, 3));
  assert.deepEqual(result.superficie, { count: 2, sum: 30 });
  assert.deepEqual(result.corte, { count: 2, sum: 4 });
  assert.deepEqual(result.relleno, { count: 0, sum: null });
  assert.deepEqual(result.camino, { count: 3, sum: 10 });
});

test('combina distrito con período y distingue distritos vacíos', () => {
  const locations = [
    { inicial: { distrito: ' 2 ', mesCertificacion: '2020-01-15' } },
    { inicial: { distrito: 2, mesCertificacion: '2020-02-15' } },
    { inicial: { distrito: '10', mesCertificacion: '2020-01-15' } },
    { inicial: { distrito: '', mesCertificacion: '2020-01-15' } }
  ];
  assert.deepEqual(districts(locations), ['2', '10']);
  const district = byDistrict(locations, 'district:2');
  assert.equal(district.length, 2);
  assert.equal(period(district, { ...filters, mode: 'month', year: '2020', month: '01' }).filtered.length, 1);
  assert.equal(byDistrict(locations, 'missing').length, 1);
  assert.equal(byDistrict(locations, '').length, 4);
});

test('estima ripio desde superficie informada sin confundir faltantes con cero', () => {
  assert.deepEqual(gravel(records.slice(0, 3)), {
    surface: { count: 2, sum: 30 }, volume: { count: 2, sum: 3 }
  });
  assert.deepEqual(gravel([{ inicial: { superficie: 0 } }]).volume, { count: 1, sum: 0 });
  assert.deepEqual(gravel([{ inicial: { superficie: null } }]).volume, { count: 0, sum: null });
});

test('compara volúmenes registrados por locación sin convertir porcentajes ni inventar ceros', () => {
  const locations = [
    { inicial: { loc: 'L2', corte: 10, relleno: null }, supervision: { avanceCorte: 50 } },
    { inicial: { loc: 'L1', corte: 0, relleno: 8 } },
    { inicial: { loc: 'L3', corte: null, relleno: null } }
  ];
  assert.deepEqual(volumes(locations).map(({ item, corte, relleno }) => [item.inicial.loc, corte, relleno]), [
    ['L1', 0, 8], ['L2', 10, null]
  ]);
});
