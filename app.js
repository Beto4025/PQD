'use strict';

const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzsR8TwN34n-Vttf68-Ci6aT_5iTIrNuRmqCwnkwFRORn9kZYMwlpB0L29soKGxehJdZw/exec';
const $ = (selector) => document.querySelector(selector);
const state = { locaciones: [], selectedId: null, ejecutaOpciones: ['TP', 'CD', 'VH', 'AG'], connected: false, connecting: true, busy: false };
const initialFields = [
  { key: 'loc', label: 'Locación', required: true },
  { key: 'clasificacion', label: 'Clasificación', options: ['Simple', 'Doble', 'Triple'] },
  { key: 'distrito', label: 'Dto.' },
  { key: 'tipo', label: 'Tipo de locación', options: ['Corte', 'Relleno', 'Mixto'] },
  { key: 'superficie', label: 'Superficie locación (m²)', type: 'number' },
  { key: 'corte', label: 'Corte, volumen (m³)', type: 'number' },
  { key: 'relleno', label: 'Relleno, volumen (m³)', type: 'number' },
  { key: 'camino', label: 'Camino (m)', type: 'number' },
  { key: 'datosProyecto', label: 'Datos Proy / Final', options: ['Proy', 'Final'] },
  { key: 'diasOperativos', label: 'Construcción: días operativos', type: 'integer' },
  { key: 'activa', label: 'Locación activa', options: ['SI', 'NO'] },
  { key: 'mesCertificacion', label: 'Fecha de certificación', type: 'date' }
];
const supervisionFields = [
  { group: 'Construcción de locación' },
  { key: 'ejecuta', label: 'Ejecuta', options: ['TP', 'CD', 'VH', 'AG'] },
  { key: 'fechaInicio', label: 'Locación: fecha de inicio', type: 'date' },
  { key: 'diasNoOperativos', label: 'Días no operativos', type: 'integer' },
  { key: 'avanceCorte', label: 'Avance corte (%)', type: 'percent' },
  { key: 'avanceRelleno', label: 'Avance relleno (%)', type: 'percent' },
  { key: 'fechaFin', label: 'Locación: fecha de fin', type: 'date' },
  { group: 'Ripio' },
  { key: 'ripioCamino', label: 'Ripio camino', options: ['SI', 'NO'] },
  { key: 'ripioLocacion', label: 'Ripio locación', options: ['SI', 'NO'] },
  { key: 'ripioInicio', label: 'Ripio: fecha de inicio', type: 'date' },
  { key: 'ripioDiasNoOperativos', label: 'Ripio: días no operativos', type: 'integer' },
  { key: 'ripioFin', label: 'Ripio: fecha de fin', type: 'date' },
  { key: 'cantera', label: 'Cantera / lugar de retiro' },
  { group: 'Otros trabajos y limpiezas' },
  { key: 'achiqueLocacion', label: 'Achique de locación', options: ['SI', 'NO'] },
  { key: 'otrosTrabajos', label: 'Otros trabajos', type: 'textarea' },
  { key: 'observaciones', label: 'Observaciones', type: 'textarea' },
  { key: 'salidaGuia', label: 'Salida equipo guía (fecha)', type: 'date' },
  { key: 'salidaPerforador', label: 'Salida equipo perforador (fecha)', type: 'date' }
];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function formatDate(value, withTime = false) {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('es-AR', withTime
    ? { dateStyle: 'short', timeStyle: 'short' }
    : { dateStyle: 'medium' }).format(date);
}

function display(value) {
  if (value === '' || value === null || value === undefined) return '—';
  return typeof value === 'number' ? new Intl.NumberFormat('es-AR', { maximumFractionDigits: 4 }).format(value) : String(value);
}

