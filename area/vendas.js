/* Vendas do balcão (gráfica) e de serviços, com total do dia e do mês. */
import { db, $, esc, exigirAcesso, hojeISO, somaDias, dataBonita, moeda, moedaSempre, lerValor, numeroCliente, aviso, erroBanco, mascaraTel, linkWhats } from "./comum.js?v=202612291913";
import { PRECOS_GRAFICA, SERVICOS, FORMAS_PAGAMENTO, COMO_CONHECEU, CONTA_DO_SERVICO, SERVICOS_PRODUTO } from "./listas.js?v=202612291913";
import { darEntrada, janelaEntrada, manterEmDia } from "./entradas.js?v=202612291913";
import { meuRecente, anotarEscondido, caixaEscondidos } from "./meus.js?v=202612291913";
import {
  collection, doc, onSnapshot, query, where, orderBy, addDoc, updateDoc, deleteDoc, serverTimestamp, getDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const { user, papel } = await exigirAcesso(["admin", "consultor", "recepcao", "consulta"], "Vendas");
// "consulta" (Daniel): só VÊ as vendas da gráfica (as não restritas), o relatório e a planilha. Não lança nem corrige.
const soLeitura = papel === "consulta";
// Michelle (recepção) vê venda de produto (gráfica, xerox, outros) e de sublocação de sala.
// Ela pode LANÇAR venda de serviço de atendimento, mas depois de salva a venda é restrita e não aparece para ela.
const soProdutos = papel === "recepcao" || soLeitura;
if (soLeitura) {
  document.body.classList.add("so-leitura");
  const nova = document.querySelector('section[aria-labelledby="tNova"]'); if (nova) nova.hidden = true;
  const rec = document.querySelector(".entradas-caixa"); if (rec) rec.hidden = true;
}
if (soProdutos) {
  document.querySelectorAll(".so-servicos").forEach((e) => e.remove());
  const t = document.getElementById("tReceber"); if (t) t.textContent = "A receber";
}
if (soProdutos && !soLeitura) caixaEscondidos($("meusEscondidos"), user);
// contas abertas para a recepção (ex.: sublocação); serviço de conta restrita ou desconhecida fica escondido
let contasAbertas = new Set();
onSnapshot(collection(db, "planoContas"), (snap) => { contasAbertas = new Set(snap.docs.filter((d) => !d.data().restrita).map((d) => d.id)); }, () => {});

let tipo = "Gráfica";
let itens = [];          // { descricao, qtd, unit }
let forma = "Pix";
let dia = hojeISO();
let doMes = [];
let clientes = [];
let pararMes = null, mesCarregado = "";
let editando = null;     // venda sendo corrigida (Editar)

/* ---------- cardápio e serviços ---------- */
const desenharCardapio = (lista) => { $("cardapio").innerHTML = lista.map((g) =>
  '<p class="rotulo">' + esc(g.grupo) + '</p><div class="botoes">' +
  g.itens.map(([n, v]) => '<button type="button" class="pilula" data-n="' + esc(n) + '" data-v="' + v + '">' + esc(n) + " <b>" + (v ? moedaSempre(v) : "") + "</b></button>").join("") +
  "</div>").join(""); };
desenharCardapio(PRECOS_GRAFICA);
// preços mudados pela Bia em "Preços da gráfica" (config/precosGrafica); sem isso, vale a lista de fábrica
getDoc(doc(db, "config", "precosGrafica")).then((s) => {
  const g = s.exists() && s.data().grupos;
  if (Array.isArray(g) && g.length) desenharCardapio(g.map((x) => ({ grupo: x.grupo, itens: (x.itens || []).map((i) => [i.nome, Number(i.valor) || 0]) })));
}).catch(() => {});
$("servicosRapidos").innerHTML = '<div class="botoes">' + SERVICOS.filter((s) => !/Gráfica/.test(s)).map((s) =>
  '<button type="button" class="pilula" data-n="' + esc(s) + '" data-v="0">' + esc(s) + "</button>").join("") + "</div>";
$("formas").innerHTML = FORMAS_PAGAMENTO.map((f) => '<button type="button" class="pilula forma' + (f === forma ? " ativo" : "") + '" data-f="' + esc(f) + '">' + esc(f) + "</button>").join("");

function adicionar(descricao, unit) {
  const ja = itens.find((i) => i.descricao === descricao && i.unit === unit);
  if (ja) ja.qtd += 1; else itens.push({ descricao, qtd: 1, unit });
  desenharItens();
}

document.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => {
  tipo = b.dataset.tipo;
  document.querySelectorAll("[data-tipo]").forEach((x) => x.classList.toggle("ativo", x === b));
  $("cardapio").hidden = tipo !== "Gráfica";
  $("servicosRapidos").hidden = tipo !== "Serviço";
}));
[$("cardapio"), $("servicosRapidos")].forEach((el) => el.addEventListener("click", (e) => {
  const b = e.target.closest(".pilula"); if (!b) return;
  adicionar(b.dataset.n, Number(b.dataset.v));
}));
$("avulso").addEventListener("click", () => { itens.push({ descricao: "", qtd: 1, unit: 0 }); desenharItens(); const ins = $("itens").querySelectorAll(".desc"); ins[ins.length - 1].focus(); });
let conheceu = "";
$("conheceu").innerHTML = COMO_CONHECEU.map((o) => '<button type="button" class="pilula cc" data-c="' + esc(o) + '">' + esc(o) + "</button>").join("");
$("conheceu").addEventListener("click", (e) => {
  const b = e.target.closest(".cc"); if (!b) return;
  conheceu = conheceu === b.dataset.c ? "" : b.dataset.c;   // tocar de novo desmarca
  $("conheceu").querySelectorAll(".cc").forEach((x) => x.classList.toggle("ativo", x.dataset.c === conheceu));
});
$("formas").addEventListener("click", (e) => {
  const b = e.target.closest(".forma"); if (!b) return;
  forma = b.dataset.f;
  $("formas").querySelectorAll(".forma").forEach((x) => x.classList.toggle("ativo", x === b));
  $("caixaVenc").hidden = forma !== "A receber";
});

