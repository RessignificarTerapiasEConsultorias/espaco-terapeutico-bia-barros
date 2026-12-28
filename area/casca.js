/* Casca da área restrita (Fase A · organização, Fase B · cores da Bia).
   - Computador: menu à esquerda, por grupos (Início, Atendimento, Gráfica e vendas, Financeiro, Equipe, Só a Bia, Ajustes).
   - Celular: barra embaixo (Hoje · Agenda · + · Vendas · Menu); o + abre as tarefas do dia; "Menu" abre o menu inteiro.
   - Tema Dia (padrão) ou Noite, lembrado em cada aparelho. Olho que esconde os valores.
   Cada pessoa só vê no menu o que o papel dela permite (as regras do banco continuam sendo quem bloqueia de verdade).
   Sem importar Firebase: quem chama passa as ações de sair. */

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ler = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } };

/* tema: aplica já, antes de desenhar (Dia é o padrão no balcão) */
export const TEMA = ler("tema", "dia") === "noite" ? "noite" : "dia";
document.documentElement.dataset.tema = TEMA;

export const NOMES = {
  "contatobiabarros.biabarros@gmail.com": "Bia",
  "robertowa2010@gmail.com": "Roberto",
  "mauriciopinho@live.com": "Maurício",
  "atendimentobiabarros@gmail.com": "Michelle"
};
const EQ = ["admin", "consultor", "recepcao"];
const DRE = ["admin", "consultor", "recepcao", "financeiro"];
const DRE_COMPLETO = ["admin", "consultor", "financeiro"];
const TODOS = ["admin", "consultor", "recepcao", "financeiro", "pendente", "consulta"];
const VER = ["admin", "consultor", "recepcao", "consulta"];          // Clientes e Vendas: a "consulta" (Daniel) só vê
const RECIBO = ["admin", "consultor", "recepcao", "financeiro", "pendente"];
const BC = ["admin", "consultor"];

/* Pasta do Google Drive do Espaço (arquivos da equipe). Cole aqui o link da pasta (https://drive.google.com/drive/folders/...).
   Vazio = aparece no menu como "falta o link". Abre no Google Drive: só entra quem a Bia compartilhou a pasta. */
const PASTA_DRIVE = "";

/* [ícone, nome, endereço, papéis, aviso] — sem endereço = ainda não existe (aparece apagado com o aviso) */
const MENU = [
  ["Início", [["🏠", "O meu dia", "./", TODOS]]],
  ["Atendimento", [["📅", "Agenda", "agenda.html", EQ], ["👥", "Clientes", "clientes.html", VER], ["📝", "Contratos", "contratos.html", BC], ["💳", "Cobranças", "cobrancas.html", DRE_COMPLETO]]],
  ["Gráfica e vendas", [["🖨️", "Vendas", "vendas.html", VER], ["🧾", "Recibo", "recibo.html", RECIBO]]],
  ["Financeiro", [["➕", "Lançamentos", "dre.html?aba=lancar", DRE], ["📌", "A pagar e receber", "dre.html?aba=contas-pr", DRE], ["📊", "DRE do ano", "dre.html?aba=dre", DRE],
    ["📈", "Painel e leituras", "dre.html?aba=painel", DRE], ["🏡", "Finanças da casa", "dre.html?livro=casa", DRE_COMPLETO]]],
  ["Equipe", [["📁", "Arquivos (Google Drive)", PASTA_DRIVE, EQ, "falta o link da pasta"], ["🧭", "Guia do sistema", "guia.html", TODOS]]],
  ["Só a Bia", [["🌿", "Clínica Automatizada", "clinica.html", ["admin"]], ["🔒", "Resultados dos testes", "", ["admin"], "em breve"]]],
  ["Ajustes", [["⚙️", "Plano de contas", "dre.html?aba=plano", BC], ["🏷️", "Preços da gráfica", "precos.html", BC], ["🔑", "Pessoas e acessos", "", BC, "em breve"]]]
];

/* atalhos do + (celular) e o botão principal de cada um */
export function acoesDe(papel) {
  const a = [];
  if (EQ.includes(papel)) a.push(["📅", "Agendar atendimento", "agenda.html?novo=1"], ["🖨️", "Nova venda da gráfica", "vendas.html"]);
  if (DRE.includes(papel)) a.push(["➕", "Lançar despesa", "dre.html?aba=lancar"]);
  if (EQ.includes(papel)) a.push(["👤", "Cadastrar cliente", "clientes.html?novo=1"]);
  return a;
}

