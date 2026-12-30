/**
 * Espaço Terapêutico Bia Barros · Agenda do site → Google Agenda e e-mails da Bia
 *
 * Roda 100% na conta Google da Bia (contatobiabarros.biabarros@gmail.com).
 * Para ler a agenda do site, entra no banco como o "robô da agenda" (usuário do site com acesso mínimo);
 * o e-mail e a senha do robô ficam nas Propriedades do script (ROBO_EMAIL e ROBO_SENHA), nunca no código.
 *
 *  - cria, atualiza e apaga os eventos na Google Agenda dela;
 *  - traz para o site os compromissos que já estão na Google Agenda dela (como "Ocupado" para a equipe);
 *  - manda os e-mails automáticos aos clientes pelo Gmail dela
 *    (confirmação, mudança de horário, cancelamento e lembrete na véspera);
 *  - cria na Google Agenda dela o aniversário de cada cliente (evento de dia inteiro que se repete todo ano).
 *
 * Três caminhos chamam a mesma sincronização:
 *  1. o site, logo depois que alguém salva um agendamento (doPost, acao "item");
 *  2. o gatilho de 15 em 15 minutos (sincronizarPendentes), que pega o que tiver ficado para trás e manda os lembretes;
 *  3. o botão "Sincronizar com Google" do site (doPost, acao "tudo").
 *
 * Instalação: veja apps-script/LEIA-ME.md.
 */

// ===================== CONFIGURAÇÃO =====================
var CONFIG = {
  PROJETO: 'espaco-terapeutico-bia-barros',
  API_KEY: 'AIzaSyCy-HyTiTxlN36M_3FJVM62u3KCDm2O9tc',      // chave pública do site (a mesma do firebase-config.js)
  PAPEIS_PERMITIDOS: ['admin', 'consultor', 'recepcao'],      // quem pode acionar pelo site
  DIAS_PARA_TRAS: 30,                                         // o botão "sincronizar tudo" olha 30 dias para trás
  DIAS_A_FRENTE: 21,                                          // o ciclo automático só relê de ontem até 3 semanas à frente (economiza leituras do banco)
  MINUTOS_CICLO: 15,                                          // de quanto em quanto tempo o ciclo automático roda (5, 10, 15 ou 30)
  FUSO: 'America/Sao_Paulo',

  // E-mails aos clientes (só para quem tem e-mail no cadastro)
  EMAILS_LIGADOS: true,
  NOME_REMETENTE: 'Espaço Terapêutico Bia Barros',
  RESPONDER_PARA: 'atendimentobiabarros@gmail.com',           // respostas dos clientes vão para a equipe (deixe '' para receber no e-mail da Bia)
  LEMBRETE_VESPERA: true,
  LEMBRETES_AGENDA_MIN: [60, 15],                             // avisos no celular da Bia (Google Agenda) para atendimentos do site

  // Compromissos que já estão na Google Agenda da Bia aparecem no site como "Ocupado"
  // (a equipe vê só o horário; o título e o link do Meet, só a Bia).
  IMPORTAR_GOOGLE: true,
  DIAS_IMPORTAR: 60,
  LEMBRETE_A_PARTIR_DAS: 9,                                   // lembrete da véspera sai a partir das 9h
  WHATSAPP_ESPACO: '(22) 99613-4616',

  // Aniversários dos clientes (campo "Data de nascimento" do cadastro) na Google Agenda, uma vez por dia
  ANIVERSARIOS: true,
  ANIVERSARIO_AVISO_MIN: 900,                                 // aviso no celular: 900 min antes = 9h da véspera
  ENDERECO: 'Centro Comercial Salete, sobreloja · Centro, Campos dos Goytacazes - RJ'
};
// =========================================================

var BASE = 'https://firestore.googleapis.com/v1/projects/' + CONFIG.PROJETO + '/databases/(default)/documents';

