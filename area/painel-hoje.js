/* Painel "Hoje" (primeira tela depois do login): o que a Bia e a equipe precisam ver de cara.
   - Agenda do dia em ordem, numerada, com os intervalos (como a "fichinha" que a Bia usava);
   - Gráfica: quanto vendeu hoje;
   - Entradas da semana e contas a pagar dos próximos 7 dias (só Bia, consultoria e Roberto).
   Cada pessoa só vê o que as regras do banco já deixam ver. Sem importar comum.js (o Painel inicia o Firebase sozinho). */
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const OCULTO = (() => { try { return localStorage.getItem("ocultarValores") === "1"; } catch (e) { return false; } })();
const moeda = (n) => OCULTO ? "R$ •••••" : (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const min = (h) => { const [a, b] = String(h || "0:0").split(":").map(Number); return a * 60 + b; };
const lerTudo = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));

function linhaSessao(i, n) {
  const resp = i.confResposta === "ok" ? "✅" : i.confResposta === "nao" ? "❌" : i.confResposta === "remarcar" ? "🔄" : i.status === "Confirmado" ? "✅" : "⏳";
  return '<li class="hj-sessao' + (i.status === "Realizado" ? " feito" : "") + '"><span class="hj-n">' + (i.tipo === "compromisso" ? "📌" : n + "º") + "</span>" +
    '<span class="hj-h">' + esc(i.hora) + "</span><span class=\"hj-q\"><b>" + esc(i.clienteNome || "—") + "</b><small>" +
    esc([i.servico, i.modalidade === "Online" || i.confModalidade === "Online" ? "online" : "", i.profissional].filter(Boolean).join(" · ")) + "</small></span>" +
    '<span class="hj-s" title="' + esc(i.status || "") + '">' + resp + "</span></li>";
}

export async function desenharHoje(el, db, papel) {
  if (!el) return;
  const hoje = iso(new Date());
  const ini = new Date(); ini.setDate(ini.getDate() - ((ini.getDay() + 6) % 7)); // segunda-feira
  const semana = iso(ini), daqui7 = iso(new Date(Date.now() + 7 * 864e5));
  const equipe = ["admin", "consultor", "recepcao"].includes(papel);
  const financeiro = ["admin", "consultor", "financeiro"].includes(papel);
  if (!equipe && !financeiro) return;
  const caixas = [];

  // 1) agenda do dia
  if (equipe) {
    try {
      const ag = (await lerTudo(query(collection(db, "agenda"), where("data", "==", hoje))))
        .filter((i) => i.status !== "Cancelado").sort((a, b) => a.hora.localeCompare(b.hora));
      let n = 0, html = "", fimAnt = null;
      ag.forEach((i) => {
        if (fimAnt !== null && min(i.hora) - fimAnt >= 15) html += '<li class="hj-int">☕ intervalo de ' + (min(i.hora) - fimAnt) + " min</li>";
        if (i.tipo !== "compromisso") n++;
        html += linhaSessao(i, n);
        fimAnt = Math.max(fimAnt || 0, min(i.hora) + (Number(i.duracao) || 50));
      });
      const conf = ag.filter((i) => i.status === "Confirmado").length, aguard = ag.filter((i) => i.tipo !== "compromisso" && i.status === "Agendado").length;
      caixas.push('<section class="hj-caixa hj-agenda"><h2>📅 Agenda de hoje</h2><p class="hj-sub">' +
        (n ? n + (n === 1 ? " atendimento" : " atendimentos") + " · " + conf + " confirmado(s)" + (aguard ? " · <b>" + aguard + " sem confirmar</b>" : "") : "Nenhum atendimento hoje.") +
        "</p>" + (html ? '<ol class="hj-lista">' + html + "</ol>" : "") + '<a class="hj-link" href="agenda.html">Abrir a Agenda →</a></section>');
    } catch (e) { /* sem acesso ou sem rede: não mostra */ }
  }

  // 2) gráfica hoje (a recepção só lê vendas que não são restritas)
  if (equipe) {
    try {
      const q = papel === "recepcao"
        ? query(collection(db, "vendas"), where("restrito", "==", false), where("data", "==", hoje))
        : query(collection(db, "vendas"), where("data", "==", hoje));
      const v = (await lerTudo(q)).filter((x) => x.status !== "cancelada" && x.tipo !== "Serviço");
      const tot = v.reduce((s, x) => s + (Number(x.total) || 0), 0);
      caixas.push('<section class="hj-caixa"><h2>🖨️ Gráfica hoje</h2><p class="hj-num">' + moeda(tot) + '</p><p class="hj-sub">' +
        (v.length ? v.length + (v.length === 1 ? " venda" : " vendas") : "Nenhuma venda ainda.") + '</p><a class="hj-link" href="vendas.html">Abrir Vendas →</a></section>');
    } catch (e) { /* idem */ }
  }

  // 3) entradas da semana e 4) contas a pagar (Bia, consultoria e Roberto)
  if (financeiro) {
    try {
      const [v, l] = await Promise.all([
        lerTudo(query(collection(db, "vendas"), where("data", ">=", semana), where("data", "<=", hoje))),
        lerTudo(query(collection(db, "lancamentos"), where("data", ">=", semana), where("data", "<=", hoje)))
      ]);
      const contas = await lerTudo(collection(db, "planoContas")).catch(() => []);
      const receita = new Set(contas.filter((c) => c.tipo === "receita").map((c) => c.id));
      const totV = v.filter((x) => x.status !== "cancelada").reduce((s, x) => s + (Number(x.total) || 0), 0);
      const totL = l.filter((x) => receita.has(x.contaId)).reduce((s, x) => s + (Number(x.valor) || 0), 0);
      caixas.push('<section class="hj-caixa"><h2>💰 Entradas da semana</h2><p class="hj-num">' + moeda(totV + totL) + '</p><p class="hj-sub">Desde segunda · vendas ' + moeda(totV) +
        (totL ? " · outros lançamentos " + moeda(totL) : "") + '</p><a class="hj-link" href="dre.html">Abrir o DRE →</a></section>');
    } catch (e) { /* idem */ }
    try {
      const pr = (await lerTudo(query(collection(db, "pagarReceber"), where("tipo", "==", "pagar"))))
        .filter((p) => p.status !== "pago" && p.status !== "cancelada" && p.vencimento && p.vencimento <= daqui7)
        .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
      const tot = pr.reduce((s, p) => s + (Number(p.valor) || 0), 0);
      const dm = (d) => d.slice(8, 10) + "/" + d.slice(5, 7);
      caixas.push('<section class="hj-caixa"><h2>📌 Contas a pagar (7 dias)</h2><p class="hj-num">' + moeda(tot) + "</p>" +
        (pr.length ? '<ul class="hj-contas">' + pr.slice(0, 6).map((p) => '<li class="' + (p.vencimento < hoje ? "atrasada" : "") + '"><span>' + esc(dm(p.vencimento)) + (p.vencimento < hoje ? " · atrasada" : "") +
          "</span><b>" + esc(p.descricao || "—") + "</b><span>" + moeda(p.valor) + "</span></li>").join("") + "</ul>" + (pr.length > 6 ? '<p class="hj-sub">e mais ' + (pr.length - 6) + "…</p>" : "")
          : '<p class="hj-sub">Nada vencendo nos próximos 7 dias.</p>') + '<a class="hj-link" href="dre.html">Abrir o DRE →</a></section>');
    } catch (e) { /* idem */ }
  }
  el.innerHTML = caixas.join("");
  el.hidden = !caixas.length;
}
