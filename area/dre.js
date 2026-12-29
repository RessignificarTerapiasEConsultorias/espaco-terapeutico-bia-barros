/* Financeiro (modelo do DRE da plataforma Ressignificar), em dois livros:
   - Espaço (dre.html): entradas, custos e despesas do Espaço. As vendas do módulo Vendas entram sozinhas como receita.
     Michelle lança o dia a dia; contas restritas (palestras, NR-1, imersões) ficam só com Bia, Roberto e consultoria.
   - Casa (dre.html?livro=casa): renda e gastos pessoais. Só Bia, Roberto e consultoria.
   O pró-labore sai do Espaço (despesa) e entra na Casa (renda) numa gravação só. */
import { db, $, esc, exigirAcesso, hojeISO, somaDias, dataBonita, moeda, lerValor, aviso, erroBanco, numeroCliente, OCULTO } from "./comum.js?v=202612291913";
import { viraVenda, darEntrada, desfazerEntrada, janelaEntrada } from "./entradas.js?v=202612291913";
import { meuRecente, anotarEscondido, caixaEscondidos } from "./meus.js?v=202612291913";
import {
  collection, doc, onSnapshot, query, where, addDoc, updateDoc, deleteDoc, setDoc, writeBatch, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const CASA = new URLSearchParams(location.search).get("livro") === "casa";
const { user, papel } = await exigirAcesso(CASA ? ["admin", "consultor", "financeiro"] : ["admin", "consultor", "recepcao", "financeiro"], CASA ? "Casa" : "DRE");
const completo = ["admin", "consultor", "financeiro"].includes(papel);   // vê tudo do Espaço e a Casa
const editaPlano = CASA ? completo : ["admin", "consultor"].includes(papel);
const parcial = !CASA && !completo;                                    // Michelle
const podeEsconder = !CASA && completo;                                 // Bia, consultoria e Roberto marcam "esconder da recepção"
let todasContas = [], contaTodas = {}; let criouConsulta = false;
// a recepção apaga (ou desfaz) o que ela mesma lançou nas últimas 24h
const podeApagar = (x) => completo || (parcial && meuRecente(x, user));
if (parcial) caixaEscondidos($("meusEscondidos"), user);
if (podeEsconder) document.querySelectorAll(".so-esconder").forEach((e) => { e.hidden = false; });

/* ---------- planos de contas padrão ---------- */
const PLANO_ESPACO = [
  ["receita", "Atendimentos", ["Terapia", "Avaliação Neuropsicopedagógica", "Intervenção Pedagógica", "Orientação para pais", "Therapy Sênior", "Terapia ABA"], true],
  // (a conta "Mentoria para mediadores" foi criada depois, com id conta-mentoria)
  ["receita", "Empresas e eventos", ["Palestras e NR-1", "Imersões e cursos"], true],
  ["receita", "Outras receitas", ["Sublocação de sala", "Outras receitas"]],
  ["cmv", "Custos diretos", ["Papel, tinta e insumos da gráfica", "Materiais terapêuticos e pedagógicos"]],
  ["cmv", "Custos diretos", ["Repasse a profissionais (pedagogas, psicopedagoga)"], true],
  ["despesa", "Despesas fixas", ["Aluguel", "Energia elétrica", "Água", "Internet e telefone", "Sistemas e assinaturas", "Contador"]],
  ["despesa", "Despesas fixas", ["Consultoria"], true],
  ["despesa", "Despesas fixas", ["Limpeza e manutenção"]],
  ["despesa", "Copa e escritório", ["Água mineral, lanche e copa", "Material de escritório e limpeza"]],
  ["despesa", "Pessoal", ["Salários e diárias", "Encargos (INSS, FGTS)"], true],
  ["despesa", "Pró-labore", ["Pró-labore"], true],
  ["despesa", "Impostos", ["Simples Nacional / MEI"]],
  ["despesa", "Marketing e captação", ["Tráfego pago", "Conteúdo e redes sociais", "Empresa de captação (comissão)", "Material de divulgação"]],
  ["despesa", "Despesas financeiras", ["Taxas de cartão", "Tarifas bancárias", "Juros e multas"]],
  ["despesa", "Outras despesas", ["Outras despesas"]]
];
const PLANO_CASA = [
  ["receita", "Renda", ["Pró-labore (do Espaço)", "Salário do Roberto", "Outras rendas"]],
  ["despesa", "Casa", ["Aluguel ou financiamento", "Energia elétrica", "Água", "Internet e telefone", "Condomínio e IPTU", "Manutenção da casa"]],
  ["despesa", "Alimentação", ["Mercado", "Padaria e lanches", "Restaurantes e delivery"]],
  ["despesa", "Transporte", ["Combustível", "Manutenção do carro", "Aplicativo e ônibus"]],
  ["despesa", "Saúde", ["Plano de saúde e consultas", "Farmácia"]],
  ["despesa", "Família e pessoal", ["Educação", "Roupas e cuidados pessoais", "Lazer e passeios", "Presentes"]],
  ["despesa", "Igreja e doações", ["Dízimo e ofertas"]],
  ["despesa", "Financeiro", ["Fatura do cartão", "Empréstimos e parcelas", "Tarifas e juros"]],
  ["despesa", "Outros gastos", ["Outros gastos"]]
];
const CONTAS_VENDAS = {
  "Gráfica": { id: "vendas-grafica", tipo: "receita", grupo: "Vendas (módulo Vendas)", nome: "Gráfica · Bia Barros Produções", vendas: true },
  "Serviço": { id: "vendas-servico", tipo: "receita", grupo: "Vendas (módulo Vendas)", nome: "Serviços lançados em Vendas", vendas: true },
  "Outro": { id: "vendas-outro", tipo: "receita", grupo: "Vendas (módulo Vendas)", nome: "Outras vendas", vendas: true }
};

const L = CASA ? {
  contas: "pessoalContas", lanc: "pessoalLancamentos", pr: "pessoalPagarReceber", plano: PLANO_CASA, vendas: false,
  tipos: [["receita", "Renda"], ["despesa", "Gasto"]],
  T: { receita: "Renda", entradas: "Renda", saidas: "Gastos", despesas: "Gastos", resultado: "Sobra do mês", margem: "% da renda que sobrou" },
  dicas: { receita: "Dinheiro que entrou na casa: pró-labore, salário, outras rendas.", despesa: "Gastos da casa e da família." },
  titulo: "Finanças da casa", sub: "Renda e gastos pessoais. Só a Bia, o Roberto e a consultoria veem esta parte."
} : {
  contas: "planoContas", lanc: "lancamentos", pr: "pagarReceber", plano: PLANO_ESPACO, vendas: true,
  tipos: [["receita", "Entrada"], ["cmv", "Custo direto"], ["despesa", "Despesa"]],
  T: { receita: "Receita", entradas: "Entradas", saidas: "Saídas", despesas: "Despesas", resultado: "Resultado", margem: "Margem líquida" },
  dicas: { receita: "Dinheiro que entrou: atendimentos, palestras, sublocação. As vendas da gráfica já vêm do módulo Vendas.",
    cmv: "Gasto ligado direto ao serviço ou produto: papel e tinta da gráfica, materiais, repasse às profissionais.",
    despesa: "Gasto para manter o Espaço: aluguel, contas, copa, salários, marketing, impostos." },
  titulo: "DRE do Espaço", sub: "Entradas, custos e despesas do Espaço. As vendas do módulo Vendas entram sozinhas como receita."
};

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const hoje = new Date();
let ano = hoje.getFullYear(), mes = hoje.getMonth();
let contas = [], contaMap = {}, lancTodos = [], lanc = [], vendas = [], prs = [], config = {};
let contasCasa = [];  // para o pró-labore (livro Espaço)
let tipoSel = "receita", prTipo = "pagar", editId = null, aba = "lancar", graficos = {};
let semeando = false;

/* ---------- cabeçalho ---------- */
$("titulo").textContent = L.titulo;
$("subtitulo").textContent = L.sub;
document.title = L.titulo + " · Espaço Terapêutico Bia Barros";
if (completo) {
  $("livros").hidden = false;
  (CASA ? $("livroCasa") : $("livroEspaco")).classList.add("ativo");
}
$("avisoParcial").hidden = !parcial;
if (editaPlano) $("abaPlano").hidden = false;
$("tiposLanc").innerHTML = L.tipos.map(([t, n], i) => '<button type="button" data-tipo="' + t + '"' + (i ? "" : ' class="ativo"') + ">" + n + "</button>").join("");
$("cTipo").innerHTML = L.tipos.map(([t, n]) => '<option value="' + t + '">' + n + "</option>").join("");
if (CASA) document.querySelectorAll(".so-espaco").forEach((e) => e.remove());
if (CASA) { $("tG4").textContent = "Renda por fonte (no ano)"; $("tG2").textContent = "Sobra por mês"; }

/* ---------- período ---------- */
for (let a = hoje.getFullYear() + 1; a >= 2025; a--) $("selAno").insertAdjacentHTML("beforeend", '<option value="' + a + '">' + a + "</option>");
MESES_LONGOS.forEach((m, i) => $("selMes").insertAdjacentHTML("beforeend", '<option value="' + i + '">' + m[0].toUpperCase() + m.slice(1) + "</option>"));
$("selAno").value = ano; $("selMes").value = mes;
$("selAno").addEventListener("change", () => { ano = +$("selAno").value; filtrarAno(); carregarVendas(); desenharTudo(); });
$("selMes").addEventListener("change", () => { mes = +$("selMes").value; desenharTudo(); });

/* ---------- abas ---------- */
document.querySelectorAll(".aba").forEach((b) => b.addEventListener("click", () => {
  aba = b.dataset.aba;
  document.querySelectorAll(".aba").forEach((x) => x.classList.toggle("ativo", x === b));
  document.querySelectorAll("[data-painel]").forEach((s) => { s.hidden = s.dataset.painel !== aba; });
  desenharTudo();
}));
// o menu abre direto numa aba (dre.html?aba=dre)
{ const pedida = new URLSearchParams(location.search).get("aba"); const b = pedida && document.querySelector('.aba[data-aba="' + pedida + '"]'); if (b && !b.hidden) b.click(); }

/* ---------- plano de contas ---------- */
function montarPlano(plano) {
  const docs = []; let ordem = 10, n = 1;
  plano.forEach(([tipo, grupo, nomes, restrita]) => nomes.forEach((nome) => {
    const d = { tipo, grupo, nome, ordem, ativo: true };
    if (restrita) d.restrita = true;
    docs.push(["padrao-" + String(n++).padStart(2, "0"), d]); ordem += 10;
  }));
  return docs;
}
async function semear(colecao, plano) {
  const lote = writeBatch(db);
  montarPlano(plano).forEach(([id, d]) => lote.set(doc(db, colecao, id), d));
  await lote.commit();
}
onSnapshot(collection(db, L.contas), async (snap) => {
  contas = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  if (!contas.length && !semeando) {
    semeando = true;
    try { await semear(L.contas, L.plano); } catch (e) { aviso("Não deu para criar o plano de contas: " + erroBanco(e), true); }
    return;
  }
  // linha "Consulta" (criada depois do plano padrão): a Bia ou a consultoria criam sozinhas ao abrir o DRE
  if (!CASA && editaPlano && !criouConsulta && !contas.some((c) => c.id === "conta-consulta")) {
    criouConsulta = true;
    const t = contas.find((c) => c.id === "padrao-01");
    setDoc(doc(db, L.contas, "conta-consulta"), { tipo: "receita", grupo: "Atendimentos", nome: "Consulta", ordem: t ? (t.ordem || 10) + 1 : 11, ativo: true, restrita: true }).catch(() => {});
  }
  // Michelle lança em conta restrita (ex.: serviço, salário), mas o lançamento some para ela depois
  todasContas = contas.slice(); contaTodas = {}; todasContas.forEach((c) => { contaTodas[c.id] = c; });
  if (parcial) contas = contas.filter((c) => !c.restrita);
  contaMap = {}; contas.forEach((c) => { contaMap[c.id] = c; });
  if (L.vendas) Object.values(CONTAS_VENDAS).forEach((c) => { contaMap[c.id] = c; });
  preencherContas(); preencherContasPR(); desenharTudo();
}, (e) => aviso(erroBanco(e), true));

/* ---------- lançamentos, contas a pagar/receber, vendas, config ---------- */
// Michelle só pode buscar o que não é restrito (a regra do banco exige o filtro na busca)
const qLanc = parcial ? query(collection(db, L.lanc), where("restrito", "==", false)) : collection(db, L.lanc);
onSnapshot(qLanc, (snap) => { lancTodos = snap.docs.map((d) => ({ id: d.id, ...d.data() })); filtrarAno(); desenharTudo(); }, (e) => aviso(erroBanco(e), true));
function filtrarAno() { lanc = lancTodos.filter((l) => +String(l.data).slice(0, 4) === ano); }

const qPR = parcial ? query(collection(db, L.pr), where("restrito", "==", false)) : collection(db, L.pr);
onSnapshot(qPR, (snap) => { prs = snap.docs.map((d) => ({ id: d.id, ...d.data() })); desenharTudo(); }, () => {});

let pararVendas = null;
function carregarVendas() {
  if (!L.vendas) return;
  if (pararVendas) pararVendas();
  const filtro = [where("data", ">=", ano + "-01-01"), where("data", "<=", ano + "-12-31")];
  if (parcial) filtro.unshift(where("restrito", "==", false));   // Michelle: só vendas de produto
  pararVendas = onSnapshot(query(collection(db, "vendas"), ...filtro), (snap) => {
    vendas = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((v) => v.status !== "cancelada"); desenharTudo();
  }, () => { vendas = []; });
}
carregarVendas();

const idConfig = CASA ? "casa" : "espaco";
onSnapshot(doc(db, "configFinanceiro", idConfig), (d) => { config = d.exists() ? d.data() : {}; desenharTudo(); preencherProLabore(); }, () => {});

if (!CASA && completo) {
  onSnapshot(collection(db, "pessoalContas"), async (snap) => {
    contasCasa = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }, () => {});
  $("caixaProLabore").hidden = false;
}

/* ---------- cálculo ---------- */
const zeros = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const soma = (a) => a.reduce((x, y) => x + y, 0);
const mesDe = (iso) => +String(iso).slice(5, 7) - 1;
function calcular() {
  const porConta = {}, porGrupo = {}, tot = { receita: zeros(), cmv: zeros(), despesa: zeros() };
  const somar = (c, m, v) => {
    (porConta[c.id] = porConta[c.id] || zeros())[m] += v;
    tot[c.tipo][m] += v;
    if (c.tipo !== "receita") (porGrupo[c.grupo] = porGrupo[c.grupo] || zeros())[m] += v;
  };
  lanc.forEach((l) => { const c = contaMap[l.contaId]; if (c) somar(c, mesDe(l.data), Number(l.valor) || 0); });
  // venda com conta (serviço ou entrada de cliente) cai na linha do serviço; as outras, nas linhas "Vendas"
  if (L.vendas) vendas.forEach((v) => { const c = (v.contaId && contaMap[v.contaId] && !contaMap[v.contaId].vendas ? contaMap[v.contaId] : null) || CONTAS_VENDAS[v.tipo] || CONTAS_VENDAS.Outro; somar(c, mesDe(v.data), Number(v.total) || 0); });
  const lucroBruto = tot.receita.map((v, i) => v - tot.cmv[i]);
  const resultado = lucroBruto.map((v, i) => v - tot.despesa[i]);
  return { porConta, porGrupo, tot, lucroBruto, resultado };
}

/* ================= LANÇAR ================= */
function escolherTipo(t) {
  tipoSel = t;
  document.querySelectorAll("#tiposLanc [data-tipo]").forEach((b) => b.classList.toggle("ativo", b.dataset.tipo === t));
  $("dicaTipo").textContent = L.dicas[t];
  preencherContas();
}
$("tiposLanc").addEventListener("click", (e) => { const b = e.target.closest("[data-tipo]"); if (b) escolherTipo(b.dataset.tipo); });

function opcoesContas(lista, manter) {
  const grupos = [...new Set(lista.map((c) => c.grupo))];
  return '<option value="">Escolha a conta</option>' + grupos.map((g) =>
    '<optgroup label="' + esc(g) + '">' + lista.filter((c) => c.grupo === g).map((c) => '<option value="' + esc(c.id) + '">' + esc(c.nome) + (parcial && c.restrita ? " 🔒" : "") + "</option>").join("") + "</optgroup>").join("");
}
function preencherContas(manter) {
  const lista = (parcial ? todasContas : contas).filter((c) => c.tipo === tipoSel && (c.ativo !== false || c.id === manter));
  const atual = manter || $("lConta").value;
  $("lConta").innerHTML = opcoesContas(lista);
  if (atual && lista.some((c) => c.id === atual)) $("lConta").value = atual;
}

function limparForm() {
  editId = null; $("formLanc").reset(); $("msgLanc").textContent = "";
  $("lData").value = hojeISO(); $("tituloForm").textContent = "Novo lançamento";
  $("lSalvar").textContent = "Salvar lançamento"; $("lCancelar").hidden = true;
  if ($("lCliente")) $("lCliente").value = "";
}
$("lCancelar").addEventListener("click", limparForm);

// dados comuns de um lançamento do livro atual
function dadosLanc(contaId, valor, data, descricao, esconder) {
  const c = contaTodas[contaId] || contaMap[contaId] || {};
  const d = { data, valor, contaId, tipo: c.tipo || tipoSel, descricao: descricao || "" };
  // cliente (Espaço): do cadastro quando escolhido na lista; senão o nome escrito
  if (!CASA) {
    const txt = ($("lCliente").value || "").trim(), cli = clientesPR.find((x) => numeroCliente(x.numero) + " · " + x.nome === txt);
    d.clienteId = cli ? cli.id : ""; d.clienteNome = cli ? cli.nome : txt;
  }
  if (!CASA) d.restrito = !!c.restrita || (podeEsconder && !!esconder);
  return d;
}

$("formLanc").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgLanc"); msg.textContent = "";
  const valor = lerValor($("lValor").value), data = $("lData").value, contaId = $("lConta").value;
  if (!data) { msg.textContent = "Escolha a data."; return; }
  if (!(valor > 0)) { msg.textContent = "Digite o valor."; $("lValor").focus(); return; }
  if (!contaId) { msg.textContent = "Escolha a conta."; $("lConta").focus(); return; }
  const dados = dadosLanc(contaId, valor, data, $("lDesc").value.trim(), $("lEsconder").checked);
  const some = parcial && dados.restrito;
  const b = $("lSalvar"); b.disabled = true;
  try {
    if (editId) { await updateDoc(doc(db, L.lanc, editId), { ...dados, atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email }); aviso("Lançamento atualizado."); }
    else {
      const ref = await addDoc(collection(db, L.lanc), { ...dados, criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email });
      if (some) anotarEscondido(L.lanc, ref.id, user.uid, ((contaTodas[contaId] || {}).nome || "Lançamento") + (dados.descricao ? " · " + dados.descricao : ""), valor);
      aviso("Lançado: " + moeda(valor) + "." + (some ? " Essa conta é restrita: o lançamento fica guardado, mas não aparece para você." : ""));
    }
    const manterTipo = tipoSel; limparForm(); escolherTipo(manterTipo);
    irPara(data);
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
});
function irPara(data) {
  const a = +data.slice(0, 4), m = mesDe(data);
  if (a !== ano) { ano = a; $("selAno").value = ano; filtrarAno(); carregarVendas(); }
  if (m !== mes) { mes = m; $("selMes").value = mes; }
  desenharTudo();
}