const totalItens = () => Math.round(itens.reduce((s, i) => s + i.qtd * i.unit, 0) * 100) / 100;

function desenharItens() {
  $("itens").innerHTML = itens.length ? itens.map((i, k) =>
    '<div class="item-venda" data-k="' + k + '">' +
      '<input class="desc" value="' + esc(i.descricao) + '" placeholder="Descrição" aria-label="Descrição">' +
      '<input class="qtd" type="number" min="1" step="1" value="' + i.qtd + '" aria-label="Quantidade">' +
      '<input class="unit" inputmode="decimal" value="' + String(i.unit.toFixed(2)).replace(".", ",") + '" aria-label="Valor unitário">' +
      '<span class="sub">' + moeda(i.qtd * i.unit) + "</span>" +
      '<button type="button" class="tirar" aria-label="Tirar item">×</button>' +
    "</div>").join("") : '<p class="vazio peq">Toque nos itens acima para montar a venda.</p>';
  $("total").textContent = moeda(totalItens());
}
$("itens").addEventListener("input", (e) => {
  const row = e.target.closest(".item-venda"); if (!row) return;
  const i = itens[Number(row.dataset.k)];
  if (e.target.classList.contains("desc")) i.descricao = e.target.value;
  if (e.target.classList.contains("qtd")) i.qtd = Math.max(1, parseInt(e.target.value, 10) || 1);
  if (e.target.classList.contains("unit")) i.unit = lerValor(e.target.value);
  row.querySelector(".sub").textContent = moeda(i.qtd * i.unit);
  $("total").textContent = moeda(totalItens());
});
$("itens").addEventListener("click", (e) => {
  const b = e.target.closest(".tirar"); if (!b) return;
  itens.splice(Number(b.closest(".item-venda").dataset.k), 1); desenharItens();
});

function limpar() {
  editando = null; $("tNova").textContent = "Nova venda"; $("salvar").textContent = "Registrar venda"; $("limpar").textContent = "Limpar";
  itens = []; $("cliente").value = ""; $("telContato").value = ""; $("obs").value = ""; $("msgVenda").textContent = ""; conheceu = "";
  $("conheceu").querySelectorAll(".cc").forEach((x) => x.classList.remove("ativo"));
  desenharItens();
}
$("limpar").addEventListener("click", limpar);

/* ---------- clientes (opcional na venda) ---------- */
onSnapshot(query(collection(db, "clientes"), orderBy("numero", "desc")), (snap) => {
  clientes = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.excluido);
  $("listaClientes").innerHTML = clientes.slice().sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR", { sensitivity: "base" })).map((c) => '<option value="' + esc(numeroCliente(c.numero) + " · " + c.nome) + '">').join("");
}, () => {});

