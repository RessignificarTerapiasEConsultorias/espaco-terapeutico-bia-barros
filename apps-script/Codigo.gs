/**
 * Espaço Terapêutico Bia Barros · Agenda do site → Google Agenda da Bia
 *
 * Roda na conta Google dona do projeto Firebase (contato@ressignificar...).
 * A Bia compartilha a agenda dela com essa conta ("Fazer alterações nos eventos").
 * Ninguém precisa da senha do e-mail da Bia.
 *
 * Três caminhos chamam a mesma sincronização:
 *  1. o site, logo depois que alguém salva um agendamento (doPost, acao "item");
 *  2. o gatilho de 5 em 5 minutos (sincronizarPendentes), que pega o que tiver ficado para trás;
 *  3. o botão "Sincronizar com Google" do site (doPost, acao "tudo").
 *
 * Instalação: veja apps-script/LEIA-ME.md.
 */

// ===================== CONFIGURAÇÃO =====================
var CONFIG = {
  PROJETO: 'espaco-terapeutico-bia-barros',
  API_KEY: 'AIzaSyCy-HyTiTxlN36M_3FJVM62u3KCDm2O9tc',          // chave pública do site (a mesma do firebase-config.js)
  AGENDA_BIA: 'contatobiabarros.biabarros@gmail.com',             // ID da agenda compartilhada pela Bia
  PAPEIS_PERMITIDOS: ['admin', 'consultor', 'recepcao'],          // quem pode acionar pelo site
  DIAS_PARA_TRAS: 30,                                             // o botão "sincronizar tudo" olha 30 dias para trás...
  FUSO: 'America/Sao_Paulo'
};
// =========================================================

var BASE = 'https://firestore.googleapis.com/v1/projects/' + CONFIG.PROJETO + '/databases/(default)/documents';

/* ---------------- Instalação (rodar uma vez) ---------------- */
function instalar() {
  var agenda = CalendarApp.getCalendarById(CONFIG.AGENDA_BIA);
  if (!agenda) throw new Error('Não encontrei a agenda ' + CONFIG.AGENDA_BIA + '. Peça para a Bia compartilhar a agenda com esta conta, com "Fazer alterações nos eventos".');
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sincronizarPendentes') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sincronizarPendentes').timeBased().everyMinutes(5).create();
  var r = sincronizar_({ tudo: true });
  Logger.log('Instalado. Agenda: ' + agenda.getName() + '. Primeira sincronização: ' + JSON.stringify(r));
}

/* ---------------- Gatilho de 5 em 5 minutos ---------------- */
function sincronizarPendentes() {
  sincronizar_({ tudo: false });
}

/* ---------------- Chamadas do site ---------------- */
function doPost(e) {
  try {
    var pedido = JSON.parse(e.postData.contents || '{}');
    var papel = papelDoToken_(pedido.token);
    if (CONFIG.PAPEIS_PERMITIDOS.indexOf(papel) < 0) return json_({ ok: false, erro: 'sem permissão' });
    if (pedido.acao === 'item' && pedido.id) return json_(sincronizar_({ ids: [String(pedido.id)] }));
    if (pedido.acao === 'tudo') return json_(sincronizar_({ tudo: true }));
    return json_({ ok: false, erro: 'ação inválida' });
  } catch (err) {
    return json_({ ok: false, erro: String(err && err.message || err) });
  }
}

function doGet() { return json_({ ok: true, servico: 'agenda-google', versao: 1 }); }

/* ---------------- Sincronização ---------------- */
/**
 * opcoes.ids  -> só esses agendamentos
 * opcoes.tudo -> de 30 dias atrás em diante, inclusive o que já estava sincronizado, e apaga eventos órfãos
 * nenhum      -> de ontem em diante, só o que está pendente (gatilho)
 */
