/* DRE do Espaço (mesmo modelo da plataforma Ressignificar): lançar, DRE do ano, painel e plano de contas.
   As vendas do módulo Vendas entram sozinhas como receita (não precisa lançar de novo). */
import { db, $, esc, exigirAcesso, hojeISO, dataBonita, moeda, lerValor, aviso, erroBanco } from "./comum.js";
import {
  collection, doc, onSnapshot, query, where, addDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const { user, papel } = await exigirAcesso(["admin", "consultor", "recepcao", "financeiro"], "DRE");
const gestor = ["admin", "consultor"].includes(papel);
const podeApagar = ["admin", "consultor", "financeiro"].includes(papel);

/* ---------- plano de contas padrão do Espaço ---------- */
const PLANO_PADRAO = [
  ["receita", "Atendimentos", ["Terapia", "Avaliação Neuropsicopedagógica", "Intervenção Pedagógica", "Orientação para pais", "Therapy Sênior", "Terapia ABA"]],
  ["receita", "Empresas e eventos", ["Palestras e NR-1", "Imersões e cursos"]],
  ["receita", "Outras receitas", ["Sublocação de sala", "Outras receitas"]],
  ["cmv", "Custos diretos", ["Papel, tinta e insumos da gráfica", "Materiais terapêuticos e pedagógicos", "Repasse a profissionais (pedagogas, psicopedagoga)"]],
  ["despesa", "Despesas fixas", ["Aluguel", "Energia elétrica", "Água", "Internet e telefone", "Sistemas e assinaturas", "Contador", "Consultoria", "Limpeza e manutenção"]],
  ["despesa", "Pessoal", ["Salários e diárias", "Encargos (INSS, FGTS)", "Pró-labore"]],
  ["despesa", "Impostos", ["Simples Nacional / MEI"]],
  ["despesa", "Marketing e captação", ["Tráfego pago", "Conteúdo e redes sociais", "Empresa de captação (comissão)", "Material de divulgação"]],
  ["despesa", "Despesas financeiras", ["Taxas de cartão", "Tarifas bancárias", "Juros e multas"]],
  ["despesa", "Outras despesas", ["Outras despesas"]]
];
// As vendas do módulo Vendas viram estas linhas de receita (só leitura)
const CONTAS_VENDAS = {
  "Gráfica": { id: "vendas-grafica", tipo: "receita", grupo: "Vendas (módulo Vendas)", nome: "Gráfica · Bia Barros Produções", vendas: true },
  "Serviço": { id: "vendas-servico", tipo: "receita", grupo: "Vendas (módulo Vendas)", nome: "Serviços lançados em Vendas", vendas: true },
  "Outro": { id: "vendas-outro", tipo: "receita", grupo: "Vendas (módulo Vendas)", nome: "Outras vendas", vendas: true }
};

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DICAS = { receita: "Dinheiro que entrou: atendimentos, palestras, sublocação. As vendas da gráfica já vêm do módulo Vendas.",
  cmv: "Gasto ligado direto ao serviço ou produto: papel e tinta da gráfica, materiais, repasse às profissionais.",
  despesa: "Gasto para manter o Espaço: aluguel, contas, salários, marketing, impostos." };

const hoje = new Date();
let ano = hoje.getFullYear(), mes = hoje.getMonth();
let contas = [], contaMap = {}, lanc = [], vendas = [];
let tipoSel = "receita", editId = null, aba = "lancar", graficos = {};
let pararLanc = null, pararVendas = null, semeando = false;

/* ---------- período ---------- */
for (let a = hoje.getFullYear() + 1; a >= 2025; a--) $("selAno").insertAdjacentHTML("beforeend", '<option value="' + a + '">' + a + "</option>");
MESES_LONGOS.forEach((m, i) => $("selMes").insertAdjacentHTML("beforeend", '<option value="' + i + '">' + m[0].toUpperCase() + m.slice(1) + "</option>"));
$("selAno").value = ano; $("selMes").value = mes;
$("selAno").addEventListener("change", () => { ano = +$("selAno").value; carregarAno(); });
$("selMes").addEventListener("change", () => { mes = +$("selMes").value; desenharTudo(); });

/* ---------- abas ---------- */
if (gestor) $("abaContas").hidden = false;
document.querySelectorAll(".aba").forEach((b) => b.addEventListener("click", () => {
  aba = b.dataset.aba;
  document.querySelectorAll(".aba").forEach((x) => x.classList.toggle("ativo", x === b));
  document.querySelectorAll("[data-painel]").forEach((s) => { s.hidden = s.dataset.painel !== aba; });
  desenharTudo();
}));

/* ---------- plano de contas ---------- */
onSnapshot(collection(db, "planoContas"), async (snap) => {
  contas = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  if (!contas.length && !semeando) { semeando = true; await semearPlano(); return; }
  contaMap = {}; contas.forEach((c) => { contaMap[c.id] = c; });
  Object.values(CONTAS_VENDAS).forEach((c) => { contaMap[c.id] = c; });
  preencherContas(); desenharTudo();
}, (e) => aviso(erroBanco(e), true));

async function semearPlano() {
  const lote = writeBatch(db);
  let ordem = 10, n = 1;
  PLANO_PADRAO.forEach(([tipo, grupo, nomes]) => nomes.forEach((nome) => {
    lote.set(doc(db, "planoContas", "padrao-" + String(n++).padStart(2, "0")), { tipo, grupo, nome, ordem, ativo: true });
    ordem += 10;
  }));
  try { await lote.commit(); } catch (e) { aviso("Não deu para criar o plano de contas: " + erroBanco(e), true); }
}

/* ---------- dados do ano ---------- */
function carregarAno() {
  const ini = ano + "-01-01", fim = ano + "-12-31";
  if (pararLanc) pararLanc();
  if (pararVendas) pararVendas();
  pararLanc = onSnapshot(query(collection(db, "lancamentos"), where("data", ">=", ini), where("data", "<=", fim)), (snap) => {
    lanc = snap.docs.map((d) => ({ id: d.id, ...d.data() })); desenharTudo();
  }, (e) => aviso(erroBanco(e), true));
  pararVendas = onSnapshot(query(collection(db, "vendas"), where("data", ">=", ini), where("data", "<=", fim)), (snap) => {
    vendas = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((v) => v.status !== "cancelada"); desenharTudo();
  }, () => { vendas = []; });
}

/* ---------- cálculo ---------- */
const zeros = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const soma = (a) => a.reduce((x, y) => x + y, 0);
const mesDe = (iso) => +iso.slice(5, 7) - 1;
function calcular() {
  const porConta = {}, porGrupo = {}, tot = { receita: zeros(), cmv: zeros(), despesa: zeros() };
  const somar = (c, m, v) => {
    (porConta[c.id] = porConta[c.id] || zeros())[m] += v;
    tot[c.tipo][m] += v;
    if (c.tipo !== "receita") (porGrupo[c.grupo] = porGrupo[c.grupo] || zeros())[m] += v;
  };
  lanc.forEach((l) => { const c = contaMap[l.contaId]; if (c) somar(c, mesDe(l.data), Number(l.valor) || 0); });
  vendas.forEach((v) => { const c = CONTAS_VENDAS[v.tipo] || CONTAS_VENDAS.Outro; somar(c, mesDe(v.data), Number(v.total) || 0); });
  const lucroBruto = tot.receita.map((v, i) => v - tot.cmv[i]);
  const resultado = lucroBruto.map((v, i) => v - tot.despesa[i]);
  return { porConta, porGrupo, tot, lucroBruto, resultado };
}

/* ================= LANÇAR ================= */
function escolherTipo(t) {
  tipoSel = t;
  document.querySelectorAll("[data-tipo]").forEach((b) => b.classList.toggle("ativo", b.dataset.tipo === t));
  $("dicaTipo").textContent = DICAS[t];
  preencherContas();
}
document.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => escolherTipo(b.dataset.tipo)));