/* nome e telefone de quem comprou (para a Bia entrar em contato depois). Cliente cadastrado: o telefone vem do cadastro. */
mascaraTel($("telContato"));
$("cliente").addEventListener("change", () => {
  const c = clientes.find((x) => numeroCliente(x.numero) + " · " + x.nome === $("cliente").value.trim());
  if (c && c.whatsapp && !$("telContato").value.trim()) $("telContato").value = c.whatsapp;
});
const telContato = () => $("telContato").value.trim();

/* ---------- salvar ---------- */
$("salvar").addEventListener("click", async () => {
  const msg = $("msgVenda"); msg.textContent = "";
  const validos = itens.filter((i) => i.descricao.trim());
  if (!validos.length) { msg.textContent = "Adicione pelo menos um item."; return; }
  if (validos.some((i) => !(i.unit > 0))) { msg.textContent = "Confira o valor de cada item."; return; }
  const total = Math.round(validos.reduce((s, i) => s + i.qtd * i.unit, 0) * 100) / 100;
  const txtCli = $("cliente").value.trim();
  const c = clientes.find((x) => numeroCliente(x.numero) + " · " + x.nome === txtCli);
  const agora = new Date();
  // serviço vendido: guarda a conta do DRE (Terapia, Avaliação…) para cair na linha certa
  const contaId = tipo === "Serviço" ? (CONTA_DO_SERVICO[validos[0].descricao.trim()] || "") : "";
  if (tipo === "Serviço" && !contaId && forma === "A receber") { msg.textContent = "Escolha o serviço pelos botões da lista (para cair na linha certa do DRE)."; return; }
  if (editando) { await salvarEdicao(validos, total, c, txtCli, contaId); return; }
  if (forma === "A receber") { await venderAReceber(validos, total, c, txtCli, contaId); return; }
  const venda = {
    data: hojeISO(), hora: String(agora.getHours()).padStart(2, "0") + ":" + String(agora.getMinutes()).padStart(2, "0"),
    tipo, itens: validos.map((i) => ({ descricao: i.descricao.trim(), qtd: i.qtd, unit: i.unit })), total, forma,
    clienteId: c ? c.id : "", clienteNome: c ? c.nome : txtCli, contatoTel: telContato(), obs: $("obs").value.trim(), status: "ok", comoConheceu: conheceu, contaId,
    restrito: tipo === "Serviço" && !contasAbertas.has(contaId),
    criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email
  };
  const b = $("salvar"); b.disabled = true;
  try {
    const ref = await addDoc(collection(db, "vendas"), venda);
    await registrarPacotes(validos, c, { vendaId: ref.id });
    if (soProdutos && venda.restrito) anotarEscondido("vendas", ref.id, user.uid, "Venda · " + venda.itens.map((i) => i.descricao).join(", ") + (venda.clienteNome ? " · " + venda.clienteNome : ""), total);
    aviso("Venda registrada: " + moeda(total) + " (" + forma + ")." + (soProdutos && venda.restrito ? " É serviço: fica guardada para a Bia, mas não aparece na sua lista." : ""));
    limpar();
    if (dia !== venda.data) { dia = venda.data; carregar(); }
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
});

/* Editar: corrige itens, valores, forma, cliente e observação de uma venda já registrada (data e hora continuam as mesmas) */
function abrirEdicao(v) {
  editando = v;
  const bt = document.querySelector('[data-tipo="' + v.tipo + '"]'); if (bt) bt.click();
  itens = (v.itens || []).map((i) => ({ descricao: i.descricao || "", qtd: Number(i.qtd) || 1, unit: Number(i.unit) || 0 }));
  forma = v.forma || "Pix";
  $("formas").querySelectorAll(".forma").forEach((x) => x.classList.toggle("ativo", x.dataset.f === forma));
  $("caixaVenc").hidden = true;
  const c = clientes.find((x) => x.id === v.clienteId);
  $("cliente").value = c ? numeroCliente(c.numero) + " · " + c.nome : (v.clienteNome || "");
  $("telContato").value = v.contatoTel || "";
  $("obs").value = v.obs || ""; conheceu = v.comoConheceu || "";
  $("conheceu").querySelectorAll(".cc").forEach((x) => x.classList.toggle("ativo", x.dataset.c === conheceu));
  $("msgVenda").textContent = "";
  $("tNova").textContent = "Editando a venda das " + v.hora + " (" + dataBonita(v.data, false).slice(0, 5) + ")";
  $("salvar").textContent = "Salvar correção"; $("limpar").textContent = "Desistir da correção";
  desenharItens();
  $("tNova").scrollIntoView({ behavior: "smooth", block: "start" });
}
async function salvarEdicao(validos, total, c, txtCli, contaId) {
  const msg = $("msgVenda"), v = editando;
  if (forma === "A receber") { msg.textContent = "Uma venda já registrada não vira “A receber”. Apague (ou cancele) e lance de novo."; return; }
  const restrito = tipo === "Serviço" && !contasAbertas.has(contaId);
  if (soProdutos && restrito) { msg.textContent = "Para trocar para um serviço de atendimento, apague esta venda e lance de novo."; return; }
  const b = $("salvar"); b.disabled = true;
  try {
    await updateDoc(doc(db, "vendas", v.id), {
      tipo, itens: validos.map((i) => ({ descricao: i.descricao.trim(), qtd: i.qtd, unit: i.unit })), total, forma,
      clienteId: c ? c.id : "", clienteNome: c ? c.nome : txtCli, contatoTel: telContato(), obs: $("obs").value.trim(), comoConheceu: conheceu, contaId, restrito,
      atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email
    });
    aviso("Venda corrigida: " + moeda(total) + " (" + forma + ").");
    limpar();
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
}

/* "A receber": não entra como venda ainda. Vira uma entrada a receber do cliente; quando ele pagar, "Dar entrada". */
async function venderAReceber(validos, total, c, txtCli, contaId) {
  const msg = $("msgVenda"), venc = $("vencVenda").value;
  if (!txtCli) { msg.textContent = "Venda a receber precisa do cliente."; $("cliente").focus(); return; }
  if (!venc) { msg.textContent = "Escolha a data prevista do pagamento."; $("vencVenda").focus(); return; }
  const conta = contaId || "padrao-10";
  const b = $("salvar"); b.disabled = true;
  try {
    const cd = await getDoc(doc(db, "planoContas", conta));
    const restrita = !!(cd.exists() && cd.data().restrita);
    const refPR = await addDoc(collection(db, "pagarReceber"), {
      tipo: "receber", descricao: validos.map((i) => (i.qtd > 1 ? i.qtd + "× " : "") + i.descricao.trim()).join(", "), valor: total, vencimento: venc,
      contaId: conta, restrito: restrita, status: "aberto", pagoEm: "", lancamentoId: "", grupoRepeticao: "",
      clienteId: c ? c.id : "", clienteNome: c ? c.nome : txtCli, contatoTel: telContato(), servico: tipo === "Serviço" ? validos[0].descricao.trim() : tipo,
      tipoVenda: tipo, comoConheceu: conheceu, obs: $("obs").value.trim(),
      criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email
    });
    if (soProdutos && restrita) anotarEscondido("pagarReceber", refPR.id, user.uid, "A receber · " + validos.map((i) => i.descricao.trim()).join(", ") + " · " + (c ? c.nome : txtCli), total);
    aviso(soProdutos && restrita ? "Guardado: " + moeda(total) + " a receber. É serviço: não aparece para você; a Bia dá a entrada quando pagar."
      : "Guardado em “Entradas a receber”: " + moeda(total) + ". Quando pagar, toque em Dar entrada.");
    await registrarPacotes(validos, c, { prId: refPR.id });
    limpar(); $("vencVenda").value = "";
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
}

/* Therapy Sênior (serviço vendido como produto): a venda cria o "pacote" que as sessões da Agenda vão usar.
   Quantidade 1 = sessão avulsa; mais de 1 = pacote com essa quantidade de sessões. Sem valores. */
async function registrarPacotes(validos, c, origem) {
  if (tipo !== "Serviço" || !c) return;
  for (const i of validos) {
    const servico = i.descricao.trim();
    if (!SERVICOS_PRODUTO.includes(servico)) continue;
    const qtd = Math.max(1, Math.round(i.qtd || 1));
    try {
      await addDoc(collection(db, "pacotes"), { clienteId: c.id, clienteNome: c.nome, servico, modalidade: qtd > 1 ? "pacote" : "avulsa", sessoes: qtd,
        ativo: true, origem: "vendas", ...origem, criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email });
      aviso(servico + ": " + (qtd > 1 ? "pacote de " + qtd + " sessões" : "sessão avulsa") + " registrado para " + c.nome + ". Na Agenda, ligue as sessões a ele.");
    } catch (e) { /* a venda já está salva; o pacote pode ser registrado na Agenda */ }
  }
}

/* ---------- entradas a receber de clientes ---------- */
let receber = [], todasPR = null, planosV = null, mantendo = false;
if (!soLeitura) onSnapshot(soProdutos ? query(collection(db, "pagarReceber"), where("restrito", "==", false)) : collection(db, "pagarReceber"), (snap) => {
  todasPR = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  receber = todasPR.filter((p) => p.tipo === "receber" && p.status !== "pago" && p.status !== "cancelada");
  desenharReceber(); emDia();
}, (e) => { $("listaReceber").innerHTML = '<p class="vazio">' + esc(erroBanco(e)) + "</p>"; });

/* os planos de cobrança vão criando as cobranças dos próximos meses (também quando alguém abre Vendas) */
if (!soProdutos) onSnapshot(collection(db, "planos"), (snap) => { planosV = snap.docs.map((d) => ({ id: d.id, ...d.data() })); emDia(); }, () => {});
async function emDia() {
  if (!todasPR || !planosV || mantendo) return;
  mantendo = true;
  try { await manterEmDia(db, user, planosV, todasPR); } catch (e) { /* sem permissão ou sem rede: tenta na próxima */ }
  finally { mantendo = false; }
}

let rTipo = "";
const ehServico = (p) => p.tipoVenda ? p.tipoVenda === "Serviço" : !["Gráfica", "Outro"].includes(p.servico);
function filtradosReceber() {
  const de = $("rDe").value, ate = $("rAte").value, b = $("rBusca").value.trim().toLowerCase();
  return receber.filter((p) => (!rTipo || (rTipo === "servico" ? ehServico(p) : !ehServico(p)))
    && (!de || (p.vencimento && p.vencimento >= de)) && (!ate || (p.vencimento && p.vencimento <= ate))
    && (!b || ((p.clienteNome || "") + " " + (p.descricao || "") + " " + (p.servico || "")).toLowerCase().includes(b)));
}
function desenharReceber() {
  const h = hojeISO(), fimMes = h.slice(0, 7) + "-31";
  const filtrando = !!(rTipo || $("rDe").value || $("rAte").value || $("rBusca").value.trim());
  const receberF = filtradosReceber();
  const comData = receberF.filter((p) => p.vencimento).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || (a.clienteNome || "").localeCompare(b.clienteNome || ""));
  const agu = receberF.filter((p) => !p.vencimento || p.status === "aguardando");
  const sm = (l) => l.reduce((s, p) => s + Number(p.valor), 0);
  const venc = comData.filter((p) => p.vencimento < h);
  $("resumoReceber").innerHTML =
    (filtrando ? '<div><small>No filtro (' + (comData.length + agu.length) + ')</small><b class="v-ent">' + moeda(sm(comData) + sm(agu.filter((p) => !p.vencimento))) + "</b></div>"
      : '<div><small>A receber até o fim do mês</small><b class="v-ent">' + moeda(sm(comData.filter((p) => p.vencimento <= fimMes))) + "</b></div>") +
    '<div><small>Atrasadas (' + venc.length + ')</small><b class="' + (venc.length ? "v-sai" : "") + '">' + moeda(sm(venc)) + "</b></div>" +
    '<div><small>⚠️ Aguardando (' + agu.length + ')</small><b>' + moeda(sm(agu)) + "</b></div>";
  const linha = (p) => {
    const atras = p.vencimento && p.vencimento < h;
    return '<div class="item pr-item' + (atras ? " vencido" : "") + '">' +
      '<span class="hora">' + (p.vencimento ? esc(dataBonita(p.vencimento, false).slice(0, 5)) + "<small>" + (atras ? "atrasada" : p.vencimento === h ? "hoje" : "prevista") + "</small>" : "⚠️<small>aguardando</small>") + "</span>" +
      '<span class="item-corpo"><b>' + esc(p.clienteNome || p.descricao) + "</b><small>" + esc([p.servico, p.descricao !== p.servico ? p.descricao : "", p.obs].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="item-acoes"><b class="valor v-ent">' + moeda(p.valor) + '</b><button type="button" class="btn peq" data-entrada="' + esc(p.id) + '">Dar entrada</button></span></div>';
  };
  $("listaReceber").innerHTML = comData.length || agu.length
    ? comData.map(linha).join("") + (agu.length ? '<p class="rotulo">⚠️ Aguardando resposta ou pagamento para começar</p>' + agu.map(linha).join("") : "")
    : '<p class="vazio">' + (filtrando ? "Nada a receber com esse filtro." : "Nenhuma entrada a receber.") + "</p>";
}
$("rTipo").addEventListener("click", (e) => {
  const b = e.target.closest("[data-rt]"); if (!b) return;
  rTipo = b.dataset.rt; $("rTipo").querySelectorAll("[data-rt]").forEach((x) => x.classList.toggle("ativo", x === b)); desenharReceber();
});
["rDe", "rAte", "rBusca"].forEach((id) => $(id).addEventListener("input", desenharReceber));
$("rLimpar").addEventListener("click", () => {
  rTipo = ""; $("rDe").value = ""; $("rAte").value = ""; $("rBusca").value = "";
  $("rTipo").querySelectorAll("[data-rt]").forEach((x) => x.classList.toggle("ativo", x.dataset.rt === "")); desenharReceber();
});
$("listaReceber").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-entrada]"); if (!b) return;
  const p = receber.find((x) => x.id === b.dataset.entrada); if (!p) return;
  const r = await janelaEntrada(p, "Ao confirmar, vira venda realizada nesta tela e sobe para o DRE.");
  if (!r) return;
  try {
    await darEntrada(db, user, p, r);
    aviso("Entrada feita: " + moeda(p.valor) + " · já está em Vendas e no DRE.");
    if (r.data !== dia) { dia = r.data; carregar(); }
  } catch (err) { aviso(erroBanco(err), true); }
});

