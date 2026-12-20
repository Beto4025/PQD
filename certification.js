'use strict';

const Certification = (() => {
  function period(list, { mode, year, month, from, to }) {
    const invalid = mode === 'range' && from && to && from > to;
    const matches = (item, ignoreMonth = false) => {
      const date = item.inicial.mesCertificacion || '';
      if (mode === 'undated') return !date;
      if (mode === 'month') {
        if (!year && (!month || ignoreMonth)) return true;
        return Boolean(date) && (!year || date.slice(0, 4) === year) && (ignoreMonth || !month || date.slice(5, 7) === month);
      }
      if (mode === 'range') {
        if (!from && !to) return true;
        return Boolean(date) && (!from || date >= from) && (!to || date <= to);
      }
      return true;
    };
    return {
      invalid: Boolean(invalid),
      filtered: invalid ? [] : list.filter((item) => matches(item)),
      chart: invalid ? [] : list.filter((item) => matches(item, mode === 'month'))
    };
  }

  function totals(list) {
    return Object.fromEntries(['superficie', 'corte', 'relleno', 'camino'].map((field) => {
      const values = list.map((item) => item.inicial[field]).filter((value) => typeof value === 'number' && Number.isFinite(value));
      return [field, { count: values.length, sum: values.length ? values.reduce((sum, value) => sum + value, 0) : null }];
    }));
  }

  function monthly(list) {
    const counts = new Map();
    list.forEach((item) => {
      const date = item.inicial.mesCertificacion || '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        const month = date.slice(0, 7);
        counts.set(month, (counts.get(month) || 0) + 1);
      }
    });
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }

  function districtValue(item) {
    return String(item.inicial.distrito ?? '').trim();
  }

  function districts(list) {
    return [...new Set(list.map(districtValue).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  }

  function byDistrict(list, selection) {
    if (!selection) return list;
    return list.filter((item) => selection === 'missing'
      ? !districtValue(item)
      : `district:${districtValue(item)}` === selection);
  }

  function gravelVolume(surface) {
    return typeof surface === 'number' && Number.isFinite(surface) ? surface * 0.1 : null;
  }

  function gravel(list) {
    const surface = totals(list).superficie;
    return { surface, volume: { count: surface.count, sum: gravelVolume(surface.sum) } };
  }

  function volumes(list) {
    const number = (value) => typeof value === 'number' && Number.isFinite(value) ? value : null;
    return list.map((item) => ({ item, corte: number(item.inicial.corte), relleno: number(item.inicial.relleno) }))
      .filter((entry) => entry.corte !== null || entry.relleno !== null)
      .sort((a, b) => String(a.item.inicial.loc).localeCompare(String(b.item.inicial.loc), 'es', { numeric: true }));
  }

  return { period, totals, monthly, districts, byDistrict, gravelVolume, gravel, volumes };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Certification;