function buildFields(fields) {
  return fields.map((field) => {
    if (field.group) return `<h4 class="form-group-title full">${escapeHtml(field.group)}</h4>`;
    const name = escapeHtml(field.key);
    const label = escapeHtml(field.label);
    const required = field.required ? ' required' : '';
    const placeholder = field.placeholder ? ` placeholder="${escapeHtml(field.placeholder)}"` : '';
    let control;
    if (field.options) {
      control = `<select name="${name}"${required}><option value="">Sin informar</option>${field.options.map((option) => `<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`).join('')}</select>`;
    } else if (field.type === 'textarea') {
      control = `<textarea name="${name}" rows="3" maxlength="2000"></textarea>`;
    } else {
      const number = ['number', 'integer', 'percent', 'month-number', 'year-number'].includes(field.type);
      const type = number ? 'number' : field.type === 'date' ? 'date' : 'text';
      const range = number ? ` min="${field.type === 'month-number' ? 1 : 0}" step="${['integer', 'month-number', 'year-number'].includes(field.type) ? 1 : 'any'}"${field.type === 'percent' ? ' max="100"' : ''}${field.type === 'month-number' ? ' max="12"' : ''}${field.type === 'year-number' ? ' max="9999"' : ''}` : '';
      const max = !number && type === 'text' ? ` maxlength="${field.key === 'distrito' ? 40 : field.key === 'cantera' ? 200 : 120}"` : '';
      control = `<input name="${name}" type="${type}"${range}${max}${required}${placeholder}>`;
    }

    return `<label${field.type === 'textarea' ? ' class="full"' : ''}>${label}${field.required ? ' *' : ''}${control}</label>`;
  }).join('');
}

function configureEjecutaField() {
  const field = supervisionFields.find((item) => item.key === 'ejecuta');
  if (field) field.options = [...state.ejecutaOpciones];
  const container = $('#update-fields');
  if (container) container.innerHTML = buildFields(supervisionFields);
  if (state.selectedId) {
    const item = state.locaciones.find((location) => location.id === state.selectedId);
    if (item) setFormValues($('#update-form'), supervisionFields, item.supervision);
  }
}

function setFormValues(form, fields, values) {
  form.reset();
  fields.filter((field) => field.key).forEach((field) => {
    form.elements[field.key].value = values[field.key] ?? '';
  });
  form.querySelector('.form-error').hidden = true;
}

function formValues(form, fields) {
  const result = {};
  fields.filter((field) => field.key).forEach((field) => {
    const value = form.elements[field.key].value.trim();
    result[field.key] = ['number', 'integer', 'percent', 'month-number', 'year-number'].includes(field.type)
      ? (value === '' ? null : Number(value)) : value;
  });
  return result;
}

function showFormError(form, message) {
  const target = form.querySelector('.form-error');
  target.textContent = message;
  target.hidden = !message;
}

