/* ============================================================================
   ROTEIROS da orientação guiada (o motor está em guia.js).
   Cada roteiro: { id, i (ícone), t (título), s (subtítulo), papeis, so (em que tela aparece), passos(), fim, ondeFim }
   Cada passo:   { id, alvo, texto, onde, feito, so (some do roteiro), quando (conta, mas só vale na situação), manual, manualT, centro, fixo }
     - "onde" = para onde aquela informação vai ("se você botar aqui, aparece ali").
   Papéis: admin = Bia · consultor = consultoria · recepcao = Michelle · financeiro = Roberto · pendente = sem módulo definido.
   ============================================================================ */
(function () {
  'use strict';
  var q = function (s) { try { return document.querySelector(s); } catch (e) { return null; } };
  var val = function (s) { var el = q(s); return el ? String(el.value || '').trim() : ''; };
  var aberta = function () { return !!q('dialog[open]'); };
  var pagina = function (n) {
    var p = location.pathname;
    if (n === 'painel') return /\/area\/?$/.test(p) || /\/area\/index\.html$/.test(p);
    return p.indexOf('/' + n + '.html') >= 0;
  };
  var casa = function () { return new URLSearchParams(location.search).get('livro') === 'casa'; };
  var abaDre = function () { var b = q('.aba.ativo[data-aba]'); return b ? b.dataset.aba : ''; };
  var naAba = function (a) { return function () { return abaDre() === a; }; };
  var noPainel = function () { var t = q('#telaPainel'); return !!t && !t.hidden && t.getClientRects().length > 0; };

  var EQUIPE = ['admin', 'consultor', 'recepcao'];
  var DRE = ['admin', 'consultor', 'recepcao', 'financeiro'];
  var DRE_COMPLETO = ['admin', 'consultor', 'financeiro'];
  var TODOS = ['admin', 'consultor', 'recepcao', 'financeiro', 'pendente', 'consulta'];
  var VER = ['admin', 'consultor', 'recepcao', 'consulta'];
  var P = function () { return window.__papel || ''; };
  var michelle = function () { return P() === 'recepcao'; };

  var vis = function (s) { var el = q(s); return !!el && !el.hidden && el.getClientRects().length > 0; };
  var dlgAberto = function (id) { return function () { return !!q('#' + id + '[open]'); }; };
  var clicar = function (s) { return function () { var el = q(s); if (el) el.click(); }; };
  var txtDe = function (s) { var el = q(s); return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; };
  var digitos = function (s) { return val(s).replace(/\D/g, ''); };
  /* mensagem de erro que o sistema mostrou embaixo do formulário (lida na hora) */
  var erroDe = function (s) { var t = txtDe(s); return t ? '<br><span class="guia-erro">⚠ O sistema avisou: ' + t + '</span>' : ''; };
  var opcao = function (s) { var el = q(s); return el && el.selectedIndex >= 0 && el.options[el.selectedIndex] ? el.options[el.selectedIndex].text.trim() : ''; };

  /* passo de NAVEGAÇÃO até uma aba: se a pessoa sair da aba no meio do roteiro, o guia volta a pedir */
  var irAba = function (id, aba, nome, extra) {
    var sel = '.aba[data-aba="' + aba + '"]';
    return { id: id, nav: true, alvo: sel, feito: naAba(aba),
      texto: 'Toque na aba <b>' + nome + '</b>' + (extra ? '. ' + extra : '.') + ' Os próximos passos acontecem dentro dela.',
      botoes: [{ t: 'Abrir a aba para mim', fn: clicar(sel) }] };
  };
  /* passo de NAVEGAÇÃO até uma janela (formulário): se a janela fechar no meio, o guia pede para abrir de novo */
  var abrirJanela = function (id, botao, dlg, nome, extra) {
    return { id: id, nav: true, alvo: botao, feito: dlgAberto(dlg),
      texto: 'Toque em <b>' + nome + '</b>.' + (extra ? ' ' + extra : ''),
      botoes: [{ t: 'Abrir para mim', fn: clicar(botao) }] };
  };

  /* leitura do DRE: acha a linha pelo nome e lê o valor do mês escolhido */
  var linhaDre = function (ini, classe) {
    var trs = document.querySelectorAll('#tabDre tbody tr' + (classe ? '.' + classe : ''));
    for (var i = 0; i < trs.length; i++) { var c = trs[i].cells[0]; if (c && (!ini || c.textContent.trim().indexOf(ini) === 0)) return trs[i]; }
    return null;
  };
  var celMes = function (tr) { var c = tr && tr.querySelector('td.mes-atual'); return c ? c.textContent.trim() : '–'; };
  var celTotal = function (tr) { return tr && tr.cells.length ? tr.cells[tr.cells.length - 1].textContent.trim() : '–'; };
  var mesNome = function () { return opcao('#selMes') || 'o mês escolhido'; };
  var valorMes = function (ini, classe) { var v = celMes(linhaDre(ini, classe)); return v === '–' ? 'nada ainda (–)' : 'R$ ' + v; };
  var kpi = function (n) { return '#kpis .kpi:nth-child(' + n + ')'; };
  var kpiTxt = function (n) { var k = q(kpi(n)); if (!k) return ''; var b = k.querySelector('b'), s = k.querySelector('span'); return (b ? '<b>' + b.textContent.trim() + '</b>' : '') + (s && s.textContent.trim() ? ' (' + s.textContent.trim() + ')' : ''); };
  var ultimaConta = '';

  var R = [];

  /* =============================== PAINEL =============================== */
  R.push({
    id: 'painel', i: '🏠', t: 'Conhecer a área restrita', s: 'O que cada módulo faz e quem vê o quê',
    // substituído pela trilha "Primeiros passos" (pp-*) na casca nova: só aparece se a casca não estiver carregada
    papeis: TODOS, so: function () { return pagina('painel') && noPainel() && !q('#casca-menu'); },
    passos: function () {
      return [
        { id: 'ola', centro: true, manual: true, manualT: 'Vamos lá',
          texto: function () { return 'Esta é a sua área no sistema do Espaço. Aqui só aparece o que <b>o seu acesso</b> permite ver: ' +
            ({ admin: 'você (Bia) vê tudo, inclusive fichas e testes.', consultor: 'a consultoria vê tudo, menos fichas e testes clínicos.',
               recepcao: 'clientes, agenda, vendas de produtos (gráfica, xerox), recibo e as despesas do Espaço. Valores de atendimentos e serviços, contratos e cobranças não aparecem para você.',
               financeiro: 'o financeiro do Espaço, as finanças da casa e o recibo.', pendente: 'por enquanto, o recibo.' }[P()] || ''); } },
        { id: 'mods', alvo: '#modulos', manual: true,
          texto: 'Cada cartão é um módulo. Clique em <b>Abrir →</b> para entrar. Os que dizem "Em construção" ainda estão sendo feitos.',
          onde: 'Tudo o que você grava num módulo fica salvo no banco do Espaço e aparece na hora para quem tem acesso, em qualquer aparelho.' },
        { id: 'guia', centro: true, manual: true,
          texto: 'Dentro de cada módulo tem o botão <b>🧭 Orientação guiada</b> no canto de baixo, com os passos daquela tela.' },
        { id: 'senha', alvo: '#cascaSenha || #trocarSenha', manual: true,
          texto: '<b>Trocar senha</b>: a nova senha nunca pode ser igual à atual. Ao trocar, todos os outros aparelhos saem da conta na hora.' },
        { id: 'todos', alvo: '#cascaSairTodos || #sairTodos', manual: true,
          texto: '<b>Sair de todos os aparelhos</b>: use se esqueceu a conta aberta em algum computador ou celular. Todos saem, inclusive este.' }
      ];
    },
    fim: 'Pronto! Agora é só abrir um módulo. Em cada um, o botão 🧭 mostra o passo a passo daquela tela.'
  });

  /* =============================== CLIENTES =============================== */
  var dlgCli = dlgAberto('dlg');
  R.push({
    id: 'cli-novo', i: '👤', t: 'Cadastrar um cliente', s: 'Campo por campo, do nome ao Salvar',
    papeis: EQUIPE, so: function () { return pagina('clientes'); },
    passos: function () {
      return [
        abrirJanela('novo', '#novo', 'dlg', '+ Novo cliente', 'Cadastre todo mundo, até quem só deixou o contato numa palestra ou pediu informação. Abre o formulário do cadastro.'),
        { id: 'nome', alvo: '#nome', feito: function () { return val('#nome').length >= 3; },
          texto: 'Toque na caixa <b>Nome completo de quem é atendido</b> e escreva o nome do <b>paciente</b> (se for criança, o nome da criança). O passo avança sozinho quando você escrever.',
          onde: 'O número do cliente (nº 001, 002…) é criado sozinho ao salvar. O nome aparece na Agenda, em Vendas, em Cobranças e no Recibo para escolher sem digitar de novo.' },
        { id: 'zap', alvo: '#whatsapp', feito: function () { return digitos('#whatsapp').length >= 10; },
          texto: function () { var n = val('#nome').split(' ')[0]; return 'Agora o <b>WhatsApp</b>' + (n ? ' de ' + n : '') + ', com DDD (ex.: 22 99999-9999). Se for criança, o número do responsável. O passo avança quando o número estiver completo.'; },
          onde: 'O WhatsApp vira o botão de confirmar atendimento na Agenda, de cobrar em Cobranças e de dar parabéns no aniversário.' },
        { id: 'email', alvo: '#email', manual: true, texto: '<b>E-mail</b> (se tiver). Pode deixar em branco.',
          onde: 'Com e-mail, o cliente recebe da Google Agenda da Bia o aviso e o lembrete de cada horário marcado.' },
        { id: 'nasc', alvo: '#nascimento', manual: true, texto: '<b>Data de nascimento</b>: toque e escolha no calendário.',
          onde: 'Faz o aniversário aparecer em “O meu dia” e na Agenda, com o parabéns pronto. No Therapy Sênior é obrigatória.' },
        { id: 'cpf', alvo: '#cpf', manual: true, texto: '<b>CPF do paciente</b>: só os números, os pontos entram sozinhos.',
          onde: 'Vai sozinho para o Recibo quando o próprio paciente paga.' },
        { id: 'resp', alvo: '#responsavel', manual: true,
          texto: '<b>Responsável financeiro</b>: só se for criança ou se outra pessoa paga (quem assina o contrato). Se o próprio paciente paga, deixe em branco.',
          onde: 'No Recibo, o pagador sai com o nome do responsável. No Contrato, ele é o contratante.' },
        { id: 'cpfr', alvo: '#cpfResponsavel', manual: true, so: function () { return val('#responsavel').length > 0; },
          texto: function () { return '<b>CPF do responsável</b> (' + val('#responsavel').split(' ')[0] + ').'; },
          onde: 'É o CPF que sai no recibo quando o responsável paga.' },
        { id: 'apelido', alvo: '#apelido', manual: true, texto: '<b>Apelido / como chamamos</b> (opcional): ex.: “mãe do Miguel”.',
          onde: 'Aparece na Agenda ao lado do nome e também serve para achar o cliente na busca.' },
        { id: 'cep', alvo: '#cep', manual: true,
          texto: function () { var i = txtDe('#cepInfo'); return 'Digite o <b>CEP</b>. A rua, o bairro e a cidade são preenchidos sozinhos.' + (val('#endereco') ? ' ✓ Achei: <b>' + val('#endereco') + '</b>.' : (i && digitos('#cep').length === 8 ? ' (' + i + ')' : '')); } },
        { id: 'num', alvo: '#numeroEnd', manual: true, texto: 'Complete o <b>número</b> da casa (e o complemento, se tiver: apto, bloco…).',
          onde: 'O endereço completo entra sozinho no Contrato.' },
        { id: 'origem', alvo: '#origem', manual: true, texto: '<b>Como chegou</b>: Instagram, indicação, Google, palestra… Escolha da lista.',
          onde: 'Mostra de onde vêm os clientes e ajuda a decidir onde investir.' },
        { id: 'odet', alvo: '#origemDetalhe', manual: true, texto: '<b>Detalhe da origem</b> (opcional): quem indicou, qual palestra.' },
        { id: 'int', alvo: '#interesse', manual: true, texto: '<b>Interesse</b>: o serviço que a pessoa procura.' },
        { id: 'status', alvo: '#status', manual: true,
          texto: function () { return '<b>Status</b> (agora: <b>' + (opcao('#status') || '—') + '</b>). <b>Lead</b> = contato captado com quem ainda não conversou · Novo contato · Em conversa · Agendado · <b>Em atendimento</b> · Concluído · Não seguiu.'; },
          onde: 'Ao marcar na Agenda, muda sozinho para Agendado. Quem está <b>Em atendimento</b> aparece em Cobranças para criar a cobrança do mês. Ao mudar para Concluído ou Não seguiu, a cobrança é encerrada.' },
        { id: 'valor', alvo: '#valorCombinado', manual: true, so: function () { return !!q('#valorCombinado'); },
          texto: '<b>Valor combinado</b> por sessão (ex.: 150,00).',
          onde: 'Já aparece preenchido ao agendar este cliente, no Recibo e ao criar a cobrança dele.' },
        { id: 'cob', alvo: '#cobranca', manual: true, so: function () { return !!q('#cobranca'); }, texto: '<b>Cobrança</b>: como ele paga (por sessão, mensal…).' },
        { id: 'desc', alvo: '#motivoDesconto', manual: true, so: function () { return !!q('#motivoDesconto'); }, texto: 'Tem <b>desconto ou condição especial</b>? Escreva o motivo (ex.: 3 irmãos).' },
        { id: 'obs', alvo: '#observacao', manual: true, texto: '<b>Observações</b>: qualquer coisa importante que a equipe precisa saber.' },
        { id: 'salvar', alvo: '#salvar', clique: true, encerra: true, depois: function () { return !dlgCli(); },
          texto: function () { return 'Confira tudo e toque em <b>Salvar</b>.' + erroDe('#msgForm'); },
          onde: 'O cliente entra na lista em ordem alfabética, com o número dele.' },
        { id: 'lista', alvo: '#lista .item', manual: true, manualT: 'Entendi ✓', so: function () { return !!q('#lista .item'); },
          texto: 'Pronto, ele já está na lista. Toque no nome dele quando quiser abrir de novo: lá dentro aparecem os botões <b>WhatsApp</b> e <b>Agendar</b>.' }
      ];
    },
    fim: 'Cliente cadastrado! Para marcar o horário, abra o cadastro dele e toque em <b>Agendar</b>, ou vá direto para a Agenda.'
  });
  R.push({
    id: 'cli-achar', i: '🔎', t: 'Achar e organizar clientes', s: 'Busca, filtros, ordem e agendar pelo cadastro',
    papeis: VER, so: function () { return pagina('clientes'); },
    passos: function () {
      return [
        { id: 'cont', alvo: '#contagem', manual: true, so: function () { return vis('#contagem'); },
          texto: function () { return 'Aqui fica quantos clientes aparecem na lista agora: <b>' + txtDe('#contagem') + '</b>.'; } },
        { id: 'busca', alvo: '#busca', manual: true,
          texto: 'Na <b>busca</b>, escreva parte do nome, do apelido, o telefone, o CPF ou o número. Não precisa de acento. A lista filtra enquanto você digita.' },
        { id: 'fstatus', alvo: '#fStatus', manual: true,
          texto: 'Filtre por <b>status</b>. Ex.: escolha <b>Lead</b> para ver todos os contatos que ainda precisam de retorno.' },
        { id: 'forigem', alvo: '#fOrigem', manual: true, texto: 'Ou por <b>origem</b> (Instagram, indicação…).' },
        { id: 'ordem', alvo: '#ordem', manual: true, texto: '<b>Ordem</b>: A→Z, Z→A, mais recentes ou por número. O sistema lembra a sua escolha.' },
        { id: 'vazio', alvo: '#lista', manual: true, so: function () { return !q('#lista .item'); },
          texto: 'Com esses filtros, ninguém apareceu. Limpe a busca ou volte o filtro de status para “Todos”.',
          botoes: [{ t: 'Limpar a busca para mim', fn: function () { var b = q('#busca'); if (b) { b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); } } }] },
        { id: 'item', alvo: '#lista .item', manual: true, so: function () { return !!q('#lista .item'); },
          texto: function () { var b = q('#lista .item b'); return 'Cada linha é um cliente' + (b ? ' (ex.: <b>' + b.textContent.trim() + '</b>)' : '') + ', com o número e o status. 🎂 = aniversário perto; “completar cadastro” = faltam dados.'; } },
        (function () { var j = abrirJanela('abrir', '#lista .item', 'dlg', 'no nome de um cliente', 'Abre o cadastro dele.'); j.so = function () { return !!q('#lista .item'); }; return j; })(),
        { id: 'whats', alvo: '#btnWhats', manual: true, so: function () { return !!q('#lista .item'); }, quando: dlgCli, texto: '<b>WhatsApp</b> abre a conversa com o cliente.' },
        { id: 'agendar', alvo: '#btnAgendar', manual: true, manualT: 'Entendi ✓', so: function () { return !!q('#lista .item'); }, quando: dlgCli,
          texto: '<b>Agendar</b> leva para a Agenda já com este cliente escolhido.' }
      ];
    },
    fim: 'É isso! Mantenha os status em dia: é o que mostra quem ainda precisa de retorno.'
  });

  /* =============================== AGENDA =============================== */
  var dlgAg = dlgAberto('dlg');
  var compromisso = function () { return vis('#titulo'); };
  R.push({
    id: 'ag-novo', i: '📅', t: 'Marcar um atendimento', s: 'Campo por campo, e onde ele aparece depois',
    papeis: EQUIPE, so: function () { return pagina('agenda'); },
    passos: function () {
      return [
        abrirJanela('novo', '#novo', 'dlg', '+ Novo agendamento', 'Abre o formulário do horário.'),
        { id: 'modo', alvo: '#modos', manual: true,
          texto: function () { return 'Primeiro, o tipo (agora: <b>' + (compromisso() ? 'Compromisso' : 'Atendimento') + '</b>). <b>Atendimento</b> é com cliente. <b>Compromisso</b> é reunião, palestra fora, médico, banco: não precisa de cadastro.'; },
          onde: 'Os dois vão para a Google Agenda da Bia.' },
        { id: 'oque', alvo: '#titulo', so: compromisso, feito: function () { return val('#titulo').length >= 3; },
          texto: 'Escreva <b>o que é</b> (ex.: Reunião na escola X).' },
        { id: 'local', alvo: '#local', so: compromisso, manual: true, texto: '<b>Local</b> (opcional).' },
        { id: 'cliente', alvo: '#cliente', so: function () { return !compromisso(); }, feito: function () { return val('#cliente').length >= 3; },
          texto: 'Toque em <b>Cliente</b>, comece a digitar o nome e <b>escolha na lista</b> que aparece. O passo avança sozinho.',
          onde: 'A lista vem do módulo Clientes. Se o cliente não aparecer, cadastre antes em Clientes.' },
        { id: 'data', alvo: '#data', feito: function () { return val('#data').length > 0; },
          texto: function () { return 'Toque em <b>Data</b> e escolha o dia' + (val('#cliente') && !compromisso() ? ' do atendimento de <b>' + val('#cliente') + '</b>' : '') + '.'; } },
        { id: 'hora', alvo: '#hora', feito: function () { return val('#hora').length > 0; },
          texto: '<b>Horário</b>: toque e escolha a hora de início.',
          onde: 'Se bater com outro horário ou estiver fora do horário da Bia (8h às 19h), o sistema avisa antes de salvar.' },
        { id: 'dur', alvo: '#duracao', manual: true, texto: function () { return '<b>Duração</b> (agora: ' + (opcao('#duracao') || val('#duracao') || '50 min') + ').'; } },
        { id: 'servico', alvo: '#servico', manual: true, so: function () { return !compromisso(); },
          texto: function () { return '<b>Serviço</b> (agora: <b>' + (opcao('#servico') || '—') + '</b>). Escolha Terapia, Avaliação, Therapy Sênior…'; } },
        { id: 'produto', alvo: '#pacote', manual: true, so: function () { return vis('#caixaProduto'); },
          texto: '<b>Therapy Sênior</b> é um produto vendido: em <b>Produto vendido</b>, escolha a venda a que esta sessão pertence (a lista mostra “sessão 3 de 8”). Sem venda ainda? Escolha “+ Registrar como foi vendido”.' },
        { id: 'nascp', alvo: '#nascProduto', manual: true, so: function () { return vis('#rotNasc'); },
          texto: 'Falta a <b>data de nascimento</b> no cadastro: preencha aqui. No Therapy Sênior ela é obrigatória.' },
        { id: 'prof', alvo: '#profissional', manual: true, texto: '<b>Profissional</b> que vai atender (ou quem vai ao compromisso).' },
        { id: 'modal', alvo: '#modalidade', manual: true, so: function () { return !compromisso(); },
          texto: function () { return '<b>Como vai ser</b>: ' + (opcao('#modalidade') || 'Presencial') + '. Escolha Online se for por vídeo.'; },
          onde: 'Online aparece com 💻 na Agenda e na mensagem de confirmação.' },
        { id: 'status', alvo: '#status', manual: true,
          texto: function () { return '<b>Status</b> (agora: <b>' + (opcao('#status') || 'Agendado') + '</b>). Agendado → Confirmado → Realizado. Ou Faltou, Não vou (o cliente avisou que não vem) ou Cancelado.'; },
          onde: 'Cancelado sai da Google Agenda da Bia. Faltou fica registrado para a Bia ver as faltas.' },
        { id: 'valor', alvo: '#valor', manual: true, so: function () { return !!q('#valor') && !compromisso(); },
          texto: function () { return '<b>Valor</b>' + (val('#valor') ? ' (já veio do cadastro: R$ ' + val('#valor') + ')' : '') + '. Confira.'; } },
        { id: 'forma', alvo: '#forma', manual: true, so: function () { return !!q('#forma') && !compromisso(); }, texto: '<b>Pagamento</b>: Pix, dinheiro, cartão… e marque <b>Já foi pago</b> se já pagou.',
          onde: 'Fica anotado no horário. O dinheiro entra no financeiro pela Cobrança (Dar entrada) ou por Vendas.' },
        { id: 'obs', alvo: '#obs', manual: true, texto: '<b>Observações</b> (opcional).' },
        { id: 'salvar', alvo: '#salvar', clique: true, encerra: true, depois: function () { return !dlgAg(); },
          texto: function () { return 'Toque em <b>Salvar</b>.' + erroDe('#msgForm'); },
          onde: 'Em segundos o horário aparece na Google Agenda da Bia (selo ✓ Google). O cliente com e-mail recebe o aviso, e o cadastro passa para Agendado.' },
        { id: 'na-lista', alvo: '#lista .agenda-item', manual: true, manualT: 'Entendi ✓', so: function () { return !!q('#lista .agenda-item:not(.bloqueio)'); },
          texto: 'O horário está na lista do dia. ⏳ = enviando para o Google; <b>✓ Google</b> = já está na agenda da Bia; ⚠ = toque em “Sincronizar com Google”.' }
      ];
    },
    fim: 'Horário marcado! Para mandar a confirmação, use o roteiro <b>Confirmar e os 3 lembretes</b>.'
  });
  R.push({
    id: 'ag-dia', i: '✅', t: 'Acompanhar o dia na Agenda', s: 'Dia/semana, cada atendimento, status rápido, horários ocupados',
    papeis: EQUIPE, so: function () { return pagina('agenda') && !aberta(); },
    passos: function () {
      return [
        { id: 'resumo', alvo: '#resumo', manual: true, so: function () { return vis('#resumo') && txtDe('#resumo'); },
          texto: function () { return 'O resumo do dia: <b>' + txtDe('#resumo') + '</b>.'; } },
        { id: 'vis', alvo: '#vDia', manual: true, texto: 'Veja por <b>Dia</b> ou por <b>Semana</b>.' },
        { id: 'setas', alvo: '#prox', manual: true, texto: 'As setas <b>‹ ›</b> trocam o dia (ou a semana). <b>Hoje</b> volta para hoje.' },
        { id: 'titulo', alvo: '#tituloDia', manual: true, texto: function () { return 'Você está vendo: <b>' + txtDe('#tituloDia') + '</b>.'; } },
        { id: 'vazio', alvo: '#lista', manual: true, so: function () { return !q('#lista .agenda-item:not(.bloqueio)'); },
          texto: 'Neste dia não tem atendimento marcado. Toque em <b>›</b> para ver o próximo dia, ou em <b>Semana</b>.',
          botoes: [{ t: 'Ver o próximo dia', fn: clicar('#prox') }, { t: 'Ver a semana', fn: clicar('#vSemana') }] },
        { id: 'hora', alvo: '#lista .agenda-item:not(.bloqueio) .hora', manual: true, so: function () { return !!q('#lista .agenda-item:not(.bloqueio)'); },
          texto: 'À esquerda, a <b>hora</b> e a duração.' },
        { id: 'corpo', alvo: '#lista .agenda-item:not(.bloqueio) .abre', manual: true, so: function () { return !!q('#lista .agenda-item:not(.bloqueio)'); },
          texto: function () { var b = q('#lista .agenda-item:not(.bloqueio) .abre b'); return 'No meio, <b>' + (b ? b.textContent.trim() : 'o nome') + '</b>, o número, o serviço e o profissional. Toque no nome para abrir e editar o horário.'; } },
        { id: 'resp', alvo: '#lista .conf-resp', manual: true, so: function () { return !!q('#lista .conf-resp'); },
          texto: 'A resposta do cliente: ✅ confirmou, ⏳ ainda não respondeu, ❌ avisou que não vem, ↪ pediu outro horário.' },
        { id: 'google', alvo: '#lista .g-ok || #lista .g-pend || #lista .g-erro', manual: true, so: function () { return !!q('#lista .g-ok, #lista .g-pend, #lista .g-erro'); },
          texto: 'O selo do Google: <b>✓ Google</b> = está na agenda da Bia; ⏳ = enviando; ⚠ = deu erro (use Sincronizar).' },
        { id: 'rapido', alvo: '#lista .status-rapido', manual: true, so: function () { return !!q('#lista .status-rapido'); },
          texto: 'Mude o <b>status</b> direto aqui, sem abrir o horário. Ex.: <b>Realizado</b> quando a sessão acontecer, <b>Faltou</b> se não veio.',
          onde: 'A mudança vai para a Google Agenda da Bia na hora.' },
        { id: 'ocupado', alvo: '#lista .bloqueio', manual: true, so: function () { return !!q('#lista .bloqueio'); },
          texto: '<b>🔒 Ocupado</b>: compromisso da agenda pessoal da Bia no Google. Não marque nada por cima.' },
        { id: 'aniv', alvo: '#aniversarios', manual: true, so: function () { return vis('#aniversarios'); }, texto: '🎂 Aniversários de clientes perto desta data, com o parabéns pronto.' },
        { id: 'sinc', alvo: '#sincGoogle', manual: true, manualT: 'Entendi ✓', so: function () { return vis('#sincGoogle'); },
          texto: '<b>Sincronizar com Google</b>: puxa o que a Bia marcou direto no Google e reenvia o que estiver pendente. Já roda sozinho a cada 5 minutos.' }
      ];
    },
    fim: 'Dica: no começo do dia, confirme pelo WhatsApp quem ainda está ⏳.'
  });

  /* =============================== VENDAS =============================== */
  R.push({
    id: 'vd-nova', i: '🛒', t: 'Registrar uma venda', s: 'Tipo, itens, pagamento e Registrar; vai sozinha para o DRE',
    papeis: EQUIPE, so: function () { return pagina('vendas'); },
    passos: function () {
      return [
        { id: 'tipo', alvo: '[data-tipo].ativo || [data-tipo]', manual: true,
          texto: function () { var a = q('[data-tipo].ativo'); return 'Escolha o tipo (agora: <b>' + (a ? a.textContent.trim() : '—') + '</b>): <b>Gráfica</b>, <b>Serviço</b> ou <b>Outro</b>.'; },
          onde: 'Cada tipo vira uma linha de receita no DRE: Gráfica, Serviços ou Outras vendas.' },
        { id: 'itens', alvo: '#cardapio .pilula || #servicosRapidos .pilula || #cardapio', feito: function () { return !!q('#itens .item-venda'); },
          texto: 'Toque no <b>item</b> vendido no cardápio (ex.: Xerox P&B). Cada toque soma 1. O passo avança quando o item entrar na venda.',
          onde: 'Os preços vêm de “Preços da gráfica”.' },
        { id: 'qtd', alvo: '#itens .item-venda', manual: true, so: function () { return !!q('#itens .item-venda'); },
          texto: 'O item entrou aqui. Confira a <b>quantidade</b> e o <b>valor</b>: dá para mudar nas caixinhas. O ✕ tira o item.' },
        { id: 'avulso', alvo: '#avulso', manual: true, texto: 'Não está no cardápio? Toque em <b>+ Item avulso</b> e escreva o nome e o valor.' },
        { id: 'total', alvo: '#total', manual: true, texto: function () { return 'O <b>total</b> se soma sozinho: <b>' + txtDe('#total') + '</b>.'; } },
        { id: 'forma', alvo: '#formas', manual: true,
          texto: function () { var a = q('#formas .ativo'); return '<b>Forma de pagamento</b> (agora: <b>' + (a ? a.textContent.trim() : '—') + '</b>). Toque na certa: Pix, dinheiro, cartão…'; },
          onde: 'O total de cada forma aparece no resumo do dia. Bom para conferir o caixa no fim do dia.' },
        { id: 'venc', alvo: '#vencVenda', manual: true, so: function () { return vis('#caixaVenc'); },
          texto: 'Vai pagar depois? Coloque a <b>data prevista</b>. A venda fica em “Entradas a receber” até o pagamento.' },
        { id: 'conheceu', alvo: '#conheceu', manual: true, texto: '<b>Como conheceu?</b> Pergunte sempre e toque na resposta.',
          onde: 'Vira o gráfico “de onde vêm as vendas” do mês.' },
        { id: 'cliente', alvo: '#cliente', manual: true, texto: '<b>Cliente</b> (opcional): se for cadastrado, comece a digitar e escolha na lista.',
          onde: 'Com cliente, a venda aparece com o nome dele no DRE (“Dia tal, fulana”).' },
        { id: 'obs', alvo: '#obs', manual: true, texto: '<b>Observação</b> (opcional). Ex.: retira amanhã.' },
        { id: 'salvar', alvo: '#salvar', clique: true, encerra: true, depois: function () { return !q('#itens .item-venda') && !txtDe('#msgVenda'); },
          texto: function () { return 'Toque em <b>Registrar venda</b>.' + erroDe('#msgVenda'); },
          onde: 'Aparece na lista do dia e soma no total do dia e do mês. No DRE entra sozinha como receita: não lance de novo lá.' },
        { id: 'lista', alvo: '#lista .venda', manual: true, manualT: 'Entendi ✓', so: function () { return !!q('#lista .venda'); },
          texto: 'Aqui está a venda, na lista do dia. Errou? Use <b>Editar</b>, <b>Apagar</b> (até 24h) ou <b>Cancelar</b>.' }
      ];
    },
    fim: 'Venda registrada! O total do dia já mudou lá em cima.'
  });

  /* =============================== RECIBO =============================== */
  R.push({
    id: 'rc', i: '🧾', t: 'Fazer um recibo', s: 'Do cliente cadastrado ao PDF, campo por campo',
    papeis: TODOS, so: function () { return pagina('recibo'); },
    passos: function () {
      return [
        { id: 'cli', alvo: '#cliente', so: function () { return vis('#caixaCliente'); }, manual: true, manualT: 'Já escolhi / não é cadastrado',
          texto: 'Se for cliente cadastrado, toque aqui, comece a digitar o nome (ou o do responsável) e <b>escolha na lista</b>.',
          onde: 'Entram sozinhos: quem paga e o CPF, o paciente, o telefone, o serviço e as sessões do mês com as datas.' },
        { id: 'num', alvo: '#numero', manual: true, texto: '<b>Número do recibo</b>. Tudo o que está sublinhado na folha pode ser tocado e editado.' },
        { id: 'nome', alvo: '#nome', manual: true,
          texto: function () { var n = txtDe('#nome') || val('#nome'); return '<b>Quem pagou</b>' + (n ? ': <b>' + n + '</b>' : '') + '. Confira o nome.'; } },
        { id: 'doc', alvo: '#documento', manual: true,
          texto: function () { var d = txtDe('#documento') || val('#documento'); return '<b>CPF/CNPJ</b> de quem pagou' + (d ? ': ' + d : ' (está vazio: complete, ou cadastre o CPF em Clientes para vir sozinho da próxima vez)') + '.'; } },
        { id: 'tel', alvo: '#telefone', manual: true, texto: '<b>Telefone</b> de quem pagou.' },
        { id: 'pac', alvo: '#paciente', manual: true, texto: '<b>Paciente</b>: quem foi atendido, se for outra pessoa (ex.: o filho).' },
        { id: 'valor', alvo: '#valor', manual: true, texto: 'O <b>valor</b> pago.',
          onde: function () { var e = txtDe('#extenso'); return 'O valor por extenso' + (e ? ' (<b>' + e + '</b>)' : '') + ' e o valor do topo da folha são escritos sozinhos.'; } },
        { id: 'desc', alvo: '#descricao', manual: true, texto: '<b>Referente a</b>: o serviço e as sessões (com as datas). Se veio do cadastro, já está escrito: confira.' },
        { id: 'per', alvo: '#periodo', manual: true, texto: '<b>Período</b> do atendimento (ex.: dezembro de 2026).' },
        { id: 'forma', alvo: '#formaCredito || #parcelas', manual: true, so: function () { return vis('#formaCredito') || vis('#parcelas'); },
          texto: 'A <b>forma de pagamento</b> e, se for o caso, as parcelas.' },
        { id: 'parc', alvo: '#sitParcial', manual: true, so: function () { return vis('#sitParcial'); }, texto: 'Se foi pagamento <b>parcial</b>, marque e escreva o saldo que falta.' },
        { id: 'data', alvo: '#dia', manual: true, so: function () { return vis('#dia'); }, texto: 'A <b>data</b> do recibo (já vem a de hoje).' },
        { id: 'baixar', alvo: '#baixar', manual: true, texto: '<b>Baixar PDF</b> salva o recibo para mandar por WhatsApp ou e-mail.' },
        { id: 'imprimir', alvo: '#imprimir', manual: true, texto: '<b>Imprimir</b> manda direto para a impressora.' },
        { id: 'limpar', alvo: '#limpar', manual: true, manualT: 'Entendi ✓', texto: '<b>Limpar</b> começa um recibo novo em branco.' }
      ];
    },
    fim: 'Pronto! O recibo está feito.'
  });

  /* =============================== FINANCEIRO DO ESPAÇO =============================== */
  R.push({
    id: 'dre-mapa', i: '🗺️', t: 'Como o financeiro funciona', s: 'O caminho de cada valor até o DRE e o painel',
    papeis: DRE, so: function () { return pagina('dre') && !casa(); },
    passos: function () {
      return [
        { id: 'ideia', centro: true, manual: true, manualT: 'Continuar',
          texto: 'O financeiro tem um caminho só: <b>tudo o que entra ou sai vira um lançamento</b>. Dos lançamentos saem o <b>DRE do ano</b> e o <b>Painel</b>. Você não preenche o DRE à mão: ele se monta sozinho.' },
        { id: 'ano', alvo: '#selAno', manual: true, texto: function () { return 'Aqui fica o <b>ano</b> (agora: ' + (opcao('#selAno') || '') + ').'; } },
        { id: 'mes', alvo: '#selMes', manual: true, texto: function () { return 'E aqui o <b>mês</b> (agora: <b>' + mesNome() + '</b>). Os totais, a lista e o painel acompanham o mês escolhido.'; } },
        { id: 'livros', alvo: '#livros', manual: true, so: function () { return vis('#livros'); }, texto: 'Estes botões trocam entre o financeiro do <b>Espaço</b> e as <b>Finanças da casa</b> (separadas).' },
        { id: 'lancar', alvo: '[data-aba="lancar"]', manual: true,
          texto: 'Aba <b>Lançar</b>: o dinheiro que <b>já</b> entrou ou saiu (Entrada, Custo direto ou Despesa).',
          onde: 'Aparece na lista do mês, soma nos totais, entra na linha da conta no DRE e muda o Painel.' },
        { id: 'pr', alvo: '[data-aba="contas-pr"]', manual: true,
          texto: 'Aba <b>A pagar e receber</b>: o que <b>ainda vai</b> vencer (aluguel, luz, mensalidade de cliente).',
          onde: 'Ainda não entra no DRE. Só quando você toca em Pago / Recebido (“dar baixa”) ela vira lançamento e vai para o DRE.' },
        { id: 'vendas', alvo: '#listaLanc .vendas-mes summary || #listaLanc', manual: true,
          texto: 'As <b>vendas</b> do módulo Vendas e as <b>entradas de clientes</b> em Cobranças entram sozinhas como receita. <b>Não lance de novo aqui</b>, senão conta duas vezes.' },
        { id: 'dre', alvo: '#abaDre', manual: true, texto: 'Aba <b>DRE do ano</b>: receita − custos diretos = lucro bruto; − despesas = <b>resultado</b> de cada mês.' },
        { id: 'painel', alvo: '[data-aba="painel"]', manual: true, texto: 'Aba <b>Painel e leituras</b>: os números principais do mês, gráficos e uma leitura em palavras simples.' },
        { id: 'plano', alvo: '#abaPlano', manual: true, so: function () { return vis('#abaPlano'); }, texto: 'Aba <b>Plano de contas</b>: as contas (linhas do DRE) e o que fica escondido da recepção.' },
        { id: 'parcial', so: michelle, alvo: '#avisoParcial', manual: true,
          texto: 'Para o seu acesso, palestras/empresas (NR-1) e pró-labore ficam <b>escondidos</b>. Por isso o seu DRE mostra parte dos números: a Bia e o Roberto veem o total.' }
      ];
    },
    fim: 'Esse é o caminho: <b>lançou → aparece na lista e nos totais → entra no DRE → muda o Painel</b>. Faça o roteiro “Lançar uma entrada ou um gasto” para o primeiro.'
  });
  R.push({
    id: 'dre-lancar', i: '✍️', t: 'Lançar uma entrada ou um gasto', s: 'Do tipo ao Salvar, e onde ele aparece no DRE',
    papeis: DRE, so: function () { return pagina('dre') && !casa(); },
    passos: function () {
      return [
        irAba('aba', 'lancar', 'Lançar'),
        { id: 'tipo', alvo: '#tiposLanc', manual: true,
          texto: function () { var a = q('#tiposLanc .ativo'); return 'Escolha o tipo (agora: <b>' + (a ? a.textContent.trim() : '—') + '</b>): <b>Entrada</b> = dinheiro que entrou · <b>Custo direto</b> = gasto ligado ao serviço (papel, tinta, repasse) · <b>Despesa</b> = manter o Espaço (aluguel, luz, salários).'; },
          onde: 'No DRE: Entrada soma na Receita; Custo direto sai antes do lucro bruto; Despesa sai depois.' },
        { id: 'dica', alvo: '#dicaTipo', manual: true, so: function () { return !!txtDe('#dicaTipo'); }, texto: function () { return 'A dica do tipo escolhido: “' + txtDe('#dicaTipo') + '”.'; } },
        { id: 'data', alvo: '#lData', manual: true, texto: '<b>Data</b> em que o dinheiro entrou ou saiu (já vem a de hoje).',
          onde: 'É a data que decide em que mês do DRE o valor cai.' },
        { id: 'valor', alvo: '#lValor', feito: function () { return val('#lValor') !== '' && val('#lValor') !== '0,00'; },
          texto: 'Toque em <b>Valor</b> e digite (ex.: 150,00). O passo avança sozinho.' },
        { id: 'conta', alvo: '#lConta', manual: true,
          texto: function () { return 'Escolha a <b>conta</b> (agora: <b>' + (opcao('#lConta') || '—') + '</b>). Ex.: Aluguel, Energia, Atendimentos individuais.'; },
          onde: 'A conta é a <b>linha do DRE</b> onde o valor vai aparecer. Use sempre a mesma conta para o mesmo tipo de gasto.' },
        { id: 'esconder', alvo: '#lEsconder', manual: true, so: function () { return vis('#lEsconder'); },
          texto: '<b>🔒 Esconder da recepção</b>: marque se for um gasto da casa pago pelo Espaço, ou algo que a Michelle não precisa ver.' },
        { id: 'cliente', alvo: '#lCliente', manual: true, so: function () { return vis('#lCliente'); },
          texto: '<b>Cliente</b> (opcional): se o dinheiro veio de um cliente, digite o nome e escolha na lista.',
          onde: 'Na lista do mês aparece “Dia tal, fulana”, com o nome em destaque.' },
        { id: 'desc', alvo: '#lDesc', manual: true, texto: '<b>Descrição</b> (opcional): um detalhe, ex.: aluguel de dezembro.' },
        { id: 'salvar', alvo: '#lSalvar', clique: true, encerra: true, depois: function () { return val('#lValor') === '' && !txtDe('#msgLanc'); },
          texto: function () { ultimaConta = opcao('#lConta'); return 'Confira e toque em <b>Salvar lançamento</b>.' + erroDe('#msgLanc'); } },
        { id: 'item', alvo: '#listaLanc .lanc-item:not(.sub):not(summary)', manual: true, so: function () { return !!q('#listaLanc .lanc-item:not(.sub):not(summary)'); },
          texto: 'Ele aparece em <b>Lançamentos do mês</b>: a data, o nome (ou a conta) em destaque e o valor. Para corrigir, toque em <b>Editar</b>: ele volta para o formulário.' },
        { id: 'tot', alvo: '#totaisMes', manual: true,
          texto: function () { var b = document.querySelectorAll('#totaisMes b'); return 'E soma nos totais de ' + mesNome() + ': entradas <b>' + (b[0] ? b[0].textContent : '') + '</b>, saídas <b>' + (b[1] ? b[1].textContent : '') + '</b>, saldo <b>' + (b[2] ? b[2].textContent : '') + '</b>.'; } },
        { id: 'vendas', alvo: '#listaLanc .vendas-mes summary', manual: true, so: function () { return !!q('#listaLanc .vendas-mes'); },
          texto: '<b>Entradas do mês (Vendas e clientes)</b>: as vendas e os pagamentos de clientes entram sozinhos. Toque para abrir e ver cada um, com o nome.' },
        { id: 'filtro', alvo: '#filtro', manual: true, texto: 'Procure um lançamento pelo nome da conta ou da descrição.' },
        irAba('aba2', 'dre', 'DRE do ano', 'Vamos ver onde o seu lançamento entrou'),
        { id: 'linha', alvo: function () { return linhaDre(ultimaConta, 'sub') || '#tabDre'; }, manual: true, manualT: 'Entendi ✓',
          texto: function () { var tr = linhaDre(ultimaConta, 'sub'); return tr ? 'Esta é a linha <b>' + ultimaConta + '</b>. Em ' + mesNome() + ' ela soma <b>R$ ' + celMes(tr) + '</b>, já com o seu lançamento.' : 'O lançamento entra na linha da conta escolhida, na coluna do mês.'; } }
      ];
    },
    fim: 'Lançado! Ele já está no DRE do ano, na linha da conta que você escolheu.'
  });
  R.push({
    id: 'dre-pr', i: '📆', t: 'Contas a pagar e a receber', s: 'Cadastrar, repetir todo mês e dar baixa',
    papeis: DRE, so: function () { return pagina('dre') && !casa(); },
    passos: function () {
      return [
        irAba('aba', 'contas-pr', 'A pagar e receber'),
        { id: 'tipo', alvo: '#formPR [data-pr].ativo || #formPR [data-pr]', manual: true,
          texto: function () { var a = q('#formPR [data-pr].ativo'); return 'Escolha (agora: <b>' + (a ? a.textContent.trim() : '') + '</b>): <b>A pagar</b> (boleto, aluguel) ou <b>A receber</b> (alguém que vai pagar depois).'; } },
        { id: 'desc', alvo: '#prDesc', feito: function () { return val('#prDesc').length >= 3; },
          texto: 'Escreva a <b>descrição</b> (ex.: aluguel, conta de luz). O passo avança sozinho.' },
        { id: 'venc', alvo: '#prVenc', manual: true, texto: '<b>Vencimento</b>: a data prevista.' },
        { id: 'valor', alvo: '#prValor', feito: function () { return val('#prValor') !== '' && val('#prValor') !== '0,00'; }, texto: '<b>Valor</b> (ex.: 1.200,00).' },
        { id: 'conta', alvo: '#prConta', manual: true, texto: function () { return 'A <b>conta</b> do DRE onde vai cair quando for paga (agora: <b>' + (opcao('#prConta') || '—') + '</b>).'; } },
        { id: 'cli', alvo: '#prCliente', manual: true, so: function () { return vis('#prCliente'); }, texto: '<b>Cliente</b> (opcional), quando é alguém que vai pagar.' },
        { id: 'aguard', alvo: '#prAguardando', manual: true, so: function () { return vis('#prAguardando'); },
          texto: '<b>Aguardando resposta</b>: marque quando ainda não tem data certa (ex.: empresa vai responder). Fica numa lista separada.' },
        { id: 'esc', alvo: '#prEsconder', manual: true, so: function () { return vis('#prEsconder'); }, texto: '<b>🔒 Esconder da recepção</b>, se for o caso.' },
        { id: 'rep', alvo: '#prRepetir', manual: true, texto: '<b>Repetir todo mês</b>: para contas fixas (aluguel, internet), crie de uma vez para 3, 6 ou 12 meses.' },
        { id: 'salvar', alvo: '#formPR button[type=submit]', clique: true, encerra: true, depois: function () { return val('#prDesc') === '' && !txtDe('#msgPR'); },
          texto: function () { return 'Toque em <b>Salvar</b>.' + erroDe('#msgPR'); },
          onde: 'Aparece em “Próximos 30 dias”. Ainda <b>não</b> entra no DRE.' },
        { id: 'resumo', alvo: '#resumoFluxo', manual: true,
          texto: function () { var d = document.querySelectorAll('#resumoFluxo div'); return 'O resumo dos próximos 30 dias: ' + Array.prototype.map.call(d, function (x) { var s = x.querySelector('small'), b = x.querySelector('b'); return (s ? s.textContent : '') + ' <b>' + (b ? b.textContent : '') + '</b>'; }).join(' · ') + '.'; } },
        { id: 'vazio', alvo: '#listaPR', manual: true, so: function () { return !q('#listaPR [data-baixa]'); },
          texto: 'Nada vencendo nos próximos 30 dias. Quando houver, cada conta aparece aqui com o botão de dar baixa.' },
        { id: 'item', alvo: '#listaPR .pr-item', manual: true, so: function () { return !!q('#listaPR .pr-item'); },
          texto: function () { var b = q('#listaPR .pr-item .item-corpo b'), h = q('#listaPR .pr-item .hora'); return 'Cada conta mostra o vencimento (' + (h ? h.textContent.trim() : '') + '), a descrição (<b>' + (b ? b.textContent.trim() : '') + '</b>) e o valor. Vermelho = vencida.'; } },
        { id: 'baixa', alvo: '#listaPR [data-baixa]', manual: true, so: function () { return !!q('#listaPR [data-baixa]'); },
          texto: 'Quando pagar ou receber, toque em <b>Pago</b> / <b>Recebido</b> / <b>Dar entrada</b>: isso é “dar baixa”.',
          onde: function () { return 'A baixa cria o lançamento sozinha, e aí o valor vai para o DRE.' + (michelle() ? ' Se der baixa errado, avise a Bia ou o Roberto para desfazer.' : ' Errou? Em “Já pagas e recebidas”, use <b>Desfazer</b>.'); } },
        { id: 'aguardl', alvo: '#caixaAguardando summary', manual: true, so: function () { return vis('#caixaAguardando'); }, texto: '⚠️ <b>Aguardando resposta ou pagamento</b>: as contas sem data. Toque para abrir.' },
        { id: 'pagas', alvo: '#listaPagas', manual: true, so: function () { return !!q('#listaPagas') && !!q('#listaPagas').closest('details'); },
          texto: '<b>Já pagas e recebidas</b> (últimos 60 dias): toque no título para abrir e conferir as baixas.' },
        { id: 'saldo', alvo: '#saldoConta', manual: true, manualT: 'Entendi ✓', so: function () { return vis('#caixaSaldo'); },
          texto: '<b>Saldo em conta hoje</b>: escreva o saldo do banco e toque em <b>Salvar saldo</b>.',
          onde: 'Com ele, cada conta mostra o “saldo depois”, e o resumo mostra quanto sobra em 30 dias.' }
      ];
    },
    fim: 'Pronto! Olhe os “Próximos 30 dias” toda semana para não deixar nada vencer.'
  });
  R.push({
    id: 'dre-pl', i: '💼', t: 'Pró-labore da Bia', s: 'Sai do Espaço e entra na casa, de uma vez',
    papeis: DRE_COMPLETO, so: function () { return pagina('dre') && !casa(); },
    passos: function () {
      return [
        irAba('aba', 'lancar', 'Lançar', 'O quadro do pró-labore fica nela, abaixo do formulário'),
        { id: 'caixa', alvo: '#caixaProLabore', manual: true, texto: 'Este é o quadro do <b>Pró-labore</b>: a retirada mensal da Bia.' },
        { id: 'def', alvo: '#plDefinido', manual: true, texto: function () { return '<b>Valor definido por mês</b>' + (val('#plDefinido') ? ' (agora: R$ ' + val('#plDefinido') + ')' : '') + ': quanto a Bia retira.'; } },
        { id: 'salvarv', alvo: '#plSalvarValor', manual: true, texto: 'Mudou o valor? Toque em <b>Salvar valor definido</b> uma vez. Depois ele já vem preenchido todo mês.' },
        { id: 'data', alvo: '#plData', manual: true, texto: '<b>Data do pagamento</b>.' },
        { id: 'status', alvo: '#plStatus', manual: true, so: function () { return !!txtDe('#plStatus'); }, texto: function () { return 'Situação deste mês: <b>' + txtDe('#plStatus') + '</b>.'; } },
        { id: 'lancar', alvo: '#plLancar', manual: true, manualT: 'Entendi ✓',
          texto: 'Para lançar, toque em <b>Lançar pró-labore</b>.',
          onde: 'De uma vez: vira <b>despesa “Pró-labore”</b> no DRE do Espaço (escondida da recepção) e <b>renda</b> nas Finanças da casa. Não precisa lançar nos dois lugares.' }
      ];
    },
    fim: 'É assim. O resultado do Espaço já desconta a retirada da Bia.'
  });
  R.push({
    id: 'dre-ler', i: '📊', t: 'Ler o DRE e o painel', s: 'Linha por linha, com os números do mês',
    papeis: DRE, so: function () { return pagina('dre') && !casa(); },
    passos: function () {
      return [
        { id: 'mes', alvo: '#selMes', manual: true, texto: function () { return 'Primeiro, o mês que você quer ler. Agora está em <b>' + mesNome() + '</b>. Troque aqui se quiser outro.'; } },
        irAba('aba', 'dre', 'DRE do ano'),
        { id: 'col', alvo: '#tabDre th.mes-atual', manual: true,
          texto: function () { return 'Cada coluna é um mês. A coluna de <b>' + mesNome() + '</b> fica destacada. A última coluna, <b>Total</b>, soma o ano.'; } },
        { id: 'rec', alvo: function () { return linhaDre('', 'tot'); }, manual: true,
          texto: function () { return '<b>Receita bruta</b>: tudo o que entrou. Em ' + mesNome() + ': <b>' + valorMes('', 'tot') + '</b>. No ano: R$ ' + celTotal(linhaDre('', 'tot')) + '.'; } },
        { id: 'subrec', alvo: function () { var t = linhaDre('', 'tot'); var n = t && t.nextElementSibling; return n && n.classList.contains('sub') ? n : null; }, manual: true,
          so: function () { var t = linhaDre('', 'tot'); var n = t && t.nextElementSibling; return !!(n && n.classList.contains('sub')); },
          texto: 'Logo abaixo, de onde veio a receita, conta por conta. As marcadas com <b>Vendas</b> vêm do módulo Vendas e das entradas de clientes.' },
        { id: 'cmv', alvo: function () { return linhaDre('(−) Custos'); }, manual: true, so: function () { return !!linhaDre('(−) Custos'); },
          texto: function () { return '<b>(−) Custos diretos</b>: o que se gasta para fazer o serviço (papel, tinta, repasse). Em ' + mesNome() + ': <b>' + valorMes('(−) Custos') + '</b>.'; } },
        { id: 'lb', alvo: function () { return linhaDre('Lucro bruto'); }, manual: true, so: function () { return !!linhaDre('Lucro bruto'); },
          texto: function () { return '<b>Lucro bruto</b> = receita − custos diretos. Em ' + mesNome() + ': <b>' + valorMes('Lucro bruto') + '</b>.'; } },
        { id: 'mb', alvo: function () { return linhaDre('Margem bruta'); }, manual: true, so: function () { return !!linhaDre('Margem bruta'); },
          texto: function () { return '<b>Margem bruta</b>: de cada R$ 100 que entram, quanto sobra depois dos custos diretos. Em ' + mesNome() + ': <b>' + celMes(linhaDre('Margem bruta')) + '</b>.'; } },
        { id: 'grupo', alvo: function () { return linhaDre('', 'grupo'); }, manual: true, so: function () { return !!linhaDre('', 'grupo'); },
          texto: function () { var g = linhaDre('', 'grupo'); return 'Depois vêm as <b>despesas</b>, por grupo. Este é o grupo <b>' + g.cells[0].textContent.replace('(−) ', '').trim() + '</b>: em ' + mesNome() + ', R$ ' + celMes(g) + '. Embaixo de cada grupo, as contas dele.'; } },
        { id: 'tdesp', alvo: function () { return linhaDre('Total de'); }, manual: true,
          texto: function () { return '<b>Total de despesas</b> do mês: <b>' + valorMes('Total de') + '</b>.'; } },
        { id: 'res', alvo: '#tabDre tr.resultado', manual: true,
          texto: function () { var v = celMes(q('#tabDre tr.resultado')); return '<b>Resultado</b>: o que sobrou (ou faltou) no mês. Em ' + mesNome() + ': <b>' + (v === '–' ? 'nada ainda' : 'R$ ' + v) + '</b>.' + (v.indexOf('-') === 0 ? ' Está <b>negativo</b>: saiu mais do que entrou.' : ''); } },
        { id: 'ml', alvo: function () { return linhaDre('Margem líquida') || linhaDre('Margem', 'pct'); }, manual: true, so: function () { return !!linhaDre('Margem líquida'); },
          texto: function () { return '<b>Margem líquida</b>: de cada R$ 100 que entram, quanto fica no fim. Em ' + mesNome() + ': <b>' + celMes(linhaDre('Margem líquida')) + '</b>.'; } },
        { id: 'zer', alvo: '#mostrarZeradas', manual: true, texto: '<b>Mostrar contas zeradas</b>: marque para ver também as contas sem nenhum valor no ano.' },
        { id: 'nota', alvo: '#notaDre', manual: true, texto: function () { return 'Leia a nota: “' + txtDe('#notaDre') + '”'; } },
        irAba('aba2', 'painel', 'Painel e leituras'),
        { id: 'k1', alvo: kpi(1), manual: true, texto: function () { return '<b>Receita do mês</b>: ' + kpiTxt(1) + '. ▲ = subiu, ▼ = caiu em relação ao mês anterior.'; } },
        { id: 'k2', alvo: kpi(2), manual: true, texto: function () { return '<b>Lucro bruto</b>: ' + kpiTxt(2) + '.'; } },
        { id: 'k3', alvo: kpi(3), manual: true, texto: function () { return '<b>Despesas do mês</b>: ' + kpiTxt(3) + '.'; } },
        { id: 'k4', alvo: kpi(4), manual: true, texto: function () { return '<b>Resultado</b>: ' + kpiTxt(4) + '. Verde = sobrou; vermelho = faltou.'; } },
        { id: 'leit', alvo: '#leituras li || #leituras', manual: true,
          texto: function () { var l = document.querySelectorAll('#leituras li'); return '<b>Leituras</b>: o que os números estão dizendo, em palavras simples. São ' + l.length + ' agora. A primeira: “' + (l[0] ? l[0].textContent.trim() : '') + '”'; } },
        { id: 'g1', alvo: '#g1', manual: true, so: function () { return !!q('#g1'); }, texto: function () { return 'Gráfico: <b>' + (txtDe('#tG1') || 'receita e despesas do ano') + '</b>.'; } },
        { id: 'g2', alvo: '#g2', manual: true, so: function () { return !!q('#g2'); }, texto: function () { return 'Gráfico: <b>' + (txtDe('#tG2') || 'resultado mês a mês') + '</b>.'; } },
        { id: 'g3', alvo: '#g3', manual: true, so: function () { return !!q('#g3'); }, texto: 'Gráfico: para onde vai o dinheiro (as maiores despesas).' },
        { id: 'g4', alvo: '#g4', manual: true, manualT: 'Entendi ✓', so: function () { return !!q('#g4'); }, texto: function () { return 'Gráfico: <b>' + (txtDe('#tG4') || 'de onde vem a receita') + '</b>.'; } }
      ];
    },
    fim: 'Se algum número parecer estranho, volte em “Lançar” e confira se o valor foi na conta certa.'
  });
  R.push({
    id: 'dre-plano', i: '🗂️', t: 'Plano de contas', s: 'Criar contas e escolher o que a recepção vê',
    papeis: ['admin', 'consultor'], so: function () { return pagina('dre') && !casa() && !!q('#abaPlano:not([hidden])'); },
    passos: function () {
      return [
        irAba('aba', 'plano', 'Plano de contas'),
        { id: 'ajuda', alvo: '#ajudaPlano', manual: true, so: function () { return vis('#ajudaPlano'); }, texto: 'Cada conta é uma <b>linha do DRE</b>. Aqui você cria, desativa e esconde contas.' },
        { id: 'tipo', alvo: '#cTipo', manual: true, texto: 'Para criar: o <b>tipo</b> (Receita, Custo direto ou Despesa).' },
        { id: 'grupo', alvo: '#cGrupo', manual: true, texto: 'O <b>grupo</b> (ex.: Ocupação, Pessoal). Comece a digitar: os grupos que já existem aparecem.' },
        { id: 'nome', alvo: '#cNome', manual: true, texto: 'O <b>nome</b> da conta (ex.: Internet).' },
        { id: 'criar', alvo: '#formConta button[type=submit] || #formConta', manual: true, texto: function () { return 'Toque em <b>Criar conta</b>.' + erroDe('#msgConta'); },
          onde: 'Ela aparece na hora de lançar e vira uma linha nova no DRE, dentro do grupo.' },
        { id: 'tab', alvo: '#tabContas tbody tr || #tabContas', manual: true, manualT: 'Entendi ✓',
          texto: 'Na tabela: <b>Desativar</b> tira a conta da hora de lançar (fica no histórico) e <b>Restringir</b> 🔒 esconde da recepção (Michelle).' }
      ];
    },
    fim: 'Pronto. Palestras/NR-1 e Pró-labore já vêm restritos.'
  });

  /* =============================== FINANÇAS DA CASA =============================== */
  R.push({
    id: 'casa-mapa', i: '🏡', t: 'Finanças da casa', s: 'Renda e gastos pessoais, separados do Espaço',
    papeis: DRE_COMPLETO, so: function () { return pagina('dre') && casa(); },
    passos: function () {
      return [
        { id: 'ideia', centro: true, manual: true, manualT: 'Continuar',
          texto: 'Aqui é o dinheiro <b>da família</b>, separado do Espaço. Só a Bia, o Roberto e a consultoria veem.' },
        { id: 'livros', alvo: '#livros', manual: true, texto: 'Estes botões trocam entre o <b>Espaço</b> e a <b>Casa</b>.' },
        { id: 'mes', alvo: '#selMes', manual: true, texto: function () { return 'O mês (agora: <b>' + mesNome() + '</b>).'; } },
        irAba('aba', 'lancar', 'Lançar'),
        { id: 'tipo', alvo: '#tiposLanc', manual: true, texto: '<b>Renda</b> (o que entrou na casa) ou <b>Gasto</b>.',
          onde: 'O pró-labore lançado no Espaço já aparece aqui como renda, sozinho. Não lance de novo.' },
        { id: 'data', alvo: '#lData', manual: true, texto: '<b>Data</b>.' },
        { id: 'valor', alvo: '#lValor', feito: function () { return val('#lValor') !== '' && val('#lValor') !== '0,00'; }, texto: '<b>Valor</b>. O passo avança sozinho.' },
        { id: 'conta', alvo: '#lConta', manual: true, texto: function () { return '<b>Conta</b> (agora: ' + (opcao('#lConta') || '—') + '): mercado, escola, cartão…'; } },
        { id: 'desc', alvo: '#lDesc', manual: true, texto: '<b>Descrição</b> (opcional).' },
        { id: 'salvar', alvo: '#lSalvar', clique: true, encerra: true, depois: function () { return val('#lValor') === '' && !txtDe('#msgLanc'); },
          texto: function () { return 'Toque em <b>Salvar lançamento</b>.' + erroDe('#msgLanc'); } },
        { id: 'tot', alvo: '#totaisMes', manual: true, texto: 'Entra na lista do mês e nos totais: renda, gastos e a <b>sobra do mês</b>.' },
        { id: 'pr', alvo: '[data-aba="contas-pr"]', manual: true, texto: '<b>A pagar e receber</b> funciona igual ao do Espaço: cadastre as contas da casa e dê baixa ao pagar.' },
        { id: 'dre', alvo: '#abaDre', manual: true, manualT: 'Entendi ✓', texto: 'E o <b>resumo do ano</b> mostra renda, gastos e sobra de cada mês.' }
      ];
    },
    fim: 'Pronto! Com Espaço e casa separados, dá para ver se o Espaço se paga sozinho e quanto a família pode gastar.'
  });

  /* =============================== COBRANÇAS =============================== */
  var dlgPl = dlgAberto('dlgPlano');
  var dlgEnt = function () { return vis('#eOk'); };
  R.push({
    id: 'cob-plano', i: '🔁', t: 'Criar o plano de cobrança de um cliente', s: 'Mensal, duas vezes no mês, parcelado… as cobranças aparecem sozinhas',
    papeis: ['admin', 'consultor', 'financeiro'], so: function () { return pagina('cobrancas'); },
    passos: function () {
      return [
        { id: 'sp', alvo: '#caixaSemPlano', manual: true, so: function () { return vis('#caixaSemPlano'); },
          texto: 'Atalho: aqui aparecem os clientes <b>Em atendimento</b> sem cobrança. Basta pôr o valor e o dia e tocar em <b>Criar</b>. Para planos diferentes (duas vezes no mês, parcelado), siga os próximos passos.' },
        abrirJanela('novo', '#novoPlano', 'dlgPlano', '+ Novo plano de cobrança', 'Abre o formulário do plano.'),
        { id: 'cli', alvo: '#pCliente', feito: function () { return val('#pCliente').length >= 3; },
          texto: 'Toque em <b>Cliente</b>, digite o nome e escolha na lista. Se ele não existir, cadastre antes em Clientes.' },
        { id: 'serv', alvo: '#pConta', manual: true, texto: function () { return '<b>Serviço</b> (agora: <b>' + (opcao('#pConta') || '—') + '</b>).'; },
          onde: 'É a linha do DRE onde o dinheiro vai entrar quando ele pagar.' },
        { id: 'freq', alvo: '#pFreq', manual: true,
          texto: function () { return '<b>Como cobra</b> (agora: <b>' + (opcao('#pFreq') || '—') + '</b>): todo mês, duas vezes por mês, toda semana, ou parcelado (ex.: avaliação em 5x).'; } },
        { id: 'valor', alvo: '#pValor', feito: function () { return val('#pValor') !== '' && val('#pValor') !== '0,00'; },
          texto: function () { return '<b>' + (txtDe('#rotValor') || 'Valor') + '</b>: no parcelado, o valor total.'; } },
        { id: 'parc', alvo: '#pParcelas', manual: true, so: function () { return vis('#caixaParcelas'); }, texto: 'Em <b>quantas parcelas</b>.' },
        { id: 'ini', alvo: '#pInicio', manual: true, texto: '<b>Primeiro vencimento</b>.' },
        { id: 'dia2', alvo: '#pDia2', manual: true, so: function () { return vis('#caixaDia2'); }, texto: 'O <b>segundo dia</b> do mês (ex.: 05 e 20).' },
        { id: 'fimpl', alvo: '#pFim', manual: true, so: function () { return vis('#caixaFim'); }, texto: '<b>Até quando</b> (deixe em branco se não tem data para acabar).' },
        { id: 'obs', alvo: '#pObs', manual: true, texto: '<b>Observação</b> (opcional).' },
        { id: 'previa', alvo: '#pPrevia', manual: true, so: function () { return !!txtDe('#pPrevia'); },
          texto: 'A <b>prévia</b>: as datas e os valores que vão ser criados. Confira antes de salvar.' },
        { id: 'salvar', alvo: '#salvarPlano', clique: true, encerra: true, depois: function () { return !dlgPl(); },
          texto: function () { return 'Toque em <b>Criar plano</b>.' + erroDe('#msgPlano'); },
          onde: 'As cobranças aparecem nesta tela e em Vendas → Entradas a receber. Os meses seguintes são criados sozinhos, com uns 2 meses de antecedência.' },
        { id: 'planos', alvo: '#listaPlanos .item', manual: true, manualT: 'Entendi ✓', so: function () { return !!q('#listaPlanos .item'); },
          texto: 'O plano aparece em <b>Planos ativos</b>. <b>Mudar valor</b> reajusta as próximas; <b>Encerrar</b> cancela as futuras (se o cliente parar).' }
      ];
    },
    fim: 'Plano criado!'
  });
  R.push({
    id: 'cob-dia', i: '💸', t: 'Receber e cobrar', s: 'Dar entrada, atrasados no WhatsApp, editar uma cobrança',
    papeis: DRE, so: function () { return pagina('cobrancas'); },
    passos: function () {
      return [
        { id: 'kpis', alvo: '#kpis', manual: true, texto: function () { return 'O resumo: ' + txtDe('#kpis') + '.'; } },
        { id: 'filtros', alvo: '#filtros', manual: true,
          texto: function () { var a = q('#filtros .ativo'); return 'Escolha o que ver (agora: <b>' + (a ? a.textContent.trim() : '') + '</b>): atrasadas, próximos 30 dias, do mês, aguardando, pagas no mês ou todas.'; } },
        { id: 'busca', alvo: '#busca', manual: true, texto: 'Procure pelo <b>nome</b> do cliente.' },
        { id: 'vazio', alvo: '#listaCob', manual: true, so: function () { return !q('#listaCob [data-entrada]'); },
          texto: 'Neste filtro não tem cobrança em aberto. Toque em <b>Próximos 30 dias</b> para ver as próximas.',
          botoes: [{ t: 'Ver próximos 30 dias', fn: clicar('#filtros [data-f="proximas"]') }] },
        { id: 'item', alvo: '#listaCob .pr-item', manual: true, so: function () { return !!q('#listaCob [data-entrada]'); },
          texto: function () { var b = q('#listaCob .pr-item .item-corpo b'); return 'Cada cobrança: vencimento, <b>' + (b ? b.textContent.trim() : 'cliente') + '</b>, o serviço e o valor. Vermelho = atrasada.'; } },
        { id: 'entrada', alvo: '#listaCob [data-entrada]', clique: true, depois: dlgEnt, so: function () { return !!q('#listaCob [data-entrada]') || dlgEnt(); },
          texto: 'Quando o cliente pagar, toque em <b>Dar entrada</b>. (Só está conhecendo? Toque em “Pular este passo”.)' },
        { id: 'edata', alvo: '#eData', manual: true, quando: dlgEnt, texto: 'A <b>data</b> em que o dinheiro entrou.' },
        { id: 'eforma', alvo: '#eFormas', manual: true, quando: dlgEnt, texto: 'A <b>forma de pagamento</b>. A última que o cliente usou já vem marcada.' },
        { id: 'eok', alvo: '#eOk', clique: true, depois: function () { return !dlgEnt(); }, quando: dlgEnt,
          texto: function () { return 'Toque em <b>Confirmar entrada</b>.' + erroDe('#eMsg'); },
          onde: 'Vira venda realizada em Vendas e sobe sozinha para o DRE, na linha do serviço. Não precisa lançar em outro lugar.' },
        { id: 'editar', alvo: '#listaCob [data-editar]', manual: true, so: function () { return !!q('#listaCob [data-editar]'); },
          texto: '<b>Editar</b> muda a data ou o valor só daquela cobrança (ex.: combinou pagar dia 10), ou cancela só ela.' },
        { id: 'atr', alvo: '#listaAtrasados .item || #listaAtrasados', manual: true, so: function () { return vis('#listaAtrasados'); },
          texto: '<b>Atrasados por pessoa</b>: o botão WhatsApp abre a conversa com o lembrete educado já escrito, com os valores e as datas.' },
        { id: 'sp', alvo: '#listaSemPlano .sem-plano', manual: true, so: function () { return !!q('#listaSemPlano .sem-plano'); },
          texto: function () { var b = q('#listaSemPlano .sem-plano b'); return '<b>Em atendimento sem cobrança</b>: ' + (b ? b.textContent.trim() : '') + ' está em atendimento e ainda não tem cobrança. Confira o <b>valor</b> e o <b>dia</b> e toque em <b>Criar</b>.'; } },
        { id: 'sairam', alvo: '#listaSairam .item', manual: true, so: function () { return !!q('#listaSairam .item'); },
          texto: '<b>Saíram do atendimento</b>: clientes que viraram Concluído ou Não seguiu, mas ainda têm cobrança. Toque em <b>Encerrar</b> para parar de cobrar.' },
        { id: 'planos', alvo: '#listaPlanos .item || #listaPlanos', manual: true, manualT: 'Entendi ✓', so: function () { return vis('#listaPlanos'); },
          texto: '<b>Planos ativos</b>: Mudar valor e Encerrar.' }
      ];
    },
    fim: 'Dica: abra esta tela todo dia de manhã e confira as atrasadas.'
  });

  /* =============================== CONTRATOS =============================== */
  var dlgCt = dlgAberto('dlgNovo');
  R.push({
    id: 'ct-novo', i: '✍️', t: 'Fazer e enviar um contrato', s: 'Do modelo ao link de assinatura no WhatsApp',
    papeis: ['admin', 'consultor'], so: function () { return pagina('contratos'); },
    passos: function () {
      return [
        abrirJanela('novo', '#novo', 'dlgNovo', '+ Novo contrato'),
        { id: 'cli', alvo: '#cCliente', feito: function () { return val('#cCliente').length >= 3; }, texto: 'Toque em <b>Cliente</b>, digite e escolha na lista.',
          onde: 'O sistema preenche sozinho com o cadastro (responsável, CPF, endereço) e com o plano de cobrança (valor).' },
        { id: 'mod', alvo: '#cModelo', manual: true, texto: function () { return '<b>Modelo</b> (agora: <b>' + (opcao('#cModelo') || '—') + '</b>): terapia, avaliação, intervenção ou grupo.'; } },
        { id: 'cont', alvo: '#cContratante', manual: true, texto: function () { return '<b>Contratante</b>' + (val('#cContratante') ? ': ' + val('#cContratante') : '') + ' (quem assina e paga).'; } },
        { id: 'cpf', alvo: '#cCpf', manual: true, texto: function () { return '<b>CPF</b> do contratante' + (val('#cCpf') ? ': ' + val('#cCpf') : ' (vazio: complete)') + '.'; } },
        { id: 'pac', alvo: '#cPaciente', manual: true, texto: '<b>Paciente</b>.' },
        { id: 'end', alvo: '#cEndereco', manual: true, texto: '<b>Endereço</b> do contratante.' },
        { id: 'serv', alvo: '#cServico', manual: true, texto: '<b>Serviço</b>.' },
        { id: 'ini', alvo: '#cInicio', manual: true, texto: '<b>Início</b>, <b>duração</b> da sessão e <b>frequência</b>.' },
        { id: 'valor', alvo: '#cValor', manual: true, texto: function () { return '<b>Valor</b>' + (val('#cValor') ? ' (R$ ' + val('#cValor') + ')' : '') + ' e <b>como paga</b>.'; } },
        { id: 'vig', alvo: '#cVigencia', manual: true, texto: '<b>Vigência</b> do contrato.' },
        { id: 'obs', alvo: '#cObs', manual: true, texto: '<b>Observações</b> (opcional): entram no texto.' },
        { id: 'gerar', alvo: '#gerar', manual: true, texto: 'Mudou algum campo? Toque em <b>Atualizar texto</b> para o contrato pegar as mudanças.' },
        { id: 'texto', alvo: '#cTexto', manual: true, texto: 'Leia o <b>texto do contrato</b>. Dá para ajustar alguma frase aqui.',
          onde: 'Depois que alguém assinar, o texto fica travado: ninguém consegue mudar.' },
        { id: 'salvar', alvo: '#salvar', clique: true, encerra: true, depois: function () { return !dlgCt(); },
          texto: function () { return 'Toque em <b>Salvar e gerar link</b>.' + erroDe('#msgNovo'); } },
        { id: 'lista', alvo: '#lista .item || #lista', manual: true, manualT: 'Entendi ✓',
          texto: 'O contrato aparece na lista. Toque em <b>Enviar no WhatsApp</b>: o cliente recebe o link, lê e assina com o dedo. Depois a Bia toca em <b>Assinar pelo Espaço</b>. Em <b>Ver / PDF</b> fica a cópia assinada.' }
      ];
    },
    fim: 'Pronto! O contrato está a caminho do cliente.'
  });

  /* =============================== PRIMEIROS PASSOS (todas as telas) =============================== */
  var celular = function () { return window.matchMedia && window.matchMedia('(max-width: 900px)').matches; };
  var comCasca = function () { return !!q('#casca-menu'); };
  R.push({
    id: 'pp-entrar', i: '🔐', t: 'Entrar no sistema pela primeira vez', s: 'E-mail, senha provisória e a sua senha nova',
    papeis: TODOS, so: function () { return pagina('painel') || pagina('guia'); },
    passos: function () {
      return [
        { id: 'a', centro: true, manual: true, texto: 'Abra o link que chegou no seu e-mail ou WhatsApp. Ele leva para a tela de entrada do Espaço.' },
        { id: 'b', centro: true, manual: true, texto: 'Toque na caixa <b>E-mail</b> e escreva o seu e-mail, do jeitinho que a Bia cadastrou.' },
        { id: 'c', centro: true, manual: true, texto: 'Toque na caixa <b>Senha</b> e escreva a senha provisória. O <b>olhinho</b> do lado mostra o que você digitou, para conferir.' },
        { id: 'd', centro: true, manual: true, texto: 'Toque em <b>Entrar</b>. Agora crie a <b>sua senha</b>: pelo menos 8 letras e números. Ela não pode ser igual à provisória nem a uma senha antiga.' },
        { id: 'e', centro: true, manual: true, texto: 'Escreva a mesma senha de novo em <b>Repita a senha</b> e toque em <b>Salvar e entrar</b>. Pronto: daqui para a frente, só você sabe a sua senha.' }
      ];
    },
    fim: 'É assim que se entra. Se um dia esquecer a senha, veja o roteiro “Esqueci a senha”.'
  });
  R.push({
    id: 'pp-senha', i: '🔑', t: 'Esqueci a senha', s: 'Receber o link no e-mail e criar outra',
    papeis: TODOS, so: function () { return pagina('painel') || pagina('guia'); },
    passos: function () {
      return [
        { id: 'a', centro: true, manual: true, texto: 'Na tela de entrada, toque em <b>Esqueci a senha</b>.' },
        { id: 'b', centro: true, manual: true, texto: 'Escreva o seu e-mail e toque em <b>Enviar</b>.' },
        { id: 'c', centro: true, manual: true, texto: 'Abra o seu e-mail. Chega uma mensagem do Espaço com um botão. Se não achar, olhe também em <b>Spam</b> ou <b>Promoções</b>.' },
        { id: 'd', centro: true, manual: true, texto: 'Toque no botão do e-mail, crie a senha nova e entre. A senha nova não pode ser igual à antiga.' }
      ];
    }
  });
  R.push({
    id: 'pp-meudia', i: '🌱', t: 'Conhecer a tela “O meu dia”', s: 'A primeira tela de todo dia: agenda, o que pede atenção e os números',
    papeis: TODOS, so: function () { return pagina('painel') && noPainel(); },
    passos: function () {
      return [
        { id: 'oi', centro: true, manual: true, manualT: 'Vamos lá ▶',
          texto: 'Boas-vindas ao sistema do Espaço! 💚 Vou te mostrar tudo, um passo de cada vez. Você pode tocar em <b>🔊 Ouvir</b> para eu ler em voz alta, e em <b>◀ Voltar</b> se quiser rever.' },
        { id: 'cab', alvo: '#ola', manual: true, texto: 'Esta é a tela <b>O meu dia</b>. Ela abre sempre que você entra e mostra tudo o que importa hoje, sem precisar procurar.' },
        { id: 'ag', alvo: '#hjAgenda', manual: true, so: function () { return !!q('#hjAgenda'); },
          texto: '<b>Agenda de hoje</b>: os atendimentos em ordem, numerados (1º, 2º…). O ☕ mostra os intervalos. Do lado de cada pessoa: ✅ confirmou, ⏳ ainda não respondeu, ❌ avisou que não vem.' },
        { id: 'at', alvo: '#hjAtencao .hj-at || #hjAtencao', manual: true, so: function () { return !!q('#hjAtencao'); },
          texto: '<b>Pede a sua atenção</b>: o que precisa de você hoje: quem não confirmou para amanhã, conta vencendo, cobrança atrasada e aniversário.' },
        { id: 'num', alvo: '#hjNumeros', manual: true, so: function () { return !!q('#hjNumeros'); },
          texto: 'Os números do dia: quanto a gráfica vendeu, as entradas da semana e as contas dos próximos 7 dias. Toque em qualquer um para abrir a tela dele.' },
        { id: 'bts', alvo: '#mdAcoes', manual: true, so: function () { return !!q('#mdAcoes a'); },
          texto: 'Os botões principais ficam sempre aqui em cima: <b>+ Agendar</b> e <b>+ Venda</b> (ou <b>+ Lançar</b>, no financeiro).' },
        { id: 'aniv', alvo: '#aniversarios', manual: true, so: function () { var a = q('#aniversarios'); return !!a && !a.hidden; },
          texto: '🎂 Os aniversários dos próximos 7 dias. No dia, aparece o botão <b>Parabéns no WhatsApp</b> com a mensagem pronta.' }
      ];
    },
    fim: 'Pronto! Próximo passo: o roteiro <b>Andar pelo sistema</b>, que mostra o menu e o botão +. É só tocar na 🧭 de novo.'
  });
  R.push({
    id: 'pp-andar', i: '🧭', t: 'Andar pelo sistema: menu, barra e o botão +', s: 'Onde fica cada tela, no computador e no celular',
    papeis: TODOS, so: comCasca,
    passos: function () {
      return [
        { id: 'menu', alvo: function () { return celular() ? '#casca-barra' : '#casca-menu .cm-nav'; }, manual: true,
          texto: function () { return celular() ? 'No celular, as telas mais usadas ficam nesta <b>barra embaixo</b>: Hoje, Agenda, <b>+</b>, Vendas e Menu.'
            : 'No computador, o <b>menu</b> fica à esquerda, separado por grupos: Atendimento, Gráfica e vendas, Financeiro… Toque no nome de uma tela para abrir.'; } },
        { id: 'at', alvo: '#casca-menu .cm-i.at || #casca-barra .cb-i.at', manual: true, texto: 'A tela aberta agora fica <b>pintada de verde</b>. Assim você sempre sabe onde está.' },
        { id: 'mais', alvo: '#cascaMais', manual: true, so: celular,
          texto: 'O <b>+</b> do meio é o atalho para as tarefas do dia: agendar, vender, lançar uma despesa ou cadastrar um cliente. Toque nele e escolha.' },
        { id: 'tudo', alvo: '#cascaMenu', manual: true, so: celular, texto: 'Para ver todas as outras telas, toque em <b>Menu</b>. Toque fora dele para fechar.' },
        { id: 'grupos', alvo: '#casca-menu .cm-nav', manual: true, so: function () { return !celular(); },
          texto: 'Os grupos: <b>Atendimento</b> (Agenda, Clientes…), <b>Gráfica e vendas</b>, <b>Financeiro</b>, <b>Equipe</b> (Guia do sistema) e <b>Ajustes</b>. Você só vê o que o seu acesso permite.' }
      ];
    },
    fim: 'Pronto! Em qualquer tela, a 🧭 no canto mostra os roteiros daquela tela.'
  });
  R.push({
    id: 'pp-olho', i: '👁', t: 'Esconder os valores e trocar o tema', s: 'Para usar o computador com gente por perto',
    papeis: TODOS, so: comCasca,
    passos: function () {
      return [
        { id: 'olho', alvo: '#cascaOlho2 || #cascaOlho', manual: true,
          texto: 'Tem gente olhando a tela? Toque no <b>👁 olho</b> (Ocultar valores): todos os valores viram •••••. Toque de novo para voltar a ver. O sistema lembra a sua escolha neste aparelho.' },
        { id: 'tema', alvo: function () { return celular() ? null : '#cascaTema'; }, manual: true,
          texto: function () { return celular() ? 'No <b>Menu</b>, lá embaixo, fica o botão <b>☾ Noite</b> / <b>☀ Dia</b>: fundo claro ou escuro, como preferir.'
            : 'O botão <b>☾ Noite</b> / <b>☀ Dia</b> troca o fundo para escuro ou claro. Cada aparelho lembra o seu.'; } }
      ];
    }
  });
  R.push({
    id: 'pp-ajuda', i: '🙋', t: 'Pedir ajuda', s: 'A bússola, o Guia do sistema e a consultoria',
    papeis: TODOS, so: comCasca,
    passos: function () {
      return [
        { id: 'bus', centro: true, manual: true, texto: 'Em qualquer tela, toque na <b>bússola 🧭</b> no canto de baixo. Ela mostra primeiro os roteiros daquela tela.' },
        { id: 'guia', alvo: function () { return celular() ? '#cascaMenu' : '#casca-menu a[href="guia.html"]'; }, manual: true,
          texto: function () { return 'Em <b>Guia do sistema</b>' + (celular() ? ' (dentro do Menu)' : '') + ' ficam todos os roteiros, com ✓ nos que você já fez.'; } },
        { id: 'cons', centro: true, manual: true, texto: 'Ficou com dúvida que o guia não resolve? No fim do Guia do sistema tem <b>Falar com a consultoria</b>: abre o WhatsApp já com o nome da tela.' }
      ];
    }
  });
  R.push({
    id: 'pp-sair', i: '🚪', t: 'Sair com segurança', s: 'Sair e sair de todos os aparelhos',
    papeis: TODOS, so: comCasca,
    passos: function () {
      return [
        { id: 'sair', alvo: function () { return celular() ? '#cascaMenu' : '#cascaSair'; }, manual: true,
          texto: function () { return 'No computador do balcão, sempre toque em <b>Sair</b> no fim do expediente' + (celular() ? ' (fica no Menu, lá embaixo).' : '.'); } },
        { id: 'todos', alvo: function () { return celular() ? null : '#cascaSairTodos'; }, manual: true,
          texto: 'Usou o sistema num aparelho que não é seu, ou perdeu o celular? Toque em <b>Sair de todos os aparelhos</b>: todos precisam entrar de novo com a senha.' }
      ];
    }
  });

  /* ======================= ROTEIROS NOVOS DAS TELAS ======================= */
  R.push({
    id: 'cli-aniv', i: '🎂', t: 'Aniversários dos clientes', s: 'Quem faz aniversário e o parabéns pronto no WhatsApp',
    papeis: VER, so: function () { return pagina('clientes'); },
    passos: function () {
      return [
        { id: 'cx', alvo: '#aniversarios', manual: true, so: function () { var a = q('#aniversarios'); return !!a && !a.hidden; },
          texto: 'Aqui aparecem os aniversários dos próximos 7 dias.' },
        { id: 'selo', alvo: '.selo-aniv', manual: true, so: function () { return !!q('.selo-aniv'); }, texto: 'Na lista, o cliente ganha o selo 🎂 com “hoje”, “amanhã” ou “em N dias”.' },
        { id: 'zap', alvo: '#aniversarios || #lista', manual: true, texto: 'No dia, toque em <b>Parabéns no WhatsApp</b>: a mensagem já vai pronta, com o nome certo (se for criança, para o responsável).',
          onde: 'Os aniversários também entram sozinhos na Google Agenda da Bia, com aviso na véspera.' },
        { id: 'nasc', alvo: '#lista .item || #lista', manual: true, texto: 'Para funcionar, o cadastro precisa da <b>Data de nascimento</b>. Abra o cliente e preencha, se estiver faltando.' }
      ];
    }
  });
  R.push({
    id: 'ag-lembretes', i: '🔔', t: 'Confirmar e os 3 lembretes', s: 'Véspera, manhã e 1 hora antes, só para quem não confirmou',
    papeis: EQUIPE, so: function () { return pagina('agenda'); },
    passos: function () {
      return [
        { id: 'vazio', alvo: '#lista', manual: true, so: function () { return !q('[data-zap]'); },
          texto: 'Neste dia ninguém está esperando confirmação (o botão verde só aparece em quem está Agendado). Veja o dia seguinte.',
          botoes: [{ t: 'Ver o próximo dia', fn: clicar('#prox') }] },
        { id: 'bt', alvo: '[data-zap]', manual: true, so: function () { return !!q('[data-zap]'); },
          texto: 'Toque no botão verde <b>Confirmar</b> do atendimento. Abre o WhatsApp com a mensagem pronta e os links <b>✅ Vou comparecer</b> e <b>❌ Não vou poder ir</b>.' },
        { id: 'resp', alvo: '#lista .conf-resp || #lista .agenda-item', manual: true, texto: 'Quando o cliente toca num link, a Agenda muda sozinha: ✅ <b>Confirmado</b> ou ❌ <b>avisou que não vem</b> (sem reposição, pela regra do cartão). Enquanto ninguém responde, fica ⏳.' },
        { id: 'lem', alvo: '[data-zap] || #lista', manual: true, texto: 'Quem ainda não confirmou recebe lembretes. Na véspera, o botão mostra <b>Lembrar (véspera)</b>; no dia, de manhã, <b>Lembrar (manhã)</b>; faltando 1 hora e meia, <b>Lembrar (1h antes)</b>.' },
        { id: 'marca', alvo: '#lista .agenda-item .abre small || #lista', manual: true, texto: 'Embaixo do nome aparece o que já foi enviado: “avisos: véspera ✓, manhã ✓”. Assim ninguém manda duas vezes.' }
      ];
    }
  });
  R.push({
    id: 'ag-remarcar', i: '↪️', t: 'Remarcar uma sessão', s: 'Novo dia e hora, quem pediu e a mensagem nova pronta',
    papeis: EQUIPE, so: function () { return pagina('agenda'); },
    passos: function () {
      return [
        { id: 'vazio', alvo: '#lista', manual: true, so: function () { return !q('[data-rem]') && !q('#dlgRemarcar[open]'); },
          texto: 'Neste dia não tem atendimento para remarcar. Vá para o dia do atendimento com as setas ‹ ›.',
          botoes: [{ t: 'Ver o próximo dia', fn: clicar('#prox') }] },
        { id: 'bt', nav: true, alvo: '[data-rem]', feito: function () { return !!q('#dlgRemarcar[open]'); }, so: function () { return !!q('[data-rem]') || !!q('#dlgRemarcar[open]'); },
          texto: 'No atendimento, toque em <b>Remarcar</b>. Abre a janela da remarcação.', botoes: [{ t: 'Abrir a do primeiro atendimento', fn: clicar('[data-rem]') }] },
        { id: 'atual', alvo: '#remAtual', manual: true, so: function () { return !!q('[data-rem]') || !!q('#dlgRemarcar[open]'); }, texto: function () { return 'Aqui está o horário de agora: <b>' + txtDe('#remAtual') + '</b>.'; } },
        { id: 'data', alvo: '#remData', quando: function () { return !!q('#dlgRemarcar[open]'); }, feito: function () { return val('#remData').length > 0; },
          texto: 'Escolha a <b>nova data</b>.' },
        { id: 'hora', alvo: '#remLivres', quando: function () { return !!q('#dlgRemarcar[open]'); }, feito: function () { return val('#remHora').length > 0; },
          texto: 'Toque num dos <b>horários livres da Bia</b> (ou escreva a hora). Os horários livres já descontam os outros atendimentos e a Google Agenda dela.' },
        { id: 'quem', alvo: '#remQuem', quando: function () { return !!q('#dlgRemarcar[open]'); }, manual: true, texto: 'Diga <b>quem pediu</b> (o cliente ou o Espaço) e, se quiser, o motivo.' },
        { id: 'ok', alvo: '#remSalvar', clique: true, encerra: true, depois: function () { return !q('#dlgRemarcar[open]'); }, quando: function () { return !!q('#dlgRemarcar[open]'); },
          texto: function () { return 'Toque em <b>Remarcar e avisar</b>.' + erroDe('#msgRem'); },
          onde: 'A sessão muda de dia, fica com “↪ remarcado de…”, a Google Agenda da Bia se acerta e a mensagem nova para o cliente já abre pronta.' }
      ];
    }
  });
  R.push({
    id: 'ag-senior', i: '🎁', t: 'Sessão de Therapy Sênior (produto vendido)', s: 'Ligar a sessão ao pacote e a data de nascimento',
    papeis: EQUIPE, so: function () { return pagina('agenda'); },
    passos: function () {
      return [
        abrirJanela('novo', '#novo', 'dlg', '+ Novo agendamento'),
        { id: 'cli', alvo: '#cliente', quando: aberta, feito: function () { return val('#cliente').length >= 3; }, texto: 'Escolha o <b>cliente</b>.' },
        { id: 'serv', alvo: '#servico', quando: aberta, feito: function () { return val('#servico') === 'Therapy Sênior'; }, texto: 'Em <b>Serviço</b>, escolha <b>Therapy Sênior</b>. Aparece um quadro a mais.' },
        { id: 'nasc', alvo: '#rotNasc', quando: aberta, manual: true, so: function () { var r = q('#rotNasc'); return !!r && !r.hidden; },
          texto: 'Falta a <b>data de nascimento</b> no cadastro: preencha aqui mesmo. No Therapy Sênior ela é obrigatória.' },
        { id: 'pac', alvo: '#pacote', quando: aberta, manual: true,
          texto: 'Em <b>Produto vendido</b>, escolha a venda a que a sessão pertence. A lista mostra quantas sessões já foram usadas (ex.: sessão 3 de 8). Sem venda? Escolha <b>+ Registrar como foi vendido</b>.' },
        { id: 'quando', alvo: '#data', quando: aberta, manual: true, texto: 'Complete <b>data</b>, <b>hora</b> e <b>profissional</b>.' },
        { id: 'fim', alvo: '#salvar', quando: aberta, clique: true, encerra: true, depois: function () { return !aberta(); },
          texto: function () { return 'Toque em <b>Salvar</b>. Se o pacote acabou, o sistema avisa “completo” para combinar a renovação.' + erroDe('#msgForm'); } }
      ];
    }
  });
  R.push({
    id: 'vd-editar', i: '✏️', t: 'Errei a venda: corrigir ou apagar', s: 'Editar, apagar (até 24h) ou cancelar',
    papeis: EQUIPE, so: function () { return pagina('vendas'); },
    passos: function () {
      return [
        { id: 'ed', alvo: '#lista .editar', manual: true, so: function () { return !!q('#lista .editar'); },
          texto: 'Na lista do dia, toque em <b>Editar</b> na venda. Ela volta para o formulário com tudo preenchido.' },
        { id: 'corr', alvo: '#salvar', manual: true, texto: 'Corrija itens, valores, forma de pagamento ou cliente e toque em <b>Salvar correção</b>. Para desistir, toque em <b>Desistir da correção</b>.' },
        { id: 'ap', alvo: '#lista .apagar || #lista .cancelar', manual: true, so: function () { return !!q('#lista .apagar, #lista .cancelar'); },
          texto: 'Lançou por engano? Até 24 horas depois aparece <b>Apagar</b> nas vendas que você mesma lançou. Depois disso, use <b>Cancelar</b>: a venda fica riscada e sai dos totais.' }
      ];
    }
  });
  R.push({
    id: 'vd-relatorio', i: '📊', t: 'Ver as vendas da semana, do mês ou de um período e baixar', s: 'Totais, mais vendidos, planilha (Excel) e PDF',
    papeis: VER, so: function () { return pagina('vendas'); },
    passos: function () {
      return [
        { id: 'vis', alvo: '#visoes', manual: true, texto: 'Escolha como ver: <b>Dia</b>, <b>Semana</b>, <b>Mês</b> ou <b>Período</b> (de uma data até outra).' },
        { id: 'nav', alvo: '#navData || #navPeriodo', manual: true, texto: 'As setas ‹ › andam um dia, uma semana ou um mês. No Período, escolha as duas datas.' },
        { id: 'tipo', alvo: '#tipoFiltro', manual: true, so: function () { return vis('#tipoFiltro'); },
          texto: function () { var a = q('#tipoFiltro .ativo'); return 'Filtre por tipo (agora: <b>' + (a ? a.textContent.trim() : 'Todas') + '</b>): só a gráfica, só os serviços, ou tudo.'; } },
        { id: 'tot', alvo: '#totDia', manual: true, texto: function () { return 'O <b>total</b>: <b>' + txtDe('#totDia') + '</b>, em <b>' + txtDe('#nVendas') + '</b> venda(s).'; } },
        { id: 'formas', alvo: '#porForma', manual: true, so: function () { return !!txtDe('#porForma'); }, texto: function () { return 'Quanto entrou em cada forma: ' + txtDe('#porForma') + '. Bom para conferir o caixa.'; } },
        { id: 'top', alvo: '#topItens', manual: true, so: function () { return vis('#topItens'); }, texto: 'Os <b>mais vendidos</b> do período.' },
        { id: 'lista', alvo: '#lista .venda || #lista', manual: true, texto: 'Cada venda, com a hora, o cliente (em negrito) e os itens.' },
        { id: 'xls', alvo: '#exportar', manual: true, texto: 'A Bia pediu as vendas? Toque em <b>Baixar planilha (Excel)</b>: baixa um arquivo com cada venda do período (data, itens, forma, cliente e valor) e o total no fim.' },
        { id: 'pdf', alvo: '#imprimirRel', manual: true, manualT: 'Entendi ✓', texto: 'Ou toque em <b>Imprimir / PDF</b> para imprimir ou salvar o resumo em PDF e mandar pelo WhatsApp.' }
      ];
    }
  });
  R.push({
    id: 'pr-precos', i: '🏷️', t: 'Mudar o preço de um item da gráfica', s: 'O cardápio de Vendas muda na hora',
    papeis: ['admin', 'consultor'], so: function () { return pagina('precos'); },
    passos: function () {
      return [
        { id: 'v', alvo: '.p-v', manual: true, texto: 'Toque no <b>valor</b> do item e escreva o novo (ex.: 1,00). Deixe em branco se o valor é combinado na hora.' },
        { id: 'n', alvo: '.p-nome', manual: true, texto: 'Dá para mudar o <b>nome</b> do item também.' },
        { id: 'add', alvo: '.p-add', manual: true, texto: 'Item novo? Toque em <b>+ Item neste grupo</b> e preencha nome e valor.' },
        { id: 'salvar', alvo: '#salvar', manual: true, manualT: 'Entendi ✓', texto: 'No fim, toque em <b>Salvar preços</b>.', onde: 'O cardápio da Michelle em Vendas muda na hora, em todos os aparelhos.' }
      ];
    }
  });

  /* =============================== CLÍNICA AUTOMATIZADA (só a Bia) =============================== */
  var SO_BIA = ['admin'], naClinica = function () { return pagina('clinica'); };
  var naSessao = function () { return /^#\/s\//.test(location.hash); }, naFicha = function () { return /^#\/c\//.test(location.hash); };
  var passoFicha = { id: 'cli', alvo: '#listaC || #buscaC', feito: naFicha, texto: 'Na lista de <b>Clientes</b>, toque no nome da pessoa para abrir a ficha. Não está na lista? Tire a marca de <b>Só em atendimento</b> ou busque pelo nome.', onde: 'São os mesmos clientes do cadastro: não precisa cadastrar de novo.' };
  var passoSessao = { id: 'abre', alvo: '#clHoje || #btIniciar', feito: naSessao, texto: 'Em <b>Sessões de hoje</b>, toque em <b>Iniciar sessão</b>. Se a pessoa não está na Agenda de hoje, use <b>+ Atender agora</b>.' };
  var abaF = function (v, nome) { return { id: 'aba-' + v, alvo: '[data-aba-f="' + v + '"]', feito: function () { return !!q('[data-aba-f="' + v + '"].ativo'); }, texto: 'Toque na aba <b>' + nome + '</b>.' }; };
  var abaS = function (v, nome) { return { id: 'abas-' + v, alvo: '[data-ac="aba-s"][data-v="' + v + '"]', feito: function () { return !!q('[data-ac="aba-s"][data-v="' + v + '"].ativo'); }, texto: 'Toque na aba <b>' + nome + '</b>.' }; };
  R.push({ id: 'cl-comecar', i: '🌿', t: 'Conhecer a Clínica', s: 'O que tem aqui e quem vê', papeis: SO_BIA, so: naClinica,
    passos: function () { return [
      { id: 'ola', centro: true, manual: true, manualT: 'Vamos lá', texto: 'Aqui ficam as fichas, as sessões e a evolução de quem você atende. <b>Só você vê</b>: a recepção, o financeiro e a consultoria não têm acesso.' },
      { id: 'hoje', alvo: '#clHoje', manual: true, texto: '<b>Sessões de hoje</b> vem direto da Agenda. Dali você abre a ficha ou inicia a sessão.' },
      { id: 'lista', alvo: '#listaC', manual: true, texto: 'Todos os <b>clientes</b> do cadastro. Toque no nome para abrir a ficha.' }
    ]; }, fim: 'Pronto! O próximo passo é preencher a ficha de alguém.' });
  R.push({ id: 'cl-ficha', i: '📋', t: 'Preencher a ficha e a anamnese', s: 'Perguntas de criança ou de adulto', papeis: SO_BIA, so: naClinica,
    passos: function () { return [ passoFicha, abaF('anamnese', 'Anamnese'),
      { id: 'pub', alvo: '#publico', manual: true, texto: 'Escolha <b>Criança ou adolescente</b> ou <b>Adulto ou idoso</b>. As perguntas mudam. O sistema já marca pela data de nascimento.' },
      { id: 'resp', alvo: '.cl-anam textarea', manual: true, texto: 'Escreva as respostas. <b>Salva sozinho</b> enquanto você digita. Não precisa responder tudo no mesmo dia.' },
      abaF('resumo', 'Resumo'),
      { id: 'obj', alvo: '#objetivos', manual: true, texto: 'Escreva os <b>objetivos</b> do acompanhamento.', onde: 'Eles podem ser mostrados para o cliente na sessão, na tela de projeção.' }
    ]; } });
  R.push({ id: 'cl-sessao', i: '🗒️', t: 'Atender e registrar a sessão', s: 'Do começo ao encerramento', papeis: SO_BIA, so: naClinica,
    passos: function () { return [ passoSessao, abaS('vivo', 'Registro'),
      { id: 'che', alvo: '.cs-escala', manual: true, texto: 'Marque de 0 a 10 <b>como a pessoa chegou</b>. Se for criança, pode ser a nota do responsável.', onde: 'É o começo da linha no gráfico da evolução.' },
      { id: 'tema', alvo: '[data-reg="tema"]', manual: true, texto: 'Escreva o <b>tema</b> e, embaixo, as suas <b>anotações</b>.', onde: 'As anotações são só suas: nunca aparecem na projeção.' },
      { id: 'comb', alvo: '#acTexto', manual: true, texto: 'O que ficou <b>combinado</b>: escreva, diga quem faz e até quando, e toque em <b>Incluir</b>.', onde: 'Vira ação na ficha e, se atrasar, aparece em “Pede a sua atenção”.' },
      { id: 'res', alvo: '[data-reg="resumo"]', manual: true, texto: 'No fim, marque <b>como a pessoa saiu</b> e escreva o <b>resumo</b> em palavras simples.' },
      { id: 'enc', alvo: '#btEncerrar', manual: true, manualT: 'Entendi ✓', texto: 'Toque em <b>Encerrar sessão</b>. O horário vira Realizado na Agenda e você pode mandar o resumo pelo WhatsApp.' }
    ]; } });
  R.push({ id: 'cl-online', i: '💻', t: 'Atender por vídeo', s: 'O cliente entra pelo link, sem login', papeis: SO_BIA, so: naClinica,
    passos: function () { return [
      { id: 'mod', centro: true, manual: true, texto: 'Na Agenda, o horário precisa estar como <b>Online</b>. Se estiver presencial, dá para mudar na tela da sessão.' }, passoSessao,
      { id: 'ger', alvo: '[data-ac="gerar-sala"] || .cs-pe', feito: function () { return !!q('.cs-pe .cl-link'); }, texto: 'Toque em <b>Gerar o link da sala</b>.' },
      { id: 'man', alvo: '.cs-pe .cl-acs', manual: true, texto: '<b>Copie o link</b> ou toque em <b>Mandar no WhatsApp</b>. A pessoa toca no link, escreve o nome e entra.' },
      { id: 'ent', alvo: '#csSala', manual: true, texto: 'Confira a câmera e o microfone e toque em <b>Entrar na sala</b>. A chamada fica do lado do registro.' },
      { id: 'fim', alvo: '#btEncerrar', manual: true, manualT: 'Entendi ✓', texto: '<b>Encerrar sessão</b> fecha a chamada e o link deixa de funcionar.' }
    ]; } });
  R.push({ id: 'cl-projetar', i: '🖥️', t: 'Mostrar a tela para o cliente', s: 'Gráficos, ações e resumo, sem as suas anotações', papeis: SO_BIA, so: naClinica,
    passos: function () { return [ passoSessao, abaS('projetar', 'Projetar'),
      { id: 'cena', alvo: '.cs-cenas', manual: true, texto: 'Escolha o que mostrar. Abre uma janela separada, que muda quando você toca em outra opção.' },
      { id: 'como', centro: true, manual: true, manualT: 'Entendi ✓', texto: '<b>Presencial:</b> leve a janela para a TV ou vire o notebook. <b>Online:</b> na sala, toque em <b>Mostrar tela</b> e escolha a janela “Sessão de…”. Funciona no computador.' }
    ]; } });
  R.push({ id: 'cl-evolucao', i: '📈', t: 'Ver a evolução', s: 'Sessão a sessão, por mês ou por período', papeis: SO_BIA, so: naClinica,
    passos: function () { return [ passoFicha, abaF('evolucao', 'Evolução'),
      { id: 'per', alvo: '#fPer', manual: true, texto: 'Escolha o <b>período</b>: desde o início, um mês ou as datas que quiser.' },
      { id: 'graf', alvo: '#grafEvo', manual: true, texto: 'Cada linha é uma sessão: começa em <b>como chegou</b> e termina em <b>como saiu</b>. Subindo, saiu melhor.' }
    ]; } });

  window.GUIA_ROTEIROS = R;
})();