function preencherContas(manter) {
  const lista = contas.filter((c) => c.tipo === tipoSel && (c.ativo !== false || c.id === manter));
  const grupos = [...new Set(lista.map((c) => c.grupo))];
  const atual = manter || $("lConta").value;
  $("lConta").innerHTML = '<option value="">Escolha a conta</option>' + grupos.map((g) =>
    '<optgroup label="' + esc(g) + '">' + lista.filter((c) => c.grupo === g).map((c) => '<option value="' + esc(c.id) + '">' + esc(c.nome) + "</option>").join("") + "</optgroup>").join("");
  if (atual && lista.some((c) => c.id === atual)) $("lConta").value = atual;
}

function limparForm() {
  editId = null; $("formLanc").reset(); $("msgLanc").textContent = "";
  $("lData").value = hojeISO(); $("tituloForm").textContent = "Novo lançamento";
  $("lSalvar").textContent = "Salvar lançamento"; $("lCancelar").hidden = true;
}
$("lCancelar").addEventListener("click", limparForm);

$("formLanc").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgLanc"); msg.textContent = "";
  const valor = lerValor($("lValor").value), data = $("lData").value, contaId = $("lConta").value;
  if (!data) { msg.textContent = "Escolha a data."; return; }
  if (!(valor > 0)) { msg.textContent = "Digite o valor."; $("lValor").focus(); return; }
  if (!contaId) { msg.textContent = "Escolha a conta."; $("lConta").focus(); return; }
  const dados = { data, valor, contaId, tipo: tipoSel, descricao: $("lDesc").value.trim() };
  const b = $("lSalvar"); b.disabled = true;
  try {
    if (editId) { await updateDoc(doc(db, "lancamentos", editId), { ...dados, atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email }); aviso("Lançamento atualizado."); }
    else { await addDoc(collection(db, "lancamentos"), { ...dados, criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email }); aviso("Lançado: " + moeda(valor) + "."); }
    const manterTipo = tipoSel; limparForm(); escolherTipo(manterTipo);
    if (+data.slice(0, 4) !== ano) { ano = +data.slice(0, 4); $("selAno").value = ano; carregarAno(); }
    if (mesDe(data) !== mes) { mes = mesDe(data); $("selMes").value = mes; desenharTudo(); }
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
});

