/* Cobranças: planos de cobrança por cliente, atrasados, próximos vencimentos, "Dar entrada", gráfico e resultado por cliente.
   As cobranças são as entradas a receber (coleção pagarReceber, tipo "receber"); os planos ficam em "planos". */
import { db, $, esc, exigirAcesso, hojeISO, somaDias, dataBonita, moeda, lerValor, numeroCliente, primeiroNome, linkWhats, aviso, erroBanco, OCULTO } from "./comum.js?v=202612291358";
import {
  collection, doc, onSnapshot, query, where, addDoc, updateDoc, writeBatch, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  darEntrada, desfazerEntrada, janelaEntrada, viraVenda, manterEmDia, datasDoPlano, valorDaCobranca, textoFrequencia, FREQUENCIAS, HORIZONTE_DIAS, MESES, somaMeses, encerrarPlano
} from "./entradas.js?v=202612291358";

const { user, papel } = await exigirAcesso(["admin", "consultor", "financeiro"], "Cobranças");
const completo = ["admin", "consultor", "financeiro"].includes(papel);
const parcial = !completo;   // Michelle: não vê contas restritas (empresas/NR-1)

let contas = [], contaMap = {}, clientes = [], planos = [], cobs = [], filtro = "atrasadas", grafico = null;
let carregou = { planos: false, cobs: false }, mantendo = false;

/* ---------- dados ---------- */
const filtroRestrito = (col) => parcial ? query(collection(db, col), where("restrito", "==", false)) : collection(db, col);
onSnapshot(collection(db, "planoContas"), (snap) => {
  contas = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.tipo === "receita" && c.ativo !== false && !(parcial && c.restrita))
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  contaMap = {}; contas.forEach((c) => { contaMap[c.id] = c; });
  $("pConta").innerHTML = contas.map((c) => '<option value="' + esc(c.id) + '">' + (c.restrita ? "🔒 " : "") + esc(c.nome) + "</option>").join("");
}, (e) => aviso(erroBanco(e), true));
onSnapshot(collection(db, "clientes"), (snap) => {
  clientes = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.excluido).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
  $("listaClientes").innerHTML = clientes.map((c) => '<option value="' + esc(numeroCliente(c.numero) + " · " + c.nome) + '">').join("");
  desenhar();
}, () => {});   // o Roberto não vê clientes: segue sem WhatsApp
onSnapshot(filtroRestrito("planos"), (snap) => {
  planos = snap.docs.map((d) => ({ id: d.id, ...d.data() })); carregou.planos = true; desenhar(); emDia();
}, (e) => aviso(erroBanco(e), true));
onSnapshot(filtroRestrito("pagarReceber"), (snap) => {
  cobs = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.tipo === "receber"); carregou.cobs = true; desenhar(); emDia();
}, (e) => aviso(erroBanco(e), true));

/* cria as cobranças que ainda não existem (planos sem fim vão gerando os próximos meses) */
async function emDia() {
  if (!carregou.planos || !carregou.cobs || mantendo) return;
  mantendo = true;
  try { const n = await manterEmDia(db, user, planos, cobs); if (n) aviso(n + (n > 1 ? " cobranças novas criadas" : " cobrança nova criada") + " pelos planos."); }
  catch (e) { aviso(erroBanco(e), true); }
  finally { mantendo = false; }
}

/* ---------- desenho ---------- */
const h = () => hojeISO();
const sm = (l) => Math.round(l.reduce((s, p) => s + Number(p.valor || 0), 0) * 100) / 100;
const abertas = () => cobs.filter((p) => p.status === "aberto" && p.vencimento);
const nomeDe = (p) => p.clienteNome || p.descricao;