function desenharLancamentos() {
  $("tituloMes").textContent = "Lançamentos de " + MESES_LONGOS[mes] + " de " + ano;
  const doMes = lanc.filter((l) => mesDe(l.data) === mes);
  const vendasMes = L.vendas ? vendas.filter((v) => mesDe(v.data) === mes) : [];
  let ent = soma(vendasMes.map((v) => Number(v.total) || 0)), sai = 0;
  doMes.forEach((l) => { const c = contaMap[l.contaId]; if (!c) return; if (c.tipo === "receita") ent += +l.valor; else sai += +l.valor; });
  $("totaisMes").innerHTML =
    "<div><small>" + L.T.entradas + '</small><b class="v-ent">' + moeda(ent) + "</b></div>" +
    "<div><small>" + L.T.saidas + '</small><b class="v-sai">' + moeda(sai) + "</b></div>" +
    "<div><small>Saldo</small><b class=\"" + (ent - sai < 0 ? "v-sai" : "v-ent") + '">' + moeda(ent - sai) + "</b></div>";
  const f = $("filtro").value.trim().toLowerCase();
  const lista = doMes.filter((l) => { const c = contaMap[l.contaId] || {}; return !f || (c.nome + " " + c.grupo + " " + (l.descricao || "")).toLowerCase().includes(f); })
    .sort((a, b) => b.data.localeCompare(a.data));
  const totVendas = soma(vendasMes.map((v) => Number(v.total) || 0));
  // entradas de clientes e vendas do mês: uma por uma, com o nome de quem pagou (toque no título para abrir ou fechar)
  const doCli = vendasMes.filter((v) => v.clienteNome).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  const balcao = vendasMes.filter((v) => !v.clienteNome);
  const linhaVendas = vendasMes.length ? '<details class="vendas-mes"' + (doCli.length ? " open" : "") + '><summary class="item lanc-item"><span class="item-corpo"><b>Entradas do mês (Vendas e clientes)</b><small>' +
      (doCli.length ? doCli.length + " de clientes" : "") + (doCli.length && balcao.length ? " · " : "") + (balcao.length ? balcao.length + " no balcão (gráfica, sem nome)" : "") +
      ' · entram sozinhas como receita</small></span><span class="item-acoes"><b class="valor v-ent">' + moeda(totVendas) + "</b></span></summary>" +
    doCli.map((v) => '<div class="item lanc-item sub"><span class="hora">' + esc(dataBonita(v.data, false).slice(0, 5)) + '</span><span class="item-corpo"><b>' + esc(v.clienteNome) + "</b><small>" +
      esc([(v.itens || []).map((i) => i.descricao).join(", "), v.forma].filter(Boolean).join(" · ")) + '</small></span><span class="item-acoes"><b class="valor v-ent">' + moeda(v.total) + "</b></span></div>").join("") +
    (balcao.length ? '<div class="item lanc-item sub"><span class="hora">mês</span><span class="item-corpo"><b>Balcão da gráfica</b><small>' + balcao.length + ' venda(s) sem cliente · detalhes em Vendas</small></span><span class="item-acoes"><b class="valor v-ent">' + moeda(soma(balcao.map((v) => Number(v.total) || 0))) + "</b></span></div>" : "") +
    "</details>" : "";
  $("listaLanc").innerHTML = linhaVendas + (lista.length ? lista.map((l) => {
    const c = contaMap[l.contaId] || { nome: "Conta removida", tipo: "despesa", grupo: "" };
    const entrada = c.tipo === "receita";
    const extra = [l.proLabore ? "pró-labore" : "", l.origemPR ? "baixa de conta" : "", l.restrito ? "restrito" : ""].filter(Boolean).join(" · ");
    // em destaque: a pessoa (cliente) ou o que foi; embaixo a conta, a data e o resto
    const dm = dataBonita(l.data, false).slice(0, 5), titulo = l.clienteNome || l.descricao || c.nome;
    return '<div class="item lanc-item">' +
      '<span class="hora">' + esc(dm) + "</span>" +
      '<span class="item-corpo"><b>' + esc(titulo) + "</b><small>" + esc([titulo === c.nome ? "" : c.nome, l.clienteNome && l.descricao ? l.descricao : "", extra,
        l.criadoPorEmail ? "por " + (l.criadoPorEmail.split("@")[0]) : ""].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="item-acoes"><b class="valor ' + (entrada ? "v-ent" : "v-sai") + '">' + (entrada ? "" : "− ") + moeda(l.valor) + "</b>" +
      (l.proLabore ? "" : '<button type="button" class="link" data-ed="' + esc(l.id) + '">Editar</button>') +
      (podeApagar(l) ? '<button type="button" class="link" data-del="' + esc(l.id) + '">Apagar</button>' : "") + "</span></div>";
  }).join("") : (linhaVendas ? "" : '<p class="vazio">Nenhum lançamento neste mês.</p>'));
}
$("filtro").addEventListener("input", desenharLancamentos);
$("listaLanc").addEventListener("click", async (e) => {
  const ed = e.target.closest("[data-ed]"), del = e.target.closest("[data-del]");
  if (ed) {
    const l = lanc.find((x) => x.id === ed.dataset.ed); const c = l && contaMap[l.contaId]; if (!l) return;
    editId = l.id; escolherTipo(c ? c.tipo : "despesa"); preencherContas(l.contaId);
    $("lData").value = l.data; $("lValor").value = String(l.valor).replace(".", ","); $("lConta").value = l.contaId; $("lDesc").value = l.descricao || "";
    if (!CASA) { const cli = clientesPR.find((x) => x.id === l.clienteId); $("lCliente").value = cli ? numeroCliente(cli.numero) + " · " + cli.nome : (l.clienteNome || ""); }
    $("lEsconder").checked = !!l.restrito && !(c && c.restrita);
    $("tituloForm").textContent = "Editar lançamento"; $("lSalvar").textContent = "Salvar alteração"; $("lCancelar").hidden = false;
    $("lValor").focus(); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (del) {
    const l = lanc.find((x) => x.id === del.dataset.del); if (!l) return;
    const aviso2 = l.proLabore ? "\n\nÉ um pró-labore: o lançamento correspondente na Casa também será apagado." : l.origemPR ? "\n\nA conta a pagar/receber volta a ficar em aberto." : "";
    if (!confirm("Apagar o lançamento de " + moeda(l.valor) + " (" + ((contaMap[l.contaId] || {}).nome || "") + ")?" + aviso2)) return;
    try {
      const lote = writeBatch(db);
      lote.delete(doc(db, L.lanc, l.id));
      if (l.proLabore && l.vinculo) lote.delete(doc(db, CASA ? "lancamentos" : "pessoalLancamentos", l.vinculo));
      if (l.origemPR && prs.some((p) => p.id === l.origemPR)) lote.update(doc(db, L.pr, l.origemPR), { status: "aberto", pagoEm: "", lancamentoId: "" });
      await lote.commit(); aviso("Lançamento apagado.");
    } catch (err) { aviso(erroBanco(err), true); }
  }
});

/* ---------- pró-labore (Espaço → Casa) ---------- */
function preencherProLabore() {
  if (CASA || !completo) return;
  if (config.proLaboreDefinido && document.activeElement !== $("plDefinido")) $("plDefinido").value = config.proLaboreDefinido.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
  if (!$("plData").value) $("plData").value = hojeISO();
}
$("plSalvarValor").addEventListener("click", async () => {
  const v = lerValor($("plDefinido").value);
  if (!(v > 0)) { aviso("Digite o valor do pró-labore.", true); return; }
  try { await setDoc(doc(db, "configFinanceiro", "espaco"), { proLaboreDefinido: v }, { merge: true }); aviso("Pró-labore definido: " + moeda(v) + " por mês."); }
  catch (e) { aviso(erroBanco(e), true); }
});
$("plLancar").addEventListener("click", async () => {
  const v = lerValor($("plDefinido").value), data = $("plData").value;
  if (!(v > 0) || !data) { aviso("Preencha o valor e a data do pró-labore.", true); return; }
  const cEsp = contas.find((c) => c.nome === "Pró-labore" && c.tipo === "despesa");
  if (!cEsp) { aviso("A conta “Pró-labore” não existe no plano do Espaço.", true); return; }
  try {
    if (!contasCasa.length) await semear("pessoalContas", PLANO_CASA);
    const idCasa = (contasCasa.find((c) => c.nome === "Pró-labore (do Espaço)") || {}).id || "padrao-01";
    if (!confirm("Lançar pró-labore de " + moeda(v) + " em " + dataBonita(data, false) + "?\n\nSai do Espaço como despesa e entra na Casa como renda.")) return;
    const refEsp = doc(collection(db, "lancamentos")), refCasa = doc(collection(db, "pessoalLancamentos"));
    const base = { valor: v, data, criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email, proLabore: true };
    const lote = writeBatch(db);
    lote.set(refEsp, { ...base, contaId: cEsp.id, tipo: "despesa", restrito: !!cEsp.restrita, descricao: "Pró-labore da Bia", vinculo: refCasa.id });
    lote.set(refCasa, { ...base, contaId: idCasa, tipo: "receita", descricao: "Pró-labore do Espaço", vinculo: refEsp.id });
    await lote.commit();
    aviso("Pró-labore lançado: " + moeda(v) + " saiu do Espaço e entrou na Casa.");
    irPara(data);
  } catch (e) { aviso(erroBanco(e), true); }
});
function statusProLabore() {
  if (CASA || !completo) return;
  const doMes = lanc.filter((l) => l.proLabore && mesDe(l.data) === mes);
  const total = soma(doMes.map((l) => +l.valor));
  const def = config.proLaboreDefinido || 0;
  $("plStatus").textContent = def
    ? "Em " + MESES_LONGOS[mes] + ": " + moeda(total) + " lançado de " + moeda(def) + " definido" + (total >= def ? ". Pró-labore do mês completo." : ".")
    : "Defina o valor mensal do pró-labore para acompanhar mês a mês.";
}

/* ================= A PAGAR E RECEBER ================= */
document.querySelectorAll("[data-pr]").forEach((b) => b.addEventListener("click", () => {
  prTipo = b.dataset.pr;
  document.querySelectorAll("[data-pr]").forEach((x) => x.classList.toggle("ativo", x === b));
  document.querySelectorAll(".so-receber").forEach((x) => { x.hidden = CASA || prTipo !== "receber"; });
  preencherContasPR();
}));
/* clientes para ligar a entrada ao cadastro (só quem vê clientes; o Roberto lança sem cliente) */
let clientesPR = [];
if (!CASA) onSnapshot(collection(db, "clientes"), (snap) => {
  clientesPR = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.excluido).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  $("prListaClientes").innerHTML = clientesPR.map((c) => '<option value="' + esc(numeroCliente(c.numero) + " · " + c.nome) + '">').join("");
}, () => {});
$("prAguardando").addEventListener("change", () => { $("prVenc").disabled = $("prAguardando").checked; });
function preencherContasPR() {
  const tipos = prTipo === "receber" ? ["receita"] : ["cmv", "despesa"];
  $("prConta").innerHTML = opcoesContas((parcial ? todasContas : contas).filter((c) => tipos.includes(c.tipo) && c.ativo !== false));
}
$("formPR").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgPR"); msg.textContent = "";
  const desc = $("prDesc").value.trim(), venc = $("prVenc").value, valor = lerValor($("prValor").value), contaId = $("prConta").value;
  const vezes = +$("prRepetir").value;
  const aguardando = !CASA && prTipo === "receber" && $("prAguardando").checked;
  const txtCli = !CASA && prTipo === "receber" ? $("prCliente").value.trim() : "";
  const cli = clientesPR.find((x) => numeroCliente(x.numero) + " · " + x.nome === txtCli);
  if (!desc) { msg.textContent = "Escreva a descrição."; return; }
  if (!venc && !aguardando) { msg.textContent = "Escolha o vencimento."; return; }
  if (aguardando && vezes > 1) { msg.textContent = "Entrada aguardando não repete: escolha “Não repetir”."; return; }
  if (!(valor > 0)) { msg.textContent = "Digite o valor."; return; }
  if (!contaId) { msg.textContent = "Escolha a conta."; return; }
  const c = contaTodas[contaId] || contaMap[contaId] || {};
  const esconder = podeEsconder && $("prEsconder").checked;
  try {
    const lote = writeBatch(db);
    const grupo = vezes > 1 ? doc(collection(db, L.pr)).id : "";
    for (let i = 0; i < vezes; i++) {
      let vencI = "";
      if (!aguardando) {
        const d = new Date(+venc.slice(0, 4), +venc.slice(5, 7) - 1 + i, 1);
        const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        vencI = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(Math.min(+venc.slice(8, 10), ultimo)).padStart(2, "0");
      }
      const item = { tipo: prTipo, descricao: desc + (vezes > 1 ? " (" + (i + 1) + "/" + vezes + ")" : ""), valor, vencimento: vencI, contaId,
        status: aguardando ? "aguardando" : "aberto", pagoEm: "", lancamentoId: "", grupoRepeticao: grupo, criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email };
      if (!CASA && prTipo === "receber") Object.assign(item, { clienteId: cli ? cli.id : "", clienteNome: cli ? cli.nome : txtCli, servico: c.nome || "" });
      if (!CASA) item.restrito = !!c.restrita || esconder;
      const refPR = doc(collection(db, L.pr));
      lote.set(refPR, item);
      if (parcial && item.restrito) anotarEscondido(L.pr, refPR.id, user.uid, (prTipo === "receber" ? "A receber · " : "A pagar · ") + item.descricao, valor);
    }
    await lote.commit();
    $("formPR").reset(); $("prVenc").disabled = false; preencherContasPR();
    aviso((vezes > 1 ? vezes + " vencimentos criados." : "Conta salva.") + (parcial && c.restrita ? " Essa conta é restrita: fica guardada, mas não aparece para você." : ""));
  } catch (err) { msg.textContent = erroBanco(err); }
});