function desenharLancamentos() {
  $("tituloMes").textContent = "Lançamentos de " + MESES_LONGOS[mes] + " de " + ano;
  const doMes = lanc.filter((l) => mesDe(l.data) === mes);
  const vendasMes = vendas.filter((v) => mesDe(v.data) === mes);
  let ent = soma(vendasMes.map((v) => Number(v.total) || 0)), sai = 0;
  doMes.forEach((l) => { const c = contaMap[l.contaId]; if (!c) return; if (c.tipo === "receita") ent += +l.valor; else sai += +l.valor; });
  $("totaisMes").innerHTML =
    '<div><small>Entradas</small><b class="v-ent">' + moeda(ent) + "</b></div>" +
    '<div><small>Saídas</small><b class="v-sai">' + moeda(sai) + "</b></div>" +
    '<div><small>Saldo</small><b class="' + (ent - sai < 0 ? "v-sai" : "v-ent") + '">' + moeda(ent - sai) + "</b></div>";
  const f = $("filtro").value.trim().toLowerCase();
  const lista = doMes.filter((l) => { const c = contaMap[l.contaId] || {}; return !f || (c.nome + " " + c.grupo + " " + (l.descricao || "")).toLowerCase().includes(f); })
    .sort((a, b) => b.data.localeCompare(a.data));
  const linhaVendas = vendasMes.length ? '<div class="item lanc-item"><span class="item-corpo"><b>Vendas do mês (módulo Vendas)</b><small>' + vendasMes.length +
    ' venda(s) · entram sozinhas como receita</small></span><span class="item-acoes"><b class="valor v-ent">' + moeda(soma(vendasMes.map((v) => Number(v.total) || 0))) + "</b></span></div>" : "";
  $("listaLanc").innerHTML = linhaVendas + (lista.length ? lista.map((l) => {
    const c = contaMap[l.contaId] || { nome: "Conta removida", tipo: "despesa", grupo: "" };
    const entrada = c.tipo === "receita";
    return '<div class="item lanc-item">' +
      '<span class="item-corpo"><b>' + esc(c.nome) + "</b><small>" + esc([dataBonita(l.data, false).slice(0, 5), l.descricao, l.criadoPorEmail].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="item-acoes"><b class="valor ' + (entrada ? "v-ent" : "v-sai") + '">' + (entrada ? "" : "− ") + moeda(l.valor) + "</b>" +
      '<button type="button" class="link" data-ed="' + esc(l.id) + '">Editar</button>' +
      (podeApagar ? '<button type="button" class="link" data-del="' + esc(l.id) + '">Apagar</button>' : "") + "</span></div>";
  }).join("") : (linhaVendas ? "" : '<p class="vazio">Nenhum lançamento neste mês.</p>'));
}
$("filtro").addEventListener("input", desenharLancamentos);
$("listaLanc").addEventListener("click", async (e) => {
  const ed = e.target.closest("[data-ed]"), del = e.target.closest("[data-del]");
  if (ed) {
    const l = lanc.find((x) => x.id === ed.dataset.ed); const c = l && contaMap[l.contaId]; if (!l) return;
    editId = l.id; escolherTipo(c ? c.tipo : "despesa"); preencherContas(l.contaId);
    $("lData").value = l.data; $("lValor").value = String(l.valor).replace(".", ","); $("lConta").value = l.contaId; $("lDesc").value = l.descricao || "";
    $("tituloForm").textContent = "Editar lançamento"; $("lSalvar").textContent = "Salvar alteração"; $("lCancelar").hidden = false;
    $("lValor").focus(); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (del) {
    const l = lanc.find((x) => x.id === del.dataset.del); if (!l) return;
    if (!confirm("Apagar o lançamento de " + moeda(l.valor) + " (" + ((contaMap[l.contaId] || {}).nome || "") + ")?")) return;
    try { await deleteDoc(doc(db, "lancamentos", l.id)); aviso("Lançamento apagado."); } catch (err) { aviso(erroBanco(err), true); }
  }
});

/* ================= DRE DO ANO ================= */
const num = (v) => (v ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "–");
const pct = (v) => (isFinite(v) ? (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "–");
function linha(rotulo, valores, classe, ehPct, totalPct, tag) {
  const cel = (v, i) => '<td class="' + (i === mes ? "mes-atual " : "") + (v < 0 ? "neg" : "") + '">' + (ehPct ? pct(v) : num(v)) + "</td>";
  return '<tr class="' + classe + '"><td>' + esc(rotulo) + (tag ? ' <span class="tag-vendas">Vendas</span>' : "") + "</td>" + valores.map(cel).join("") +
    '<td class="' + ((ehPct ? totalPct : soma(valores)) < 0 ? "neg" : "") + '">' + (ehPct ? pct(totalPct) : num(soma(valores))) + "</td></tr>";
}
function desenharDre(d) {
  const mostrar = $("mostrarZeradas").checked;
  const div = (a, b) => a.map((v, i) => (b[i] ? v / b[i] : NaN));
  const doTipo = (t, extras = []) => contas.filter((c) => c.tipo === t).concat(extras)
    .filter((c) => mostrar || soma(d.porConta[c.id] || zeros()) !== 0);
  const rec = soma(d.tot.receita);
  let h = "<thead><tr><th>Conta</th>" + MESES.map((m, i) => '<th class="' + (i === mes ? "mes-atual" : "") + '">' + m + "</th>").join("") + "<th>Total</th></tr></thead><tbody>";
  h += linha("Receita bruta", d.tot.receita, "tot");
  doTipo("receita", Object.values(CONTAS_VENDAS)).forEach((c) => { h += linha(c.nome, d.porConta[c.id] || zeros(), "sub", false, 0, c.vendas); });
  h += linha("(−) Custos diretos", d.tot.cmv, "tot");
  doTipo("cmv").forEach((c) => { h += linha(c.nome, d.porConta[c.id] || zeros(), "sub"); });
  h += linha("Lucro bruto", d.lucroBruto, "tot");
  h += linha("Margem bruta", div(d.lucroBruto, d.tot.receita), "pct", true, rec ? soma(d.lucroBruto) / rec : NaN);
  [...new Set(contas.filter((c) => c.tipo === "despesa").map((c) => c.grupo))].forEach((g) => {
    const doGrupo = doTipo("despesa").filter((c) => c.grupo === g);
    if (!doGrupo.length) return;
    h += linha("(−) " + g, d.porGrupo[g] || zeros(), "grupo");
    doGrupo.forEach((c) => { h += linha(c.nome, d.porConta[c.id] || zeros(), "sub"); });
  });
  h += linha("Total de despesas", d.tot.despesa, "tot");
  h += linha("Resultado", d.resultado, "resultado");
  h += linha("Margem líquida", div(d.resultado, d.tot.receita), "pct", true, rec ? soma(d.resultado) / rec : NaN);
  $("tabDre").innerHTML = h + "</tbody>";
}
$("mostrarZeradas").addEventListener("change", () => desenharDre(calcular()));

/* ================= PAINEL ================= */
function variacao(atual, anterior, inverter) {
  if (!anterior) return "sem mês anterior para comparar";
  const v = (atual - anterior) / Math.abs(anterior), bom = inverter ? v <= 0 : v >= 0;
  return '<span class="' + (bom ? "sobe" : "desce") + '">' + (v >= 0 ? "▲ " : "▼ ") + pct(Math.abs(v)) + "</span> vs " + MESES[mes - 1];
}
function desenharKpis(d) {
  const ant = mes > 0 ? mes - 1 : null, g = (a) => (ant === null ? 0 : a[ant]);
  const rec = d.tot.receita[mes], res = d.resultado[mes];
  const cards = [
    ["Receita do mês", moeda(rec), variacao(rec, g(d.tot.receita))],
    ["Lucro bruto", moeda(d.lucroBruto[mes]), rec ? "margem de " + pct(d.lucroBruto[mes] / rec) : "sem receita no mês"],
    ["Despesas do mês", moeda(d.tot.despesa[mes]), rec ? pct(d.tot.despesa[mes] / rec) + " da receita" : variacao(d.tot.despesa[mes], g(d.tot.despesa), true)],
    ["Resultado", '<span class="' + (res < 0 ? "desce" : "sobe") + '">' + moeda(res) + "</span>", rec ? "margem líquida: " + pct(res / rec) : ""]
  ];
  $("kpis").innerHTML = cards.map((c) => '<div class="kpi"><small>' + c[0] + "</small><b>" + c[1] + "</b><span>" + c[2] + "</span></div>").join("");
}
function desenharLeituras(d) {
  const L = [], nome = MESES_LONGOS[mes];
  const rec = d.tot.receita[mes], cmv = d.tot.cmv[mes], desp = d.tot.despesa[mes], res = d.resultado[mes], lb = d.lucroBruto[mes];
  const tem = lanc.some((l) => mesDe(l.data) === mes) || vendas.some((v) => mesDe(v.data) === mes);
  $("tituloLeituras").textContent = "Leituras de " + nome + " de " + ano;
  if (!tem) L.push(["alerta", "Ainda não há lançamentos em " + nome + ". Lance as entradas e saídas para o painel e as leituras ganharem vida."]);
  else {
    if (res < 0) L.push(["alerta", "O mês fechou no vermelho: as saídas passaram as entradas em " + moeda(-res) + "."]);
    else if (rec > 0) L.push(["bom", "O mês fechou positivo: resultado de " + moeda(res) + ", margem líquida de " + pct(res / rec) + "."]);
    if (mes > 0 && d.tot.receita[mes - 1] > 0 && rec > 0) {
      const v = (rec - d.tot.receita[mes - 1]) / d.tot.receita[mes - 1];
      L.push([v >= 0 ? "bom" : "alerta", "A receita " + (v >= 0 ? "subiu " : "caiu ") + pct(Math.abs(v)) + " em relação a " + MESES_LONGOS[mes - 1] + "."]);
    }
    let maiorG = null, maiorV = 0;
    Object.keys(d.porGrupo).forEach((gr) => { if (d.porGrupo[gr][mes] > maiorV) { maiorV = d.porGrupo[gr][mes]; maiorG = gr; } });
    if (maiorG) L.push(["", maiorG + " foi o maior peso nas saídas: " + moeda(maiorV) + (rec ? " (" + pct(maiorV / rec) + " da receita)." : ".")]);
    // serviço que mais trouxe receita
    const recConta = contas.filter((c) => c.tipo === "receita").concat(Object.values(CONTAS_VENDAS))
      .map((c) => [c.nome, (d.porConta[c.id] || zeros())[mes]]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
    if (recConta.length && rec) L.push(["", recConta[0][0] + " trouxe " + pct(recConta[0][1] / rec) + " da receita do mês (" + moeda(recConta[0][1]) + ")."]);
    if (rec > 0 && lb > 0 && desp > 0) {
      const mc = lb / rec, pe = desp / mc;
      L.push([rec >= pe ? "bom" : "alerta", "Com a margem atual, o Espaço precisa faturar cerca de " + moeda(pe) + " por mês para cobrir as despesas. " +
        (rec >= pe ? "Neste mês passou desse ponto em " + moeda(rec - pe) + "." : "Neste mês faltaram " + moeda(pe - rec) + ".")]);
    }
    if (rec > 0 && cmv === 0 && vendas.some((v) => mesDe(v.data) === mes && v.tipo === "Gráfica"))
      L.push(["", "Houve vendas da gráfica, mas nenhum custo de papel e tinta lançado. Lance as compras em “Custo direto” para ver o lucro real da gráfica."]);
  }
  const ult = lanc.map((l) => l.data).sort().pop();
  if (ano === hoje.getFullYear() && mes === hoje.getMonth() && ult) {
    const dias = Math.floor((new Date(hojeISO()) - new Date(ult)) / 86400000);
    if (dias > 3) L.push(["alerta", "O último lançamento foi há " + dias + " dias. Lançar todo dia mantém os números confiáveis."]);
  }
  $("leituras").innerHTML = L.map((x) => '<li class="' + x[0] + '">' + esc(x[1]) + "</li>").join("");
}
const CORES = ["#55652F", "#B8964E", "#8FB3AE", "#C9742F", "#7A6A9E", "#3D4922", "#D9B977", "#9A3A26", "#5E7A8C", "#A7B57A"];
function grafico(id, cfg) { if (graficos[id]) graficos[id].destroy(); graficos[id] = new Chart($(id), cfg); }
const tick = (v) => "R$ " + Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 });
const tip = { callbacks: { label: (c) => (c.dataset.label ? c.dataset.label + ": " : "") + moeda(c.parsed.y !== undefined ? c.parsed.y : c.parsed) } };
function desenharGraficos(d) {
  if (typeof Chart === "undefined") return;
  Chart.defaults.font.family = "Nunito Sans, system-ui, sans-serif"; Chart.defaults.color = "#5E6354";
  const saidas = d.tot.cmv.map((v, i) => v + d.tot.despesa[i]);
  grafico("g1", { type: "bar", data: { labels: MESES, datasets: [
    { label: "Entradas", data: d.tot.receita, backgroundColor: "#55652F", borderRadius: 4 },
    { label: "Saídas", data: saidas, backgroundColor: "#C9742F", borderRadius: 4 }] },
    options: { maintainAspectRatio: false, plugins: { tooltip: tip }, scales: { y: { ticks: { callback: tick } } } } });
  grafico("g2", { type: "line", data: { labels: MESES, datasets: [{ label: "Resultado", data: d.resultado, borderColor: "#3D4922", backgroundColor: "rgba(184,150,78,.18)", fill: true, tension: .3,
    pointBackgroundColor: d.resultado.map((v) => (v < 0 ? "#9A3A26" : "#B8964E")), pointRadius: 4 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tip }, scales: { y: { ticks: { callback: tick } } } } });
  const grupos = Object.keys(d.porGrupo).map((g) => [g, soma(d.porGrupo[g])]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  grafico("g3", { type: "doughnut", data: { labels: grupos.map((x) => x[0]), datasets: [{ data: grupos.map((x) => x[1]), backgroundColor: CORES }] },
    options: { maintainAspectRatio: false, plugins: { legend: { position: "right" }, tooltip: { callbacks: { label: (c) => c.label + ": " + moeda(c.parsed) } } } } });
  const servicos = contas.filter((c) => c.tipo === "receita").concat(Object.values(CONTAS_VENDAS))
    .map((c) => [c.nome, soma(d.porConta[c.id] || zeros())]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  grafico("g4", { type: "bar", data: { labels: servicos.map((x) => x[0]), datasets: [{ label: "Receita", data: servicos.map((x) => x[1]), backgroundColor: "#B8964E", borderRadius: 4 }] },
    options: { indexAxis: "y", maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => moeda(c.parsed.x) } } }, scales: { x: { ticks: { callback: tick } } } } });
}

/* ================= PLANO DE CONTAS ================= */
function desenharContas() {
  $("listaGrupos").innerHTML = [...new Set(contas.map((c) => c.grupo))].map((g) => '<option value="' + esc(g) + '">').join("");
  const NOMES = { receita: "Entrada", cmv: "Custo direto", despesa: "Despesa" };
  $("tabContas").innerHTML = "<thead><tr><th>Conta</th><th>Tipo</th><th>Grupo</th><th>Situação</th><th></th></tr></thead><tbody>" +
    contas.map((c) => '<tr class="' + (c.ativo === false ? "pct" : "") + '"><td>' + esc(c.nome) + "</td><td>" + NOMES[c.tipo] + "</td><td>" + esc(c.grupo) + "</td><td>" +
      (c.ativo === false ? "Desativada" : "Ativa") + '</td><td><button type="button" class="link" data-tog="' + esc(c.id) + '">' + (c.ativo === false ? "Reativar" : "Desativar") + "</button></td></tr>").join("") + "</tbody>";
}
$("tabContas").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-tog]"); if (!b) return;
  const c = contas.find((x) => x.id === b.dataset.tog); if (!c) return;
  try { await updateDoc(doc(db, "planoContas", c.id), { ativo: c.ativo === false }); } catch (err) { aviso(erroBanco(err), true); }
});
$("formConta").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgConta"); msg.textContent = "";
  const tipo = $("cTipo").value, grupo = $("cGrupo").value.trim(), nome = $("cNome").value.trim();
  if (!grupo || !nome) { msg.textContent = "Preencha o grupo e o nome da conta."; return; }
  if (contas.some((c) => c.tipo === tipo && c.nome.toLowerCase() === nome.toLowerCase())) { msg.textContent = "Já existe uma conta com esse nome."; return; }
  const doGrupo = contas.filter((c) => c.grupo === grupo);
  const ordem = (doGrupo.length ? Math.max(...doGrupo.map((c) => c.ordem || 0)) : Math.max(0, ...contas.map((c) => c.ordem || 0))) + 1;
  try { await addDoc(collection(db, "planoContas"), { tipo, grupo, nome, ordem, ativo: true }); $("cNome").value = ""; aviso("Conta criada."); }
  catch (err) { msg.textContent = erroBanco(err); }
});

/* ---------- desenhar ---------- */
function desenharTudo() {
  if (!contas.length) return;
  const d = calcular();
  if (aba === "lancar") desenharLancamentos();
  if (aba === "dre") desenharDre(d);
  if (aba === "painel") { desenharKpis(d); desenharLeituras(d); desenharGraficos(d); }
  if (aba === "contas") desenharContas();
}

limparForm(); escolherTipo("receita"); carregarAno();
