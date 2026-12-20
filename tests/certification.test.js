const test = require('node:test');
const assert = require('node:assert/strict');
const { period, totals, monthly } = require('../certification.js');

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