function calculated(initial, supervision) {
  const has = (value) => value !== '' && value !== null && value !== undefined;
  const result = {
    ripioCamino: has(initial.camino) ? Number(initial.camino) * 8 * 0.1 : null,
    ripioLocacion: has(initial.superficie) ? Certification.gravelVolume(Number(initial.superficie)) : null,
    fechaEstimada: '', diferencia: null
  };
  if (has(initial.diasOperativos) && supervision.fechaInicio) {
    const date = new Date(`${supervision.fechaInicio}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + Number(initial.diasOperativos) + Number(supervision.diasNoOperativos || 0) - 1);
    if (!Number.isNaN(date.getTime())) result.fechaEstimada = date.toISOString().slice(0, 10);
  }
  if (result.fechaEstimada && supervision.fechaFin) {
    result.diferencia = (Date.parse(`${supervision.fechaFin}T00:00:00Z`) - Date.parse(`${result.fechaEstimada}T00:00:00Z`)) / 86400000;
  }
  return result;
}

function renderCalculated(container, initial, supervision, includeDates) {
  const values = calculated(initial, supervision);
  let html = `<strong>Calculado según la hoja CARGA</strong><span>Ripio camino: ${escapeHtml(display(values.ripioCamino))} m³</span><span>Ripio locación: ${escapeHtml(display(values.ripioLocacion))} m³</span>`;
  if (includeDates) html += `<span>Fecha fin estimada: ${escapeHtml(formatDate(values.fechaEstimada))}</span><span>Días real / proyectado: ${escapeHtml(display(values.diferencia))}</span>`;
  container.innerHTML = html;
}

function showNotice(message, error = false) {
  const notice = $('#notice');
  notice.textContent = message;
  notice.classList.toggle('error', error);
  notice.hidden = !message;
}

function setConnected(connected) {
  state.connected = connected;
  state.connecting = false;
  $('#connection-dot').classList.toggle('connected', connected);
  $('#connection-label').textContent = connected ? 'Planilla conectada' : 'Sin conexión';
}

function jsonp(params = {}) {
  return new Promise((resolve, reject) => {
    const callback = `pqdCallback_${crypto.randomUUID().replace(/-/g, '_')}`;
    const url = new URL(APPS_SCRIPT_URL);
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
    url.searchParams.set('callback', callback);
    const script = document.createElement('script');
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      delete window[callback];
      script.remove();
    };
    window[callback] = (result) => {
      cleanup();
      if (!result || !result.ok) reject(new Error(result?.error || 'Respuesta inválida del servicio.'));
      else resolve(result);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error('No se pudo conectar con Apps Script. Revisá tu conexión o contactá al administrador.'));
    };
    timer = setTimeout(() => {
      cleanup();
      reject(new Error('La conexión con Apps Script tardó demasiado. Revisá la implementación y volvé a intentar.'));
    }, 15000);
    script.src = url.toString();
    document.head.appendChild(script);
  });
}

function constructionStatus(item) {
  if (item.supervision.fechaFin) return { id: 'finalizada', label: 'Finalizada' };
  if (item.supervision.fechaInicio) return { id: 'en-curso', label: 'En construcción' };
  return { id: 'sin-inicio', label: 'Sin fecha de inicio' };
}

function updateCertificationControls() {
  const mode = $('#cert-mode').value;
  $('#cert-month-fields').hidden = mode !== 'month';
  $('#cert-range-fields').hidden = mode !== 'range';
}

function updateCertificationYears(list) {
  const select = $('#cert-year');
  const selected = select.value;
  const years = new Set(list.map((item) => item.inicial.mesCertificacion || '').filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)).map((date) => date.slice(0, 4)));
  if (selected) years.add(selected);
  select.innerHTML = '<option value="">Todos los años</option>' +
    [...years].sort().reverse().map((year) => `<option value="${escapeHtml(year)}">${escapeHtml(year)}</option>`).join('');
  select.value = selected;
}

function updateDistricts(list) {
  const select = $('#district-filter');
  const selected = select.value;
  const districts = Certification.districts(list);
  if (selected.startsWith('district:') && !districts.includes(selected.slice(9))) districts.push(selected.slice(9));
  select.innerHTML = '<option value="">Todos los distritos</option><option value="missing">Sin distrito informado</option>' +
    districts.map((district) => `<option value="${escapeHtml(`district:${district}`)}">${escapeHtml(district)}</option>`).join('');
  select.value = selected;
}

function certificationPeriod(list) {
  return Certification.period(list, {
    mode: $('#cert-mode').value, year: $('#cert-year').value, month: $('#cert-month').value,
    from: $('#cert-from').value, to: $('#cert-to').value
  });
}

function renderCertification(list, period) {
  const error = $('#cert-error');
  error.hidden = !period.invalid;
  error.textContent = period.invalid ? 'La fecha «Desde» no puede ser posterior a «Hasta».' : '';
  const ready = state.connected && !period.invalid;
  const missing = list.filter((item) => !item.inicial.mesCertificacion).length;
  if (!state.connected) {
    $('#cert-caption').textContent = state.connecting ? 'Cargando información de certificación...' : 'No se pudo cargar la información de certificación.';
  } else if (period.invalid) {
    $('#cert-caption').textContent = 'Corregí el intervalo para ver los resultados.';
  } else {
    const scope = $('#district-filter').value ? 'en el distrito seleccionado' : 'en total';
    $('#cert-caption').textContent = `${period.filtered.length} locaciones en el período · ${missing} sin fecha de certificación ${scope}`;
  }
  const totals = Certification.totals(period.filtered);
  ['superficie', 'corte', 'relleno', 'camino'].forEach((field) => {
    $('#sum-' + field).textContent = ready ? display(totals[field].sum) : '—';
    $('#count-' + field).textContent = ready ? totals[field].count : '—';
  });
  const counts = Certification.monthly(period.chart);
  const chart = $('#cert-chart');
  if (!ready || !counts.length) {
    chart.innerHTML = `<p class="history-empty">${!ready ? 'No hay información disponible.' : 'No hay fechas de certificación para mostrar en este período.'}</p>`;
    return;
  }
  const max = Math.max(...counts.map(([, count]) => count));
  const selected = $('#cert-mode').value === 'month' && $('#cert-year').value && $('#cert-month').value
    ? `${$('#cert-year').value}-${$('#cert-month').value}` : '';
  chart.innerHTML = counts.map(([month, count]) => {
    const label = new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T12:00:00Z`));
    return `<button type="button" class="chart-row${month === selected ? ' selected' : ''}" data-month="${escapeHtml(month)}" aria-pressed="${month === selected}" aria-label="${escapeHtml(label)}: ${count} locaciones">
      <span class="chart-label">${escapeHtml(label)}</span><span class="chart-track"><span class="chart-fill" style="width:${Math.max(4, count / max * 100)}%"></span></span><strong>${count}</strong>
    </button>`;
  }).join('');
}