/* ---------------- Instalação (rodar uma vez, e de novo se a Bia trocar a senha do Google) ---------------- */
function instalar() {
  var agenda = CalendarApp.getDefaultCalendar();
  consultarDesde_('2999-01-01'); // confere o acesso do robô ao banco (dá erro claro se faltar)
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sincronizarPendentes') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sincronizarPendentes').timeBased().everyMinutes(CONFIG.MINUTOS_CICLO).create();
  var r = sincronizar_({ tudo: true, semEmail: true }); // a primeira carga não manda e-mail para agendamentos antigos
  if (CONFIG.IMPORTAR_GOOGLE) r.importados = importarGoogle_();
  if (CONFIG.ANIVERSARIOS) { try { r.aniversarios = aniversarios_(true); } catch (e) { r.aniversarios = 'continua sozinho: ' + e; } }
  Logger.log('Instalado na conta ' + Session.getEffectiveUser().getEmail() + '. Agenda: ' + agenda.getName() + '. Primeira sincronização: ' + JSON.stringify(r));
}

/* Manda um e-mail de exemplo para a própria Bia, para ela ver como o cliente recebe. */
function testarEmail() {
  var exemplo = { data: Utilities.formatDate(new Date(Date.now() + 864e5), CONFIG.FUSO, 'yyyy-MM-dd'), hora: '14:00', duracao: 50,
                  clienteNome: 'Cliente de Exemplo', servico: 'Acolhimento Avaliativo', profissional: 'Bia Barros', status: 'Agendado' };
  enviar_(Session.getEffectiveUser().getEmail(), 'Bia', exemplo, 'confirmacao');
  enviar_(Session.getEffectiveUser().getEmail(), 'Bia', exemplo, 'lembrete');
  Logger.log('Enviei 2 e-mails de exemplo para ' + Session.getEffectiveUser().getEmail());
}

/* ---------------- Gatilho automático (de 15 em 15 minutos: CONFIG.MINUTOS_CICLO) ---------------- */
function sincronizarPendentes() {
  sincronizar_({ tudo: false });
  if (CONFIG.IMPORTAR_GOOGLE) importarGoogle_();
  if (CONFIG.EMAILS_LIGADOS && CONFIG.LEMBRETE_VESPERA) lembretes_();
  if (CONFIG.ANIVERSARIOS) { try { aniversarios_(false); } catch (e) { Logger.log('Aniversários: ' + e); } }
}

/* ---------------- Chamadas do site ---------------- */
function doPost(e) {
  try {
    var pedido = JSON.parse(e.postData.contents || '{}');
    var papel = papelDoToken_(pedido.token);
    if (CONFIG.PAPEIS_PERMITIDOS.indexOf(papel) < 0) return json_({ ok: false, erro: 'sem permissão' });
    if (pedido.acao === 'item' && pedido.id) return json_(sincronizar_({ ids: [String(pedido.id)] }));
    if (pedido.acao === 'tudo') {
      var r = sincronizar_({ tudo: true });
      if (CONFIG.IMPORTAR_GOOGLE && r.ok) r.importados = importarGoogle_();
      return json_(r);
    }
    return json_({ ok: false, erro: 'ação inválida' });
  } catch (err) {
    return json_({ ok: false, erro: String(err && err.message || err) });
  }
}

function doGet() { return json_({ ok: true, servico: 'agenda-google', versao: 4 }); }

/* ---------------- Sincronização ---------------- */
/**
 * opcoes.ids  -> só esses agendamentos
 * opcoes.tudo -> de 30 dias atrás em diante, inclusive o que já estava sincronizado, e apaga eventos órfãos
 * nenhum      -> de ontem em diante, só o que está pendente (gatilho)
 * opcoes.semEmail -> não manda e-mail (primeira carga)
 */
