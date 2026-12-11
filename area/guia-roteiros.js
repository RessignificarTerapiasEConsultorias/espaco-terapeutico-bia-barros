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
    papeis: TODOS, so: function () { return pagina('painel') && noPainel(); },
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
        { id: 'senha', alvo: '#trocarSenha', manual: true,
          texto: '<b>Trocar senha</b>: a nova senha nunca pode ser igual à atual. Ao trocar, todos os outros aparelhos saem da conta na hora.' },
        { id: 'todos', alvo: '#sairTodos', manual: true,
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
          texto: 'Se for cliente cadastrado, escolha aqui: nome, documento, telefone e valor combinado entram sozinhos.',
          onde: 'Os dados vêm do módulo Clientes. Nada do recibo é guardado no sistema: o recibo é o PDF que você baixar.' },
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

  window.GUIA_ROTEIROS = R;
})();