function desenhar() {
  if (typeof desenharSemPlano === "function") try { desenharSemPlano(); } catch (e) { /* ainda carregando */ }
  const hoje = h(), mes = hoje.slice(0, 7), lim = somaDias(hoje, 30);
  const atr = abertas().filter((p) => p.vencimento < hoje);
  const pessoasAtr = new Set(atr.map((p) => p.clienteId || nomeDe(p))).size;
  $("kpis").innerHTML =
    '<div><small>Recebido no mês</small><b class="v-ent">' + moeda(sm(cobs.filter((p) => p.status === "pago" && (p.pagoEm || "").startsWith(mes)))) + "</b></div>" +
    '<div><small>Falta receber no mês</small><b>' + moeda(sm(abertas().filter((p) => p.vencimento.startsWith(mes) && p.vencimento >= hoje))) + "</b></div>" +
    '<div><small>Atrasado (' + pessoasAtr + (pessoasAtr === 1 ? " pessoa" : " pessoas") + ')</small><b class="' + (atr.length ? "v-sai" : "") + '">' + moeda(sm(atr)) + "</b></div>" +
    '<div><small>Próximos 30 dias</small><b>' + moeda(sm(abertas().filter((p) => p.vencimento >= hoje && p.vencimento <= lim))) + "</b></div>";
  desenharLista(); desenharAtrasados(); desenharPlanos(); desenharClientes(); desenharGrafico();
}