/* ---------- vendas do dia e do mês ---------- */
/* ---------- vendas por dia, semana, mês ou período (com planilha e PDF) ---------- */
let visao = "dia", de = "", ate = "", faixa = "", tipoF = "";
const inicioSemana = (iso) => { const d = new Date(iso + "T12:00"); return somaDias(iso, -((d.getDay() + 6) % 7)); };
const fimMes = (mes) => { const [a, m] = mes.split("-").map(Number); return mes + "-" + String(new Date(a, m, 0).getDate()).padStart(2, "0"); };
function periodo() {
  if (visao === "semana") { const i = inicioSemana(dia); return [i, somaDias(i, 6)]; }
  if (visao === "mes") return [dia.slice(0, 7) + "-01", fimMes(dia.slice(0, 7))];
  if (visao === "periodo" && de && ate) return de <= ate ? [de, ate] : [ate, de];
  return [dia, dia];
}
const dm = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function tituloPeriodo() {
  const [i, f] = periodo();
  if (visao === "dia") return dia === hojeISO() ? "Vendas de hoje" : "Vendas de " + dataBonita(dia);
  if (visao === "semana") return "Vendas da semana · " + dm(i) + " a " + dm(f);
  if (visao === "mes") return "Vendas de " + MESES[+dia.slice(5, 7) - 1] + " de " + dia.slice(0, 4);
  return "Vendas de " + dataBonita(i, false) + " a " + dataBonita(f, false);
}
function carregar() {
  $("dia").value = dia;
  $("navData").hidden = visao === "periodo"; $("navPeriodo").hidden = visao !== "periodo";
  document.querySelectorAll("#visoes [data-visao]").forEach((b) => b.classList.toggle("ativo", b.dataset.visao === visao));
  const [i, f] = periodo(), mes = (visao === "periodo" ? i : dia).slice(0, 7);
  const ini = i < mes + "-01" ? i : mes + "-01", fim = f > fimMes(mes) ? f : fimMes(mes);   // o período e o mês inteiro (para o total do mês)
  if (ini + fim === faixa) { desenhar(); return; }
  faixa = ini + fim;
  if (pararMes) pararMes();
  const filtro = [where("data", ">=", ini), where("data", "<=", fim)];
  if (soProdutos) filtro.unshift(where("restrito", "==", false));
  pararMes = onSnapshot(query(collection(db, "vendas"), ...filtro), (snap) => {
    doMes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }, (e) => { $("lista").innerHTML = '<p class="vazio">' + esc(erroBanco(e)) + "</p>"; });
}
const doPeriodo = () => { const [i, f] = periodo(); return doMes.filter((v) => v.data >= i && v.data <= f && (!tipoF || v.tipo === tipoF)); };
const NOME_TIPO = { "Serviço": "serviços", "Gráfica": "gráfica", "Outro": "outros" };
const itensTxt = (v) => (v.itens || []).map((i) => (i.qtd > 1 ? i.qtd + "× " : "") + i.descricao).join(", ");