function sincronizar_(opcoes) {
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(25000)) return { ok: false, erro: 'outra sincronização em andamento, tente de novo em instantes' };
  try {
    var agenda = CalendarApp.getDefaultCalendar();
    var itens;
    if (opcoes.ids) {
      itens = opcoes.ids.map(lerDoc_).filter(function (x) { return x; });
    } else {
      var desde = Utilities.formatDate(new Date(Date.now() - (opcoes.tudo ? CONFIG.DIAS_PARA_TRAS : 1) * 864e5), CONFIG.FUSO, 'yyyy-MM-dd');
      // O plano gratuito do banco tem limite de leituras por dia. O ciclo automático relê só uma janela curta
      // (o que é salvo no site já vai na hora, item por item); o botão "Sincronizar com Google" relê tudo.
      itens = opcoes.tudo ? consultarDesde_(desde)
        : consultarEntre_(desde, Utilities.formatDate(new Date(Date.now() + CONFIG.DIAS_A_FRENTE * 864e5), CONFIG.FUSO, 'yyyy-MM-dd'));
    }

    var r = { ok: true, criados: 0, atualizados: 0, removidos: 0, sem_mudanca: 0, emails: 0, erros: 0 };
    var limite = false;
    itens.forEach(function (it) {
      if (limite) return;                                               // o Google pediu um tempo: o resto fica para o próximo ciclo
      try {
        var chave = chave_(it);
        if (it.gSync !== chave || opcoes.ids || opcoes.tudo) {
          var res = aplicar_(agenda, it, chave);
          r[res]++;
        } else r.sem_mudanca++;
        if (avisarCliente_(it, !!opcoes.semEmail)) r.emails++;
      } catch (err) {
        r.erros++;
        var m = String(err && err.message || err);
        if (/muitos eventos|too many|rate limit|limite/i.test(m)) { limite = true; r.pausado = 'Google pediu um tempo; continua sozinho em 5 minutos'; }
        else gravar_(it.id, { gErro: m.slice(0, 300) });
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

  // cancelado, "não vou" (o cliente avisou que não vem) ou excluído pelo site: sai da Google Agenda da Bia
  if (it.status === 'Cancelado' || it.status === 'Não vou' || it.excluido) {
    if (ev) ev.deleteEvent();
    gravar_(it.id, { gEventId: '', gSync: chave, gErro: '' });
    return ev ? 'removidos' : 'sem_mudanca';
  }

  var ini = inicio_(it), fim = new Date(ini.getTime() + (Number(it.duracao) || 50) * 60000);
  var titulo = (it.clienteNome || 'Atendimento') + ' · ' + (it.servico || 'Atendimento') + (it.pacoteTexto ? ' (' + it.pacoteTexto + ')' : '');
  var descricao = [
    it.clienteNumero ? 'Cliente nº ' + ('00' + it.clienteNumero).slice(-3) : '',
    it.servico ? 'Serviço: ' + it.servico : '',
    it.profissional ? 'Profissional: ' + it.profissional : '',
    'Status: ' + (it.status || 'Agendado'),
    it.clienteWhatsapp ? 'WhatsApp: ' + it.clienteWhatsapp : '',
    it.obs ? 'Obs.: ' + it.obs : '',
    '\nCriado pela área restrita do Espaço Terapêutico Bia Barros. Para mudar, altere no site (o que for mudado aqui pode ser sobrescrito).'
  ].filter(function (l) { return l; }).join('\n');

  // Só grava na Google Agenda o que mudou: o Google bloqueia por um tempo quem altera muitos eventos de uma vez
  var criado = false, mudou = false;
  if (!ev) {
    ev = agenda.createEvent(titulo, ini, fim, { description: descricao }); criado = true; mudou = true;
    try { ev.removeAllReminders(); CONFIG.LEMBRETES_AGENDA_MIN.forEach(function (m) { ev.addPopupReminder(m); }); } catch (e) {}
  } else {
    if (ev.getTitle() !== titulo) { ev.setTitle(titulo); mudou = true; }
    if (ev.getStartTime().getTime() !== ini.getTime() || ev.getEndTime().getTime() !== fim.getTime()) { ev.setTime(ini, fim); mudou = true; }
    if (ev.getDescription() !== descricao) { ev.setDescription(descricao); mudou = true; }
  }
  if (ev.getTag('agendaId') !== it.id) { ev.setTag('agendaId', it.id); mudou = true; }
  var cor = { 'Confirmado': CalendarApp.EventColor.GREEN, 'Realizado': CalendarApp.EventColor.GRAY,
              'Faltou': CalendarApp.EventColor.RED, 'Remarcar': CalendarApp.EventColor.YELLOW }[it.status] || (criado ? '' : CalendarApp.EventColor.PALE_BLUE);
  if (cor && String(ev.getColor()) !== String(cor)) { ev.setColor(cor); mudou = true; }

  if (it.gEventId !== ev.getId() || it.gSync !== chave || it.gErro) gravar_(it.id, { gEventId: ev.getId(), gSync: chave, gErro: '' });
  if (mudou) Utilities.sleep(250);                                   // respiro entre gravações
  return criado ? 'criados' : mudou ? 'atualizados' : 'sem_mudanca';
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

/* ---------------- E-mails aos clientes (pelo Gmail da Bia) ---------------- */
/* Confirmação, mudança de data/hora e cancelamento. Cada situação é enviada uma vez só (campo eAviso). */
function avisarCliente_(it, soMarcar) {
  if (!CONFIG.EMAILS_LIGADOS || !it.clienteId) return false;
  if (['Agendado', 'Confirmado', 'Cancelado'].indexOf(it.status) < 0) return false;
  if (inicio_(it).getTime() < Date.now()) return false;            // não avisa sobre horário que já passou
  var tipo = it.status === 'Cancelado' ? 'cancelamento' : (it.eAviso ? 'mudanca' : 'confirmacao');
  var marca = it.status === 'Cancelado' ? 'cancelado' : it.data + ' ' + it.hora;
  if (it.eAviso === marca) return false;                            // já avisado desta situação
  if (tipo === 'cancelamento' && !it.eAviso) return false;          // nunca foi avisado: não manda cancelamento
  if (soMarcar) { gravar_(it.id, { eAviso: marca }); return false; } // primeira carga: só marca, não manda
  var c = lerDoc_(it.clienteId, 'clientes');
  gravar_(it.id, { eAviso: marca });                                // marca antes: mesmo sem e-mail, não relê a cada ciclo
  if (!c || !c.email) return false;
  enviar_(c.email, c.responsavel || c.nome, it, tipo, c);
  return true;
}

function lembretes_() {
  var agora = new Date();
  if (Number(Utilities.formatDate(agora, CONFIG.FUSO, 'H')) < CONFIG.LEMBRETE_A_PARTIR_DAS) return;
  var amanha = Utilities.formatDate(new Date(agora.getTime() + 864e5), CONFIG.FUSO, 'yyyy-MM-dd');
  consultarEntre_(amanha, amanha).forEach(function (it) {   // só o dia de amanhã (antes lia tudo dali para a frente)
    if (it.data !== amanha || ['Agendado', 'Confirmado'].indexOf(it.status) < 0 || it.eLembrete === it.data + ' ' + it.hora) return;
    try {
      var c = it.clienteId ? lerDoc_(it.clienteId, 'clientes') : null;
      if (c && c.email) enviar_(c.email, c.responsavel || c.nome, it, 'lembrete', c);
      gravar_(it.id, { eLembrete: it.data + ' ' + it.hora });
    } catch (e) { /* tenta de novo no próximo ciclo */ }
  });
}

function enviar_(para, nome, it, tipo, cliente) {
  var primeiro = String(nome || '').trim().split(/\s+/)[0] || '';
  var quem = cliente && cliente.responsavel ? ' de ' + String(cliente.nome).split(/\s+/)[0] : '';
  var quando = diaBonito_(it.data) + ', às ' + it.hora;
  var servico = it.servico ? ' (' + it.servico + ')' : '';
  var t = {
    confirmacao: { assunto: 'Atendimento agendado: ' + quando, abre: 'Seu atendimento' + quem + servico + ' está agendado.' },
    mudanca:     { assunto: 'Atendimento remarcado: ' + quando, abre: 'O atendimento' + quem + servico + ' mudou de horário.' },
    cancelamento:{ assunto: 'Atendimento cancelado', abre: 'O atendimento' + quem + servico + ' foi cancelado.' },
    lembrete:    { assunto: 'Lembrete: amanhã às ' + it.hora, abre: 'Passando para lembrar do atendimento' + quem + servico + ' amanhã.' }
  }[tipo];
  var linhas = [
    'Olá, ' + primeiro + '!',
    '',
    t.abre,
    tipo === 'cancelamento' ? '' : '📅 ' + quando + (it.profissional ? '\n👤 ' + it.profissional : ''),
    tipo === 'cancelamento' ? '' : '📍 ' + CONFIG.ENDERECO,
    '',
    tipo === 'cancelamento' ? 'Para remarcar, é só chamar a gente no WhatsApp ' + CONFIG.WHATSAPP_ESPACO + '.'
                            : 'Se precisar remarcar, avise pelo WhatsApp ' + CONFIG.WHATSAPP_ESPACO + '.',
    '',
    'Com carinho,',
    'Espaço Terapêutico Bia Barros'
  ].filter(function (l, i, a) { return !(l === '' && a[i - 1] === ''); });
  var texto = linhas.join('\n');
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#2B3024;line-height:1.6;max-width:520px">' +
    linhas.map(function (l) { return l ? esc_(l).replace(/\n/g, '<br>') : '<br>'; }).join('<br>') +
    '<hr style="border:0;border-top:1px solid #E6DCC8;margin:20px 0"><span style="color:#5E6354;font-size:12px">Espaço Terapêutico Bia Barros · Clínica Integrada de Saúde Mental e Inclusão</span></div>';
  var opcoes = { name: CONFIG.NOME_REMETENTE, htmlBody: html };
  if (CONFIG.RESPONDER_PARA) opcoes.replyTo = CONFIG.RESPONDER_PARA;
  MailApp.sendEmail(para, t.assunto, texto, opcoes);
}

function diaBonito_(iso) {
  var dias = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var d = String(iso).split('-').map(Number), dt = new Date(d[0], d[1] - 1, d[2]);
  return dias[dt.getDay()] + ', ' + ('0' + d[2]).slice(-2) + '/' + ('0' + d[1]).slice(-2);
}
function esc_(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

/* ---------------- Google Agenda → site (compromissos que não vieram do site) ---------------- */
/* bloqueios/{id}          -> data, hora, duração (a equipe vê: "Ocupado")
   bloqueios_detalhe/{id}  -> título, local e link do Meet (só a Bia vê)               */
function importarGoogle_() {
  var agenda = CalendarApp.getDefaultCalendar();
  var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  var ini = new Date(hoje.getTime() - 864e5), fim = new Date(hoje.getTime() + CONFIG.DIAS_IMPORTAR * 864e5);
  var desdeIso = Utilities.formatDate(ini, CONFIG.FUSO, 'yyyy-MM-dd');
  var existentes = {};
  listar_('bloqueios', desdeIso).forEach(function (b) { existentes[b.id] = b; });

  var r = { novos: 0, atualizados: 0, removidos: 0 };
  var vistos = {};
  agenda.getEvents(ini, fim).forEach(function (ev) {
    if (ev.getTag('agendaId')) return;                                     // veio do site: já está lá
    if (ev.getTag('aniversarioCliente') || /^🎂 Aniversário: /.test(ev.getTitle())) return; // aniversário de cliente: não ocupa horário
    try { if (ev.getMyStatus() === CalendarApp.GuestStatus.NO) return; } catch (e) {} // convite recusado
    var comeco = ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime();
    var termino = ev.isAllDayEvent() ? ev.getAllDayEndDate() : ev.getEndTime();
    var id = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_1, ev.getId() + '|' + comeco.getTime())
      .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
    vistos[id] = true;
    var dados = {
      data: Utilities.formatDate(comeco, CONFIG.FUSO, 'yyyy-MM-dd'),
      hora: ev.isAllDayEvent() ? '00:00' : Utilities.formatDate(comeco, CONFIG.FUSO, 'HH:mm'),
      duracao: Math.max(5, Math.round((termino - comeco) / 60000)),
      diaTodo: ev.isAllDayEvent(),
      origem: 'google'
    };
    var texto = (ev.getDescription() || '') + ' ' + (ev.getLocation() || '');
    var meet = (texto.match(/https:\/\/meet\.google\.com\/[a-z0-9-]+/i) || [''])[0];
    var detalhe = { data: dados.data, titulo: ev.getTitle() || '(sem título)', local: ev.getLocation() || '', meet: meet };
    var chave = JSON.stringify([dados, detalhe]);
    if (existentes[id] && existentes[id].chave === chave) return;
    dados.chave = chave;
    salvarDoc_('bloqueios', id, dados);
    salvarDoc_('bloqueios_detalhe', id, detalhe);
    r[existentes[id] ? 'atualizados' : 'novos']++;
  });

  Object.keys(existentes).forEach(function (id) {
    if (vistos[id]) return;
    apagarDoc_('bloqueios', id); apagarDoc_('bloqueios_detalhe', id);
    r.removidos++;
  });
  return r;
}

/* ---------------- Aniversários dos clientes na Google Agenda ----------------
   Um evento de dia inteiro, repetido todo ano: "🎂 Aniversário: Nome". Roda uma vez por dia (e na instalação).
   Se a data de nascimento ou o nome mudar no site, o evento é refeito; se o cliente sair ("Não seguiu") ou for apagado, some.
   A ligação cliente -> série de eventos fica nas Propriedades do script (chaves "aniv_<id do cliente>").
   Para o Google não bloquear por excesso de alterações, cria no máximo 8 por vez (o resto vai nos ciclos seguintes, de 5 em 5 minutos). */
function aniversarios_(forcar) {
  var props = PropertiesService.getScriptProperties();
  var hoje = Utilities.formatDate(new Date(), CONFIG.FUSO, 'yyyy-MM-dd');
  if (!forcar && props.getProperty('anivDia') === hoje) return { pulado: true };
  var agenda = CalendarApp.getDefaultCalendar();
  var r = { criados: 0, refeitos: 0, removidos: 0, faltam: 0 };
  var vistos = {}, feitos = 0, MAX = 8;
  listarTodos_('clientes').forEach(function (c) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.nascimento || '') || c.status === 'Não seguiu') return;
    var chave = 'aniv_' + c.id, assinatura = c.nascimento + '|' + (c.nome || '');
    vistos[chave] = true;
    var salvo = (props.getProperty(chave) || '').split('#');          // "<id da série>#<nascimento>|<nome>"
    if (salvo[1] === assinatura && serieExiste_(agenda, salvo[0])) return;
    if (feitos >= MAX) { r.faltam++; return; }
    feitos++;
    if (salvo[0]) { apagarSerie_(agenda, salvo[0]); r.refeitos++; } else r.criados++;
    var mes = Number(c.nascimento.slice(5, 7)), dia = Number(c.nascimento.slice(8, 10));
    if (mes === 2 && dia === 29) dia = 28;                             // 29/02: lembra em 28/02 todo ano
    var ano = Number(hoje.slice(0, 4));
    var serie = agenda.createAllDayEventSeries('🎂 Aniversário: ' + (c.nome || 'cliente'), new Date(ano, mes - 1, dia),
      CalendarApp.newRecurrence().addYearlyRule(),
      { description: 'Cliente nº ' + ('00' + (c.numero || 0)).slice(-3) + ' · nascimento ' + c.nascimento.slice(8, 10) + '/' + c.nascimento.slice(5, 7) + '/' + c.nascimento.slice(0, 4) +
        '.\nNo dia, o site (Painel e Agenda) mostra o botão "Parabéns no WhatsApp" com a mensagem pronta.' });
    props.setProperty(chave, serie.getId() + '#' + assinatura);
    try { serie.setTag('aniversarioCliente', c.id); serie.removeAllReminders(); serie.addPopupReminder(CONFIG.ANIVERSARIO_AVISO_MIN); } catch (e) {}
    Utilities.sleep(1000);
  });
  Object.keys(props.getProperties()).forEach(function (k) {
    if (k.indexOf('aniv_') === 0 && !vistos[k]) {
      apagarSerie_(agenda, props.getProperty(k).split('#')[0]); props.deleteProperty(k); r.removidos++;
    }
  });
  if (!r.faltam) props.setProperty('anivDia', hoje);              // só dá o dia por encerrado quando todos estiverem na agenda
  return r;
}
function serieExiste_(agenda, id) { try { return !!(id && agenda.getEventSeriesById(id)); } catch (e) { return false; } }
function apagarSerie_(agenda, id) { try { var s = id && agenda.getEventSeriesById(id); if (s) s.deleteEventSeries(); } catch (e) {} }

/* ---------------- Firestore (REST, entrando como o robô da agenda) ---------------- */
function tokenRobo_() {
  var cache = CacheService.getScriptCache();
  var t = cache.get('tokenRobo');
  if (t) return t;
  var p = PropertiesService.getScriptProperties();
  var email = p.getProperty('ROBO_EMAIL'), senha = p.getProperty('ROBO_SENHA');
  if (!email || !senha) throw new Error('Faltam ROBO_EMAIL e ROBO_SENHA nas Propriedades do script (veja LEIA-ME).');
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + CONFIG.API_KEY, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ email: email, password: senha, returnSecureToken: true })
  });
  if (r.getResponseCode() !== 200) throw new Error('O robô da agenda não conseguiu entrar no site. Confira ROBO_EMAIL e ROBO_SENHA nas Propriedades do script.');
  t = JSON.parse(r.getContentText()).idToken;
  cache.put('tokenRobo', t, 3000); // o login vale 1 hora; renova antes
  return t;
}