function desenharLista() {
  const hoje = h(), mes = hoje.slice(0, 7), lim = somaDias(hoje, 30), b = $("busca").value.trim().toLowerCase();
  let l = {
    atrasadas: abertas().filter((p) => p.vencimento < hoje),
    proximas: abertas().filter((p) => p.vencimento >= hoje && p.vencimento <= lim),
    mes: abertas().filter((p) => p.vencimento.startsWith(mes)),
    aguardando: cobs.filter((p) => p.status === "aguardando"),
    pagas: cobs.filter((p) => p.status === "pago" && (p.pagoEm || "").startsWith(mes)),
    abertas: cobs.filter((p) => p.status === "aberto" || p.status === "aguardando")
  }[filtro];
  if (b) l = l.filter((p) => (nomeDe(p) + " " + (p.servico || "") + " " + p.descricao).toLowerCase().includes(b));
  l.sort((x, y) => filtro === "pagas" ? (y.pagoEm || "").localeCompare(x.pagoEm || "") : (x.vencimento || "9").localeCompare(y.vencimento || "9") || nomeDe(x).localeCompare(nomeDe(y)));
  const vazio = { atrasadas: "Nenhuma cobrança atrasada. 🎉", proximas: "Nada vence nos próximos 30 dias.", mes: "Nada em aberto para este mês.",
    aguardando: "Ninguém aguardando.", pagas: "Nenhuma entrada neste mês ainda.", abertas: "Nenhuma cobrança em aberto." }[filtro];
  $("listaCob").innerHTML = l.length ? '<p class="ajuda peq">' + l.length + " · total " + moeda(sm(l)) + "</p>" + l.map((p) => {
    const atras = p.status === "aberto" && p.vencimento < hoje;
    const quando = p.status === "pago" ? "pago" : p.status === "aguardando" ? "aguardando" : atras ? "há " + nDias(diasEntre(p.vencimento, hoje)) : p.vencimento === hoje ? "hoje" : "vence";
    return '<div class="item pr-item' + (atras ? " vencido" : "") + (p.status === "pago" ? " pago" : "") + '">' +
      '<span class="hora">' + (p.status === "pago" ? esc(dataBonita(p.pagoEm, false).slice(0, 5)) : p.vencimento ? esc(dataBonita(p.vencimento, false).slice(0, 5)) : "⚠️") + "<small>" + quando + "</small></span>" +
      '<span class="item-corpo"><b>' + esc(nomeDe(p)) + "</b><small>" + esc([p.descricao, p.status === "pago" ? (p.forma || "") + (p.vendaId ? " · em Vendas" : "") : "", p.obs].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="item-acoes"><b class="valor ' + (p.status === "pago" ? "" : "v-ent") + '">' + moeda(p.valor) + "</b>" +
      (p.status === "pago"
        ? (completo ? '<button type="button" class="link" data-desfazer="' + esc(p.id) + '">Desfazer</button>' : "")
        : '<button type="button" class="btn peq" data-entrada="' + esc(p.id) + '">Dar entrada</button><button type="button" class="link" data-editar="' + esc(p.id) + '">Editar</button>') +
      "</span></div>";
  }).join("") : '<p class="vazio">' + vazio + "</p>";
}
const nDias = (n) => n + (n === 1 ? " dia" : " dias");
const diasEntre = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

function cliente(p) { return clientes.find((c) => c.id === p.clienteId); }
function desenharAtrasados() {
  const hoje = h(), grupos = {};
  abertas().filter((p) => p.vencimento < hoje).forEach((p) => { const k = p.clienteId || nomeDe(p); (grupos[k] = grupos[k] || []).push(p); });
  const l = Object.values(grupos).sort((a, b) => sm(b) - sm(a));
  $("listaAtrasados").innerHTML = l.length ? l.map((g) => {
    g.sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const c = cliente(g[0]), tel = c && (c.whatsapp || "");
    const txt = "Olá, " + primeiroNome(c ? c.nome : nomeDe(g[0])) + "! Tudo bem? Aqui é do Espaço Terapêutico Bia Barros. " +
      "Passando para lembrar " + (g.length > 1 ? "dos pagamentos em aberto: " + g.map((p) => (p.servico || p.descricao) + " de " + moeda(p.valor) + " (venceu em " + dataBonita(p.vencimento, false) + ")").join("; ") + "."
        : "do pagamento de " + (g[0].servico || g[0].descricao) + " de " + moeda(g[0].valor) + ", que venceu em " + dataBonita(g[0].vencimento, false) + ".") +
      " Se já pagou, pode desconsiderar. Qualquer dúvida, estamos à disposição!";
    const link = tel ? linkWhats(tel, txt) : "";
    return '<div class="item"><span class="item-corpo"><b>' + esc(nomeDe(g[0])) + "</b><small>" + g.length + (g.length > 1 ? " cobranças" : " cobrança") + " · desde " + esc(dataBonita(g[0].vencimento, false)) +
      " (" + nDias(diasEntre(g[0].vencimento, hoje)) + ")</small></span>" +
      '<span class="item-acoes"><b class="valor v-sai">' + moeda(sm(g)) + "</b>" +
      (link ? '<a class="btn peq zap" target="_blank" rel="noopener" href="' + esc(link) + '">WhatsApp</a>' : '<small class="peq">sem WhatsApp</small>') + "</span></div>";
  }).join("") : '<p class="vazio">Ninguém atrasado.</p>';
}

function proximaDo(pl) {
  const p = cobs.filter((x) => x.planoId === pl.id && x.status === "aberto").sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
  return p ? dataBonita(p.vencimento, false) + " · " + moeda(p.valor) : "—";
}
function desenharPlanos() {
  const ativos = planos.filter((p) => p.status === "ativo").sort((a, b) => a.clienteNome.localeCompare(b.clienteNome, "pt-BR"));
  const enc = planos.filter((p) => p.status !== "ativo");
  const linha = (pl) => {
    const pagas = cobs.filter((x) => x.planoId === pl.id && x.status === "pago").length;
    return '<div class="item"><span class="item-corpo"><b>' + esc(pl.clienteNome) + " · " + esc(pl.servico) + (pl.restrito ? " 🔒" : "") + "</b>" +
      "<small>" + esc([textoFrequencia(pl), pl.fim ? "até " + dataBonita(pl.fim, false) : pl.frequencia === "parcelado" ? "" : "sem data para terminar",
        pl.status === "ativo" ? "próxima: " + proximaDo(pl) : "encerrado" + (pl.encerradoEm ? " em " + dataBonita(pl.encerradoEm, false) : ""), pagas ? pagas + " paga" + (pagas > 1 ? "s" : "") : "", pl.obs].filter(Boolean).join(" · ")) + "</small></span>" +
      (pl.status === "ativo" ? '<span class="item-acoes">' + (pl.frequencia !== "parcelado" ? '<button type="button" class="link" data-reajuste="' + esc(pl.id) + '">Mudar valor</button>' : "") +
        '<button type="button" class="link" data-encerrar="' + esc(pl.id) + '">Encerrar</button></span>' : "") + "</div>";
  };
  $("listaPlanos").innerHTML = ativos.length ? ativos.map(linha).join("") : '<p class="vazio">Nenhum plano ainda. Toque em <b>+ Novo plano de cobrança</b>: por exemplo, terapia de R$ 400 todo dia 05.</p>';
  $("caixaEncerrados").hidden = !enc.length;
  $("listaEncerrados").innerHTML = enc.map(linha).join("");
}

function desenharClientes() {
  const ano = h().slice(0, 4), hoje = h(), por = {};
  cobs.filter((p) => p.status !== "cancelada").forEach((p) => {
    const k = p.clienteId || nomeDe(p);
    const r = (por[k] = por[k] || { nome: nomeDe(p), recebido: 0, aberto: 0, atrasado: 0, prox: "" });
    if (p.status === "pago" && (p.pagoEm || "").startsWith(ano)) r.recebido += +p.valor;
    if (p.status === "aberto" || p.status === "aguardando") r.aberto += +p.valor;
    if (p.status === "aberto" && p.vencimento && p.vencimento < hoje) r.atrasado += +p.valor;
    if (p.status === "aberto" && p.vencimento >= hoje && (!r.prox || p.vencimento < r.prox)) r.prox = p.vencimento;
  });
  const l = Object.values(por).sort((a, b) => b.recebido - a.recebido || a.nome.localeCompare(b.nome));
  $("tabClientes").innerHTML = l.length ? "<thead><tr><th>Cliente</th><th>Recebido</th><th>Em aberto</th><th>Atrasado</th><th>Próxima</th></tr></thead><tbody>" +
    l.map((r) => "<tr><td>" + esc(r.nome) + "</td><td>" + moeda(r.recebido) + "</td><td>" + moeda(r.aberto) + '</td><td class="' + (r.atrasado ? "v-sai" : "") + '">' + moeda(r.atrasado) +
      "</td><td>" + (r.prox ? esc(dataBonita(r.prox, false).slice(0, 5)) : "—") + "</td></tr>").join("") + "</tbody>"
    : '<tbody><tr><td class="vazio">Sem cobranças ainda.</td></tr></tbody>';
}

function desenharGrafico() {
  if (!window.Chart) return;
  // 6 meses para trás e 6 para a frente: mostra o que entrou e o que está previsto
  const base = hojeISO().slice(0, 7) + "-01", meses = [];
  for (let k = -5; k <= 6; k++) meses.push(somaMeses(base, k, 1).slice(0, 7));
  const prev = meses.map(() => 0), rec = meses.map(() => 0);
  cobs.filter((p) => p.status !== "cancelada").forEach((p) => {
    const i = meses.indexOf((p.vencimento || "").slice(0, 7)); if (i >= 0) prev[i] += +p.valor;
    const j = p.status === "pago" ? meses.indexOf((p.pagoEm || "").slice(0, 7)) : -1; if (j >= 0) rec[j] += +p.valor;
  });
  const dados = { labels: meses.map((m) => MESES[+m.slice(5, 7) - 1].slice(0, 3) + "/" + m.slice(2, 4)), datasets: [
    { label: "Previsto (vencimentos)", data: prev, backgroundColor: "#E2D3A8", borderRadius: 4 },
    { label: "Recebido", data: rec, backgroundColor: "#55652F", borderRadius: 4 }] };
  if (grafico) { grafico.data = dados; grafico.update("none"); return; }
  grafico = new Chart($("grafico"), { type: "bar", data: dados, options: { responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { label: (c) => c.dataset.label + ": " + moeda(c.raw) } } },
    scales: { y: { ticks: { callback: (v) => OCULTO ? "R$ •••" : "R$ " + v.toLocaleString("pt-BR") } } } } });
}