function sincronizar_(opcoes) {
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(25000)) return { ok: false, erro: 'outra sincronização em andamento, tente de novo em instantes' };
  try {
    var agenda = CalendarApp.getCalendarById(CONFIG.AGENDA_BIA);
    if (!agenda) return { ok: false, erro: 'agenda da Bia não compartilhada com o robô' };

    var itens;
    if (opcoes.ids) {
      itens = opcoes.ids.map(lerDoc_).filter(function (x) { return x; });
    } else {
      var desde = Utilities.formatDate(new Date(Date.now() - (opcoes.tudo ? CONFIG.DIAS_PARA_TRAS : 1) * 864e5), CONFIG.FUSO, 'yyyy-MM-dd');
      itens = consultarDesde_(desde);
    }

    var r = { ok: true, criados: 0, atualizados: 0, removidos: 0, sem_mudanca: 0, erros: 0 };
    itens.forEach(function (it) {
      try {
        var chave = chave_(it);
        if (!opcoes.ids && !opcoes.tudo && it.gSync === chave) { r.sem_mudanca++; return; }
        var res = aplicar_(agenda, it, chave);
        r[res]++;
      } catch (err) {
        r.erros++;
        gravar_(it.id, { gErro: String(err && err.message || err).slice(0, 300) });
      }
    });

    if (opcoes.tudo) r.removidos += limparOrfaos_(agenda, itens);
    return r;
  } finally {
    trava.releaseLock();
  }
}

/* Cria, atualiza ou remove o evento de um agendamento. Devolve o nome do contador. */
function aplicar_(agenda, it, chave) {
  var ev = it.gEventId ? buscarEvento_(agenda, it.gEventId) : null;
  if (!ev) ev = buscarPorTag_(agenda, it);   // caso o ID tenha se perdido

  if (it.status === 'Cancelado') {
    if (ev) ev.deleteEvent();
    gravar_(it.id, { gEventId: '', gSync: chave, gErro: '' });
    return ev ? 'removidos' : 'sem_mudanca';
  }

  var ini = inicio_(it), fim = new Date(ini.getTime() + (Number(it.duracao) || 50) * 60000);
  var titulo = (it.clienteNome || 'Atendimento') + ' · ' + (it.servico || 'Atendimento');
  var descricao = [
    it.clienteNumero ? 'Cliente nº ' + ('00' + it.clienteNumero).slice(-3) : '',
    it.servico ? 'Serviço: ' + it.servico : '',
    it.profissional ? 'Profissional: ' + it.profissional : '',
    'Status: ' + (it.status || 'Agendado'),
    it.clienteWhatsapp ? 'WhatsApp: ' + it.clienteWhatsapp : '',
    it.obs ? 'Obs.: ' + it.obs : '',
    '',
    'Criado pela área restrita do Espaço Terapêutico Bia Barros. Para mudar, altere no site (o que for mudado aqui pode ser sobrescrito).'
  ].filter(function (l, i, a) { return l || i === a.length - 2; }).join('\n');

  var criado = false;
  if (!ev) { ev = agenda.createEvent(titulo, ini, fim); criado = true; }
  else { ev.setTitle(titulo); ev.setTime(ini, fim); }
  ev.setDescription(descricao);
  ev.setTag('agendaId', it.id);
  var cor = { 'Confirmado': CalendarApp.EventColor.GREEN, 'Realizado': CalendarApp.EventColor.GRAY,
              'Faltou': CalendarApp.EventColor.RED, 'Remarcar': CalendarApp.EventColor.YELLOW }[it.status];
  if (cor) ev.setColor(cor); else if (!criado) ev.setColor(CalendarApp.EventColor.PALE_BLUE);

  gravar_(it.id, { gEventId: ev.getId(), gSync: chave, gErro: '' });
  return criado ? 'criados' : 'atualizados';
}

/* Mesma "chave" que o site calcula (area/agenda.js): se mudar algo daqui, a chave muda e o item é sincronizado de novo. */
function chave_(it) {
  return [it.data, it.hora, Number(it.duracao) || 50, it.clienteNome || '', it.servico || '', it.profissional || '', it.status || '', it.obs || ''].join('|');
}