function cabecalho_() {
  return { Authorization: 'Bearer ' + tokenRobo_() };
}

function respostaOk_(r) {
  var c = r.getResponseCode();
  if (c === 401) { CacheService.getScriptCache().remove('tokenRobo'); throw new Error('Login do robô expirou; tente de novo.'); }
  if (c === 403) throw new Error('O robô da agenda não tem permissão no banco. Confira se as regras do site estão publicadas e se o e-mail do robô está certo.');
  if (c === 429) throw new Error('O banco do site chegou ao limite gratuito de leituras de hoje. Volta sozinho de madrugada (por volta das 5h).');
  if (c !== 200) throw new Error('Firestore ' + c + ': ' + r.getContentText().slice(0, 200));
}

function lerDoc_(id, colecao) {
  var r = UrlFetchApp.fetch(BASE + '/' + (colecao || 'agenda') + '/' + encodeURIComponent(id), { headers: cabecalho_(), muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  respostaOk_(r);
  return converter_(JSON.parse(r.getContentText()));
}

function consultarDesde_(dataIso) {
  var corpo = { structuredQuery: {
    from: [{ collectionId: 'agenda' }],
    where: { fieldFilter: { field: { fieldPath: 'data' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: dataIso } } }
  } };
  var r = UrlFetchApp.fetch(BASE + ':runQuery', { method: 'post', contentType: 'application/json', payload: JSON.stringify(corpo), headers: cabecalho_(), muteHttpExceptions: true });
  respostaOk_(r);
  return JSON.parse(r.getContentText()).filter(function (x) { return x.document; }).map(function (x) { return converter_(x.document); });
}

/* agendamentos entre duas datas (inclusive) */
function consultarEntre_(de, ate) {
  var campo = { fieldPath: 'data' };
  var corpo = { structuredQuery: {
    from: [{ collectionId: 'agenda' }],
    where: { compositeFilter: { op: 'AND', filters: [
      { fieldFilter: { field: campo, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: de } } },
      { fieldFilter: { field: campo, op: 'LESS_THAN_OR_EQUAL', value: { stringValue: ate } } }
    ] } }
  } };
  var r = UrlFetchApp.fetch(BASE + ':runQuery', { method: 'post', contentType: 'application/json', payload: JSON.stringify(corpo), headers: cabecalho_(), muteHttpExceptions: true });
  respostaOk_(r);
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

function listar_(colecao, desdeIso) {
  var corpo = { structuredQuery: {
    from: [{ collectionId: colecao }],
    where: { fieldFilter: { field: { fieldPath: 'data' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: desdeIso } } }
  } };
  var r = UrlFetchApp.fetch(BASE + ':runQuery', { method: 'post', contentType: 'application/json', payload: JSON.stringify(corpo), headers: cabecalho_(), muteHttpExceptions: true });
  respostaOk_(r);
  return JSON.parse(r.getContentText()).filter(function (x) { return x.document; }).map(function (x) { return converter_(x.document); });
}

/* lê a coleção inteira (de 300 em 300) */
function listarTodos_(colecao) {
  var out = [], pagina = '';
  do {
    var r = UrlFetchApp.fetch(BASE + '/' + colecao + '?pageSize=300' + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''), { headers: cabecalho_(), muteHttpExceptions: true });
    respostaOk_(r);
    var j = JSON.parse(r.getContentText());
    (j.documents || []).forEach(function (d) { out.push(converter_(d)); });
    pagina = j.nextPageToken || '';
  } while (pagina);
  return out;
}

function salvarDoc_(colecao, id, obj) {
  var fields = {};
  Object.keys(obj).forEach(function (k) {
    var v = obj[k];
    fields[k] = typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number'
      ? (Math.round(v) === v ? { integerValue: String(v) } : { doubleValue: v }) : { stringValue: String(v == null ? '' : v) };
  });
  var r = UrlFetchApp.fetch(BASE + '/' + colecao + '/' + encodeURIComponent(id), {
    method: 'patch', contentType: 'application/json', payload: JSON.stringify({ fields: fields }), headers: cabecalho_(), muteHttpExceptions: true
  });
  respostaOk_(r);
}

function apagarDoc_(colecao, id) {
  UrlFetchApp.fetch(BASE + '/' + colecao + '/' + encodeURIComponent(id), { method: 'delete', headers: cabecalho_(), muteHttpExceptions: true });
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
