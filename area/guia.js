/* ============================================================================
   ORIENTAÇÃO GUIADA da área restrita do Espaço Terapêutico Bia Barros
   (mesmo modelo da plataforma Ressignificar: botão, menu de roteiros, seta, foco e cartão "Passo X de Y").

   - Só OBSERVA a tela: a cada instante vê em que ponto a pessoa está e aponta o próximo passo que falta.
     Se ela clicar em outro lugar, a seta se acerta sozinha. Nunca lê senha.
   - Cada tela tem os seus roteiros (guia-roteiros.js), e cada roteiro diz para quais papéis aparece
     (admin = Bia, consultor, recepcao = Michelle, financeiro = Roberto, pendente).
   - Passos com "onde" explicam para onde aquela informação vai (ex.: "aparece no DRE e na Google Agenda da Bia").
   ============================================================================ */
(function () {
  'use strict';
  var $ = function (s) { try { return document.querySelector(s); } catch (e) { return null; } };
  var visivel = function (el) { return !!el && el.getClientRects().length > 0; };
  var guarda = function (k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} return null; };

  var S = { tour: null, ack: {}, aviso: null, ultimoId: null, ultimoScroll: 0, aberto: false };
  var raiz, foco, seta, card, menu, menuRaiz, botao, ultimoHTML = '';
  var SETA = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 4h14v20h9L24 44 8 24h9z" fill="#E9C46A" stroke="#3D4922" stroke-width="3" stroke-linejoin="round"/></svg>';

  /* a tela está pronta quando o login foi conferido (módulos: body.pronto; painel: #telaPainel aparecendo) */
  var pronta = function () { return document.body.classList.contains('pronto') || visivel($('#telaPainel')); };
  var papel = function () { return window.__papel || ''; };
  var roteiros = function () {
    var R = window.GUIA_ROTEIROS || [];
    return R.filter(function (r) { return (!r.papeis || r.papeis.indexOf(papel()) >= 0) && (!r.so || r.so()); });
  };
  var roteiro = function (id) { return (window.GUIA_ROTEIROS || []).filter(function (r) { return r.id === id; })[0]; };

  function montar() {
    botao = document.createElement('button');
    botao.id = 'guia-abrir'; botao.type = 'button'; botao.title = 'Orientação guiada'; botao.setAttribute('aria-label', 'Orientação guiada');
    botao.innerHTML = '<span aria-hidden="true">🧭</span><span class="guia-rotulo">Orientação guiada</span>';
    botao.addEventListener('click', abrirMenu);
    document.body.appendChild(botao);

    raiz = document.createElement('div'); raiz.id = 'guia-raiz'; raiz.hidden = true;
    foco = document.createElement('div'); foco.id = 'guia-foco';
    seta = document.createElement('div'); seta.id = 'guia-seta'; seta.innerHTML = SETA;
    card = document.createElement('div'); card.id = 'guia-card'; card.className = 'baixo'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-live', 'polite');
    raiz.appendChild(foco); raiz.appendChild(seta); raiz.appendChild(card);
    document.body.appendChild(raiz);

    menuRaiz = document.createElement('div'); menuRaiz.id = 'guia-menu-raiz'; menuRaiz.hidden = true;
    menu = document.createElement('div'); menu.id = 'guia-menu'; menu.setAttribute('role', 'dialog');
    menuRaiz.appendChild(menu); document.body.appendChild(menuRaiz);

    menu.addEventListener('click', function (e) {
      var op = e.target.closest('.guia-op'); if (op) { iniciar(op.dataset.tour); return; }
      if (e.target.closest('.guia-x')) fecharMenu();
    });
    card.addEventListener('click', function (e) {
      var b = e.target.closest('[data-g]'); if (!b) return;
      var g = b.dataset.g, info = S.tour ? passoAtual() : null;
      if (g === 'proximo' && info && info.p) {
        if (info.p.exige && !info.p.exige()) { S.aviso = info.p.id; ultimoHTML = ''; }
        else { S.ack[info.p.id] = true; S.aviso = null; salvar(); ultimoHTML = ''; }
      } else if (g === 'menu') { encerrar(); abrirMenu(); }
      else if (g === 'fechar') encerrar();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (S.aberto) fecharMenu(); else if (S.tour) encerrar(); } });
  }

  function abrirMenu() {
    var lista = roteiros();
    menu.innerHTML = '<div class="guia-topo"><h2>Orientação guiada</h2><button type="button" class="guia-x" aria-label="Fechar">×</button></div>' +
      '<p class="sub">' + (window.GUIA_SUB || 'O que você quer aprender agora? Eu te mostro passo a passo, com uma seta.') + '</p>' +
      (lista.length ? lista.map(function (m) { return '<button type="button" class="guia-op" data-tour="' + m.id + '"><span class="i">' + m.i + '</span><span><b>' + m.t + '</b><small>' + m.s + '</small></span></button>'; }).join('')
        : '<p class="sub">Ainda não há roteiros para o seu acesso nesta tela.</p>');
    S.aberto = true; menuRaiz.hidden = false; botao.classList.remove('guia-ver'); raiz.hidden = true;
  }
  function fecharMenu() { S.aberto = false; menuRaiz.hidden = true; }
  function iniciar(id) {
    fecharMenu(); S.tour = id; S.ack = {}; S.aviso = null; S.ultimoId = null; ultimoHTML = '';
    var r = roteiro(id); if (r && r.aoIniciar) try { r.aoIniciar(); } catch (e) {}
    salvar(); raiz.hidden = false;
  }
  function encerrar() { S.tour = null; S.ack = {}; salvar(); raiz.hidden = true; ultimoHTML = ''; }
  function salvar() { guarda('guia_bia_' + location.pathname, S.tour ? JSON.stringify({ tour: S.tour, ack: S.ack }) : null); }

  /* ---------- passo da vez ---------- */
  function resolver(p) {
    if (!p) return null;
    var s = typeof p.alvo === 'function' ? p.alvo() : p.alvo;
    if (s && typeof s !== 'string') return s;
    if (!s) return null;
    var lista = s.split('||');                       // "a || b": o primeiro que estiver visível
    for (var i = 0; i < lista.length; i++) { var el = $(lista[i].trim()); if (visivel(el)) return el; }
    return null;
  }
  function passoAtual() {
    var r = roteiro(S.tour); if (!r) return { p: null, n: 0, total: 0 };
    var todos = r.passos().filter(function (p) { return !p.so || p.so(); });
    for (var i = 0; i < todos.length; i++) {
      var p = todos[i];
      if (S.ack[p.id]) continue;
      if (p.quando && !p.quando()) continue;          // conta no total, mas só vale quando a situação existir (ex.: janela aberta)
      if (p.feito && p.feito()) { if (p.fixo) { S.ack[p.id] = true; salvar(); } continue; }
      return { p: p, n: i + 1, total: todos.length };
    }
    return { p: null, n: todos.length, total: todos.length };
  }
  var txt = function (v) { return typeof v === 'function' ? v() : v; };

  function desenharCartao(info) {
    var r = roteiro(S.tour) || {};
    var topo = info.p ? 'Passo ' + info.n + ' de ' + info.total : 'Concluído';
    var t = info.p ? txt(info.p.texto) : (txt(r.fim) || 'Pronto! 🎉');
    if (info.p && info.p.exige && S.aviso === info.p.id && !info.p.exige()) t += '<br><span class="guia-erro">⚠ ' + info.p.exigeMsg + '</span>';
    var onde = info.p ? txt(info.p.onde) : txt(r.ondeFim);
    var bts = '';
    if (info.p) {
      if (info.p.manual) bts += '<button type="button" class="guia-btn" data-g="proximo">' + (info.p.manualT || 'Próximo') + '</button>';
      bts += '<button type="button" class="guia-btn fraco" data-g="menu">Outro assunto</button>';
    } else {
      bts += '<button type="button" class="guia-btn" data-g="menu">Voltar ao menu</button><button type="button" class="guia-btn fraco" data-g="fechar">Fechar</button>';
    }
    var html = '<div class="guia-topo"><span class="guia-passo">' + topo + '</span><button type="button" class="guia-x" data-g="fechar" aria-label="Fechar a orientação">×</button></div>' +
      '<p class="guia-txt">' + t + '</p>' + (onde ? '<p class="guia-onde">' + onde + '</p>' : '') + '<div class="guia-acoes">' + bts + '</div>';
    if (html !== ultimoHTML) { card.innerHTML = html; ultimoHTML = html; }
  }

  function posicionar(el, centro, baixo) {
    if (!el || centro || !visivel(el)) { foco.className = 'sem'; seta.className = 'sem'; card.className = 'baixo'; return; }
    var r = el.getBoundingClientRect(), pad = 6, W = window.innerWidth, H = window.innerHeight;
    foco.className = '';
    foco.style.left = (r.left - pad) + 'px'; foco.style.top = (r.top - pad) + 'px';
    foco.style.width = (r.width + pad * 2) + 'px'; foco.style.height = (r.height + pad * 2) + 'px';
    var acima = !baixo && r.top - pad - 50 >= 8;
    seta.className = acima ? '' : 'sobe';
    seta.style.left = Math.max(6, Math.min(W - 52, r.left + r.width / 2 - 23)) + 'px';
    seta.style.top = (acima ? r.top - pad - 50 : r.bottom + pad + 4) + 'px';
    card.className = (r.top + r.height / 2 > H * 0.55) ? 'cima' : 'baixo';
  }
  function passarPara(el, id) {
    var agora = Date.now(), rr = el && el.getBoundingClientRect();
    var fora = rr && (rr.bottom < 70 || rr.top > window.innerHeight - 160);
    if (el && visivel(el) && (id !== S.ultimoId || (fora && agora - S.ultimoScroll > 1200))) {
      try { el.scrollIntoView({ block: 'center', behavior: id !== S.ultimoId ? 'smooth' : 'auto' }); } catch (e) { el.scrollIntoView(); }
      S.ultimoScroll = agora;
    }
    S.ultimoId = id;
  }

  /* janelas (<dialog>) abertas ficam por cima de tudo: a orientação entra dentro delas para continuar visível */
  function lugarCerto() {
    var dlg = $('dialog[open]'), alvo = dlg || document.body;
    if (raiz.parentNode !== alvo) alvo.appendChild(raiz);
    if (menuRaiz.parentNode !== alvo) alvo.appendChild(menuRaiz);
  }

  function laco() {
    if (!botao) return;
    lugarCerto();
    var pode = pronta() && roteiros().length > 0;
    botao.classList.toggle('guia-ver', !!(pode && !S.aberto && !S.tour && !$('dialog[open]')));
    if (!S.tour || !pronta()) { raiz.hidden = true; return; }
    raiz.hidden = false;
    var info = passoAtual();
    desenharCartao(info);
    var el = resolver(info.p);
    var centro = !info.p || !!info.p.centro || !el;
    if (info.p && !centro) passarPara(el, info.p.id);
    posicionar(el, centro, info.p && info.p.setaBaixo);
  }

  var comecar = function () {
    montar();
    try { var s = JSON.parse(guarda('guia_bia_' + location.pathname) || 'null'); if (s && s.tour) { S.tour = s.tour; S.ack = s.ack || {}; } } catch (e) {}
    setInterval(laco, 150);
    window.addEventListener('scroll', laco, { passive: true });
    window.addEventListener('resize', laco);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', comecar); else comecar();
})();