function inicio_(it) {
  var d = String(it.data).split('-').map(Number), h = String(it.hora).split(':').map(Number);
  return new Date(d[0], d[1] - 1, d[2], h[0], h[1], 0);
}

function buscarEvento_(agenda, id) {
  try { var ev = agenda.getEventById(id); return ev && ev.getTag('agendaId') ? ev : null; } catch (e) { return null; }
}

function buscarPorTag_(agenda, it) {
  var ini = inicio_(it);
  var eventos = agenda.getEvents(new Date(ini.getTime() - 864e5 * 400), new Date(ini.getTime() + 864e5 * 400));
  for (var i = 0; i < eventos.length; i++) if (eventos[i].getTag('agendaId') === it.id) return eventos[i];
  return null;
}

/* Apaga da Google Agenda os eventos criados pelo site cujo agendamento não existe mais. */
function limparOrfaos_(agenda, itens) {
  var ids = {}; itens.forEach(function (x) { ids[x.id] = true; });
  var desde = new Date(Date.now() - CONFIG.DIAS_PARA_TRAS * 864e5), ate = new Date(Date.now() + 864e5 * 400);
  var n = 0;
  agenda.getEvents(desde, ate).forEach(function (ev) {
    var tag = ev.getTag('agendaId');
    if (tag && !ids[tag] && !lerDoc_(tag)) { ev.deleteEvent(); n++; }
  });
  return n;
}

/* ---------------- Firestore (REST, com a permissão da conta dona do projeto) ---------------- */
function cabecalho_() {
  return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': CONFIG.PROJETO };
}

function lerDoc_(id) {
  var r = UrlFetchApp.fetch(BASE + '/agenda/' + encodeURIComponent(id), { headers: cabecalho_(), muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('Firestore ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return converter_(JSON.parse(r.getContentText()));
}

function consultarDesde_(dataIso) {
  var corpo = { structuredQuery: {
    from: [{ collectionId: 'agenda' }],
    where: { fieldFilter: { field: { fieldPath: 'data' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: dataIso } } }
  } };
  var r = UrlFetchApp.fetch(BASE + ':runQuery', { method: 'post', contentType: 'application/json', payload: JSON.stringify(corpo), headers: cabecalho_(), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Firestore ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText()).filter(function (x) { return x.document; }).map(function (x) { return converter_(x.document); });
}

function gravar_(id, campos) {
  var mascara = Object.keys(campos).concat(['gSyncEm']).map(function (k) { return 'updateMask.fieldPaths=' + k; }).join('&');
  var fields = { gSyncEm: { timestampValue: new Date().toISOString() } };
  Object.keys(campos).forEach(function (k) { fields[k] = { stringValue: String(campos[k]) }; });
  // currentDocument.exists=true: nunca recria um agendamento que foi apagado
  UrlFetchApp.fetch(BASE + '/agenda/' + encodeURIComponent(id) + '?' + mascara + '&currentDocument.exists=true', {
    method: 'patch', contentType: 'application/json', payload: JSON.stringify({ fields: fields }), headers: cabecalho_(), muteHttpExceptions: true
  });
}

function converter_(doc) {
  var o = { id: doc.name.split('/').pop() };
  var f = doc.fields || {};
  Object.keys(f).forEach(function (k) {
    var v = f[k];
    o[k] = 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
      : 'booleanValue' in v ? v.booleanValue : 'timestampValue' in v ? v.timestampValue : null;
  });
  return o;
}

/* ---------------- Segurança das chamadas do site ---------------- */
/* Confere o login de quem chamou direto no Firebase e devolve o papel (admin, recepcao...). */
function papelDoToken_(token) {
  if (!token) return '';
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + CONFIG.API_KEY, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: token }), muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) return '';
  var u = (JSON.parse(r.getContentText()).users || [])[0];
  if (!u || u.disabled) return '';
  try { return JSON.parse(u.customAttributes || '{}').papel || ''; } catch (e) { return ''; }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