/* ---------- filtros e ações da lista ---------- */
$("filtros").addEventListener("click", (e) => {
  const b = e.target.closest("[data-f]"); if (!b) return;
  filtro = b.dataset.f; $("filtros").querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("ativo", x === b)); desenharLista();
});
$("busca").addEventListener("input", desenharLista);

let editando = null;
$("listaCob").addEventListener("click", async (e) => {
  const en = e.target.closest("[data-entrada]"), ed = e.target.closest("[data-editar]"), dz = e.target.closest("[data-desfazer]");
  if (en) {
    const p = cobs.find((x) => x.id === en.dataset.entrada); if (!p) return;
    // a forma de pagamento de sempre deste cliente (a última que ele usou) já vem marcada
    const ultimaPaga = cobs.filter((x) => x.status === "pago" && x.forma && (p.clienteId ? x.clienteId === p.clienteId : nomeDe(x) === nomeDe(p))).sort((a, b) => (b.pagoEm || "").localeCompare(a.pagoEm || ""))[0];
    const r = await janelaEntrada(p, viraVenda(p) ? "Ao confirmar, vira venda realizada (aparece em Vendas) e sobe para o DRE na linha “" + (p.servico || "do serviço") + "”." : "Conta restrita: entra no DRE como lançamento restrito.", ultimaPaga && ultimaPaga.forma);
    if (!r) return;
    try { await darEntrada(db, user, p, r); aviso("Entrada feita: " + moeda(p.valor) + "."); } catch (err) { aviso(erroBanco(err), true); }
  }
  if (ed) {
    const p = cobs.find((x) => x.id === ed.dataset.editar); if (!p) return;
    editando = p;
    $("eqQuem").textContent = nomeDe(p) + " · " + p.descricao;
    $("eqVenc").value = p.vencimento || ""; $("eqValor").value = Number(p.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 }); $("eqObs").value = p.obs || "";
    $("msgEditar").textContent = ""; $("dlgEditar").showModal();
  }
  if (dz) {
    const p = cobs.find((x) => x.id === dz.dataset.desfazer); if (!p) return;
    if (!confirm("Desfazer a entrada de " + nomeDe(p) + " (" + moeda(p.valor) + ")? Ela sai de Vendas e do DRE e volta a ficar em aberto.")) return;
    try { await desfazerEntrada(db, user, p); aviso("Entrada desfeita."); } catch (err) { aviso(erroBanco(err), true); }
  }
});
$("formEditar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = lerValor($("eqValor").value), venc = $("eqVenc").value;
  if (!(v > 0)) { $("msgEditar").textContent = "Digite o valor."; return; }
  try {
    await updateDoc(doc(db, "pagarReceber", editando.id), { valor: v, vencimento: venc, status: venc ? (editando.status === "aguardando" ? "aberto" : editando.status) : "aguardando",
      obs: $("eqObs").value.trim(), atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email });
    $("dlgEditar").close(); aviso("Cobrança atualizada.");
  } catch (err) { $("msgEditar").textContent = erroBanco(err); }
});
$("eqCancelarCob").addEventListener("click", async () => {
  if (!confirm("Cancelar esta cobrança? Ela sai da lista (o plano continua).")) return;
  try { await updateDoc(doc(db, "pagarReceber", editando.id), { status: "cancelada", canceladaEm: serverTimestamp(), canceladaPorEmail: user.email }); $("dlgEditar").close(); aviso("Cobrança cancelada."); }
  catch (err) { $("msgEditar").textContent = erroBanco(err); }
});
document.querySelectorAll("[data-fechar]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));

/* ---------- novo plano ---------- */
$("pFreq").innerHTML = Object.entries(FREQUENCIAS).map(([k, t]) => '<option value="' + k + '">' + esc(t) + "</option>").join("");
function ajustarForm() {
  const f = $("pFreq").value;
  $("caixaParcelas").hidden = f !== "parcelado"; $("caixaFim").hidden = f === "parcelado"; $("caixaDia2").hidden = f !== "duas";
  $("rotValor").firstChild.textContent = f === "parcelado" ? "Valor total (R$)" : "Valor de cada cobrança (R$)";
  previa();
}
function planoDoForm() {
  const f = $("pFreq").value, v = lerValor($("pValor").value);
  return { frequencia: f, inicio: $("pInicio").value, fim: f === "parcelado" ? "" : $("pFim").value, dia2: f === "duas" ? +$("pDia2").value || 0 : 0,
    parcelas: f === "parcelado" ? Math.max(2, Math.min(60, +$("pParcelas").value || 2)) : 0, valor: f === "parcelado" ? 0 : v, valorTotal: f === "parcelado" ? v : 0 };
}
function previa() {
  const pl = planoDoForm();
  if (!pl.inicio || !(pl.valor > 0 || pl.valorTotal > 0) || (pl.frequencia === "duas" && !pl.dia2)) { $("pPrevia").textContent = ""; return; }
  const ds = datasDoPlano(pl, somaDias(hojeISO(), HORIZONTE_DIAS)), N = pl.frequencia === "parcelado" ? ds.length : 0;
  $("pPrevia").innerHTML = "<b>Vai criar agora:</b> " + ds.slice(0, 8).map((d, k) => dataBonita(d, false).slice(0, 5) + " (" + moeda(valorDaCobranca(pl, k, N)) + ")").join(", ") + (ds.length > 8 ? "…" : "") +
    (pl.frequencia !== "parcelado" && !pl.fim ? ". Os meses seguintes aparecem sozinhos, sempre com cerca de 2 meses de antecedência." : ".");
}
["pFreq", "pValor", "pParcelas", "pInicio", "pFim", "pDia2"].forEach((id) => $(id).addEventListener("input", id === "pFreq" ? ajustarForm : previa));
$("novoPlano").addEventListener("click", () => {
  $("formPlano").reset(); $("msgPlano").textContent = ""; $("pInicio").value = hojeISO(); ajustarForm(); $("dlgPlano").showModal(); $("pCliente").focus();
});
$("formPlano").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgPlano"); msg.textContent = "";
  const txt = $("pCliente").value.trim(), c = clientes.find((x) => numeroCliente(x.numero) + " · " + x.nome === txt);
  const pl = planoDoForm(), conta = contaMap[$("pConta").value];
  if (!c) { msg.textContent = clientes.length ? "Escolha o cliente da lista (se não existir, cadastre em Clientes primeiro)." : "Só quem vê os clientes pode criar planos."; return; }
  if (!conta) { msg.textContent = "Escolha o serviço."; return; }
  if (!(pl.valor > 0 || pl.valorTotal > 0)) { msg.textContent = "Digite o valor."; return; }
  if (!pl.inicio) { msg.textContent = "Escolha o primeiro vencimento."; return; }
  if (pl.frequencia === "duas" && !(pl.dia2 >= 1 && pl.dia2 <= 31 && pl.dia2 !== +pl.inicio.slice(8, 10))) { msg.textContent = "Escolha o segundo dia do mês (diferente do primeiro)."; return; }
  if (pl.fim && pl.fim < pl.inicio) { msg.textContent = "A data de término é antes do primeiro vencimento."; return; }
  const b = $("salvarPlano"); b.disabled = true;
  try {
    await criarPlano(c, conta, pl, $("pObs").value.trim());
    $("dlgPlano").close(); aviso("Plano criado para " + c.nome + ". As cobranças já estão na lista.");
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
});