/* qual item do menu é a tela aberta (no financeiro, depende da aba) */
function atual(href) {
  if (!href) return false;
  const [arq, qs] = href.split("?");
  const p = location.pathname, aqui = p.endsWith("/" + arq) || (arq === "./" && (/\/area\/?$/.test(p) || p.endsWith("/index.html")));
  if (!aqui) return false;
  const ps = new URLSearchParams(location.search), pq = new URLSearchParams(qs || "");
  if (arq === "dre.html") {
    if (pq.get("livro") === "casa") return ps.get("livro") === "casa";
    if (ps.get("livro") === "casa") return false;
    const ab = document.querySelector(".aba.ativo[data-aba]");
    return (ab ? ab.dataset.aba : ps.get("aba") || "lancar") === pq.get("aba");
  }
  return true;
}

const OLHO = (oculto) => oculto
  ? '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M2 12s3.6-7 10-7c2 0 3.8.7 5.2 1.6M22 12s-3.6 7-10 7c-2 0-3.8-.7-5.2-1.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 21L21 3" stroke="currentColor" stroke-width="2"/></svg>'
  : '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

/* monta a casca. op = { papel, email, nome, oculto, sair(), sairTodos(), trocarSenha() } */
export function montarCasca(op) {
  if (document.getElementById("casca-menu")) return;
  const papel = op.papel || "pendente";
  const grupos = MENU.map(([g, itens]) => [g, itens.filter((i) => i[3].includes(papel))]).filter(([, it]) => it.length);
  const PAPEL = { admin: "Bia · administradora", consultor: "Consultoria", recepcao: "Recepção", financeiro: "Financeiro", consulta: "Consulta (clientes e gráfica)", pendente: "Acesso em configuração" };

  const menu = document.createElement("aside");
  menu.id = "casca-menu"; menu.setAttribute("aria-label", "Menu");
  menu.innerHTML =
    '<a class="cm-marca" href="./"><img src="../img/logo-espaco.png" alt="" width="38" height="39"><b>Espaço Terapêutico<br>Bia Barros</b></a>' +
    '<nav class="cm-nav">' + grupos.map(([g, it]) => '<p class="cm-g">' + esc(g) + "</p>" + it.map(([ic, n, href, , aviso]) => href
      ? '<a class="cm-i" href="' + href + '" data-href="' + href + '"' + (/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : "") + '><span class="cm-ic" aria-hidden="true">' + ic + "</span>" + esc(n) + "</a>"
      : '<span class="cm-i apagado" title="' + esc(aviso || "") + '"><span class="cm-ic" aria-hidden="true">' + ic + "</span>" + esc(n) + '<em>' + esc(aviso || "") + "</em></span>").join("")).join("") + "</nav>" +
    '<div class="cm-pe"><div class="cm-quem"><b>' + esc(op.nome || op.email || "") + "</b><small>" + esc(PAPEL[papel] || "") + "</small></div>" +
      '<div class="cm-bts"><button type="button" class="cm-bt" id="cascaOlho" aria-pressed="' + !!op.oculto + '">' + OLHO(op.oculto) + "<span>" + (op.oculto ? "Mostrar valores" : "Ocultar valores") + "</span></button>" +
      '<button type="button" class="cm-bt" id="cascaTema">' + (TEMA === "noite" ? "☀ Dia" : "☾ Noite") + "</button></div>" +
      '<div class="cm-links">' + (op.trocarSenha ? '<button type="button" class="cm-link" id="cascaSenha">Trocar senha</button>' : "") +
      '<button type="button" class="cm-link" id="cascaSair">Sair</button><button type="button" class="cm-link" id="cascaSairTodos">Sair de todos os aparelhos</button></div></div>';

  const topo = document.createElement("header");
  topo.id = "casca-topo";
  topo.innerHTML = '<a class="cm-marca" href="./"><img src="../img/logo-espaco.png" alt="" width="30" height="31"><b>Espaço Bia Barros</b></a>' +
    '<button type="button" class="cm-bt redondo" id="cascaOlho2" aria-label="' + (op.oculto ? "Mostrar valores" : "Ocultar valores") + '">' + OLHO(op.oculto) + "</button>";

  const acoes = acoesDe(papel);
  const equipe = EQ.includes(papel);
  const barra = document.createElement("nav");
  barra.id = "casca-barra"; barra.setAttribute("aria-label", "Atalhos");
  const it = (ic, n, href) => '<a class="cb-i" href="' + href + '" data-href="' + href + '"><span aria-hidden="true">' + ic + "</span>" + n + "</a>";
  barra.innerHTML = it("🏠", "Hoje", "./") + (equipe ? it("📅", "Agenda", "agenda.html") : it("📌", "A pagar", "dre.html?aba=contas-pr")) +
    (acoes.length ? '<button type="button" class="cb-mais" id="cascaMais" aria-label="Novo: agendar, vender, lançar ou cadastrar">+</button>' : "<span></span>") +
    (equipe ? it("🖨️", "Vendas", "vendas.html") : it("📊", "DRE", "dre.html?aba=dre")) +
    '<button type="button" class="cb-i" id="cascaMenu"><span aria-hidden="true">☰</span>Menu</button>';

  const folha = document.createElement("div");
  folha.id = "casca-folha"; folha.hidden = true;
  folha.innerHTML = '<div class="cf-fundo" data-fechar-folha></div><div class="cf-caixa" role="dialog" aria-label="O que você quer fazer?"><p>O que você quer fazer?</p>' +
    acoes.map(([ic, n, href]) => '<a class="cf-op" href="' + href + '"><span aria-hidden="true">' + ic + "</span>" + esc(n) + "</a>").join("") +
    '<button type="button" class="cf-x" data-fechar-folha>Fechar</button></div>';

  document.body.classList.add("casca");
  document.body.prepend(topo);
  document.body.prepend(menu);
  document.body.append(barra, folha);
  const fundoMenu = document.createElement("div"); fundoMenu.id = "casca-fundo"; document.body.append(fundoMenu);

  const marcar = () => document.querySelectorAll("#casca-menu [data-href], #casca-barra [data-href]").forEach((a) => a.classList.toggle("at", atual(a.dataset.href)));
  marcar();
  document.addEventListener("click", (e) => { if (e.target.closest(".aba, .livros a")) setTimeout(marcar, 0); });

  const trocaOlho = () => {
    if (document.querySelector("dialog[open]") && !confirm("Trocar a visão dos valores recarrega a página. O que está aberto e não foi salvo se perde. Continuar?")) return;
    gravar("ocultarValores", op.oculto ? "0" : "1"); location.reload();
  };
  document.getElementById("cascaOlho").addEventListener("click", trocaOlho);
  document.getElementById("cascaOlho2").addEventListener("click", trocaOlho);
  document.getElementById("cascaTema").addEventListener("click", () => {
    const novo = document.documentElement.dataset.tema === "noite" ? "dia" : "noite";
    gravar("tema", novo); document.documentElement.dataset.tema = novo;
    document.getElementById("cascaTema").textContent = novo === "noite" ? "☀ Dia" : "☾ Noite";
  });
  document.getElementById("cascaSair").addEventListener("click", () => op.sair && op.sair());
  document.getElementById("cascaSairTodos").addEventListener("click", () => op.sairTodos && op.sairTodos());
  if (op.trocarSenha) document.getElementById("cascaSenha").addEventListener("click", () => { fecharMenu(); op.trocarSenha(); });

  const abrirMenu = () => document.body.classList.add("menu-aberto");
  const fecharMenu = () => document.body.classList.remove("menu-aberto");
  document.getElementById("cascaMenu").addEventListener("click", abrirMenu);
  fundoMenu.addEventListener("click", fecharMenu);
  const mais = document.getElementById("cascaMais");
  if (mais) mais.addEventListener("click", () => { folha.hidden = false; });
  folha.addEventListener("click", (e) => { if (e.target.closest("[data-fechar-folha]")) folha.hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { folha.hidden = true; fecharMenu(); } });

  /* atalhos do +: ?novo=1 abre o formulário da tela (Agendar, Cadastrar cliente) */
  if (new URLSearchParams(location.search).get("novo") === "1") {
    const tenta = (n) => { const b = document.getElementById("novo"); if (b && document.body.classList.contains("pronto")) b.click(); else if (n > 0) setTimeout(() => tenta(n - 1), 250); };
    setTimeout(() => tenta(20), 300);
  }
}