function renderGravelAndVolumes(list, ready) {
  const gravel = Certification.gravel(list);
  $('#gravel-surface').textContent = ready ? display(gravel.surface.sum) : '—';
  $('#gravel-volume').textContent = ready ? display(gravel.volume.sum) : '—';
  $('#gravel-count').textContent = ready ? gravel.surface.count : '—';

  const chart = $('#volume-chart');
  const entries = Certification.volumes(list);
  if (!ready || !entries.length) {
    chart.innerHTML = `<p class="history-empty">${ready ? 'No hay volúmenes de corte o relleno informados para estos filtros.' : 'No hay información disponible.'}</p>`;
    return;
  }
  const max = Math.max(0, ...entries.flatMap((entry) => [entry.corte ?? 0, entry.relleno ?? 0]));
  chart.innerHTML = entries.map(({ item, corte, relleno }) => {
    const bar = (label, value, type) => `<span class="volume-bar-row"><span>${label}</span><span class="volume-track"><span class="volume-fill ${type}" style="width:${max && value !== null ? Math.max(0, value / max * 100) : 0}%"></span></span><strong>${escapeHtml(display(value))}</strong></span>`;
    return `<button type="button" class="volume-chart-row" data-id="${escapeHtml(item.id)}" aria-label="Ver detalle de ${escapeHtml(item.inicial.loc)}. Corte: ${escapeHtml(display(corte))} m³; relleno: ${escapeHtml(display(relleno))} m³">
      <span class="volume-location">${escapeHtml(item.inicial.loc)}</span>${bar('Corte', corte, 'cut')}${bar('Relleno', relleno, 'fill')}
    </button>`;
  }).join('');
}

