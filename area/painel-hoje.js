/* "O meu dia" (primeira tela depois do login): o que importa hoje, sem procurar.
   - Agenda do dia em ordem, numerada, com os intervalos e quem confirmou;
   - "Pede a sua atenção": quem não confirmou para amanhã, contas vencendo, cobranças atrasadas, aniversário de hoje;
   - números do dia: gráfica hoje, entradas da semana, contas a pagar dos 7 dias.
   Cada pessoa só vê o que as regras do banco já deixam ver (a Michelle não vê os números do financeiro).
   Sem importar comum.js (o Painel inicia o Firebase sozinho). */
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { aniversariantes, mensagemParabens, idadeQueFaz } from "./aniversarios.js?v=202612291358";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const OCULTO = (() => { try { return localStorage.getItem("ocultarValores") === "1"; } catch (e) { return false; } })();
const moeda = (n) => OCULTO ? "R$ •••••" : (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const min = (h) => { const [a, b] = String(h || "0:0").split(":").map(Number); return a * 60 + b; };
const lerTudo = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
const dm = (d) => d.slice(8, 10) + "/" + d.slice(5, 7);
const tenta = async (f, padrao) => { try { return await f(); } catch (e) { return padrao; } };

function linhaSessao(i, n) {
  const resp = i.confResposta === "ok" || i.status === "Confirmado" ? "✅" : i.confResposta === "nao" || i.status === "Não vou" ? "❌" : i.confResposta === "remarcar" ? "🔄" : i.status === "Realizado" ? "✔️" : "⏳";
  return '<li class="hj-sessao' + (i.status === "Realizado" ? " feito" : "") + '"><span class="hj-n">' + (i.tipo === "compromisso" ? "📌" : n + "º") + "</span>" +
    '<span class="hj-h">' + esc(i.hora) + '</span><span class="hj-q"><b>' + esc(i.clienteNome || "—") + "</b><small>" +
    esc([i.servico === "Compromisso" ? "" : i.servico, i.pacoteTexto, i.modalidade === "Online" || i.confModalidade === "Online" ? "online" : "presencial"].filter(Boolean).join(" · ")) + "</small></span>" +
    '<span class="hj-s" title="' + esc(i.status || "") + '">' + resp + "</span></li>";
}

export async function desenharHoje(el, db, papel) {
  if (!el) return;
  const hoje = iso(new Date()), amanha = iso(new Date(Date.now() + 864e5));
  const ini = new Date(); ini.setDate(ini.getDate() - ((ini.getDay() + 6) % 7)); // segunda-feira
  const semana = iso(ini), daqui7 = iso(new Date(Date.now() + 7 * 864e5));
  const equipe = ["admin", "consultor", "recepcao"].includes(papel);
  const financeiro = ["admin", "consultor", "financeiro"].includes(papel);
  if (!equipe && !financeiro) return;

  const [ag, agAmanha, clientes, vendasHoje, vSemana, lSemana, contas, pagar, receber] = await Promise.all([
    equipe ? tenta(() => lerTudo(query(collection(db, "agenda"), where("data", "==", hoje))), null) : null,
    equipe ? tenta(() => lerTudo(query(collection(db, "agenda"), where("data", "==", amanha))), []) : [],
    equipe ? tenta(() => lerTudo(collection(db, "clientes")), []) : [],
    equipe ? tenta(() => lerTudo(papel === "recepcao" ? query(collection(db, "vendas"), where("restrito", "==", false), where("data", "==", hoje))
      : query(collection(db, "vendas"), where("data", "==", hoje))), null) : null,
    financeiro ? tenta(() => lerTudo(query(collection(db, "vendas"), where("data", ">=", semana), where("data", "<=", hoje))), null) : null,
    financeiro ? tenta(() => lerTudo(query(collection(db, "lancamentos"), where("data", ">=", semana), where("data", "<=", hoje))), []) : [],
    financeiro ? tenta(() => lerTudo(collection(db, "planoContas")), []) : [],
    financeiro ? tenta(() => lerTudo(query(collection(db, "pagarReceber"), where("tipo", "==", "pagar"))), null) : null,
    financeiro ? tenta(() => lerTudo(query(collection(db, "pagarReceber"), where("tipo", "==", "receber"))), []) : []
  ]);
  const aberta = (p) => p.status !== "pago" && p.status !== "cancelada" && p.status !== "aguardando" && p.vencimento;
  const caixas = [];

  /* 1) agenda do dia */
  if (ag) {
    const lista = ag.filter((i) => i.status !== "Cancelado" && i.status !== "Não vou" && !i.excluido).sort((a, b) => a.hora.localeCompare(b.hora));
    let n = 0, html = "", fimAnt = null;
    lista.forEach((i) => {
      const gap = min(i.hora) - (fimAnt || 0);
      if (fimAnt !== null && gap >= 15) html += '<li class="hj-int">☕ intervalo de ' + (gap >= 60 ? Math.floor(gap / 60) + "h" + (gap % 60 ? String(gap % 60).padStart(2, "0") : "") : gap + " min") + "</li>";
      if (i.tipo !== "compromisso") n++;
      html += linhaSessao(i, n);
      fimAnt = Math.max(fimAnt || 0, min(i.hora) + (Number(i.duracao) || 50));
    });
    const at = lista.filter((i) => i.tipo !== "compromisso");
    const conf = at.filter((i) => i.status === "Confirmado").length, aguard = at.filter((i) => ["Agendado", "Remarcar"].includes(i.status) && !i.confResposta).length;
    const nao = at.filter((i) => i.confResposta === "nao").length;
    caixas.push('<section class="hj-caixa hj-agenda" id="hjAgenda"><h2>📅 Agenda de hoje</h2><p class="hj-sub">' +
      (n ? n + (n === 1 ? " atendimento" : " atendimentos") + " · " + conf + " confirmado(s)" + (aguard ? " · <b>" + aguard + " sem confirmar</b>" : "") + (nao ? " · " + nao + " avisou que não vem" : "") : "Nenhum atendimento hoje.") +
      "</p>" + (html ? '<ol class="hj-lista">' + html + "</ol>" : "") + '<a class="hj-link" href="agenda.html">Abrir a Agenda →</a></section>');
  }

  /* 2) pede a sua atenção + números */
  const itens = [];
  if (equipe) {
    const semResp = agAmanha.filter((i) => i.tipo !== "compromisso" && ["Agendado", "Remarcar"].includes(i.status) && !i.confResposta).length;
    if (semResp) itens.push(["⏳", semResp + (semResp === 1 ? " atendimento de amanhã ainda não confirmou" : " atendimentos de amanhã ainda não confirmaram") + ' · <a href="agenda.html">confirmar</a>']);
    aniversariantes(clientes, 0).forEach(({ c }) => {
      const wa = c.whatsapp ? mensagemParabens(c) : "", idade = idadeQueFaz(c.nascimento);
      itens.push(["🎂", "Aniversário hoje: <b>" + esc(c.nome) + "</b>" + (idade ? " (" + idade + " anos)" : "") + (wa ? ' · <a href="' + esc(wa) + '" target="_blank" rel="noopener">Parabéns no WhatsApp</a>' : "")]);
    });
  }
  if (pagar) {
    pagar.filter((p) => aberta(p) && p.vencimento <= amanha).sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 4).forEach((p) =>
      itens.push(["📌", esc(p.descricao || "Conta") + (p.vencimento < hoje ? ' <b class="hj-atras">atrasada desde ' + dm(p.vencimento) + "</b>" : p.vencimento === hoje ? " vence <b>hoje</b>" : " vence amanhã") + " · " + moeda(p.valor)]));
  }
  if (financeiro) {
    const atras = receber.filter((p) => aberta(p) && p.vencimento < hoje);
    if (atras.length) itens.push(["💳", atras.length + (atras.length === 1 ? " cobrança atrasada" : " cobranças atrasadas") + " · " + moeda(atras.reduce((s, p) => s + (Number(p.valor) || 0), 0)) + ' · <a href="cobrancas.html">ver</a>']);
  }
  const nums = [];
  if (vendasHoje) {
    const v = vendasHoje.filter((x) => x.status !== "cancelada" && x.tipo !== "Serviço");
    nums.push(['<a href="vendas.html">Gráfica hoje</a>', moeda(v.reduce((s, x) => s + (Number(x.total) || 0), 0)), v.length + (v.length === 1 ? " venda" : " vendas")]);
  }
  if (vSemana) {
    const receita = new Set(contas.filter((c) => c.tipo === "receita").map((c) => c.id));
    const totV = vSemana.filter((x) => x.status !== "cancelada").reduce((s, x) => s + (Number(x.total) || 0), 0);
    const totL = lSemana.filter((x) => receita.has(x.contaId)).reduce((s, x) => s + (Number(x.valor) || 0), 0);
    nums.push(['<a href="dre.html?aba=painel">Entradas da semana</a>', moeda(totV + totL), "desde segunda"]);
  }
  if (pagar) {
    const p7 = pagar.filter((p) => aberta(p) && p.vencimento <= daqui7);
    nums.push(['<a href="dre.html?aba=contas-pr">A pagar (7 dias)</a>', moeda(p7.reduce((s, p) => s + (Number(p.valor) || 0), 0)), p7.length + (p7.length === 1 ? " conta" : " contas")]);
  }
  caixas.push('<section class="hj-caixa hj-atencao" id="hjAtencao"><h2>⚠️ Pede a sua atenção</h2>' +
    (itens.length ? '<ul class="hj-at">' + itens.map(([ic, t]) => "<li><span>" + ic + "</span><span>" + t + "</span></li>").join("") + "</ul>" : '<p class="hj-sub">Tudo em dia por aqui. 💚</p>') +
    (nums.length ? '<div class="hj-nums" id="hjNumeros">' + nums.map(([t, v, s]) => '<div><span class="hj-sub">' + t + '</span><b class="hj-num">' + v + '</b><small class="hj-sub">' + s + "</small></div>").join("") + "</div>" : "") + "</section>");

  el.innerHTML = caixas.join("");
  el.hidden = !caixas.length;
}