async function criarPlano(c, conta, pl, obs) {
  const ref = await addDoc(collection(db, "planos"), { ...pl, clienteId: c.id, clienteNome: c.nome, contaId: conta.id, servico: conta.nome, restrito: !!conta.restrita,
    status: "ativo", obs: obs || "", historico: [], criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email });
  // Therapy Sênior (vendido como produto): o plano vira uma "Mensalidade" para ligar as sessões na Agenda
  if (conta.id === "padrao-05" || /s[eê]nior/i.test(conta.nome || "")) {
    await addDoc(collection(db, "pacotes"), { clienteId: c.id, clienteNome: c.nome, servico: "Therapy Sênior", modalidade: "mensal",
      sessoes: 0, ativo: true, origem: "cobrancas", planoId: ref.id,
      criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email }).catch(() => {});
  }
  return ref;
}

/* ---------- clientes em atendimento sem cobrança (vêm do cadastro: só pôr valor e data) ---------- */
const SAIRAM = ["Concluído", "Não seguiu"];
let valoresCli = {};
if (["admin", "consultor", "financeiro"].includes(papel)) onSnapshot(collection(db, "valoresClientes"), (s) => { valoresCli = {}; s.docs.forEach((d) => { valoresCli[d.id] = d.data(); }); desenharSemPlano(); }, () => {});
const contaDoCliente = (c) => { const n = (c.interesse || "").toLowerCase(); return contas.find((x) => n && (x.nome || "").toLowerCase() === n) || contas.find((x) => n && n.startsWith((x.nome || "").toLowerCase())) || null; };
function proximoDia10() { const h = hojeISO(); return h.slice(8, 10) <= "10" ? h.slice(0, 8) + "10" : somaMeses(h.slice(0, 8) + "10", 1); }
function desenharSemPlano() {
  const ativos = new Set(planos.filter((p) => p.status === "ativo").map((p) => p.clienteId));
  const sem = clientes.filter((c) => c.status === "Em atendimento" && !ativos.has(c.id));
  const sairam = planos.filter((p) => p.status === "ativo" && clientes.some((c) => c.id === p.clienteId && SAIRAM.includes(c.status)));
  $("caixaSemPlano").hidden = !sem.length; $("caixaSairam").hidden = !sairam.length;
  const opc = (sel) => contas.map((x) => '<option value="' + esc(x.id) + '"' + (sel && sel.id === x.id ? " selected" : "") + ">" + (x.restrita ? "🔒 " : "") + esc(x.nome) + "</option>").join("");
  $("listaSemPlano").innerHTML = sem.map((c) => { const vc = (valoresCli[c.id] || {}).valorCombinado;
    return '<div class="item sem-plano" data-cli="' + esc(c.id) + '"><span class="item-corpo"><b>' + esc(c.nome) + "</b><small>" + esc([numeroCliente(c.numero), c.responsavel ? "resp.: " + c.responsavel : "", c.interesse].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="sp-campos"><select class="sp-conta" aria-label="Serviço">' + opc(contaDoCliente(c)) + "</select>" +
      '<label>R$ <input class="sp-valor" inputmode="decimal" placeholder="valor" value="' + (vc ? String(Number(vc).toFixed(2)).replace(".", ",") : "") + '" aria-label="Valor por mês"></label>' +
      '<label>1º venc. <input class="sp-data" type="date" value="' + proximoDia10() + '" aria-label="Primeiro vencimento"></label>' +
      '<button type="button" class="btn peq sp-criar">Criar cobrança</button></span></div>'; }).join("");
  $("listaSairam").innerHTML = sairam.map((p) => { const c = clientes.find((x) => x.id === p.clienteId);
    return '<div class="item"><span class="item-corpo"><b>' + esc(p.clienteNome) + "</b><small>status no cadastro: <b>" + esc(c.status) + "</b> · " + esc(p.servico) + " · " + moeda(p.valor || p.valorTotal) + "</small></span>" +
      '<span class="item-acoes"><button type="button" class="btn peq contorno" data-sair-plano="' + esc(p.id) + '">Encerrar cobrança</button></span></div>'; }).join("");
}
$("listaSemPlano").addEventListener("click", async (e) => {
  const b = e.target.closest(".sp-criar"); if (!b) return;
  const row = b.closest(".sem-plano"), c = clientes.find((x) => x.id === row.dataset.cli), conta = contaMap[row.querySelector(".sp-conta").value];
  const v = lerValor(row.querySelector(".sp-valor").value), ini = row.querySelector(".sp-data").value;
  if (!conta) { aviso("Escolha o serviço.", true); return; }
  if (!(v > 0)) { aviso("Digite o valor de " + c.nome + ".", true); row.querySelector(".sp-valor").focus(); return; }
  if (!ini) { aviso("Escolha o primeiro vencimento.", true); return; }
  b.disabled = true;
  try { await criarPlano(c, conta, { frequencia: "mensal", inicio: ini, fim: "", dia2: 0, parcelas: 0, valor: v, valorTotal: 0 }, "");
    aviso("Cobrança mensal criada para " + c.nome + ": " + moeda(v) + " a partir de " + dataBonita(ini, false) + "."); }
  catch (err) { aviso(erroBanco(err), true); b.disabled = false; }
});
$("listaSairam").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-sair-plano]"); if (!b) return;
  const pl = planos.find((x) => x.id === b.dataset.sairPlano); if (!pl) return;
  if (!confirm("Encerrar a cobrança de " + pl.clienteNome + "?\nAs cobranças que vencem depois de hoje e ainda não foram pagas são canceladas. O que já foi pago continua no DRE.")) return;
  b.disabled = true;
  try { const n = await encerrarPlano(db, user, pl, hojeISO()); aviso("Cobrança de " + pl.clienteNome + " encerrada" + (n ? " (" + n + " futura(s) cancelada(s))" : "") + "."); }
  catch (err) { aviso(erroBanco(err), true); b.disabled = false; }
});