function render() {
  const all = state.locaciones;
  updateDistricts(all);
  const district = Certification.byDistrict(all, $('#district-filter').value);
  updateCertificationYears(district);
  const period = certificationPeriod(district);
  const list = period.filtered;
  renderCertification(district, period);
  const search = $('#search').value.trim().toLocaleLowerCase('es');
  const filter = $('#state-filter').value;
  const shown = list.filter((item) =>
    (!filter || constructionStatus(item).id === filter) &&
    [item.inicial.loc, item.inicial.distrito, item.supervision.ejecuta].some((value) => String(value || '').toLocaleLowerCase('es').includes(search))
  ).sort((a, b) => b.actualizada.localeCompare(a.actualizada));
  const ready = state.connected && !period.invalid;
  renderGravelAndVolumes(list, ready);
  $('#metric-total').textContent = ready ? list.length : '—';
  $('#metric-progress').textContent = ready ? list.filter((item) => constructionStatus(item).id === 'en-curso').length : '—';
  $('#metric-done').textContent = ready ? list.filter((item) => constructionStatus(item).id === 'finalizada').length : '—';
  $('#metric-ripio').textContent = ready ? list.filter((item) => item.supervision.ripioFin).length : '—';
  $('#count').textContent = shown.length;
  $('#location-list').innerHTML = shown.map((item) => {
    const status = constructionStatus(item);
    const cut = item.supervision.avanceCorte;
    const fill = item.supervision.avanceRelleno;
    const gravel = calculated(item.inicial, item.supervision);
    return `<tr>
      <td>${all.findIndex((location) => location.id === item.id) + 1}</td>
      <td><span class="location-name">${escapeHtml(item.inicial.loc)}</span><span class="location-project">${escapeHtml(item.supervision.ejecuta || 'Ejecutor sin informar')}</span></td>
      <td>${escapeHtml(display(item.inicial.distrito))} / ${escapeHtml(display(item.inicial.tipo))}</td>
      <td>${escapeHtml(formatDate(item.inicial.mesCertificacion))}</td>
      <td><span class="badge ${escapeHtml(status.id)}">${escapeHtml(status.label)}</span></td>
      <td>${escapeHtml(display(cut))}${cut == null ? '' : '%'} / ${escapeHtml(display(fill))}${fill == null ? '' : '%'}</td>
      <td>${escapeHtml(display(item.supervision.ripioLocacion))}<span class="location-project"> · ${escapeHtml(display(item.inicial.superficie))} m² de locación · ${escapeHtml(display(gravel.ripioLocacion))} m³ estimados</span></td>
      <td>${escapeHtml(display(item.supervision.ripioCamino))}<span class="location-project"> · ${escapeHtml(display(item.inicial.camino))} m de camino · ${escapeHtml(display(gravel.ripioCamino))} m³ estimados</span></td>
      <td>${escapeHtml(display(item.supervision.cantera))}</td>
      <td>${escapeHtml(formatDate(item.actualizada))}</td>
      <td><button class="table-action" type="button" data-id="${escapeHtml(item.id)}" aria-label="Ver detalle de ${escapeHtml(item.inicial.loc)}">Ver detalle →</button></td>
    </tr>`;
  }).join('');
  $('#empty').hidden = shown.length > 0;
  if (!state.connected) {
    $('#empty-title').textContent = state.connecting ? 'Conectando con la planilla' : 'No se pudo conectar con la planilla';
    $('#empty-text').textContent = state.connecting ? 'Estamos cargando las locaciones.' : 'Revisá tu conexión y pulsá Actualizar para volver a intentar.';
  } else if (period.invalid) {
    $('#empty-title').textContent = 'El intervalo de fechas no es válido';
    $('#empty-text').textContent = 'Corregí las fechas de certificación para ver las locaciones.';
  } else if (search || filter || $('#district-filter').value || $('#cert-mode').value !== 'all') {
    $('#empty-title').textContent = 'No encontramos resultados';
    $('#empty-text').textContent = 'Probá con otra búsqueda o cambiá el filtro.';
  } else {
    $('#empty-title').textContent = 'Todavía no hay locaciones';
    $('#empty-text').textContent = 'Topografía puede registrar la primera locación para comenzar.';
  }
}

async function refresh(showSuccess = false) {
  try {
    const result = await jsonp();
    if (!Array.isArray(result.locaciones) || result.locaciones.some((item) => !item.inicial || !item.supervision)) {
      throw new Error('El servicio no tiene la versión compatible con la hoja CARGA. Actualizá la implementación de Apps Script.');
    }
    state.locaciones = result.locaciones;
    if (Array.isArray(result.ejecutaOpciones) && result.ejecutaOpciones.length) {
      state.ejecutaOpciones = result.ejecutaOpciones;
    }
    configureEjecutaField();
    setConnected(true);
    render();
    showNotice(showSuccess ? 'La información está actualizada.' : '');
    return true;
  } catch (error) {
    setConnected(false);
    state.locaciones = [];
    render();
    showNotice(error.message, true);
    return false;
  }
}