function desenhar() {
  const [i, f] = periodo(), mes = (visao === "periodo" ? i : dia).slice(0, 7);
  const lista = doPeriodo().sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
  const validas = lista.filter((v) => v.status !== "cancelada");
  const doMesTodo = doMes.filter((v) => v.data.slice(0, 7) === mes && v.status !== "cancelada" && (!tipoF || v.tipo === tipoF));
  $("tDia").textContent = tituloPeriodo() + (tipoF ? " · só " + NOME_TIPO[tipoF] : "");
  $("rotTot").textContent = { dia: "Total do dia", semana: "Total da semana", mes: "Total do mês", periodo: "Total do período" }[visao];
  $("totDia").textContent = moeda(validas.reduce((s, v) => s + v.total, 0));
  $("nVendas").textContent = validas.length + (lista.length > validas.length ? " (+" + (lista.length - validas.length) + " canc.)" : "");
  $("rotMes").textContent = "Total de " + MESES[+mes.slice(5, 7) - 1];
  $("totMes").textContent = moeda(doMesTodo.reduce((s, v) => s + v.total, 0));
  const porForma = {};
  validas.forEach((v) => { porForma[v.forma] = (porForma[v.forma] || 0) + v.total; });
  $("porForma").textContent = Object.keys(porForma).length ? Object.entries(porForma).map(([fo, t]) => fo + ": " + moeda(t)).join(" · ") : "";
  // itens mais vendidos no período (quantidade e valor)
  const itens = {};
  validas.forEach((v) => (v.itens || []).forEach((it) => { const k = it.descricao; itens[k] = itens[k] || [0, 0]; itens[k][0] += Number(it.qtd) || 0; itens[k][1] += (Number(it.qtd) || 0) * (Number(it.unit) || 0); }));
  const top = Object.entries(itens).sort((a, b) => b[1][1] - a[1][1]).slice(0, 8);
  $("topItens").hidden = visao === "dia" || !top.length;
  $("topItens").innerHTML = '<p class="rotulo">Mais vendidos no período</p>' + top.map(([n, [q, t]]) => '<div class="top-l"><span>' + esc(n) + "</span><small>" + q + "×</small><b>" + moeda(t) + "</b></div>").join("");
  // como conheceram (no período)
  const porOrigem = {};
  validas.forEach((v) => { if (v.comoConheceu) porOrigem[v.comoConheceu] = (porOrigem[v.comoConheceu] || 0) + 1; });
  const ordem = Object.entries(porOrigem).sort((a, b) => b[1] - a[1]);
  $("origensMes").hidden = !ordem.length;
  if (ordem.length) {
    const max = ordem[0][1];
    $("origensMes").innerHTML = '<p class="rotulo">Como conheceram (no período)</p>' + ordem.map(([o, n]) =>
      '<div class="barra-origem"><span>' + esc(o) + '</span><i style="width:' + Math.max(8, Math.round(n / max * 100)) + '%"></i><b>' + n + "</b></div>").join("");
  }
  let ultimo = "", html = "";
  lista.forEach((v) => {
    if (visao !== "dia" && v.data !== ultimo) {
      ultimo = v.data;
      const doDia = validas.filter((x) => x.data === v.data);
      html += '<h3 class="sep-dia">' + esc(dataBonita(v.data)) + " <small>" + moeda(doDia.reduce((s, x) => s + x.total, 0)) + "</small></h3>";
    }
    html += '<div class="item venda' + (v.status === "cancelada" ? " apagado" : "") + '">' +
      '<span class="hora">' + esc(v.hora) + "<small>" + esc(v.tipo) + "</small></span>" +
      '<span class="item-corpo"><b>' + esc(v.clienteNome ? v.clienteNome + " · " + itensTxt(v) : itensTxt(v)) + "</b>" +
        "<small>" + (v.contatoTel ? '📞 <a href="' + esc(linkWhats(v.contatoTel)) + '" target="_blank" rel="noopener">' + esc(v.contatoTel) + "</a> · " : "") +
        esc([v.forma, v.comoConheceu ? "conheceu: " + v.comoConheceu : "", v.obs, v.status === "cancelada" ? "CANCELADA" : ""].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="item-acoes"><b class="valor">' + moeda(v.total) + "</b>" +
        (soLeitura ? "" : v.status === "cancelada" || v.origemPR ? "" : '<button type="button" class="link editar nao-imprimir" data-id="' + esc(v.id) + '">Editar</button>') +
        (soLeitura || v.status === "cancelada" ? "" : soProdutos && meuRecente(v, user) && !v.origemPR ? '<button type="button" class="link apagar nao-imprimir" data-id="' + esc(v.id) + '">Apagar</button>'
          : '<button type="button" class="link cancelar nao-imprimir" data-id="' + esc(v.id) + '">Cancelar</button>') +
      "</span></div>";
  });
  $("lista").innerHTML = html || '<p class="vazio">Nenhuma venda ' + ({ dia: "neste dia", semana: "nesta semana", mes: "neste mês", periodo: "neste período" }[visao]) + ".</p>";
}

/* planilha (abre no Excel: separador ; e vírgula nos centavos) */
$("exportar").addEventListener("click", () => {
  const [i, f] = periodo();
  const lista = doPeriodo().sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  if (!lista.length) { aviso("Não há vendas neste período para baixar.", true); return; }
  const c = (x) => '"' + String(x ?? "").replace(/"/g, '""') + '"';
  const n = (x) => (Number(x) || 0).toFixed(2).replace(".", ",");
  const linhas = [["Data", "Hora", "Tipo", "Itens", "Quantidade", "Forma de pagamento", "Cliente / contato", "Telefone", "Como conheceu", "Observação", "Situação", "Total (R$)", "Lançada por"].map(c).join(";")];
  lista.forEach((v) => linhas.push([dataBonita(v.data, false), v.hora, v.tipo, itensTxt(v), (v.itens || []).reduce((s, it) => s + (Number(it.qtd) || 0), 0), v.forma, v.clienteNome, v.contatoTel || "", v.comoConheceu, v.obs,
    v.status === "cancelada" ? "Cancelada" : "Ok", n(v.total), v.criadoPorEmail].map((x, k) => k === 11 ? x : c(x)).join(";")));
  const validas = lista.filter((v) => v.status !== "cancelada");
  linhas.push("", [c("Total do período"), "", "", "", "", "", "", "", "", "", "", n(validas.reduce((s, v) => s + v.total, 0))].join(";"));
  const blob = new Blob(["\ufeff" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
  a.download = "vendas-" + (tipoF ? { "Serviço": "servicos", "Gráfica": "grafica", "Outro": "outros" }[tipoF] + "-" : "") + (i === f ? i : i + "-a-" + f) + ".csv"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$("imprimirRel").addEventListener("click", () => { document.body.classList.add("imprimindo-vendas"); window.print(); setTimeout(() => document.body.classList.remove("imprimindo-vendas"), 500); });

$("lista").addEventListener("click", async (e) => {
  const ed = e.target.closest(".editar");
  if (ed) { const v = doMes.find((x) => x.id === ed.dataset.id); if (v) abrirEdicao(v); return; }
  const ap = e.target.closest(".apagar");
  if (ap) {
    const v = doMes.find((x) => x.id === ap.dataset.id);
    if (!v || !confirm("Apagar a venda de " + moeda(v.total) + " das " + v.hora + "? (lançou errado)")) return;
    try { await deleteDoc(doc(db, "vendas", v.id)); aviso("Venda apagada."); } catch (err) { aviso(erroBanco(err), true); }
    return;
  }
  const b = e.target.closest(".cancelar"); if (!b) return;
  const v = doMes.find((x) => x.id === b.dataset.id);
  if (!v || !confirm("Cancelar a venda de " + moeda(v.total) + " das " + v.hora + "?\nEla continua na lista, riscada, e sai dos totais.")) return;
  try { await updateDoc(doc(db, "vendas", v.id), { status: "cancelada", total: v.total, canceladaEm: serverTimestamp(), canceladaPorEmail: user.email }); aviso("Venda cancelada."); }
  catch (err) { aviso(erroBanco(err), true); }
});

const passo = (n) => { if (visao === "semana") dia = somaDias(dia, 7 * n); else if (visao === "mes") { const [y, m] = dia.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); dia = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-01"; } else dia = somaDias(dia, n); carregar(); };
$("ant").addEventListener("click", () => passo(-1));
$("prox").addEventListener("click", () => passo(1));
$("tipoFiltro").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tf]"); if (!b) return;
  tipoF = b.dataset.tf;
  $("tipoFiltro").querySelectorAll("[data-tf]").forEach((x) => x.classList.toggle("ativo", x === b));
  desenhar();
});
$("visoes").addEventListener("click", (e) => {
  const b = e.target.closest("[data-visao]"); if (!b) return;
  visao = b.dataset.visao;
  if (visao === "periodo" && !de) { de = dia.slice(0, 7) + "-01"; ate = dia; $("de").value = de; $("ate").value = ate; }
  carregar();
});
["de", "ate"].forEach((id) => $(id).addEventListener("change", () => { de = $("de").value; ate = $("ate").value; if (de && ate) carregar(); }));
$("hoje").addEventListener("click", () => { dia = hojeISO(); carregar(); });
$("dia").addEventListener("change", () => { if ($("dia").value) { dia = $("dia").value; carregar(); } });

desenharItens();
carregar();