/* ---------- encerrar e mudar valor ---------- */
function perguntaData(texto, padrao) {
  const r = prompt(texto + " (dd/mm/aaaa):", dataBonita(padrao, false)); if (r === null) return null;
  const m = r.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) { aviso("Data inválida. Use dd/mm/aaaa.", true); return null; }
  return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
}
$("listaPlanos").addEventListener("click", async (e) => {
  const en = e.target.closest("[data-encerrar]"), rj = e.target.closest("[data-reajuste]");
  const pl = planos.find((x) => x.id === (en || rj || {}).dataset?.[en ? "encerrar" : "reajuste"]); if (!pl) return;
  if (en) {
    const ult = perguntaData("Último vencimento que ainda vale para " + pl.clienteNome + " (as cobranças depois disso são canceladas)", hojeISO()); if (!ult) return;
    const futuras = cobs.filter((x) => x.planoId === pl.id && (x.status === "aberto" || x.status === "aguardando") && x.vencimento > ult);
    if (!confirm("Encerrar o plano de " + pl.clienteNome + "?\n" + futuras.length + " cobrança(s) depois de " + dataBonita(ult, false) + " serão canceladas.")) return;
    try {
      const lote = writeBatch(db);
      lote.update(doc(db, "planos", pl.id), { status: "encerrado", fim: ult, encerradoEm: hojeISO(), encerradoPorEmail: user.email });
      futuras.forEach((x) => lote.update(doc(db, "pagarReceber", x.id), { status: "cancelada", canceladaEm: serverTimestamp(), canceladaPorEmail: user.email }));
      await lote.commit(); aviso("Plano encerrado.");
    } catch (err) { aviso(erroBanco(err), true); }
  }
  if (rj) {
    const novo = lerValor(prompt("Novo valor de cada cobrança de " + pl.clienteNome + " (hoje: " + moeda(pl.valor) + "):", "") || ""); if (!(novo > 0)) return;
    const desde = perguntaData("A partir de qual vencimento vale o novo valor", hojeISO()); if (!desde) return;
    const afetadas = cobs.filter((x) => x.planoId === pl.id && (x.status === "aberto" || x.status === "aguardando") && x.vencimento >= desde);
    try {
      const lote = writeBatch(db);
      lote.update(doc(db, "planos", pl.id), { valor: novo, historico: (pl.historico || []).concat([{ de: pl.valor, para: novo, desde, em: hojeISO(), por: user.email }]) });
      afetadas.forEach((x) => lote.update(doc(db, "pagarReceber", x.id), { valor: novo }));
      await lote.commit(); aviso("Valor alterado: " + moeda(novo) + " a partir de " + dataBonita(desde, false) + " (" + afetadas.length + " cobrança(s) atualizada(s)).");
    } catch (err) { aviso(erroBanco(err), true); }
  }
});