async function saveOperation(operation) {
  if (!state.connected || state.busy) throw new Error('No hay conexión con la planilla. Actualizá la página antes de guardar.');
  state.busy = true;
  document.querySelectorAll('dialog button').forEach((button) => { button.disabled = true; });
  let attempted = false;
  try {
    attempted = true;
    await fetch(APPS_SCRIPT_URL, {
      method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(operation)
    });
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const response = await jsonp({ operacion: operation.operacion });
      if (response.resultado) {
        if (!response.resultado.ok) {
          const error = new Error(response.resultado.mensaje || 'El servidor rechazó la operación.');
          error.rejected = true;
          throw error;
        }
        return;
      }
    }
    throw new Error('No se pudo confirmar el guardado. Cerrá el formulario, actualizá la lista y verificá si se registró antes de volver a enviar.');
  } catch (error) {
    if (attempted && !error.rejected && !error.message.includes('No se pudo confirmar')) {
      throw new Error(`No se pudo confirmar el guardado: ${error.message} Cerrá el formulario y actualizá la lista antes de volver a enviar.`);
    }
    throw error;
  } finally {
    state.busy = false;
    document.querySelectorAll('dialog button').forEach((button) => { button.disabled = false; });
  }
}

function historyValues(fields, values) {
  return fields.filter((field) => field.key && values[field.key] !== '' && values[field.key] != null).map((field) =>
    `<div><span>${escapeHtml(field.label)}</span>${escapeHtml(field.type === 'date' ? formatDate(values[field.key]) : display(values[field.key]))}${field.type === 'percent' ? '%' : ''}</div>`
  ).join('') || '<p class="history-empty">Sin datos informados.</p>';
}

function showDetail(id) {
  const item = state.locaciones.find((location) => location.id === id);
  if (!item) {
    showNotice('La locación ya no está disponible. Actualizá la lista.', true);
    return;
  }
  state.selectedId = id;
  $('#detail-title').textContent = item.inicial.loc;
  $('#detail-project').textContent = `Última actualización: ${formatDate(item.actualizada, true)}`;
  const status = constructionStatus(item);
  $('#detail-summary').innerHTML = `<span class="badge ${escapeHtml(status.id)}">${escapeHtml(status.label)}</span><span>Datos iniciales: ${escapeHtml(display(item.inicial.datosProyecto))}</span><span>Activa: ${escapeHtml(display(item.inicial.activa))}</span>`;
  $('#legacy-detail').hidden = !item.anterior;
  if (item.anterior) {
    const previous = [['Proyecto', item.anterior.proyecto], ['Ubicación', item.anterior.ubicacion], ['Coordenadas', item.anterior.coordenadas], ['Topógrafo', item.anterior.topografo], ['Fecha de relevamiento', formatDate(item.anterior.fechaRelevamiento)], ['Observaciones', item.anterior.observaciones]];
    $('#legacy-fields').innerHTML = previous.map(([label, value]) => `<div><span>${escapeHtml(label)}</span>${escapeHtml(display(value))}</div>`).join('');
  }
  configureEjecutaField();
  setFormValues($('#survey-form'), initialFields, item.inicial);
  setFormValues($('#update-form'), supervisionFields, item.supervision);
  updateCalculations();
  $('#history').innerHTML = item.historial.length
    ? [...item.historial].reverse().map((entry) => {
      const fields = entry.sector === 'Topografía' ? initialFields : supervisionFields;
      const content = entry.datos ? historyValues(fields, entry.datos) : `<div>${escapeHtml(entry.supervisor)} · ${escapeHtml(entry.estado)} · ${escapeHtml(display(entry.avance))}%<p>${escapeHtml(entry.comentario)}</p></div>`;
      return `<details class="history-item"><summary><strong>${escapeHtml(entry.sector)}</strong> <span class="history-meta">· ${escapeHtml(formatDate(entry.fecha, true))}</span></summary><div class="detail-grid history-values">${content}</div></details>`;
    }).join('')
    : '<p class="history-empty">Todavía no hay cambios registrados.</p>';
  if (!$('#detail-dialog').open) $('#detail-dialog').showModal();
}

