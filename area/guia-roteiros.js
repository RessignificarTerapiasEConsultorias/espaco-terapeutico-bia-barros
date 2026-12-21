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
  var TODOS = ['admin', 'consultor', 'recepcao', 'financeiro', 'pendente'];
  var P = function () { return window.__papel || ''; };
  var michelle = function () { return P() === 'recepcao'; };

  /* passo que só pede para abrir uma aba do financeiro */
  var irAba = function (id, aba, nome, extra) {
    return { id: id, alvo: '[data-aba="' + aba + '"]', fixo: true, feito: naAba(aba),
      texto: 'Clique na aba <b>' + nome + '</b>.' + (extra ? ' ' + extra : '') };
  };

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
  R.push({
    id: 'cli-novo', i: '👤', t: 'Cadastrar um cliente', s: 'Do primeiro contato ao cliente com valor combinado',
    papeis: EQUIPE, so: function () { return pagina('clientes'); },
    passos: function () {
      return [
        { id: 'novo', alvo: '#novo', fixo: true, feito: aberta,
          texto: 'Clique em <b>+ Novo cliente</b>. Cadastre todo mundo, até quem só deixou o contato numa palestra ou pediu informação.' },
        { id: 'nome', alvo: '#nome', quando: aberta, feito: function () { return val('#nome').length >= 3; },
          texto: 'Escreva o <b>nome completo</b>.',
          onde: 'O número do cliente (nº 001, 002…) é criado sozinho ao salvar. O nome aparece na lista da Agenda, de Vendas e do Recibo para escolher sem digitar de novo.' },
        { id: 'zap', alvo: '#whatsapp', quando: aberta, manual: true,
          texto: 'Coloque o <b>WhatsApp</b> com DDD (e o e-mail, se tiver).',
          onde: 'O WhatsApp vira o botão de confirmar atendimento na Agenda. Com e-mail, o cliente recebe da Google Agenda da Bia o aviso e o lembrete do horário.' },
        { id: 'cep', alvo: '#cep', quando: aberta, manual: true,
          texto: 'Digite o <b>CEP</b>: a rua, o bairro e a cidade são preenchidos sozinhos. Complete o número.' },
        { id: 'origem', alvo: '#origem', quando: aberta, manual: true,
          texto: '<b>Como chegou</b> e <b>Interesse</b>: escolha da lista.',
          onde: 'Isso mostra de onde vêm os clientes (Instagram, indicação, Google…) e ajuda a decidir onde investir.' },
        { id: 'status', alvo: '#status', quando: aberta, manual: true,
          texto: '<b>Status</b>: <b>Lead</b> = contato captado (palestra, evento, panfleto) com quem ainda não conversou · Novo contato · Em conversa · Agendado · Em atendimento · Concluído · Não seguiu.',
          onde: 'Ao marcar um horário na Agenda, o status muda sozinho para <b>Agendado</b>. Use o filtro de status na lista para achar todos os Leads e fazer contato.' },
        { id: 'valor', alvo: '#valorCombinado', quando: aberta, manual: true, so: function () { return !michelle(); },
          texto: '<b>Valor combinado</b> por sessão e, se tiver desconto, o motivo.',
          onde: 'Esse valor já aparece preenchido quando você agenda este cliente na Agenda, e no Recibo.' },
        { id: 'salvar', alvo: '#salvar', quando: aberta,
          texto: 'Confira e clique em <b>Salvar</b>.',
          onde: 'O cliente entra na lista em ordem alfabética, com o número dele. Depois de salvo, aparece o botão <b>Agendar</b> dentro do cadastro.' }
      ];
    },
    fim: 'Cliente cadastrado! Para marcar o horário, abra o cadastro dele e clique em <b>Agendar</b>, ou vá direto para a Agenda.'
  });
  R.push({
    id: 'cli-achar', i: '🔎', t: 'Achar e organizar clientes', s: 'Busca, filtros, ordem e agendar pelo cadastro',
    papeis: EQUIPE, so: function () { return pagina('clientes') && !aberta(); },
    passos: function () {
      return [
        { id: 'busca', alvo: '#busca', manual: true, texto: '<b>Busca</b>: nome, telefone ou número. Não precisa de acento.' },
        { id: 'filtros', alvo: '#fStatus', manual: true,
          texto: 'Filtre por <b>status</b> (ex.: só os Leads, para retornar o contato) ou por <b>origem</b>.' },
        { id: 'ordem', alvo: '#ordem', manual: true, texto: '<b>Ordem</b>: A→Z, Z→A, mais recentes ou por número. O sistema lembra a sua escolha.' },
        { id: 'abrir', alvo: '#lista .item || #lista', manual: true,
          texto: 'Clique num cliente para abrir o cadastro. Lá dentro: <b>WhatsApp</b> abre a conversa e <b>Agendar</b> leva para a Agenda já com o cliente escolhido.' }
      ];
    },
    fim: 'É isso! Mantenha os status em dia: é o que mostra quem ainda precisa de retorno.'
  });

  /* =============================== AGENDA =============================== */
  R.push({
    id: 'ag-novo', i: '📅', t: 'Marcar um atendimento', s: 'E onde ele aparece: Google Agenda da Bia, e-mail do cliente, cadastro',
    papeis: EQUIPE, so: function () { return pagina('agenda'); },
    passos: function () {
      return [
        { id: 'novo', alvo: '#novo', fixo: true, feito: aberta, texto: 'Clique em <b>+ Novo agendamento</b>.' },
        { id: 'modo', alvo: '#modos', quando: aberta, manual: true,
          texto: '<b>Atendimento</b> é com cliente. Para reunião, palestra fora, médico ou qualquer lugar que a Bia ou o Roberto precisem ir, toque em <b>Compromisso</b>: não precisa de cadastro, é só escrever o que é e o local. Vai para a Google Agenda da Bia do mesmo jeito.' },
        { id: 'cliente', alvo: '#cliente', quando: aberta, feito: function () { return val('#cliente').length >= 3; },
          texto: 'Comece a digitar o <b>nome do cliente</b> e escolha da lista.',
          onde: 'A lista vem do módulo Clientes. Se o cliente tiver valor combinado, o valor já vem preenchido.' },
        { id: 'quando', alvo: '#data', quando: aberta, manual: true,
          texto: '<b>Data, hora e duração</b>. Se o horário bater com outro, o sistema avisa. Fora do horário da Bia (9h às 18h), também avisa.' },
        { id: 'servico', alvo: '#servico', quando: aberta, manual: true, texto: '<b>Serviço</b> e <b>profissional</b> que vai atender.' },
        { id: 'produto', alvo: '#caixaProduto', quando: function () { return aberta() && !document.getElementById('caixaProduto').hidden; }, manual: true,
          texto: '<b>Therapy Sênior</b> é um produto: escolha a <b>venda</b> a que esta sessão pertence (pacote, avulsa, mensalidade ou instituição). Se ainda não tiver, escolha “Nova venda” e diga como foi vendido. A <b>data de nascimento</b> do cliente é obrigatória.',
          onde: 'A lista mostra quantas sessões do pacote já foram usadas (ex.: sessão 3 de 8). Vendas de Therapy Sênior feitas no módulo Vendas ou planos em Cobranças já aparecem aqui sozinhas.' },
        { id: 'status', alvo: '#status', quando: aberta, manual: true,
          texto: '<b>Status</b>: Agendado → Confirmado → Realizado. Ou Faltou / Cancelado.',
          onde: 'Cancelado sai da Google Agenda da Bia. Faltou fica registrado para a Bia ver as faltas.' },
        { id: 'valor', alvo: '#valor', quando: aberta, manual: true, so: function () { return !michelle(); },
          texto: '<b>Valor</b>, forma e se já foi <b>pago</b>.',
          onde: 'Fica anotado no horário para controle. O dinheiro que entrou vai para o financeiro pelo módulo <b>Vendas</b> (tipo Serviço) ou lançado no <b>DRE</b>.' },
        { id: 'salvar', alvo: '#salvar', quando: aberta, texto: 'Clique em <b>Salvar</b>.',
          onde: 'Em alguns segundos o horário aparece na <b>Google Agenda da Bia</b> (selo ✓ Google). O cliente com e-mail recebe o aviso, e o cadastro dele passa para <b>Agendado</b>.' }
      ];
    },
    fim: 'Horário marcado! O selo <b>✓ Google</b> mostra que já está na agenda da Bia. ⏳ = enviando; ⚠ = tente "Sincronizar com Google".'
  });
  R.push({
    id: 'ag-dia', i: '✅', t: 'Confirmar e acompanhar o dia', s: 'WhatsApp, status rápido, dia/semana, horários ocupados',
    papeis: EQUIPE, so: function () { return pagina('agenda') && !aberta(); },
    passos: function () {
      return [
        { id: 'vis', alvo: '#vSemana', manual: true, texto: 'Veja por <b>Dia</b> ou <b>Semana</b>. As setas trocam a data e <b>Hoje</b> volta para hoje.' },
        { id: 'zap', alvo: '#lista .zap || #lista', manual: true,
          texto: 'O botão <b>WhatsApp</b> abre a conversa com a mensagem de confirmação já escrita, com dia e hora.' },
        { id: 'rapido', alvo: '#lista .status-rapido || #lista', manual: true,
          texto: 'Mude o <b>status</b> direto na lista, sem abrir o horário (ex.: Confirmado quando o cliente responder).',
          onde: 'A mudança vai para a Google Agenda da Bia na hora.' },
        { id: 'ocupado', alvo: '#lista', manual: true,
          texto: '<b>🔒 Ocupado</b> são compromissos da agenda pessoal da Bia no Google. Não marque nada por cima.' },
        { id: 'sinc', alvo: '#sincGoogle', manual: true,
          texto: '<b>Sincronizar com Google</b>: puxa o que a Bia marcou direto no Google e reenvia o que estiver pendente. Já roda sozinho a cada 5 minutos.' }
      ];
    },
    fim: 'Dica: no começo do dia, confirme pelo WhatsApp quem ainda está como Agendado.'
  });

  /* =============================== VENDAS =============================== */
  R.push({
    id: 'vd-nova', i: '🛒', t: 'Registrar uma venda', s: 'Gráfica ou serviço; vai sozinha para o DRE',
    papeis: EQUIPE, so: function () { return pagina('vendas'); },
    passos: function () {
      return [
        { id: 'tipo', alvo: '[data-tipo].ativo || [data-tipo]', manual: true,
          texto: 'Escolha o tipo: <b>Gráfica</b>, <b>Serviço</b> ou <b>Outro</b>.',
          onde: 'Cada tipo vira uma linha de receita no DRE: "Gráfica · Bia Barros Produções", "Serviços lançados em Vendas" ou "Outras vendas".' },
        { id: 'itens', alvo: '#cardapio .pilula || #cardapio', feito: function () { return !!q('#itens .item-venda'); },
          texto: 'Toque nos itens do cardápio. Cada toque soma 1. Se não estiver no cardápio, use o item avulso.' },
        { id: 'forma', alvo: '#formas', manual: true, texto: '<b>Forma de pagamento</b>: Pix, dinheiro, cartão…',
          onde: 'O total de cada forma aparece no resumo do dia, à direita. Bom para conferir o caixa no fim do dia.' },
        { id: 'conheceu', alvo: '#conheceu', manual: true, texto: '<b>Como conheceu?</b> Pergunte sempre.',
          onde: 'Vira o gráfico "de onde vêm as vendas" do mês, aqui embaixo.' },
        { id: 'cliente', alvo: '#cliente', manual: true, texto: 'Cliente (opcional): se for cliente cadastrado, escolha da lista.' },
        { id: 'salvar', alvo: '#salvar', texto: 'Clique em <b>Registrar venda</b>.',
          onde: 'Aparece na lista do dia e soma no <b>total do dia</b> e do <b>mês</b>. No DRE, entra sozinha como receita: não lance de novo lá.' }
      ];
    },
    fim: 'Venda registrada! Errou? Na lista do dia, use <b>Cancelar</b>: ela sai dos totais e do DRE.'
  });

  /* =============================== RECIBO =============================== */
  R.push({
    id: 'rc', i: '🧾', t: 'Fazer um recibo', s: 'Preencher, baixar em PDF ou imprimir',
    papeis: TODOS, so: function () { return pagina('recibo'); },
    passos: function () {
      return [
        { id: 'cli', alvo: '#cliente', manual: true, so: function () { var c = q('#caixaCliente'); return !!c && c.getClientRects().length > 0; },
          texto: 'Se for cliente cadastrado, comece a digitar o nome (ou o nome do responsável) e escolha na lista. Entram sozinhos: <b>quem paga e o CPF</b> (o responsável, se houver), o paciente, o telefone, o serviço e <b>as sessões do mês com as datas</b>.',
          onde: 'Os dados vêm do cadastro em Clientes. Se faltar o CPF, o sistema avisa: complete o cadastro e da próxima vez ele vem sozinho.' },
        { id: 'num', alvo: '#numero', manual: true, texto: 'Número do recibo. Tudo o que está sublinhado na folha pode ser clicado e editado.' },
        { id: 'nome', alvo: '#nome', manual: true, texto: 'Quem pagou: <b>nome</b>, CPF/CNPJ e telefone. Se o atendido for outra pessoa (ex.: filho), preencha o paciente.' },
        { id: 'valor', alvo: '#valor', manual: true, texto: 'Digite o <b>valor</b>.',
          onde: 'O valor por extenso e o valor do topo da folha são escritos sozinhos.' },
        { id: 'desc', alvo: '#descricao', manual: true, texto: 'Marque a que se refere, descreva o serviço, a forma de pagamento e se foi integral ou parcial.' },
        { id: 'baixar', alvo: '#baixar', manual: true, manualT: 'Entendi',
          texto: '<b>Baixar PDF</b> salva o recibo para mandar por WhatsApp ou e-mail. <b>Imprimir</b> manda direto para a impressora.' }
      ];
    },
    fim: 'Pronto! <b>Limpar</b> começa um recibo novo em branco.'
  });

  /* =============================== FINANCEIRO DO ESPAÇO =============================== */
  R.push({
    id: 'dre-mapa', i: '🗺️', t: 'Como o financeiro funciona', s: 'O caminho de cada valor até o DRE e o painel',
    papeis: DRE, so: function () { return pagina('dre') && !casa(); },
    passos: function () {
      return [
        { id: 'ideia', centro: true, manual: true, manualT: 'Continuar',
          texto: 'O financeiro tem um caminho só: <b>tudo o que entra ou sai vira um lançamento</b>. Dos lançamentos saem o <b>DRE do ano</b> e o <b>Painel</b>. Você não preenche o DRE à mão: ele se monta sozinho.' },
        { id: 'livro', alvo: '#selMes', manual: true,
          texto: 'Escolha o <b>ano</b> e o <b>mês</b> que quer ver. Os totais e a lista acompanham.' },
        { id: 'lancar', alvo: '[data-aba="lancar"]', manual: true,
          texto: '<b>Lançar</b>: o dinheiro que já entrou ou já saiu (Entrada, Custo direto ou Despesa).',
          onde: 'Aparece na lista do mês, soma nos totais lá em cima, entra na linha da conta no DRE do ano e muda os números do Painel.' },
        { id: 'pr', alvo: '[data-aba="contas-pr"]', manual: true,
          texto: '<b>A pagar e receber</b>: o que ainda vai vencer (aluguel, luz, mensalidade de cliente).',
          onde: 'Ainda não entra no DRE. Só quando você clica em <b>Pago</b> ou <b>Recebido</b> ("dar baixa") ela vira um lançamento, e aí vai para o DRE.' },
        { id: 'vendas', centro: true, manual: true,
          texto: 'As <b>vendas</b> do módulo Vendas entram sozinhas como receita, no grupo "Vendas (módulo Vendas)". <b>Não lance de novo aqui</b>, senão conta duas vezes.' },
        { id: 'dre', alvo: '#abaDre', manual: true,
          texto: '<b>DRE do ano</b>: receita − custos diretos = lucro bruto; − despesas = <b>resultado</b> de cada mês.' },
        { id: 'painel', alvo: '[data-aba="painel"]', manual: true,
          texto: '<b>Painel e leituras</b>: os números principais do mês, gráficos e uma leitura em palavras simples do que está acontecendo.' },
        { id: 'parcial', so: michelle, centro: true, manual: true,
          texto: 'Para o seu acesso, palestras/empresas (NR-1) e pró-labore ficam <b>escondidos</b>. Por isso o seu DRE mostra parte dos números: a Bia e o Roberto veem o total.' }
      ];
    },
    fim: 'Esse é o caminho: <b>lançou → aparece na lista e nos totais → entra no DRE → muda o Painel</b>. Escolha "Lançar" no menu para fazer o primeiro.'
  });
  R.push({
    id: 'dre-lancar', i: '✍️', t: 'Lançar uma entrada ou um gasto', s: 'Passo a passo do lançamento',
    papeis: DRE, so: function () { return pagina('dre') && !casa(); },
    passos: function () {
      return [
        irAba('aba', 'lancar', 'Lançar'),
        { id: 'tipo', alvo: '#tiposLanc', manual: true,
          texto: 'Escolha o tipo: <b>Entrada</b> (dinheiro que entrou), <b>Custo direto</b> (gasto ligado ao serviço: papel, tinta, repasse) ou <b>Despesa</b> (manter o Espaço: aluguel, luz, salários).',
          onde: 'No DRE: Entrada soma na Receita; Custo direto sai antes do lucro bruto; Despesa sai depois.' },
        { id: 'data', alvo: '#lData', manual: true, texto: '<b>Data</b> em que o dinheiro entrou ou saiu.',
          onde: 'É a data que decide em que mês do DRE o valor cai.' },
        { id: 'valor', alvo: '#lValor', feito: function () { return val('#lValor') !== '' && val('#lValor') !== '0,00'; },
          texto: 'Digite o <b>valor</b>.' },
        { id: 'conta', alvo: '#lConta', manual: true, texto: 'Escolha a <b>conta</b> (ex.: Aluguel, Atendimentos individuais). Na descrição, um detalhe se quiser.',
          onde: 'A conta é a linha do DRE onde o valor vai aparecer. Escolha sempre a mesma conta para o mesmo tipo de gasto.' },
        { id: 'salvar', alvo: '#lSalvar', manual: true, manualT: 'Já salvei',
          texto: 'Clique em <b>Salvar lançamento</b>.',
          onde: 'Aparece em "Lançamentos do mês" (ao lado/abaixo) e nos totais. Para corrigir, clique no lançamento: ele volta para este formulário.' }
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
        { id: 'tipo', alvo: '#formPR [data-pr]', manual: true, texto: '<b>A pagar</b> (boleto, aluguel) ou <b>A receber</b> (cliente que vai pagar depois).' },
        { id: 'desc', alvo: '#prDesc', manual: true, texto: 'Descrição, <b>vencimento</b> e <b>valor</b>.' },
        { id: 'conta', alvo: '#prConta', manual: true, texto: 'A <b>conta</b> do DRE onde vai cair quando for paga.' },
        { id: 'rep', alvo: '#prRepetir', manual: true, texto: '<b>Repetir todo mês</b>: para contas fixas (aluguel, internet), crie de uma vez para 3, 6 ou 12 meses.' },
        { id: 'salvarpr', alvo: '#formPR button[type=submit]', manual: true, manualT: 'Já salvei', texto: 'Clique em <b>Salvar</b>.',
          onde: 'Aparece em "Próximos 30 dias", com o total a pagar e a receber. Ainda <b>não</b> entra no DRE.' },
        { id: 'baixa', alvo: '[data-baixa] || #listaPR', manual: true, manualT: 'Entendi',
          texto: 'Quando pagar ou receber, clique em <b>Pago</b> / <b>Recebido</b>: isso é "dar baixa".',
          onde: function () { return 'A baixa cria o lançamento sozinha, com a data de hoje, e aí o valor vai para o DRE.' +
            (michelle() ? ' Se der baixa errado, avise a Bia ou o Roberto para desfazer.' : ' Errou? Em "Já pagas e recebidas", use <b>Desfazer</b>.'); } },
        { id: 'saldo', so: function () { return !michelle(); }, alvo: '#saldoConta', manual: true,
          texto: '<b>Saldo em conta hoje</b>: informe o saldo do banco.',
          onde: 'Com ele, os "Próximos 30 dias" mostram quanto vai sobrar depois de pagar e receber tudo.' }
      ];
    },
    fim: 'Pronto! Olhe os "Próximos 30 dias" toda semana para não deixar nada vencer.'
  });
  R.push({
    id: 'dre-pl', i: '💼', t: 'Pró-labore da Bia', s: 'Sai do Espaço e entra na casa, de uma vez',
    papeis: DRE_COMPLETO, so: function () { return pagina('dre') && !casa(); },
    passos: function () {
      return [
        irAba('aba', 'lancar', 'Lançar'),
        { id: 'def', alvo: '#plDefinido', manual: true, texto: '<b>Valor definido por mês</b>: quanto a Bia retira. Clique em "Salvar valor definido" uma vez; depois ele já vem preenchido.' },
        { id: 'data', alvo: '#plData', manual: true, texto: '<b>Data do pagamento</b>.' },
        { id: 'lancar', alvo: '#plLancar', manual: true, manualT: 'Entendi',
          texto: 'Clique em <b>Lançar pró-labore</b>.',
          onde: 'Ao mesmo tempo: vira <b>despesa "Pró-labore"</b> no DRE do Espaço (escondida da recepção) e <b>renda</b> nas Finanças da casa. Não precisa lançar nos dois lugares.' }
      ];
    },
    fim: 'Pró-labore lançado nos dois livros. O resultado do Espaço já desconta a retirada da Bia.'
  });
  R.push({
    id: 'dre-ler', i: '📊', t: 'Ler o DRE e o painel', s: 'O que cada linha e cada número quer dizer',
    papeis: DRE, so: function () { return pagina('dre') && !casa(); },
    passos: function () {
      return [
        irAba('aba', 'dre', 'DRE do ano'),
        { id: 'tab', alvo: '#tabDre', manual: true,
          texto: 'Cada coluna é um mês. De cima para baixo: <b>Receita</b> → menos <b>Custos diretos</b> = <b>Lucro bruto</b> → menos <b>Despesas</b> = <b>Resultado</b>.',
          onde: 'Cada linha é uma conta. Os números vêm dos lançamentos, das baixas de contas e das vendas.' },
        irAba('aba2', 'painel', 'Painel e leituras'),
        { id: 'kpis', alvo: '#kpis', manual: true, texto: 'Os números do mês escolhido: receita, despesas, resultado e margem (quanto sobra de cada R$ 100 que entram).' },
        { id: 'leit', alvo: '#leituras', manual: true, manualT: 'Entendi', texto: '<b>Leituras</b>: o que os números estão dizendo, em palavras simples, e os gráficos do ano.' }
      ];
    },
    fim: 'Se algum número parecer estranho, volte em "Lançar" e confira se o valor foi na conta certa.'
  });
  R.push({
    id: 'dre-plano', i: '🗂️', t: 'Plano de contas', s: 'Criar contas e escolher o que a recepção vê',
    papeis: ['admin', 'consultor'], so: function () { return pagina('dre') && !casa() && !!q('#abaPlano:not([hidden])'); },
    passos: function () {
      return [
        irAba('aba', 'plano', 'Plano de contas'),
        { id: 'nova', alvo: '#formConta', manual: true, texto: 'Para criar uma conta: tipo, grupo e nome. Ela passa a aparecer na hora de lançar.',
          onde: 'Vira uma linha nova no DRE, dentro do grupo escolhido.' },
        { id: 'tab', alvo: '#tabContas', manual: true, manualT: 'Entendi',
          texto: 'Na tabela, você pode <b>desativar</b> uma conta (some da hora de lançar, mas fica no histórico) e <b>restringir</b>: conta restrita fica escondida da recepção (Michelle).' }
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
        { id: 'livros', alvo: '#livros', manual: true, texto: 'Use estes botões para trocar entre o <b>Espaço</b> e a <b>Casa</b>.' },
        irAba('aba', 'lancar', 'Lançar'),
        { id: 'tipo', alvo: '#tiposLanc', manual: true, texto: '<b>Renda</b> (o que entrou na casa) ou <b>Gasto</b>.',
          onde: 'O <b>pró-labore</b> lançado no Espaço já aparece aqui como renda, sozinho. Não lance de novo.' },
        { id: 'campos', alvo: '#lValor', manual: true, texto: 'Data, valor e conta (mercado, escola, cartão…). Depois, <b>Salvar lançamento</b>.',
          onde: 'Entra na lista do mês e no resumo do ano, que mostra a <b>sobra do mês</b> (renda − gastos).' },
        { id: 'pr', alvo: '[data-aba="contas-pr"]', manual: true, manualT: 'Entendi',
          texto: '<b>A pagar e receber</b> funciona igual ao do Espaço: cadastre as contas da casa e dê baixa ao pagar.' }
      ];
    },
    fim: 'Pronto! Com Espaço e casa separados, dá para ver se o Espaço se paga sozinho e quanto a família pode gastar.'
  });

  /* =============================== COBRANÇAS =============================== */
  R.push({
    id: 'cob-plano', i: '🔁', t: 'Criar o plano de cobrança de um cliente', s: 'Mensal, duas vezes no mês, parcelado… as cobranças aparecem sozinhas',
    papeis: ['admin', 'consultor', 'financeiro'], so: function () { return pagina('cobrancas'); },
    passos: function () {
      return [
        { id: 'novo', alvo: '#novoPlano', fixo: true, feito: aberta, texto: 'Clique em <b>+ Novo plano de cobrança</b>.' },
        { id: 'cli', alvo: '#pCliente', quando: aberta, manual: true, texto: 'Escolha o <b>cliente</b> da lista. Se ele não existir, cadastre antes em Clientes.' },
        { id: 'serv', alvo: '#pConta', quando: aberta, manual: true, texto: 'O <b>serviço</b> (Terapia, Avaliação, Therapy Sênior…).',
          onde: 'É a linha do DRE onde o dinheiro vai entrar quando ele pagar.' },
        { id: 'freq', alvo: '#pFreq', quando: aberta, manual: true,
          texto: '<b>Como cobra</b>: todo mês, duas vezes por mês (ex.: dias 05 e 20), toda semana, ou <b>parcelado</b> (ex.: avaliação de R$ 935 em 5x).' },
        { id: 'valor', alvo: '#pValor', quando: aberta, manual: true, texto: '<b>Valor</b> de cada cobrança (no parcelado, o valor total) e o <b>primeiro vencimento</b>.',
          onde: 'Embaixo aparece a prévia: as datas e os valores que vão ser criados.' },
        { id: 'salvar', alvo: '#salvarPlano', quando: aberta, texto: 'Clique em <b>Criar plano</b>.',
          onde: 'As cobranças aparecem na lista desta tela e em <b>Vendas → Entradas a receber</b>. Os meses seguintes são criados sozinhos, sempre com uns 2 meses de antecedência.' }
      ];
    },
    fim: 'Plano criado! Para mudar o preço depois, use <b>Mudar valor</b>; se o cliente parar, <b>Encerrar</b> (as cobranças futuras são canceladas).'
  });
  R.push({
    id: 'cob-dia', i: '💸', t: 'Receber e cobrar', s: 'Dar entrada, atrasados no WhatsApp, editar uma cobrança',
    papeis: DRE, so: function () { return pagina('cobrancas') && !aberta(); },
    passos: function () {
      return [
        { id: 'kpis', alvo: '#kpis', manual: true, texto: 'O resumo: quanto já entrou no mês, quanto falta, o que está <b>atrasado</b> e o que vence nos próximos 30 dias.' },
        { id: 'filtros', alvo: '#filtros', manual: true, texto: 'Escolha o que ver: atrasadas, próximos 30 dias, do mês, aguardando, pagas no mês ou todas.' },
        { id: 'entrada', alvo: '#listaCob [data-entrada] || #listaCob', manual: true,
          texto: 'Quando o cliente pagar: <b>Dar entrada</b>, com a data e a forma de pagamento.',
          onde: 'Vira <b>venda realizada</b> em Vendas (total do dia e do mês) e sobe sozinha para o <b>DRE</b>, na linha do serviço. Não precisa lançar em outro lugar.' },
        { id: 'editar', alvo: '#listaCob [data-editar] || #listaCob', manual: true,
          texto: '<b>Editar</b> muda a data ou o valor só daquela cobrança (ex.: o cliente combinou pagar dia 10), ou cancela só ela.' },
        { id: 'zap', alvo: '#listaAtrasados', manual: true, manualT: 'Entendi',
          texto: '<b>Atrasados por pessoa</b>: o botão WhatsApp abre a conversa com o lembrete educado já escrito, com os valores e as datas.' }
      ];
    },
    fim: 'Dica: abra esta tela todo dia de manhã e confira as atrasadas.'
  });

  /* =============================== CONTRATOS =============================== */
  R.push({
    id: 'ct-novo', i: '✍️', t: 'Fazer e enviar um contrato', s: 'Do modelo ao link de assinatura no WhatsApp',
    papeis: ['admin', 'consultor'], so: function () { return pagina('contratos'); },
    passos: function () {
      return [
        { id: 'novo', alvo: '#novo', fixo: true, feito: aberta, texto: 'Clique em <b>+ Novo contrato</b>.' },
        { id: 'cli', alvo: '#cCliente', quando: aberta, manual: true, texto: 'Escolha o <b>cliente</b>.',
          onde: 'O sistema preenche sozinho com o cadastro (responsável, endereço, serviço) e com o plano de cobrança (valor).' },
        { id: 'mod', alvo: '#cModelo', quando: aberta, manual: true, texto: 'Confira o <b>modelo</b>: terapia, avaliação, intervenção ou grupo.' },
        { id: 'valor', alvo: '#cValor', quando: aberta, manual: true, texto: 'Confira <b>valor</b>, <b>como paga</b>, início e frequência. O texto embaixo se atualiza sozinho.' },
        { id: 'texto', alvo: '#cTexto', quando: aberta, manual: true, texto: 'Leia o <b>texto do contrato</b>. Dá para ajustar alguma frase aqui.',
          onde: 'Depois que alguém assinar, o texto fica travado: ninguém consegue mudar.' },
        { id: 'salvar', alvo: '#salvar', quando: aberta, texto: 'Clique em <b>Salvar e gerar link</b>.' }
      ];
    },
    fim: 'Pronto! Na lista, toque em <b>Enviar no WhatsApp</b>: o cliente recebe o link, lê e assina com o dedo. Depois a Bia toca em <b>Assinar pelo Espaço</b>. Em <b>Ver / PDF</b> fica a cópia com as assinaturas e o comprovante.'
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
          texto: 'Bem-vinda ao sistema do Espaço! 💚 Vou te mostrar tudo, um passo de cada vez. Você pode tocar em <b>🔊 Ouvir</b> para eu ler em voz alta, e em <b>◀ Voltar</b> se quiser rever.' },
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
    papeis: EQUIPE, so: function () { return pagina('clientes'); },
    passos: function () {
      return [
        { id: 'cx', alvo: '#aniversarios', manual: true, so: function () { var a = q('#aniversarios'); return !!a && !a.hidden; },
          texto: 'Aqui aparecem os aniversários dos próximos 7 dias.' },
        { id: 'selo', alvo: '.selo-aniv', manual: true, so: function () { return !!q('.selo-aniv'); }, texto: 'Na lista, o cliente ganha o selo 🎂 com “hoje”, “amanhã” ou “em N dias”.' },
        { id: 'zap', centro: true, manual: true, texto: 'No dia, toque em <b>Parabéns no WhatsApp</b>: a mensagem já vai pronta, com o nome certo (se for criança, para o responsável).',
          onde: 'Os aniversários também entram sozinhos na Google Agenda da Bia, com aviso na véspera.' },
        { id: 'nasc', centro: true, manual: true, texto: 'Para funcionar, o cadastro precisa da <b>Data de nascimento</b>. Abra o cliente e preencha, se estiver faltando.' }
      ];
    }
  });
  R.push({
    id: 'ag-lembretes', i: '🔔', t: 'Confirmar e os 3 lembretes', s: 'Véspera, manhã e 1 hora antes, só para quem não confirmou',
    papeis: EQUIPE, so: function () { return pagina('agenda'); },
    passos: function () {
      return [
        { id: 'bt', alvo: '[data-zap]', manual: true, so: function () { return !!q('[data-zap]'); },
          texto: 'Toque no botão verde <b>Confirmar</b> do atendimento. Abre o WhatsApp com a mensagem pronta e os links <b>✅ Vou comparecer</b> e <b>❌ Não vou poder ir</b>.' },
        { id: 'resp', centro: true, manual: true, texto: 'Quando o cliente toca num link, a Agenda muda sozinha: ✅ <b>Confirmado</b> ou ❌ <b>avisou que não vem</b> (sem reposição, pela regra do cartão). Enquanto ninguém responde, fica ⏳.' },
        { id: 'lem', centro: true, manual: true, texto: 'Quem ainda não confirmou recebe lembretes. Na véspera, o botão mostra <b>Lembrar (véspera)</b>; no dia, de manhã, <b>Lembrar (manhã)</b>; faltando 1 hora e meia, <b>Lembrar (1h antes)</b>.' },
        { id: 'marca', centro: true, manual: true, texto: 'Embaixo do nome aparece o que já foi enviado: “avisos: véspera ✓, manhã ✓”. Assim ninguém manda duas vezes.' }
      ];
    }
  });
  R.push({
    id: 'ag-remarcar', i: '↪️', t: 'Remarcar uma sessão', s: 'Novo dia e hora, quem pediu e a mensagem nova pronta',
    papeis: EQUIPE, so: function () { return pagina('agenda'); },
    passos: function () {
      return [
        { id: 'bt', alvo: '[data-rem]', fixo: true, feito: function () { return !!q('#dlgRemarcar[open]'); }, so: function () { return !!q('[data-rem]') || !!q('#dlgRemarcar[open]'); },
          texto: 'No atendimento, toque em <b>Remarcar</b>.' },
        { id: 'data', alvo: '#remData', quando: function () { return !!q('#dlgRemarcar[open]'); }, feito: function () { return val('#remData').length > 0; },
          texto: 'Escolha a <b>nova data</b>.' },
        { id: 'hora', alvo: '#remLivres', quando: function () { return !!q('#dlgRemarcar[open]'); }, feito: function () { return val('#remHora').length > 0; },
          texto: 'Toque num dos <b>horários livres da Bia</b> (ou escreva a hora). Os horários livres já descontam os outros atendimentos e a Google Agenda dela.' },
        { id: 'quem', alvo: '#remQuem', quando: function () { return !!q('#dlgRemarcar[open]'); }, manual: true, texto: 'Diga <b>quem pediu</b> (o cliente ou o Espaço) e, se quiser, o motivo.' },
        { id: 'ok', alvo: '#remSalvar', quando: function () { return !!q('#dlgRemarcar[open]'); }, texto: 'Toque em <b>Remarcar e avisar</b>.',
          onde: 'A sessão muda de dia, fica com “↪ remarcado de…”, a Google Agenda da Bia se acerta e a mensagem nova para o cliente já abre pronta.' }
      ];
    }
  });
  R.push({
    id: 'ag-senior', i: '🎁', t: 'Sessão de Therapy Sênior (produto vendido)', s: 'Ligar a sessão ao pacote e a data de nascimento',
    papeis: EQUIPE, so: function () { return pagina('agenda'); },
    passos: function () {
      return [
        { id: 'novo', alvo: '#novo', fixo: true, feito: aberta, texto: 'Toque em <b>+ Novo agendamento</b>.' },
        { id: 'cli', alvo: '#cliente', quando: aberta, feito: function () { return val('#cliente').length >= 3; }, texto: 'Escolha o <b>cliente</b>.' },
        { id: 'serv', alvo: '#servico', quando: aberta, feito: function () { return val('#servico') === 'Therapy Sênior'; }, texto: 'Em <b>Serviço</b>, escolha <b>Therapy Sênior</b>. Aparece um quadro a mais.' },
        { id: 'nasc', alvo: '#rotNasc', quando: aberta, manual: true, so: function () { var r = q('#rotNasc'); return !!r && !r.hidden; },
          texto: 'Falta a <b>data de nascimento</b> no cadastro: preencha aqui mesmo. No Therapy Sênior ela é obrigatória.' },
        { id: 'pac', alvo: '#pacote', quando: aberta, manual: true,
          texto: 'Em <b>Produto vendido</b>, escolha a venda a que a sessão pertence. A lista mostra quantas sessões já foram usadas (ex.: sessão 3 de 8). Sem venda? Escolha <b>+ Registrar como foi vendido</b>.' },
        { id: 'fim', alvo: '#salvar', quando: aberta, manual: true, texto: 'Complete data, hora e profissional e toque em <b>Salvar</b>. Se o pacote acabou, o sistema avisa “completo” para combinar a renovação.' }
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
        { id: 'corr', centro: true, manual: true, texto: 'Corrija itens, valores, forma de pagamento ou cliente e toque em <b>Salvar correção</b>. Para desistir, toque em <b>Desistir da correção</b>.' },
        { id: 'ap', alvo: '#lista .apagar || #lista .cancelar', manual: true, so: function () { return !!q('#lista .apagar, #lista .cancelar'); },
          texto: 'Lançou por engano? Até 24 horas depois aparece <b>Apagar</b> nas vendas que você mesma lançou. Depois disso, use <b>Cancelar</b>: a venda fica riscada e sai dos totais.' }
      ];
    }
  });
  R.push({
    id: 'vd-relatorio', i: '📊', t: 'Ver as vendas da semana, do mês ou de um período e baixar', s: 'Totais, mais vendidos, planilha (Excel) e PDF',
    papeis: EQUIPE, so: function () { return pagina('vendas'); },
    passos: function () {
      return [
        { id: 'vis', alvo: '#visoes', manual: true, texto: 'Escolha como ver: <b>Dia</b>, <b>Semana</b>, <b>Mês</b> ou <b>Período</b> (de uma data até outra).' },
        { id: 'nav', alvo: '#navData || #navPeriodo', manual: true, texto: 'As setas ‹ › andam um dia, uma semana ou um mês. No Período, escolha as duas datas.' },
        { id: 'tot', alvo: '#totDia', manual: true, texto: 'O <b>total do período</b>, quantas vendas e, embaixo, quanto entrou em cada forma de pagamento. Na semana e no mês aparecem também os <b>mais vendidos</b>.' },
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

  window.GUIA_ROTEIROS = R;
})();
