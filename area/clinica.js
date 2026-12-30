/* Clínica Automatizada (só a Bia): início, ficha do cliente e tela da sessão.
   Endereços: #/ (início) · #/c/{cliente}/{aba} (ficha) · #/s/{cliente}/{horário da Agenda} (sessão).
   Os clientes e os horários são os mesmos do sistema; aqui entram a anamnese, os registros, as ações e a evolução. */
import { auth, $, esc, exigirAcesso, hojeISO, somaDias, dataBonita, linkWhats, numeroCliente, primeiroNome, aviso, erroBanco } from "./comum.js?v=202612302036";
import { SERVICOS } from "./listas.js?v=202612302036";
import * as D from "./clinica-dados.js?v=202612302036";

const { user } = await exigirAcesso(["admin"], "Clínica Automatizada");
const tela = $("tela"), Dg = window.Diagonal;

/* ---------- utilidades ---------- */
const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const dm = (iso) => iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) : "";
const nota = (v) => String(Math.round(v * 10) / 10).replace(".", ",");
const temNota = (v) => typeof v === "number";
const quando = (h) => (h.data === hojeISO() ? "hoje" : h.data === somaDias(hojeISO(), 1) ? "amanhã" : dataBonita(h.data).replace(/\/\d{4}$/, "")) + (h.hora ? " às " + h.hora : "");
function idade(n) {
  if (!/^\d{4}-\d\d-\d\d$/.test(n || "")) return null;
  const h = hojeISO(); return Number(h.slice(0, 4)) - Number(n.slice(0, 4)) - (h.slice(5) < n.slice(5) ? 1 : 0);
}
const atendimento = (i) => i.tipo !== "compromisso" && i.clienteId && !["Cancelado", "Faltou", "Não vou"].includes(i.status) && !i.excluido;
/* para quem é a ficha: o que a Bia escolheu; senão, pela idade; senão, criança se tem responsável */
const publicoDe = (c, ficha) => (ficha && ficha.publico) || (idade(c.nascimento) === null ? (c.responsavel ? "crianca" : "adulto") : idade(c.nascimento) < 18 ? "crianca" : "adulto");
const quemRecebe = (c) => primeiroNome(c.responsavel || c.nome);
const iniciais = (n) => String(n || "").trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-Z]/.test(p)).map((p) => p[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join("").toUpperCase();
const vazio = (t) => '<p class="vazio">' + t + "</p>";

/* ---------- janela ---------- */
let aoEnviar = null;
function janela(titulo, corpo, botoes, enviar) {
  $("dlgTitulo").textContent = titulo; $("dlgCorpo").innerHTML = corpo; $("dlgMsg").textContent = "";
  $("dlgAcoes").innerHTML = '<span class="espaco"></span>' + botoes; aoEnviar = enviar;
  if (!$("dlg").open) $("dlg").showModal();
}
const fecharJanela = () => { if ($("dlg").open) $("dlg").close(); };
$("dlgForm").addEventListener("submit", async (e) => {
  e.preventDefault(); if (!aoEnviar) return;
  const b = $("dlgAcoes").querySelector("[type=submit]"); if (b) b.disabled = true;
  try { await aoEnviar(); } catch (err) { $("dlgMsg").textContent = erroBanco(err); }
  if (b) b.disabled = false;
});
$("dlg").addEventListener("click", (e) => { if (e.target.closest("[data-fechar]")) fecharJanela(); });

/* ---------- gravação automática do que está sendo digitado ----------
   Junta as mudanças e grava 1 segundo depois da última tecla. Se falhar, mantém na fila e tenta de novo. */
const fila = new Map();
function guardar(chave, gravar, mud) {
  const f = fila.get(chave) || { mud: {}, t: 0 }; Object.assign(f.mud, mud); f.gravar = gravar; fila.set(chave, f);
  clearTimeout(f.t); f.t = setTimeout(() => descarregar(chave), 1000); situacao("Salvando…");
}
async function descarregar(chave) {
  const f = fila.get(chave); if (!f) return true;
  if (f.indo) { await f.indo; return descarregar(chave); }
  clearTimeout(f.t); const mud = f.mud; f.mud = {};
  let ok = true;
  f.indo = f.gravar(mud).catch((e) => { ok = false; f.mud = { ...mud, ...f.mud }; f.erro = erroBanco(e); });
  await f.indo; f.indo = null;
  if (!ok) { situacao("⚠ Não salvou: " + f.erro + " Tentando de novo…", true); clearTimeout(f.t); f.t = setTimeout(() => descarregar(chave), 6000); return false; }
  if (Object.keys(f.mud).length) return descarregar(chave);
  fila.delete(chave); if (!fila.size) situacao("✓ Salvo às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
  return true;
}
const descarregarTudo = async () => (await Promise.all([...fila.keys()].map(descarregar))).every(Boolean);
function situacao(t, erro) { document.querySelectorAll("[data-salvo]").forEach((e) => { e.textContent = t; e.classList.toggle("erro", !!erro); }); }
window.addEventListener("beforeunload", (e) => { if (fila.size || (S.sessao && S.naSala)) { e.preventDefault(); e.returnValue = ""; } });

/* ---------- estado ---------- */
const S = { clientes: null, hoje: [], acoesAbertas: [], rota: null, d: null, parar: null, sessao: null, naSala: false, busca: "", soAtendimento: true, filtro: { p: "tudo", de: "", ate: "" }, abaS: "vivo", evo: "todas" };
const cliente = (id) => (S.clientes || []).find((c) => c.id === id);

function rotaAtual() {
  const p = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  if (p[0] === "c" && p[1]) return { t: "ficha", id: p[1], aba: ABAS.some((a) => a[0] === p[2]) ? p[2] : "resumo" };
  if (p[0] === "s" && p[1] && p[2]) return { t: "sessao", id: p[1], h: p[2] };
  return { t: "inicio" };
}
const ABAS = [["resumo", "Resumo"], ["anamnese", "Anamnese"], ["sessoes", "Sessões"], ["evolucao", "Evolução"], ["acoes", "Ações"]];

async function navegar() {
  const n = rotaAtual(), v = S.rota;
  if (v && v.t === "sessao" && S.naSala && !(n.t === "sessao" && n.h === v.h)) {
    if (!confirm("A chamada está aberta. Sair desta tela desliga a sua câmera. Sair mesmo assim?")) { history.replaceState(null, "", "#/s/" + v.id + "/" + v.h); return; }
    S.naSala = false;
  }
  descarregarTudo();
  const mesmo = v && n.id && v.id === n.id && S.d;
  S.rota = n; document.body.classList.toggle("em-sessao", n.t === "sessao");
  if (!(n.t === "sessao" && v && v.t === "sessao" && v.h === n.h)) { S.sessao = null; clearInterval(S.relogio); }
  if (!mesmo) {
    if (S.parar) { S.parar(); S.parar = null; } S.d = null;
    if (n.id) S.parar = D.ouvirCliente(n.id, (d) => { S.d = d; if (S.rota.id === n.id) chegou(); }, (e) => { tela.innerHTML = vazio(esc(erroBanco(e))); });
  }
  window.scrollTo(0, 0); desenhar();
}
/* chegou novidade do banco: não redesenha por cima de quem está digitando */
function chegou() {
  if (S.rota.t === "sessao" && S.sessao) return atualizarSessao();
  const e = document.activeElement, noTexto = e && e.id === "acTexto" && !e.value;   /* acabou de incluir uma ação com Enter */
  if (fila.size || (tela.contains(e) && !noTexto && e.type !== "checkbox" && /^(TEXTAREA|INPUT|SELECT)$/.test(e.tagName))) return;
  desenhar(); if (noTexto && $("acTexto")) $("acTexto").focus();
}
function desenhar() {
  if (!S.clientes) return;
  if (S.rota.t === "inicio") return inicio();
  if (!cliente(S.rota.id)) { tela.innerHTML = vazio('Cliente não encontrado. <a href="#/">Voltar ao início</a>'); return; }
  if (!S.d) { tela.innerHTML = vazio("Abrindo a ficha…"); return; }
  if (S.rota.t === "ficha") return ficha();
  return sessao();
}

/* ================= INÍCIO ================= */
function inicio() {
  const hoje = S.hoje.filter(atendimento).sort((a, b) => a.hora.localeCompare(b.hora)), venc = S.acoesAbertas.filter((a) => a.prazo && a.prazo < hojeISO() && cliente(a.clienteId));
  tela.innerHTML =
    '<div class="cabeca"><div><h1>Clínica Automatizada</h1><p class="ajuda">🔒 Só você vê esta parte: fichas, anotações e evolução.</p></div>' +
      '<button class="btn" type="button" data-ac="agora">+ Atender agora</button></div>' +
    '<div class="cl-duas"><section class="painel-caixa" id="clHoje"><h2>Sessões de hoje</h2>' +
      (hoje.length ? hoje.map((h) => { const c = cliente(h.clienteId) || { nome: h.clienteNome }; return '<div class="item cl-hoje"><span class="hora">' + esc(h.hora) + "<small>" + esc(h.duracao || 50) + ' min</small></span><span class="item-corpo"><b>' + esc(c.nome) + "</b><small>" + esc([h.servico, h.modalidade === "Online" ? "💻 online" : "presencial", h.status].filter(Boolean).join(" · ")) + '</small></span><span class="item-acoes"><a class="btn peq contorno" href="#/c/' + h.clienteId + '">Ficha</a><a class="btn peq" href="#/s/' + h.clienteId + "/" + h.id + '">' + (h.status === "Realizado" ? "Ver sessão" : "Iniciar sessão") + "</a></span></div>"; }).join("")
        : vazio('Nenhum atendimento hoje na Agenda. <a href="agenda.html">Abrir a Agenda</a>')) + "</section>" +
    '<section class="painel-caixa"><h2>Pede a sua atenção</h2>' + (venc.length ? '<ul class="hj-at">' + venc.slice(0, 6).map((a) => "<li><span>⏰</span><span><a href=\"#/c/" + a.clienteId + '/acoes">' + esc(cliente(a.clienteId).nome) + "</a>: " + esc(a.texto) + " <small>(era para " + dm(a.prazo) + ")</small></span></li>").join("") + "</ul>" + (venc.length > 6 ? '<p class="ajuda">e mais ' + (venc.length - 6) + "</p>" : "") : '<p class="ajuda">Nenhuma ação atrasada. 💚</p>') +
      '<p class="ajuda">' + S.acoesAbertas.length + (S.acoesAbertas.length === 1 ? " ação em aberto" : " ações em aberto") + " no total.</p></section></div>" +
    '<section class="cl-lista"><div class="cl-linha"><h2>Clientes</h2><label class="marcar"><input type="checkbox" id="soAt"' + (S.soAtendimento ? " checked" : "") + '> Só em atendimento</label></div>' +
      '<input type="search" id="buscaC" placeholder="Buscar por nome, apelido ou responsável" aria-label="Buscar cliente" value="' + esc(S.busca) + '"><div class="lista" id="listaC"></div></section>';
  listar();
}
function listar() {
  const b = semAcento(S.busca.trim());
  const l = S.clientes.filter((c) => b ? [c.nome, c.apelido, c.responsavel].some((x) => semAcento(x).includes(b)) : !S.soAtendimento || ["Em atendimento", "Agendado"].includes(c.status)).sort((x, y) => (x.nome || "").localeCompare(y.nome || "", "pt-BR"));
  $("listaC").innerHTML = l.length ? l.map((c) => { const i = idade(c.nascimento), ab = S.acoesAbertas.filter((a) => a.clienteId === c.id).length;
    return '<a class="item" href="#/c/' + c.id + '"><span class="cl-foto">' + esc(iniciais(c.nome)) + '</span><span class="item-corpo"><b>' + esc(c.nome) + "</b><small>" + esc([numeroCliente(c.numero), i === null ? "" : i + (i === 1 ? " ano" : " anos"), c.responsavel ? "resp.: " + c.responsavel : "", c.interesse].filter(Boolean).join(" · ")) + "</small></span>" + (ab ? '<span class="chip amarelo">' + ab + (ab === 1 ? " ação" : " ações") + "</span>" : "") + "</a>"; }).join("")
    : vazio(b ? "Ninguém encontrado com esse nome." : 'Nenhum cliente em atendimento. Tire a marca de “Só em atendimento” para ver todos, ou <a href="clientes.html?novo=1">cadastre um cliente</a>.');
}

/* ================= FICHA ================= */
function ficha() {
  const c = cliente(S.rota.id), d = S.d, a = S.rota.aba, i = idade(c.nascimento), prox = d.proximas[0], ab = d.acoes.filter((x) => !x.feita).length;
  tela.innerHTML = '<a class="cl-volta" href="#/">‹ Clínica</a><header class="cl-cab"><span class="cl-foto g">' + esc(iniciais(c.nome)) + "</span><div><h1>" + esc(c.nome) + '</h1><p class="ajuda">' +
    esc([numeroCliente(c.numero), i === null ? "" : i + (i === 1 ? " ano" : " anos"), c.responsavel ? "resp.: " + c.responsavel : "", d.sessoes.length + (d.sessoes.length === 1 ? " sessão" : " sessões")].filter(Boolean).join(" · ")) + '</p></div><span class="espaco"></span><div class="cl-acs">' +
    (prox ? '<a class="btn" id="btIniciar" href="#/s/' + c.id + "/" + prox.id + '">' + (prox.data === hojeISO() ? "Iniciar sessão" : "Preparar a sessão") + "</a>" : '<button class="btn" type="button" id="btIniciar" data-ac="agora">Atender agora</button>') +
    '<a class="btn contorno" href="agenda.html?cliente=' + encodeURIComponent(c.id) + '">Agendar</a></div></header>' +
    '<nav class="cl-abas" aria-label="Partes da ficha">' + ABAS.map((x) => '<a href="#/c/' + c.id + "/" + x[0] + '" data-aba-f="' + x[0] + '"' + (x[0] === a ? ' class="ativo" aria-current="page"' : "") + ">" + x[1] + (x[0] === "acoes" && ab ? " <i>" + ab + "</i>" : "") + "</a>").join("") + '<span class="cl-salvo" data-salvo></span></nav><div id="corpoF"></div>';
  ({ resumo: abaResumo, anamnese: abaAnamnese, sessoes: abaSessoes, evolucao: abaEvolucao, acoes: abaAcoes }[a])($("corpoF"), c, d);
}

/* as sessões com nota, no formato dos gráficos */
const paraGrafico = (l) => l.map((s) => ({ n: s.n, data: s.data, tema: (s.reg && s.reg.tema) || "", antes: s.reg && temNota(s.reg.antes) ? s.reg.antes : null, depois: s.reg && temNota(s.reg.depois) ? s.reg.depois : null }));
const comNota = (l) => l.some((s) => s.antes !== null || s.depois !== null);
const grafico = (l, w, h, f, tema) => Dg.sessoes(paraGrafico(l), { w, h, f, tema });
const LEGENDA = '<p class="cl-leg"><span class="l-che">Como chegou</span><span class="l-sai">Como saiu</span><span class="l-sobe">Saiu melhor</span><span class="l-desce">Saiu pior</span></p>';
const somaAcoes = (l) => Dg.somar(l.map((a) => ({ criada: a.criada, feita: a.feita })), hojeISO());
const largura = () => (tela.clientWidth < 620 ? [360, 250, 11] : [860, 300, 13]);

function abaResumo(el, c, d) {
  const ult = d.sessoes[d.sessoes.length - 1], prox = d.proximas[0], obj = d.ficha.objetivos || [], abertas = d.acoes.filter((x) => !x.feita), [w, h, f] = largura(), ns = d.sessoes.slice(-8);
  const mot = (d.ficha.anamnese || {}).motivo;
  el.innerHTML = '<div class="cl-duas"><div class="cl-col">' + cartaoOnline(c, d) +
    '<section class="painel-caixa"><h2>O caminho até aqui</h2>' + (comNota(paraGrafico(ns)) ? grafico(ns, w, h, f, false) + LEGENDA : '<p class="ajuda">O gráfico aparece quando você marcar, na sessão, como a pessoa chegou e como saiu.</p>') + "</section>" +
    '<section class="painel-caixa"><h2>Última sessão</h2>' + (ult ? cartaoSessao(ult, c, true) : '<p class="ajuda">Ainda não houve sessão.</p>') + "</section></div>" +
    '<div class="cl-col"><section class="painel-caixa"><h2>Próximo horário</h2><p>' + (prox ? "<b>" + esc(quando(prox)) + "</b><br>" + esc([prox.servico, prox.modalidade === "Online" ? "💻 online" : "presencial", prox.status].filter(Boolean).join(" · ")) : "Nada marcado.") + "</p></section>" +
    '<section class="painel-caixa"><h2>Motivo da procura</h2><p>' + (mot ? esc(mot) : '<span class="ajuda">Ainda não escrito.</span>') + '</p><a class="hj-link" href="#/c/' + c.id + '/anamnese">Abrir a anamnese →</a></section>' +
    '<section class="painel-caixa" id="objetivos"><h2>Objetivos</h2><p class="ajuda">👁 Aparecem na tela do cliente quando você projetar.</p>' + (obj.length ? '<ul class="cl-obj">' + obj.map((o, k) => "<li><span>" + esc(o) + '</span><button type="button" class="tirar" data-ac="tirar-obj" data-k="' + k + '" aria-label="Tirar">×</button></li>').join("") + "</ul>" : "") +
      '<form class="cl-add" data-form="objetivo"><input id="novoObj" maxlength="140" placeholder="Ex.: fazer a lição sem briga" aria-label="Novo objetivo"><button class="btn peq">Incluir</button></form></section>' +
    '<section class="painel-caixa"><h2>Ações em aberto</h2>' + (abertas.length ? abertas.slice(0, 4).map((x) => linhaAcao(x)).join("") : '<p class="ajuda">Nenhuma.</p>') + '<a class="hj-link" href="#/c/' + c.id + '/acoes">Ver as ações →</a></section>' +
    '<section class="painel-caixa"><h2>Mapas</h2><p class="ajuda">Teste de Travas e Travas em Família. Os resultados ficam na sua área de mapas, com o seu login de lá.</p><a class="btn peq contorno" target="_blank" rel="noopener" href="https://ressignificarterapiaseconsultorias.com/bia-barros/">Abrir os meus mapas</a></section></div></div>';
}

/* sessão online: o link da sala num lugar só */
function salaDe(h) { const s = h && h.reg && h.reg.sala; return s && s.codigo && (!s.expira || new Date(s.expira) > new Date()) ? s : null; }
const msgSala = (c, link) => "Oi, " + quemRecebe(c) + "! Aqui é a Bia. Para a " + (c.responsavel ? "sessão de " + primeiroNome(c.nome) : "nossa sessão") + " por vídeo, toque neste link e permita a câmera e o microfone: " + link;
const botoesLink = (c, link) => '<input class="cl-link" readonly value="' + esc(link) + '" aria-label="Link da sala"><div class="cl-acs"><button class="btn peq contorno" type="button" data-ac="copiar" data-t="' + esc(link) + '">Copiar link</button><a class="btn peq zap" target="_blank" rel="noopener" href="' + esc(linkWhats(c.whatsapp, msgSala(c, link)) || "https://wa.me/?text=" + encodeURIComponent(msgSala(c, link))) + '">Mandar no WhatsApp</a></div>';
function cartaoOnline(c, d) {
  const h = d.proximas[0]; if (!h || h.modalidade !== "Online") return "";
  const s = salaDe(h), perto = h.data <= somaDias(hojeISO(), 1);
  return '<section class="painel-caixa cl-online" id="cartaoOnline"><h2>💻 Sessão online · ' + esc(quando(h)) + "</h2>" + (s ? botoesLink(c, D.linkDaSala(s.codigo)) + '<p class="ajuda">' + esc(quemRecebe(c)) + " entra sem login. O link vale até " + new Date(s.expira).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + ".</p>"
    : perto ? '<button class="btn" type="button" data-ac="gerar-sala" data-h="' + h.id + '">Gerar o link da sala</button><p class="ajuda">O link aparece aqui, pronto para copiar ou mandar.</p>' : '<p class="ajuda">O link da sala pode ser gerado a partir da véspera.</p>') + "</section>";
}

/* anamnese: serve na ficha e dentro da sessão */
function camposAnamnese(c, d) {
  const pub = publicoDe(c, d.ficha), r = d.ficha.anamnese || {}; let feitas = 0, total = 0;
  const h = D.perguntas(pub).map((g) => { const n = g[1].filter((p) => r[p[0]]).length; feitas += n; total += g[1].length;
    return '<fieldset class="painel-caixa cl-grupo"><legend>' + esc(g[0]) + " <small>" + n + " de " + g[1].length + "</small></legend>" + g[1].map((p) => "<label>" + esc(p[1]) + '<textarea rows="2" maxlength="6000" data-an="' + p[0] + '">' + esc(r[p[0]] || "") + "</textarea></label>").join("") + "</fieldset>"; }).join("");
  return { h, feitas, total, pub };
}
function abaAnamnese(el, c, d) {
  const x = camposAnamnese(c, d);
  el.innerHTML = '<div class="cl-linha"><div class="alterna" id="publico"><button type="button" data-ac="publico" data-v="crianca"' + (x.pub === "crianca" ? ' class="ativo"' : "") + '>Criança ou adolescente</button><button type="button" data-ac="publico" data-v="adulto"' + (x.pub === "adulto" ? ' class="ativo"' : "") + '>Adulto ou idoso</button></div><p class="ajuda">' + x.feitas + " de " + x.total + " respondidas. Salva sozinho enquanto você escreve.</p></div>" + '<div class="cl-anam">' + x.h + "</div>";
}

function cartaoSessao(s, c, curto) {
  const r = s.reg || {}, tem = temNota(r.antes) || temNota(r.depois);
  return '<article class="cl-sess"><div class="cl-linha"><b>Sessão ' + s.n + " · " + esc(dataBonita(s.data, false)) + "</b>" + (tem ? '<span class="cl-notas">' + (temNota(r.antes) ? nota(r.antes) : "–") + " → " + (temNota(r.depois) ? nota(r.depois) : "–") + "</span>" : "") + "</div>" +
    (r.tema ? '<p class="cl-tema">' + esc(r.tema) + "</p>" : "") + (r.resumo ? "<p>" + esc(r.resumo) + "</p>" : "") + (r.notas ? '<p class="cl-priv">🔒 ' + esc(r.notas) + "</p>" : "") +
    (!s.reg ? '<p class="ajuda">Sessão da Agenda, ainda sem registro.</p>' : "") + '<a class="hj-link" href="#/s/' + c.id + "/" + s.id + '">' + (s.reg ? curto ? "Abrir o registro →" : "Abrir ou corrigir →" : "Escrever o registro →") + "</a></article>";
}
function abaSessoes(el, c, d) {
  const l = d.sessoes.slice().reverse();
  el.innerHTML = (d.proximas.length ? '<section class="painel-caixa"><h2>Marcadas</h2>' + d.proximas.slice(0, 6).map((h) => '<div class="cl-linha cl-marc"><span><b>' + esc(quando(h)) + "</b> · " + esc([h.servico, h.modalidade === "Online" ? "💻 online" : "", h.status].filter(Boolean).join(" · ")) + '</span><a class="hj-link" href="#/s/' + c.id + "/" + h.id + '">' + (h.data === hojeISO() ? "Iniciar" : "Preparar") + " →</a></div>").join("") + "</section>" : "") +
    '<section class="cl-tempo">' + (l.length ? l.map((s) => cartaoSessao(s, c)).join("") : vazio("Ainda não houve sessão.")) + "</section>" + (d.faltas ? '<p class="ajuda">Faltas: ' + d.faltas + ".</p>" : "");
}

/* evolução, com filtro por período */
function noPeriodo(l) {
  const f = S.filtro, h = hojeISO(), de = f.p === "30" ? somaDias(h, -30) : f.p === "90" ? somaDias(h, -90) : f.p === "ano" ? h.slice(0, 4) + "-01-01" : f.p === "datas" ? f.de : "", ate = f.p === "datas" ? f.ate : "";
  return l.filter((x) => (!de || x.data >= de) && (!ate || x.data <= ate) && (!/^\d{4}-\d\d$/.test(f.p) || x.data.startsWith(f.p)));
}
function abaEvolucao(el, c, d) {
  const meses = [...new Set(d.sessoes.map((s) => s.data.slice(0, 7)))].reverse(), l = noPeriodo(d.sessoes), g = paraGrafico(l), [w, h, f] = largura();
  const an = g.filter((x) => x.antes !== null), de = g.filter((x) => x.depois !== null), am = g.filter((x) => x.antes !== null && x.depois !== null), media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  const nomeMes = (m) => new Date(m + "-15T12:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" }), op = (v, t) => '<option value="' + v + '"' + (S.filtro.p === v ? " selected" : "") + ">" + t + "</option>";
  const kpi = (t, v, s) => "<div><small>" + t + "</small><b>" + v + "</b><small>" + s + "</small></div>";
  el.innerHTML = '<div class="cl-filtro"><label>Período<select id="fPer">' + op("tudo", "Desde o início") + op("30", "Últimos 30 dias") + op("90", "Últimos 3 meses") + op("ano", "Este ano") + meses.map((m) => op(m, nomeMes(m))).join("") + op("datas", "Escolher as datas") + "</select></label>" +
    (S.filtro.p === "datas" ? '<label>De<input type="date" id="fDe" value="' + esc(S.filtro.de) + '"></label><label>Até<input type="date" id="fAte" value="' + esc(S.filtro.ate) + '"></label>' : "") + "</div>" +
    (l.length ? '<div class="resumo-caixas quatro">' + kpi("Sessões", l.length, "no período") + kpi("Chegava com", an.length ? nota(an[0].antes) : "–", an.length ? "na sessão " + an[0].n : "sem nota") + kpi("Agora sai com", de.length ? nota(de[de.length - 1].depois) : "–", de.length ? "na sessão " + de[de.length - 1].n : "sem nota") + kpi("Mudança por sessão", am.length ? (media(am.map((x) => x.depois - x.antes)) >= 0 ? "+" : "") + nota(media(am.map((x) => x.depois - x.antes))) : "–", "em média") + "</div>" +
      '<section class="painel-caixa" id="grafEvo"><h2>Sessão a sessão</h2>' + (comNota(g) ? '<div class="cl-rola">' + grafico(l, Math.max(w, l.length * (w < 500 ? 62 : 84)), h + 40, f, true) + "</div>" + LEGENDA : '<p class="ajuda">Nenhuma nota marcada neste período.</p>') + "</section>" +
      '<section class="painel-caixa"><h2>Como entrou e como saiu</h2><ol class="cl-evo">' + l.slice().reverse().map((s) => { const r = s.reg || {}, dif = temNota(r.antes) && temNota(r.depois) ? r.depois - r.antes : null; return "<li><span><b>Sessão " + s.n + "</b><small>" + dm(s.data) + "</small></span><span>" + esc(r.tema || "Sem tema escrito") + '</span><span class="cl-notas ' + (dif > 0 ? "sobe" : dif < 0 ? "desce" : "") + '">' + (temNota(r.antes) ? nota(r.antes) : "–") + " → " + (temNota(r.depois) ? nota(r.depois) : "–") + "</span></li>"; }).join("") + "</ol></section>"
      : vazio("Nenhuma sessão neste período.")) +
    (d.acoes.length ? '<section class="painel-caixa"><h2>Ações combinadas e feitas</h2>' + Dg.acoes(somaAcoes(d.acoes), { w, h: h - 40, f }) + "</section>" : "") +
    '<p class="ajuda">As notas são a percepção da pessoa (ou da família) no dia. Servem para conversar sobre o caminho, não são diagnóstico.</p>';
}

/* ações */
function linhaAcao(a) {
  const atr = !a.feita && a.prazo && a.prazo < hojeISO();
  return '<div class="cl-acao' + (a.feita ? " feita" : "") + '"><input type="checkbox" data-acao="' + a.id + '"' + (a.feita ? " checked" : "") + ' aria-label="Feita: ' + esc(a.texto) + '"><span><b>' + esc(a.texto) + "</b><small" + (atr ? ' class="atrasada"' : "") + ">" + esc([a.quem, a.feita ? "feita em " + dm(a.feita) : a.prazo ? (atr ? "era para " : "até ") + dm(a.prazo) : "sem prazo"].filter(Boolean).join(" · ")) + '</small></span><button type="button" class="tirar" data-ac="apagar-acao" data-id="' + a.id + '" aria-label="Apagar">×</button></div>';
}
function formAcao(c) {
  const p = primeiroNome(c.nome), q = [p].concat(c.responsavel ? [primeiroNome(c.responsavel), "Família"] : []).concat(["Escola", "Bia"]);
  return '<form class="cl-nova" data-form="acao"><input id="acTexto" maxlength="200" placeholder="O que ficou combinado?" aria-label="O que ficou combinado"><select id="acQuem" aria-label="Quem faz">' + [...new Set(q)].map((x) => "<option>" + esc(x) + "</option>").join("") + '</select><input type="date" id="acPrazo" aria-label="Prazo" title="Prazo (opcional)"><button class="btn peq">Incluir</button></form>';
}
function blocosAcoes(d) {
  const a = d.acoes.filter((x) => !x.feita), f = d.acoes.filter((x) => x.feita).reverse();
  return '<h3 class="cl-h3">Em aberto <i>' + a.length + "</i></h3>" + (a.length ? a.map(linhaAcao).join("") : '<p class="ajuda">Nada em aberto.</p>') + (f.length ? '<h3 class="cl-h3">Feitas <i>' + f.length + "</i></h3>" + f.map(linhaAcao).join("") : "");
}
function abaAcoes(el, c, d) {
  const [w, h, f] = largura();
  el.innerHTML = '<section class="painel-caixa"><h2>Combinar uma ação</h2>' + formAcao(c) + '</section><section class="painel-caixa">' + blocosAcoes(d) + "</section>" +
    (d.acoes.length ? '<section class="painel-caixa"><h2>O andamento</h2>' + Dg.acoes(somaAcoes(d.acoes), { w, h: h - 40, f }) + "</section>" : "");
}

/* ================= SESSÃO ================= */
const ABAS_S = [["vivo", "Registro"], ["historico", "Histórico"], ["acoes", "Ações"], ["anamnese", "Anamnese"], ["projetar", "Projetar"]];
const horario = () => S.d.todas.find((h) => h.id === S.rota.h);
const online = (h) => h.modalidade === "Online";

function sessao() {
  const c = cliente(S.rota.id), h = horario();
  if (!h) { tela.innerHTML = vazio('Este horário não está mais na Agenda. <a href="#/c/' + c.id + '">Voltar para a ficha</a>'); return; }
  h.clienteId = c.id;
  const fechada = h.reg && h.reg.situacao === "encerrada", num = h.n || S.d.sessoes.length + 1;
  S.sessao = { h, num, inicio: (h.reg && h.reg.inicio) || 0, codigo: "" };
  tela.innerHTML = '<header class="cs-topo"><a class="cs-x" href="#/c/' + c.id + '" aria-label="Voltar para a ficha">‹</a><span class="cl-foto">' + esc(iniciais(c.nome)) + "</span><div class=\"cs-quem\"><b>" + esc(c.nome) + "</b><small>Sessão " + num + " · " + esc(quando(h)) + '</small></div><span class="espaco"></span><span class="cl-salvo" data-salvo></span>' +
    (fechada ? '<span class="chip cinza">Encerrada</span>' : '<span class="cs-tempo" id="csTempo"></span>') +
    '<button class="btn contorno" type="button" data-ac="projetar">🖥 Projetar</button>' + (fechada ? '<a class="btn" href="#/c/' + c.id + '/sessoes">Pronto</a>' : '<button class="btn" type="button" id="btEncerrar" data-ac="encerrar">Encerrar sessão</button>') + "</header>" +
    '<div class="cs-corpo' + (fechada ? " so" : "") + '">' + (fechada ? "" : '<section class="cs-palco" id="csPalco"></section>') + '<section class="cs-lado"><nav class="cl-abas" aria-label="Partes da sessão">' + ABAS_S.map((a) => '<button type="button" data-ac="aba-s" data-v="' + a[0] + '">' + a[1] + (a[0] === "acoes" ? ' <i id="nAc"></i>' : "") + "</button>").join("") + '</nav><div id="csAba"></div></section></div>';
  if (!fechada) { palco(); relogio(); clearInterval(S.relogio); S.relogio = setInterval(relogio, 1000); }
  abaSessao(S.abaS);
}
function relogio() {
  const e = $("csTempo"); if (!e || !S.sessao) return;
  if (!S.sessao.inicio) { if (!e.innerHTML) e.innerHTML = '<button class="btn contorno" type="button" data-ac="comecar">▶ Começar</button>'; return; }
  const s = Math.max(0, Math.floor((Date.now() - S.sessao.inicio) / 1000)), dur = S.sessao.h.duracao || 50, m = Math.floor(s / 60);
  if (m > 600) { e.textContent = ""; return; }
  e.innerHTML = "<b>" + String(m).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0") + "</b> <small>de " + dur + " min</small>"; e.classList.toggle("passou", m >= dur);
}
function comecar() { if (S.sessao.inicio) return; S.sessao.inicio = Date.now(); reg({ inicio: S.sessao.inicio, situacao: "aberta" }); $("csTempo").innerHTML = ""; relogio(); }
/* guarda no registro desta sessão */
const reg = (mud) => { const h = S.sessao.h; h.reg = { ...(h.reg || {}), ...mud }; guardar("s:" + h.id, (m) => D.gravarSessao(h, m), mud); passos(); };

/* lado esquerdo: a chamada (online) ou o roteiro (presencial) */
function palco() {
  const h = S.sessao.h, c = cliente(S.rota.id), s = salaDe(h), el = $("csPalco");
  const breve = '<p class="cs-breve"><span>⏺ Gravação <em>em breve</em></span><span>✍ Transcrição <em>em breve</em></span><span>✨ IA nos campos <em>em breve</em></span></p>';
  if (online(h) && s) {
    if (S.sessao.codigo !== s.codigo) {
      S.sessao.codigo = s.codigo;
      el.innerHTML = '<iframe id="csSala" title="Sala da sessão" allow="camera; microphone; display-capture; autoplay; fullscreen" src="../sala/?c=' + encodeURIComponent(s.codigo) + '&dentro=1"></iframe><div class="cs-pe"><p id="csGente" class="ajuda" role="status">Mande o link e entre na sala.</p>' + botoesLink(c, D.linkDaSala(s.codigo)) + breve + "</div>";
    }
    return;
  }
  el.innerHTML = '<div class="cs-pres">' + (online(h) ? '<h2>💻 Sessão online</h2><p>Gere o link, mande para ' + esc(quemRecebe(c)) + ' e a chamada abre aqui mesmo.</p><button class="btn" type="button" data-ac="gerar-sala" data-h="' + h.id + '">Gerar o link da sala</button>'
    : "<h2>Sessão presencial</h2><p>Use a tela para registrar enquanto conversa. Para mostrar os gráficos, toque em <b>Projetar</b> e leve a janela para a TV ou vire o notebook.</p>" + '<button class="btn contorno peq" type="button" data-ac="virar-online">Mudar para online</button>') +
    '<div class="cs-rot"><h3 class="cl-h3">Roteiro da sessão</h3><ol id="csPassos"></ol></div>' + breve + "</div>"; passos();
}
function passos() {
  const el = $("csPassos"); if (!el || !S.sessao) return;
  const r = S.sessao.h.reg || {}, comb = S.d.acoes.some((a) => a.agendaId === S.sessao.h.id);
  el.innerHTML = [["Como a pessoa chegou", temNota(r.antes)], ["O tema de hoje", !!r.tema], ["O que foi trabalhado", !!r.notas], ["O que ficou combinado", comb], ["Como a pessoa saiu", temNota(r.depois)], ["Resumo para o cliente", !!r.resumo]].map((p) => '<li class="' + (p[1] ? "ok" : "") + '">' + p[0] + "</li>").join("");
}

const escala = (campo, v) => '<div class="cs-escala" role="group" aria-label="' + (campo === "antes" ? "Como chegou" : "Como saiu") + '">' + Array.from({ length: 11 }, (_, n) => '<button type="button" data-ac="nota" data-c="' + campo + '" data-v="' + n + '"' + (v === n ? ' class="ativo" aria-pressed="true"' : "") + ">" + n + "</button>").join("") + "</div>";
function abaSessao(a) {
  S.abaS = a; const el = $("csAba"), c = cliente(S.rota.id), d = S.d, h = S.sessao.h, r = h.reg || {}, pri = esc(quemRecebe(c));
  document.querySelectorAll('[data-ac="aba-s"]').forEach((b) => { const at = b.dataset.v === a; b.classList.toggle("ativo", at); b.setAttribute("aria-pressed", at); });
  $("nAc").textContent = d.acoes.filter((x) => !x.feita).length || "";
  if (a === "vivo") {
    const criado = d.acoes.filter((x) => x.agendaId === h.id);
    el.innerHTML = '<div class="painel-caixa"><div><b class="cs-r">Como ' + esc(primeiroNome(c.nome)) + ' chegou hoje</b><small class="ajuda">0 muito mal, 10 muito bem</small>' + escala("antes", r.antes) + '</div><label>Quem deu a nota<select data-reg="notaPor">' + ["A própria pessoa", "O responsável", "Minha observação"].map((x) => "<option" + ((r.notaPor || (publicoDe(c, d.ficha) === "crianca" ? "O responsável" : "A própria pessoa")) === x ? " selected" : "") + ">" + x + "</option>").join("") + "</select></label>" +
      '<label>Tema de hoje<input data-reg="tema" maxlength="120" value="' + esc(r.tema || "") + '" placeholder="Ex.: a hora de desligar a tela"></label>' +
      '<label class="cs-priv">🔒 Anotações, só para você<textarea data-reg="notas" rows="6" maxlength="20000" placeholder="O que foi trabalhado, o que você percebeu, o que retomar na próxima">' + esc(r.notas || "") + "</textarea></label></div>" +
      '<div class="painel-caixa"><h2>Combinado para a próxima</h2>' + formAcao(c) + (criado.length ? criado.map(linhaAcao).join("") : "") + "</div>" +
      '<div class="painel-caixa"><div><b class="cs-r">Como ' + esc(primeiroNome(c.nome)) + " saiu</b>" + escala("depois", r.depois) + '</div><label>Resumo para ' + pri + ' <span class="cs-ve">👁 pode ser projetado e mandado</span><textarea data-reg="resumo" rows="4" maxlength="4000" placeholder="O que vocês viram hoje, em palavras simples">' + esc(r.resumo || "") + "</textarea></label></div>";
  } else if (a === "historico") {
    const l = d.sessoes.filter((s) => s.id !== h.id), g = l.slice(-12);
    el.innerHTML = '<div class="painel-caixa"><h2>Sessão a sessão</h2>' + (comNota(paraGrafico(g)) ? grafico(g, 560, 230, 12, false) + LEGENDA : '<p class="ajuda">Sem notas nas sessões anteriores.</p>') + "</div>" + (l.length ? l.slice().reverse().map((s) => cartaoSessao(s, c, true).replace(/<a class="hj-link".*?<\/a>/, "")).join("") : vazio("Esta é a primeira sessão."));
  } else if (a === "acoes") el.innerHTML = '<div class="painel-caixa">' + formAcao(c) + blocosAcoes(d) + "</div>" + (d.acoes.length ? '<div class="painel-caixa"><h2>O andamento</h2>' + Dg.acoes(somaAcoes(d.acoes), { w: 560, h: 220, f: 12 }) + "</div>" : "");
  else if (a === "anamnese") el.innerHTML = '<p class="ajuda">Salva sozinho enquanto você escreve.</p>' + camposAnamnese(c, d).h;
  else el.innerHTML = '<div class="painel-caixa"><h2>O que mostrar para ' + pri + '</h2><p class="ajuda">Abre uma janela separada. ' + (online(h) ? "Na sala, toque em <b>Mostrar tela</b> e escolha a guia <b>Sessão de " + esc(primeiroNome(c.nome)) + "</b>." : "Leve a janela para a TV ou vire o notebook.") + ' As suas anotações nunca aparecem lá.</p><div class="cs-cenas">' + CENAS.map((x) => '<button type="button" class="pilula' + (S.cena === x[0] ? " ativo" : "") + '" data-ac="cena" data-v="' + x[0] + '">' + x[1] + "</button>").join("") + "</div></div>";
}
/* novidade do banco durante a sessão: atualiza sem mexer no que está sendo escrito */
function atualizarSessao() {
  const h = horario(); if (!h) return; h.clienteId = S.rota.id;
  if (fila.has("s:" + h.id)) h.reg = { ...(h.reg || {}), ...(S.sessao.h.reg || {}) };
  S.sessao.h = h; if ($("csPalco") && online(h) && salaDe(h)) palco(); passos(); if ($("nAc")) $("nAc").textContent = S.d.acoes.filter((x) => !x.feita).length || "";
  const e = document.activeElement, digitando = $("csAba") && $("csAba").contains(e) && (/^(TEXTAREA|SELECT)$/.test(e.tagName) || (e.tagName === "INPUT" && e.type !== "checkbox" && e.id !== "acTexto"));
  if (!digitando && !fila.size) { const foco = e && e.id === "acTexto" && !e.value; abaSessao(S.abaS); if (foco && $("acTexto")) $("acTexto").focus(); }
  if (S.cena) mandarCena();
}

/* ---------- projeção: a tela do cliente (tela.html), noutra janela deste computador ---------- */
const CENAS = [["capa", "Boas-vindas"], ["sessoes", "Sessão a sessão"], ["acoes", "Ações"], ["objetivos", "Objetivos"], ["resumo", "Resumo de hoje"]];
const canal = "BroadcastChannel" in window ? new BroadcastChannel("clinica-tela") : null; let janelaTela = null;
/* só vai o que a pessoa pode ver: nunca as anotações, a anamnese ou o cadastro */
function mandarCena() {
  if (!canal || !S.d) return;
  if (!S.rota || S.rota.t !== "sessao" || !S.cena) return void canal.postMessage({ cena: "espera" });
  const c = cliente(S.rota.id), h = S.sessao && S.sessao.h, r = (h && h.reg) || {};
  const base = { cena: S.cena, nome: primeiroNome(c.nome), titulo: "Sessão de " + primeiroNome(c.nome), pe: "Sessão " + S.sessao.num + " · " + dataBonita(h.data, false) };
  if (S.cena === "sessoes") base.sessoes = paraGrafico(S.d.sessoes.map((s) => s.id === h.id ? h : s).slice(-14)).map((s, i, a) => ({ ...s, n: s.n || (i ? a[i - 1].n + 1 : 1) }));
  if (S.cena === "acoes") { base.soma = S.d.acoes.length ? somaAcoes(S.d.acoes) : null; base.abertas = S.d.acoes.filter((a) => !a.feita).map((a) => ({ t: a.texto, q: a.quem, p: a.prazo ? "até " + dm(a.prazo) : "" })); base.feitas = S.d.acoes.filter((a) => a.feita).reverse().map((a) => ({ t: a.texto })); }
  if (S.cena === "objetivos") base.objetivos = S.d.ficha.objetivos || [];
  if (S.cena === "resumo") { base.tema = r.tema || ""; base.resumo = r.resumo || ""; base.abertas = S.d.acoes.filter((a) => a.agendaId === h.id && !a.feita).map((a) => ({ t: a.texto, q: a.quem, p: a.prazo ? "até " + dm(a.prazo) : "" })); }
  canal.postMessage(base);
}
if (canal) canal.onmessage = (e) => { if (e.data && e.data.pronta) mandarCena(); };
function projetar(cena) {
  S.cena = cena || S.cena || "capa";
  if (!janelaTela || janelaTela.closed) janelaTela = window.open("tela.html", "clinica-tela", "width=1280,height=760");
  if (!janelaTela) aviso("O navegador bloqueou a janela. Permita as janelas deste site e toque de novo.", true);
  mandarCena(); abaSessao("projetar");
}

/* ---------- sala de vídeo ---------- */
const meuToken = () => auth.currentUser.getIdToken();
window.ClinicaSala = { token: meuToken };   /* a sala abre neste mesmo site, dentro da sessão: usa este login para reconhecer a Bia */
async function gerarSala(id, b) {
  const h = S.d.todas.find((x) => x.id === id), c = cliente(S.rota.id); h.clienteId = c.id;
  b.disabled = true; b.textContent = "Gerando…";
  const r = await D.pedirSala({ acao: "criar", horas: h.data > hojeISO() ? 48 : 24 }, await meuToken());
  if (!r.ok) { b.disabled = false; b.textContent = "Gerar o link da sala"; aviso(r.erro || "Não consegui criar a sala. Tente de novo.", true); return; }
  const mud = { sala: { codigo: r.codigo, expira: r.expira_em } };
  h.reg = { ...(h.reg || {}), ...mud };
  try { await D.gravarSessao(h, { ...mud, situacao: h.reg.situacao || "marcada" }); } catch (e) { aviso(erroBanco(e), true); }
  if (S.rota.t === "sessao") palco(); else desenhar();
}
window.addEventListener("message", (e) => {
  const f = $("csSala"); if (e.origin !== location.origin || !f || e.source !== f.contentWindow || !e.data || e.data.origem !== "sala" || !S.sessao) return;
  S.naSala = e.data.estado === "chamada"; if (S.naSala) comecar();
  const g = $("csGente"), p = quemRecebe(cliente(S.rota.id)); if (g) { g.textContent = S.naSala ? e.data.gente ? "● " + p + " está na sala." : "Esperando " + p + " entrar." : e.data.estado === "saiu" ? "Você saiu da chamada." : "Mande o link e entre na sala."; g.classList.toggle("ok", !!(S.naSala && e.data.gente)); }
});

/* ---------- encerrar ---------- */
function encerrar() {
  const h = S.sessao.h, r = h.reg || {}, c = cliente(S.rota.id);
  const falta = [["Como chegou", temNota(r.antes)], ["Tema", r.tema], ["Anotações", r.notas], ["Como saiu", temNota(r.depois)], ["Resumo para " + quemRecebe(c), r.resumo]].filter((x) => !x[1]).map((x) => x[0]);
  janela("Encerrar a sessão", (falta.length ? '<p class="aviso-pedido">Ainda em branco: ' + esc(falta.join(", ")) + ".</p>" : "<p>Está tudo preenchido. 💚</p>") + "<p>O registro fica guardado e pode ser corrigido depois. Na Agenda, o horário vira <b>Realizado</b>" + (S.sessao.codigo ? ", e o link da sala deixa de funcionar" : "") + ".</p>",
    '<button type="button" class="btn contorno" data-fechar>Voltar</button><button type="submit" class="btn">Encerrar</button>', async () => {
      const f = $("csSala");
      reg({ situacao: "encerrada", fim: Date.now(), ...(S.sessao.codigo ? { sala: null } : {}), ...(r.notaPor ? {} : { notaPor: publicoDe(c, S.d.ficha) === "crianca" ? "O responsável" : "A própria pessoa" }) });
      if (!(await descarregar("s:" + h.id))) { $("dlgMsg").textContent = "Não consegui salvar agora. Confira a internet e toque de novo."; return; }
      if (f) f.contentWindow.postMessage({ para: "sala", acao: "encerrar" }, location.origin);
      let agOk = true; if (!h.foraDaAgenda) try { await D.statusHorario(h.id, "Realizado", user); } catch (e) { agOk = false; }
      if (f) await new Promise((ok) => setTimeout(ok, 1200));
      S.naSala = false; S.cena = null; mandarCena(); const num = S.sessao.num;
      const comb = S.d.acoes.filter((a) => a.agendaId === h.id && !a.feita);
      const txt = "Oi, " + quemRecebe(c) + "! Aqui é a Bia. " + (r.resumo ? "Resumo da nossa sessão:\n\n" + r.resumo : "Obrigada pela sessão de hoje.") + (comb.length ? "\n\nO que ficou combinado:\n" + comb.map((a) => "• " + a.texto + (a.quem ? " (" + a.quem + ")" : "") + (a.prazo ? ", até " + dm(a.prazo) : "")).join("\n") : "");
      S.fim = { id: c.id };
      janela("Sessão " + num + " guardada", "<p>✓ O registro está na ficha de " + esc(primeiroNome(c.nome)) + ".</p>" + (agOk ? "" : '<p class="aviso-pedido">Só não consegui mudar o horário para Realizado: mude na Agenda.</p>') + (r.resumo || comb.length ? '<label>Mensagem para ' + esc(quemRecebe(c)) + ' (confira antes de mandar)<textarea id="msgFim" rows="7">' + esc(txt) + "</textarea></label>" : ""),
        (r.resumo || comb.length ? '<button type="button" class="btn zap" data-ac="mandar-resumo">Abrir no WhatsApp</button>' : "") + '<a class="btn contorno" href="agenda.html?cliente=' + encodeURIComponent(c.id) + '">Agendar a próxima</a><button type="submit" class="btn">Ver a evolução</button>', async () => { fecharJanela(); });
    });
}
$("dlg").addEventListener("close", () => { if (S.fim) { const id = S.fim.id; S.fim = null; location.hash = "#/c/" + id + "/evolucao"; } });

/* atender sem horário marcado: cria o horário de agora na Agenda e abre a sessão */
function atenderAgora() {
  const c = S.rota.id && cliente(S.rota.id), ag = new Date(), hora = String(ag.getHours()).padStart(2, "0") + ":" + String(ag.getMinutes()).padStart(2, "0");
  const rot = (x) => numeroCliente(x.numero) + " · " + x.nome, ops = (l, v) => l.map((x) => "<option" + (x === v ? " selected" : "") + ">" + esc(x) + "</option>").join("");
  janela("Atender agora", '<div class="grade-form">' + (c ? '<p class="largo"><b>' + esc(c.nome) + "</b></p>" : '<label class="largo">Cliente<input id="agCli" list="agLista" placeholder="Comece a digitar o nome" autocomplete="off"><datalist id="agLista">' + S.clientes.map((x) => '<option value="' + esc(rot(x)) + '">').join("") + "</datalist></label>") +
    '<label>Serviço<select id="agServ">' + ops(SERVICOS.filter((x) => !/Gráfica|Sublocação|Palestra/.test(x)), "Terapia") + '</select></label><label>Como vai ser<select id="agMod">' + ops(["Presencial", "Online"]) + '</select></label></div><p class="ajuda">Entra na Agenda de hoje, às ' + hora + ".</p>",
    '<button type="button" class="btn contorno" data-fechar>Cancelar</button><button type="submit" class="btn">Abrir a sessão</button>', async () => {
      const x = c || S.clientes.find((k) => rot(k) === $("agCli").value.trim()); if (!x) { $("dlgMsg").textContent = "Escolha um cliente da lista. Se for novo, cadastre primeiro em Clientes."; return; }
      const id = await D.criarHorario(x, { data: hojeISO(), hora, servico: $("agServ").value, modalidade: $("agMod").value }, user);
      fecharJanela(); location.hash = "#/s/" + x.id + "/" + id;
    });
}

/* ================= CLIQUES E CAMPOS ================= */
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-ac]"); if (!b) return; const a = b.dataset.ac;
  try {
    if (a === "agora") atenderAgora();
    else if (a === "aba-s") { if (await descarregarTudo()) abaSessao(b.dataset.v); }
    else if (a === "comecar") comecar();
    else if (a === "encerrar") encerrar();
    else if (a === "projetar") projetar();
    else if (a === "cena") projetar(b.dataset.v);
    else if (a === "gerar-sala") await gerarSala(b.dataset.h, b);
    else if (a === "virar-online") { S.sessao.h.modalidade = "Online"; palco(); await D.mudarModalidade(S.sessao.h.id, "Online", user); }
    else if (a === "nota") { const c = b.dataset.c, v = Number(b.dataset.v), tirar = (S.sessao.h.reg || {})[c] === v; reg({ [c]: tirar ? null : v }); b.parentNode.querySelectorAll("button").forEach((x) => { const at = x === b && !tirar; x.classList.toggle("ativo", at); x.setAttribute("aria-pressed", at); }); if (S.cena) mandarCena(); }
    else if (a === "publico") { await D.gravarFicha(S.rota.id, { publico: b.dataset.v }); S.d.ficha.publico = b.dataset.v; desenhar(); }
    else if (a === "tirar-obj") { const o = (S.d.ficha.objetivos || []).slice(); o.splice(Number(b.dataset.k), 1); await D.gravarFicha(S.rota.id, { objetivos: o }); }
    else if (a === "apagar-acao") { const x = S.d.acoes.find((k) => k.id === b.dataset.id); if (x && confirm("Apagar “" + x.texto + "”?")) await D.apagarAcao(x.id); }
    else if (a === "copiar") { try { await navigator.clipboard.writeText(b.dataset.t); b.textContent = "Copiado"; setTimeout(() => { b.textContent = "Copiar link"; }, 1800); } catch (e2) { const i = b.closest("section,.cs-pe").querySelector(".cl-link"); i.focus(); i.select(); aviso("Selecionei o link: copie."); } }
    else if (a === "mandar-resumo") window.open(linkWhats(cliente(S.rota.id).whatsapp, $("msgFim").value) || "https://wa.me/?text=" + encodeURIComponent($("msgFim").value), "_blank", "noopener");
  } catch (err) { aviso(erroBanco(err), true); }
});
tela.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "buscaC") { S.busca = t.value; listar(); }
  else if (t.dataset.an) { const k = t.dataset.an, id = S.rota.id; S.d.ficha.anamnese = { ...(S.d.ficha.anamnese || {}), [k]: t.value }; guardar("f:" + id, (m) => D.gravarFicha(id, { anamnese: m }), { [k]: t.value.trim() }); }
  else if (t.dataset.reg) reg({ [t.dataset.reg]: t.value });
});
tela.addEventListener("change", async (e) => {
  const t = e.target;
  try {
    if (t.id === "soAt") { S.soAtendimento = t.checked; listar(); }
    else if (t.id === "fPer") { S.filtro.p = t.value; if (t.value === "datas" && !S.filtro.ate) { S.filtro.ate = hojeISO(); S.filtro.de = somaDias(hojeISO(), -60); } desenhar(); }
    else if (t.id === "fDe" || t.id === "fAte") { S.filtro[t.id === "fDe" ? "de" : "ate"] = t.value; t.blur(); desenhar(); }
    else if (t.dataset.acao) await D.marcarAcao(t.dataset.acao, t.checked);
  } catch (err) { aviso(erroBanco(err), true); if (t.dataset.acao) t.checked = !t.checked; }
});
tela.addEventListener("submit", async (e) => {
  e.preventDefault(); const f = e.target.dataset.form;
  try {
    if (f === "objetivo") { const v = $("novoObj").value.trim(); if (v.length < 3) return; $("novoObj").value = ""; $("novoObj").blur(); await D.gravarFicha(S.rota.id, { objetivos: (S.d.ficha.objetivos || []).concat(v) }); }
    if (f === "acao") { const v = $("acTexto").value.trim(); if (v.length < 3) { $("acTexto").focus(); return; } const q = $("acQuem").value, p = $("acPrazo").value; $("acTexto").value = ""; await D.novaAcao(S.rota.id, v, q, p, S.rota.t === "sessao" ? S.rota.h : ""); }
  } catch (err) { aviso(erroBanco(err), true); }
});

/* ---------- começar ---------- */
window.addEventListener("hashchange", navegar);
const falhou = (e) => { tela.innerHTML = vazio(esc(erroBanco(e))); };
D.ouvirClientes((l) => { const primeira = !S.clientes; S.clientes = l; if (primeira) navegar(); else if (S.rota.t === "inicio" && $("listaC")) listar(); }, falhou);
D.ouvirAgendaDoDia(hojeISO(), (l) => { S.hoje = l; if (S.clientes && S.rota && S.rota.t === "inicio" && document.activeElement.id !== "buscaC") inicio(); }, () => {});
D.ouvirAcoesAbertas((l) => { S.acoesAbertas = l; if (S.clientes && S.rota && S.rota.t === "inicio" && document.activeElement.id !== "buscaC") inicio(); }, () => {});