function updateCalculations() {
  renderCalculated($('#create-calculated'), formValues($('#create-form'), initialFields), {}, false);
  const initial = formValues($('#survey-form'), initialFields);
  const supervision = formValues($('#update-form'), supervisionFields);
  const selected = state.locaciones.find((location) => location.id === state.selectedId);
  renderCalculated($('#survey-calculated'), initial, supervision, false);
  renderCalculated($('#update-calculated'), selected ? selected.inicial : initial, supervision, true);
}

$('#create-fields').innerHTML = buildFields(initialFields);
$('#survey-fields').innerHTML = buildFields(initialFields);
$('#update-fields').innerHTML = buildFields(supervisionFields);
['#create-form', '#survey-form', '#update-form'].forEach((selector) => $(selector).addEventListener('input', updateCalculations));
$('#new-location').addEventListener('click', () => {
  if (!state.connected) {
    showNotice('No hay conexión con la planilla. Pulsá Actualizar antes de registrar una locación.', true);
    return;
  }
  setFormValues($('#create-form'), initialFields, {});
  updateCalculations();
  $('#create-dialog').showModal();
});
$('#create-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  showFormError(form, '');
  try {
    await saveOperation({ operacion: crypto.randomUUID(), accion: 'crear_carga', datos: formValues(form, initialFields) });
    $('#create-dialog').close();
    if (await refresh()) showNotice('La locación se registró correctamente.');
    else showNotice('La locación se guardó, pero no se pudo actualizar la lista. Volvé a intentar la actualización.', true);
  } catch (error) {
    showFormError(form, error.message);
  }
});
$('#location-list').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-id]');
  if (button) showDetail(button.dataset.id);
});
async function updateLocation(event, fields, action) {
  event.preventDefault();
  const form = event.currentTarget;
  showFormError(form, '');
  const item = state.locaciones.find((location) => location.id === state.selectedId);
  if (!item) {
    showFormError(form, 'La locación ya no está disponible. Cerrá el detalle y actualizá la lista.');
    return;
  }
  try {
    await saveOperation({ operacion: crypto.randomUUID(), accion: action, locacion: item.id, version: item.version, datos: formValues(form, fields) });
    form.closest('dialog')?.close();
    if (await refresh()) showNotice('Los cambios se registraron correctamente.');
    else showNotice('Los cambios se guardaron, pero no se pudo actualizar la lista. Volvé a intentar la actualización.', true);
  } catch (error) {
    showFormError(form, error.message);
  }
}
$('#survey-form').addEventListener('submit', (event) => updateLocation(event, initialFields, 'topografia_carga'));
$('#update-form').addEventListener('submit', (event) => updateLocation(event, supervisionFields, 'supervision_carga'));
$('#open-survey').addEventListener('click', () => $('#survey-dialog').showModal());
$('#open-supervision').addEventListener('click', () => $('#supervision-dialog').showModal());
$('#refresh').addEventListener('click', () => refresh(true));
$('#cert-mode').addEventListener('change', () => {
  updateCertificationControls();
  render();
});
['#cert-year', '#cert-month', '#cert-from', '#cert-to'].forEach((selector) => $(selector).addEventListener('change', render));
$('#district-filter').addEventListener('change', render);
$('#cert-reset').addEventListener('click', () => {
  ['#cert-year', '#cert-month', '#cert-from', '#cert-to'].forEach((selector) => { $(selector).value = ''; });
  $('#cert-mode').value = 'all';
  updateCertificationControls();
  render();
});
$('#cert-chart').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-month]');
  if (!button) return;
  const [year, month] = button.dataset.month.split('-');
  $('#cert-mode').value = 'month';
  $('#cert-year').value = year;
  $('#cert-month').value = month;
  updateCertificationControls();
  render();
});
$('#volume-chart').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-id]');
  if (button) showDetail(button.dataset.id);
});
$('#search').addEventListener('input', render);
$('#state-filter').addEventListener('change', render);
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('cancel', (event) => { if (state.busy) event.preventDefault(); });
});
updateCalculations();
render();
refresh();