if (completo) {
  $("caixaSaldo").hidden = false;
  $("salvarSaldo").addEventListener("click", async () => {
    const v = lerValor($("saldoConta").value);
    try { await setDoc(doc(db, "configFinanceiro", idConfig), { saldoConta: v, saldoEm: hojeISO() }, { merge: true }); aviso("Saldo salvo."); }
    catch (e) { aviso(erroBanco(e), true); }
  });
}

function desenharPR() {
  const h = hojeISO(), lim = somaDias(h, 30);
  const abertos = prs.filter((p) => p.status !== "pago" && p.status !== "aguardando" && p.status !== "cancelada" && p.vencimento && p.vencimento <= lim).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const receber = soma(abertos.filter((p) => p.tipo === "receber").map((p) => +p.valor));
  const pagar = soma(abertos.filter((p) => p.tipo === "pagar").map((p) => +p.valor));
  const temSaldo = completo && typeof config.saldoConta === "number";
  if (completo && config.saldoConta != null && document.activeElement !== $("saldoConta")) $("saldoConta").value = Number(config.saldoConta).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
  $("resumoFluxo").innerHTML =
    '<div><small>A receber</small><b class="v-ent">' + moeda(receber) + "</b></div>" +
    '<div><small>A pagar</small><b class="v-sai">' + moeda(pagar) + "</b></div>" +
    (temSaldo ? '<div><small>Saldo previsto em 30 dias</small><b class="' + (config.saldoConta + receber - pagar < 0 ? "v-sai" : "v-ent") + '">' + moeda(config.saldoConta + receber - pagar) + "</b></div>"
              : '<div><small>Diferença</small><b class="' + (receber - pagar < 0 ? "v-sai" : "v-ent") + '">' + moeda(receber - pagar) + "</b></div>");
  let saldo = temSaldo ? config.saldoConta : null;
  $("listaPR").innerHTML = abertos.length ? abertos.map((p) => {
    const c = contaMap[p.contaId] || {};
    const vencido = p.vencimento < h, hojeVence = p.vencimento === h;
    if (saldo !== null) saldo += p.tipo === "receber" ? +p.valor : -p.valor;
    return '<div class="item pr-item' + (vencido ? " vencido" : "") + '">' +
      '<span class="hora">' + esc(dataBonita(p.vencimento, false).slice(0, 5)) + "<small>" + (vencido ? "vencida" : hojeVence ? "hoje" : esc(dataBonita(p.vencimento).split(",")[0])) + "</small></span>" +
      '<span class="item-corpo"><b>' + esc(p.clienteNome ? p.clienteNome + " · " + p.descricao : p.descricao) + "</b><small>" + esc([c.nome, p.tipo === "receber" ? "a receber" : "a pagar", saldo !== null ? "saldo depois: " + moeda(saldo) : ""].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="item-acoes"><b class="valor ' + (p.tipo === "receber" ? "v-ent" : "v-sai") + '">' + (p.tipo === "receber" ? "" : "− ") + moeda(p.valor) + "</b>" +
      '<button type="button" class="btn peq" data-baixa="' + esc(p.id) + '">' + (p.tipo === "receber" ? (!CASA && viraVenda(p) ? "Dar entrada" : "Recebido") : "Pago") + "</button>" +
      (podeApagar(p) ? '<button type="button" class="link" data-delpr="' + esc(p.id) + '">Apagar</button>' : "") + "</span></div>";
  }).join("") : '<p class="vazio">Nada a pagar ou receber nos próximos 30 dias.</p>';
  const agu = prs.filter((p) => p.status === "aguardando").sort((a, b) => (a.clienteNome || a.descricao).localeCompare(b.clienteNome || b.descricao, "pt-BR"));
  $("caixaAguardando").hidden = !agu.length;
  $("tituloAguardando").textContent = "⚠️ Aguardando resposta ou pagamento (" + agu.length + " · " + moeda(soma(agu.map((p) => +p.valor))) + ")";
  $("listaAguardando").innerHTML = agu.map((p) => {
    const c = contaMap[p.contaId] || {};
    return '<div class="item pr-item"><span class="item-corpo"><b>' + esc(p.clienteNome ? p.clienteNome + " · " + p.descricao : p.descricao) + "</b><small>" + esc([c.nome, "sem data: começa quando confirmar"].join(" · ")) + "</small></span>" +
      '<span class="item-acoes"><b class="valor v-ent">' + moeda(p.valor) + '</b><button type="button" class="btn peq" data-baixa="' + esc(p.id) + '">Dar entrada</button>' +
      (podeApagar(p) ? '<button type="button" class="link" data-delpr="' + esc(p.id) + '">Apagar</button>' : "") + "</span></div>";
  }).join("");
  const pagas = prs.filter((p) => p.status === "pago" && p.pagoEm >= somaDias(h, -60)).sort((a, b) => b.pagoEm.localeCompare(a.pagoEm));
  $("listaPagas").innerHTML = pagas.length ? pagas.map((p) =>
    '<div class="item pr-item pago"><span class="item-corpo"><b>' + esc(p.clienteNome ? p.clienteNome + " · " + p.descricao : p.descricao) + "</b><small>" + (p.tipo === "receber" ? "recebido" : "pago") + " em " + esc(dataBonita(p.pagoEm, false)) + (p.vendaId ? " · em Vendas" : "") + (p.forma ? " · " + esc(p.forma) : "") +
    '</small></span><span class="item-acoes"><b class="valor">' + moeda(p.valor) + "</b>" +
    (completo || (parcial && p.baixaPorEmail === user.email && p.pagoEm >= somaDias(h, -1)) ? '<button type="button" class="link" data-desfazer="' + esc(p.id) + '">Desfazer</button>' : "") + "</span></div>").join("") : '<p class="vazio peq">Nenhuma ainda.</p>';
}
async function cliquePR(e) {
  const bx = e.target.closest("[data-baixa]"), del = e.target.closest("[data-delpr]");
  if (bx && !CASA) {
    const p = prs.find((x) => x.id === bx.dataset.baixa);
    if (p && viraVenda(p)) {
      const r = await janelaEntrada(p, "Ao confirmar, vira venda realizada (aparece em Vendas) e sobe para o DRE na linha “" + ((contaMap[p.contaId] || {}).nome || "do serviço") + "”.");
      if (!r) return;
      try { await darEntrada(db, user, p, r); aviso("Entrada feita: " + moeda(p.valor) + " · já está em Vendas e no DRE."); }
      catch (err) { aviso(erroBanco(err), true); }
      return;
    }
  }
  if (bx) {
    const p = prs.find((x) => x.id === bx.dataset.baixa); if (!p) return;
    const quando = prompt("Data do " + (p.tipo === "receber" ? "recebimento" : "pagamento") + " (dd/mm/aaaa):", dataBonita(hojeISO(), false));
    if (quando === null) return;
    const m = quando.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) { aviso("Data inválida. Use dd/mm/aaaa.", true); return; }
    const data = m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
    try {
      const ref = doc(collection(db, L.lanc));
      const lote = writeBatch(db);
      lote.set(ref, { ...dadosLanc(p.contaId, +p.valor, data, p.descricao, !!p.restrito), origemPR: p.id, criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email });
      lote.update(doc(db, L.pr, p.id), { status: "pago", pagoEm: data, lancamentoId: ref.id, baixaPorEmail: user.email });
      await lote.commit();
      aviso("Baixa feita: " + moeda(p.valor) + " lançado no " + (CASA ? "financeiro da casa" : "DRE") + ".");
    } catch (err) { aviso(erroBanco(err), true); }
  }
  if (del) {
    const p = prs.find((x) => x.id === del.dataset.delpr); if (!p) return;
    if (!confirm("Apagar “" + p.descricao + "”?")) return;
    try { await deleteDoc(doc(db, L.pr, p.id)); aviso("Apagada."); } catch (err) { aviso(erroBanco(err), true); }
  }
}
$("listaPR").addEventListener("click", cliquePR);
$("listaAguardando").addEventListener("click", cliquePR);
$("listaPagas").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-desfazer]"); if (!b) return;
  const p = prs.find((x) => x.id === b.dataset.desfazer); if (!p) return;
  if (!confirm("Desfazer a baixa de “" + p.descricao + "”? " + (p.vendaId ? "A venda fica cancelada (sai de Vendas e do DRE)" : "O lançamento sai do DRE") + " e a conta volta a ficar em aberto.")) return;
  if (p.vendaId) { try { await desfazerEntrada(db, user, p); aviso("Entrada desfeita."); } catch (err) { aviso(erroBanco(err), true); } return; }
  try {
    const lote = writeBatch(db);
    if (p.lancamentoId) lote.delete(doc(db, L.lanc, p.lancamentoId));
    lote.update(doc(db, L.pr, p.id), { status: "aberto", pagoEm: "", lancamentoId: "" });
    await lote.commit(); aviso("Baixa desfeita.");
  } catch (err) { aviso(erroBanco(err), true); }
});

/* ================= DRE DO ANO ================= */
const num = (v) => (v ? (OCULTO ? "•••••" : v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : "–");
const pct = (v) => (isFinite(v) ? (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "–");
function linha(rotulo, valores, classe, ehPct, totalPct, tag) {
  const cel = (v, i) => '<td class="' + (i === mes ? "mes-atual " : "") + (v < 0 ? "neg" : "") + '">' + (ehPct ? pct(v) : num(v)) + "</td>";
  return '<tr class="' + classe + '"><td>' + esc(rotulo) + (tag ? ' <span class="tag-vendas">' + tag + "</span>" : "") + "</td>" + valores.map(cel).join("") +
    '<td class="' + ((ehPct ? totalPct : soma(valores)) < 0 ? "neg" : "") + '">' + (ehPct ? pct(totalPct) : num(soma(valores))) + "</td></tr>";
}
function desenharDre(d) {
  const mostrar = $("mostrarZeradas").checked;
  const div = (a, b) => a.map((v, i) => (b[i] ? v / b[i] : NaN));
  const doTipo = (t, extras = []) => contas.filter((c) => c.tipo === t).concat(extras).filter((c) => mostrar || soma(d.porConta[c.id] || zeros()) !== 0);
  const rec = soma(d.tot.receita);
  let h = "<thead><tr><th>Conta</th>" + MESES.map((m, i) => '<th class="' + (i === mes ? "mes-atual" : "") + '">' + m + "</th>").join("") + "<th>Total</th></tr></thead><tbody>";
  h += linha(CASA ? "Renda" : "Receita bruta", d.tot.receita, "tot");
  doTipo("receita", L.vendas ? Object.values(CONTAS_VENDAS) : []).forEach((c) => { h += linha(c.nome, d.porConta[c.id] || zeros(), "sub", false, 0, c.vendas ? "Vendas" : c.restrita ? "Restrita" : ""); });
  if (!CASA) {
    h += linha("(−) Custos diretos", d.tot.cmv, "tot");
    doTipo("cmv").forEach((c) => { h += linha(c.nome, d.porConta[c.id] || zeros(), "sub"); });
    h += linha("Lucro bruto", d.lucroBruto, "tot");
    h += linha("Margem bruta", div(d.lucroBruto, d.tot.receita), "pct", true, rec ? soma(d.lucroBruto) / rec : NaN);
  }
  [...new Set(contas.filter((c) => c.tipo === "despesa").map((c) => c.grupo))].forEach((g) => {
    const doGrupo = doTipo("despesa").filter((c) => c.grupo === g);
    if (!doGrupo.length) return;
    h += linha("(−) " + g, d.porGrupo[g] || zeros(), "grupo");
    doGrupo.forEach((c) => { h += linha(c.nome, d.porConta[c.id] || zeros(), "sub"); });
  });
  h += linha("Total de " + L.T.despesas.toLowerCase(), d.tot.despesa, "tot");
  h += linha(L.T.resultado, d.resultado, "resultado");
  h += linha(L.T.margem, div(d.resultado, d.tot.receita), "pct", true, rec ? soma(d.resultado) / rec : NaN);
  $("tabDre").innerHTML = h + "</tbody>";
  $("notaDre").textContent = CASA ? "O pró-labore lançado no DRE do Espaço aparece aqui como renda." :
    "As linhas marcadas com “Vendas” vêm do módulo Vendas (vendas canceladas não entram). Entradas de clientes e serviços vendidos entram na linha do serviço." + (parcial ? " Contas restritas não aparecem para você." : "");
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
  const cards = CASA ? [
    ["Renda do mês", moeda(rec), variacao(rec, g(d.tot.receita))],
    ["Gastos do mês", moeda(d.tot.despesa[mes]), variacao(d.tot.despesa[mes], g(d.tot.despesa), true)],
    ["Sobra do mês", '<span class="' + (res < 0 ? "desce" : "sobe") + '">' + moeda(res) + "</span>", rec ? pct(res / rec) + " da renda" : ""],
    ["Pró-labore recebido", moeda(soma(lanc.filter((l) => l.proLabore && mesDe(l.data) === mes).map((l) => +l.valor))), "vindo do Espaço"]
  ] : [
    ["Receita do mês", moeda(rec), variacao(rec, g(d.tot.receita))],
    ["Lucro bruto", moeda(d.lucroBruto[mes]), rec ? "margem de " + pct(d.lucroBruto[mes] / rec) : "sem receita no mês"],
    ["Despesas do mês", moeda(d.tot.despesa[mes]), rec ? pct(d.tot.despesa[mes] / rec) + " da receita" : variacao(d.tot.despesa[mes], g(d.tot.despesa), true)],
    ["Resultado", '<span class="' + (res < 0 ? "desce" : "sobe") + '">' + moeda(res) + "</span>", rec ? "margem líquida: " + pct(res / rec) : ""]
  ];
  $("kpis").innerHTML = cards.map((c) => '<div class="kpi"><small>' + c[0] + "</small><b>" + c[1] + "</b><span>" + c[2] + "</span></div>").join("");
}
function desenharLeituras(d) {
  const Ls = [], nome = MESES_LONGOS[mes];
  const rec = d.tot.receita[mes], cmv = d.tot.cmv[mes], desp = d.tot.despesa[mes], res = d.resultado[mes], lb = d.lucroBruto[mes];
  const tem = lanc.some((l) => mesDe(l.data) === mes) || vendas.some((v) => mesDe(v.data) === mes);
  $("tituloLeituras").textContent = "Leituras de " + nome + " de " + ano;
  if (!tem) Ls.push(["alerta", "Ainda não há lançamentos em " + nome + ". Lance as entradas e saídas para o painel e as leituras ganharem vida."]);
  else {
    if (res < 0) Ls.push(["alerta", CASA ? "Os gastos passaram a renda em " + moeda(-res) + "." : "O mês fechou no vermelho: as saídas passaram as entradas em " + moeda(-res) + "."]);
    else if (rec > 0) Ls.push(["bom", CASA ? "Sobraram " + moeda(res) + ", " + pct(res / rec) + " da renda." : "O mês fechou positivo: resultado de " + moeda(res) + ", margem líquida de " + pct(res / rec) + "."]);
    if (mes > 0 && d.tot.receita[mes - 1] > 0 && rec > 0) {
      const v = (rec - d.tot.receita[mes - 1]) / d.tot.receita[mes - 1];
      Ls.push([v >= 0 ? "bom" : "alerta", "A " + L.T.receita.toLowerCase() + " " + (v >= 0 ? "subiu " : "caiu ") + pct(Math.abs(v)) + " em relação a " + MESES_LONGOS[mes - 1] + "."]);
    }
    let maiorG = null, maiorV = 0;
    Object.keys(d.porGrupo).forEach((gr) => { if (d.porGrupo[gr][mes] > maiorV) { maiorV = d.porGrupo[gr][mes]; maiorG = gr; } });
    if (maiorG) Ls.push(["", maiorG + " foi o maior peso nas " + L.T.saidas.toLowerCase() + ": " + moeda(maiorV) + (rec ? " (" + pct(maiorV / rec) + " da " + L.T.receita.toLowerCase() + ")." : ".")]);
    if (!CASA) {
      const recConta = contas.filter((c) => c.tipo === "receita").concat(Object.values(CONTAS_VENDAS))
        .map((c) => [c.nome, (d.porConta[c.id] || zeros())[mes]]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
      if (recConta.length && rec) Ls.push(["", recConta[0][0] + " trouxe " + pct(recConta[0][1] / rec) + " da receita do mês (" + moeda(recConta[0][1]) + ")."]);
      if (rec > 0 && lb > 0 && desp > 0) {
        const pe = desp / (lb / rec);
        Ls.push([rec >= pe ? "bom" : "alerta", "Com a margem atual, o Espaço precisa faturar cerca de " + moeda(pe) + " por mês para cobrir as despesas. " +
          (rec >= pe ? "Neste mês passou desse ponto em " + moeda(rec - pe) + "." : "Neste mês faltaram " + moeda(pe - rec) + ".")]);
      }
      if (rec > 0 && cmv === 0 && vendas.some((v) => mesDe(v.data) === mes && v.tipo === "Gráfica"))
        Ls.push(["", "Houve vendas da gráfica, mas nenhum custo de papel e tinta lançado. Lance as compras em “Custo direto” para ver o lucro real da gráfica."]);
    }
  }
  const vencidas = prs.filter((p) => p.status !== "pago" && p.vencimento < hojeISO());
  if (vencidas.length) Ls.push(["alerta", vencidas.length + " conta(s) vencida(s) em “A pagar e receber”, somando " + moeda(soma(vencidas.map((p) => +p.valor))) + "."]);
  const ult = lanc.map((l) => l.data).sort().pop();
  if (ano === hoje.getFullYear() && mes === hoje.getMonth() && ult) {
    const dias = Math.floor((new Date(hojeISO()) - new Date(ult)) / 86400000);
    if (dias > 3) Ls.push(["alerta", "O último lançamento foi há " + dias + " dias. Lançar todo dia mantém os números confiáveis."]);
  }
  $("leituras").innerHTML = Ls.map((x) => '<li class="' + x[0] + '">' + esc(x[1]) + "</li>").join("");
}
const CORES = ["#55652F", "#B8964E", "#8FB3AE", "#C9742F", "#7A6A9E", "#3D4922", "#D9B977", "#9A3A26", "#5E7A8C", "#A7B57A"];
function grafico(id, cfg) { if (graficos[id]) graficos[id].destroy(); graficos[id] = new Chart($(id), cfg); }
const tick = (v) => OCULTO ? "R$ •••" : "R$ " + Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 });
const tip = { callbacks: { label: (c) => (c.dataset.label ? c.dataset.label + ": " : "") + moeda(c.parsed.y !== undefined ? c.parsed.y : c.parsed) } };
function desenharGraficos(d) {
  if (typeof Chart === "undefined") return;
  Chart.defaults.font.family = "Nunito Sans, system-ui, sans-serif"; Chart.defaults.color = "#5E6354";
  const saidas = d.tot.cmv.map((v, i) => v + d.tot.despesa[i]);
  grafico("g1", { type: "bar", data: { labels: MESES, datasets: [
    { label: L.T.entradas, data: d.tot.receita, backgroundColor: "#55652F", borderRadius: 4 },
    { label: L.T.saidas, data: saidas, backgroundColor: "#C9742F", borderRadius: 4 }] },
    options: { maintainAspectRatio: false, plugins: { tooltip: tip }, scales: { y: { ticks: { callback: tick } } } } });
  grafico("g2", { type: "line", data: { labels: MESES, datasets: [{ label: L.T.resultado, data: d.resultado, borderColor: "#3D4922", backgroundColor: "rgba(184,150,78,.18)", fill: true, tension: .3,
    pointBackgroundColor: d.resultado.map((v) => (v < 0 ? "#9A3A26" : "#B8964E")), pointRadius: 4 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tip }, scales: { y: { ticks: { callback: tick } } } } });
  const grupos = Object.keys(d.porGrupo).map((g) => [g, soma(d.porGrupo[g])]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  grafico("g3", { type: "doughnut", data: { labels: grupos.map((x) => x[0]), datasets: [{ data: grupos.map((x) => x[1]), backgroundColor: CORES }] },
    options: { maintainAspectRatio: false, plugins: { legend: { position: "right" }, tooltip: { callbacks: { label: (c) => c.label + ": " + moeda(c.parsed) } } } } });
  const fontes = contas.filter((c) => c.tipo === "receita").concat(L.vendas ? Object.values(CONTAS_VENDAS) : [])
    .map((c) => [c.nome, soma(d.porConta[c.id] || zeros())]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  grafico("g4", { type: "bar", data: { labels: fontes.map((x) => x[0]), datasets: [{ label: L.T.receita, data: fontes.map((x) => x[1]), backgroundColor: "#B8964E", borderRadius: 4 }] },
    options: { indexAxis: "y", maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => moeda(c.parsed.x) } } }, scales: { x: { ticks: { callback: tick } } } } });
}

/* ================= PLANO DE CONTAS ================= */
function desenharPlano() {
  $("listaGrupos").innerHTML = [...new Set(contas.map((c) => c.grupo))].map((g) => '<option value="' + esc(g) + '">').join("");
  const NOMES = Object.fromEntries(L.tipos);
  $("ajudaPlano").textContent = "Contas desativadas somem da hora de lançar, mas continuam no histórico." + (CASA ? "" : " Contas restritas (🔒) só a Bia, o Roberto e a consultoria veem e lançam.");
  $("tabContas").innerHTML = "<thead><tr><th>Conta</th><th>Tipo</th><th>Grupo</th><th>Situação</th><th></th></tr></thead><tbody>" +
    contas.map((c) => '<tr class="' + (c.ativo === false ? "pct" : "") + '"><td>' + (c.restrita ? "🔒 " : "") + esc(c.nome) + "</td><td>" + (NOMES[c.tipo] || c.tipo) + "</td><td>" + esc(c.grupo) + "</td><td>" +
      (c.ativo === false ? "Desativada" : "Ativa") + '</td><td><button type="button" class="link" data-tog="' + esc(c.id) + '">' + (c.ativo === false ? "Reativar" : "Desativar") + "</button>" +
      (CASA ? "" : ' <button type="button" class="link" data-rest="' + esc(c.id) + '">' + (c.restrita ? "Liberar para a recepção" : "Restringir") + "</button>") + "</td></tr>").join("") + "</tbody>";
}
$("tabContas").addEventListener("click", async (e) => {
  const t = e.target.closest("[data-tog]"), r = e.target.closest("[data-rest]");
  const c = contas.find((x) => x.id === (t || r || {}).dataset?.[t ? "tog" : "rest"]); if (!c) return;
  try {
    if (t) await updateDoc(doc(db, L.contas, c.id), { ativo: c.ativo === false });
    if (r) {
      if (!confirm((c.restrita ? "Liberar" : "Restringir") + " “" + c.nome + "”?\n\nVale para os próximos lançamentos. Os já feitos continuam como estavam.")) return;
      await updateDoc(doc(db, L.contas, c.id), { restrita: !c.restrita });
    }
  } catch (err) { aviso(erroBanco(err), true); }
});
$("formConta").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgConta"); msg.textContent = "";
  const tipo = $("cTipo").value, grupo = $("cGrupo").value.trim(), nome = $("cNome").value.trim();
  if (!grupo || !nome) { msg.textContent = "Preencha o grupo e o nome da conta."; return; }
  if (contas.some((c) => c.tipo === tipo && c.nome.toLowerCase() === nome.toLowerCase())) { msg.textContent = "Já existe uma conta com esse nome."; return; }
  const doGrupo = contas.filter((c) => c.grupo === grupo);
  const ordem = (doGrupo.length ? Math.max(...doGrupo.map((c) => c.ordem || 0)) : Math.max(0, ...contas.map((c) => c.ordem || 0))) + 1;
  try { await addDoc(collection(db, L.contas), { tipo, grupo, nome, ordem, ativo: true }); $("cNome").value = ""; aviso("Conta criada."); }
  catch (err) { msg.textContent = erroBanco(err); }
});

/* ---------- desenhar ---------- */
function desenharTudo() {
  if (!contas.length) return;
  const d = calcular();
  statusProLabore();
  if (aba === "lancar") desenharLancamentos();
  if (aba === "contas-pr") desenharPR();
  if (aba === "dre") desenharDre(d);
  if (aba === "painel") { desenharKpis(d); desenharLeituras(d); desenharGraficos(d); }
  if (aba === "plano") desenharPlano();
}

limparForm(); escolherTipo("receita"); preencherContasPR();
