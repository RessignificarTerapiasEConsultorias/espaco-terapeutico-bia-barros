/* Entradas de clientes (contas a receber do Espaço).
   Fluxo: a entrada fica "a receber" (com data prevista) ou "aguardando" (⚠️ esperando resposta/pagamento para começar).
   Quando o dinheiro entra, o botão "Dar entrada" transforma a conta numa VENDA REALIZADA:
   - aparece em Vendas (total do dia e do mês) e
   - sobe para o DRE na linha do serviço (Terapia, Avaliação…), porque a venda guarda a conta (contaId).
   Contas de serviço são restritas: a venda leva "restrito" e a recepção (Michelle) não vê.
   Palestras/NR-1/imersões não viram venda: a baixa delas continua sendo um lançamento restrito. */
import { collection, doc, writeBatch, serverTimestamp, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, moeda, hojeISO, somaDias } from "./comum.js?v=202612211431";
import { FORMAS_PAGAMENTO, CONTA_DO_SERVICO } from "./listas.js?v=202612211431";

export const FORMAS_ENTRADA = FORMAS_PAGAMENTO.filter((f) => f !== "A receber").concat(["Permuta (mercadoria)", "Não informada"]);

/* vira venda? (Espaço, a receber, conta não restrita ou conta de serviço) */
export const CONTAS_SERVICO = new Set(Object.values(CONTA_DO_SERVICO));
export const viraVenda = (p) => p.tipo === "receber" && (!p.restrito || CONTAS_SERVICO.has(p.contaId));

export async function darEntrada(db, user, p, { data, forma }) {
  if (!viraVenda(p)) return baixaRestrita(db, user, p, { data, forma });
  const agora = new Date();
  const ref = doc(collection(db, "vendas"));
  const lote = writeBatch(db);
  lote.set(ref, {
    data, hora: String(agora.getHours()).padStart(2, "0") + ":" + String(agora.getMinutes()).padStart(2, "0"),
    tipo: p.tipoVenda || "Serviço",
    itens: [{ descricao: p.servico || p.descricao, qtd: 1, unit: Number(p.valor) }],
    total: Number(p.valor), forma,
    clienteId: p.clienteId || "", clienteNome: p.clienteNome || "",
    obs: "Entrada de cliente · " + p.descricao, status: "ok", comoConheceu: "",
    contaId: p.tipoVenda === "Gráfica" ? "" : (p.contaId || ""), origemPR: p.id,
    restrito: !!p.restrito,   // segue a conta: serviço de atendimento é restrito; sublocação e produto, não
    criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email
  });
  lote.update(doc(db, "pagarReceber", p.id), { status: "pago", pagoEm: data, vendaId: ref.id, forma, baixaPorEmail: user.email });
  await lote.commit();
  return ref.id;
}

/* conta restrita (empresas/NR-1): a baixa vira lançamento restrito no DRE, que a recepção não vê */
async function baixaRestrita(db, user, p, { data, forma }) {
  const ref = doc(collection(db, "lancamentos"));
  const lote = writeBatch(db);
  lote.set(ref, { data, valor: Number(p.valor), contaId: p.contaId, tipo: "receita", descricao: p.descricao, clienteId: p.clienteId || "", clienteNome: p.clienteNome || "", restrito: !!p.restrito,
    origemPR: p.id, forma, criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email });
  lote.update(doc(db, "pagarReceber", p.id), { status: "pago", pagoEm: data, lancamentoId: ref.id, forma, baixaPorEmail: user.email });
  await lote.commit();
  return ref.id;
}

/* desfaz: a venda fica cancelada (sai dos totais e do DRE) e a entrada volta a ficar em aberto */
export async function desfazerEntrada(db, user, p) {
  const lote = writeBatch(db);
  if (p.lancamentoId) lote.delete(doc(db, "lancamentos", p.lancamentoId));
  if (p.vendaId) lote.update(doc(db, "vendas", p.vendaId), { status: "cancelada", canceladaEm: serverTimestamp(), canceladaPorEmail: user.email, motivoCancelamento: "Entrada desfeita" });
  lote.update(doc(db, "pagarReceber", p.id), { status: p.vencimento ? "aberto" : "aguardando", pagoEm: "", vendaId: "", lancamentoId: "", forma: "" });
  await lote.commit();
}

/* Janela "Dar entrada": pergunta a data em que o dinheiro entrou e a forma de pagamento. */
let dlg = null;
export function janelaEntrada(p, destino, formaSugerida) {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "janela"; dlg.id = "dlgEntrada";
    dlg.innerHTML = '<form method="dialog" novalidate>' +
      '<div class="janela-topo"><h2>Dar entrada</h2><button type="button" class="fechar" value="cancel" aria-label="Fechar">×</button></div>' +
      '<p class="ajuda" id="eResumo"></p>' +
      '<label>Data em que o dinheiro entrou<input type="date" id="eData" required></label>' +
      '<p class="rotulo">Forma de pagamento</p><div class="botoes" id="eFormas"></div>' +
      '<p class="ajuda" id="eDestino"></p><p class="msg" id="eMsg" role="alert"></p>' +
      '<div class="janela-acoes"><button type="button" class="btn contorno" value="cancel" id="eCancelar">Cancelar</button><span class="espaco"></span>' +
      '<button type="submit" class="btn" id="eOk">Confirmar entrada</button></div></form>';
    document.body.appendChild(dlg);
    dlg.querySelector("#eFormas").innerHTML = FORMAS_ENTRADA.map((f) => '<button type="button" class="pilula forma-e" data-f="' + esc(f) + '">' + esc(f) + "</button>").join("");
    dlg.querySelector("#eFormas").addEventListener("click", (e) => {
      const b = e.target.closest(".forma-e"); if (!b) return;
      dlg.querySelectorAll(".forma-e").forEach((x) => x.classList.toggle("ativo", x === b));
    });
    dlg.querySelectorAll("[value=cancel]").forEach((b) => b.addEventListener("click", () => dlg.close("cancel")));
  }
  return new Promise((resolve) => {
    dlg.querySelector("#eResumo").innerHTML = "<b>" + esc(p.clienteNome || p.descricao) + "</b> · " + esc(p.servico || p.descricao) + " · <b>" + moeda(p.valor) + "</b>";
    dlg.querySelector("#eDestino").textContent = destino || "";
    dlg.querySelector("#eData").value = hojeISO();
    dlg.querySelector("#eMsg").textContent = "";
    // já vem marcada a forma de sempre (a da última vez deste cliente): é só confirmar
    dlg.querySelectorAll(".forma-e").forEach((x) => x.classList.toggle("ativo", !!formaSugerida && x.dataset.f === formaSugerida));
    const form = dlg.querySelector("form");
    const enviar = (e) => {
      e.preventDefault();
      const data = dlg.querySelector("#eData").value, f = dlg.querySelector(".forma-e.ativo");
      if (!data) { dlg.querySelector("#eMsg").textContent = "Escolha a data."; return; }
      if (!f) { dlg.querySelector("#eMsg").textContent = "Escolha a forma de pagamento."; return; }
      limpar(); dlg.close("ok"); resolve({ data, forma: f.dataset.f });
    };
    const fechou = () => { limpar(); resolve(null); };
    const limpar = () => { form.removeEventListener("submit", enviar); dlg.removeEventListener("close", fechouSe); };
    const fechouSe = () => { if (dlg.returnValue !== "ok") fechou(); };
    form.addEventListener("submit", enviar);
    dlg.addEventListener("close", fechouSe);
    dlg.returnValue = ""; dlg.showModal();
    if (formaSugerida) setTimeout(() => dlg.querySelector("#eOk").focus(), 50);
  });
}

/* encerra o plano de cobrança: o que vence depois de "ultimo" (e ainda não foi pago) é cancelado; o que já foi pago fica no DRE */
export async function encerrarPlano(db, user, pl, ultimo) {
  const cobs = (await getDocs(query(collection(db, "pagarReceber"), where("planoId", "==", pl.id)))).docs.map((d) => ({ id: d.id, ...d.data() }));
  const futuras = cobs.filter((x) => (x.status === "aberto" || x.status === "aguardando") && x.vencimento > ultimo);
  const lote = writeBatch(db);
  lote.update(doc(db, "planos", pl.id), { status: "encerrado", fim: ultimo, encerradoEm: hojeISO(), encerradoPorEmail: user.email });
  futuras.forEach((x) => lote.update(doc(db, "pagarReceber", x.id), { status: "cancelada", canceladaEm: serverTimestamp(), canceladaPorEmail: user.email }));
  await lote.commit();
  return futuras.length;
}


/* ===================== PLANOS DE COBRANÇA =====================
   Um plano gera as cobranças (entradas a receber) do cliente sozinho:
   mensal, a cada 2/3/6/12 meses, duas vezes por mês (ex.: dias 05 e 20), semanal, ou parcelado (valor total em N vezes).
   Planos sem fim criam as cobranças dos próximos ~2 meses e vão criando as seguintes a cada vez que alguém abre Cobranças ou Vendas. */
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const FREQUENCIAS = {
  mensal: "Todo mês", meses2: "A cada 2 meses", meses3: "A cada 3 meses", meses6: "A cada 6 meses", meses12: "Uma vez por ano",
  duas: "Duas vezes por mês", semanal: "Toda semana", parcelado: "Parcelado (valor total em parcelas mensais)"
};
const INTERVALO = { mensal: 1, meses2: 2, meses3: 3, meses6: 6, meses12: 12 };
const fmt = (y, m, d) => y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
/* mesmo dia, n meses depois (dia 31 vira o último dia de meses curtos) */
export function somaMeses(iso, n, dia) {
  const d = new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1 + n, 1);
  const ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return fmt(d.getFullYear(), d.getMonth() + 1, Math.min(dia || +iso.slice(8, 10), ult));
}
export const HORIZONTE_DIAS = 62;

/* datas de vencimento do plano até "ate" (parcelado: todas as parcelas) */
export function datasDoPlano(pl, ate) {
  const out = [], lim = pl.fim && pl.fim < ate ? pl.fim : ate, dia = +pl.inicio.slice(8, 10);
  if (pl.frequencia === "parcelado") { for (let k = 0; k < (pl.parcelas || 1); k++) out.push(somaMeses(pl.inicio, k, dia)); return out; }
  if (INTERVALO[pl.frequencia]) {
    for (let k = 0; k < 400; k++) { const d = somaMeses(pl.inicio, k * INTERVALO[pl.frequencia], dia); if (d > lim) break; out.push(d); }
  } else if (pl.frequencia === "semanal") {
    for (let d = pl.inicio, k = 0; d <= lim && k < 600; d = somaDias(d, 7), k++) out.push(d);
  } else if (pl.frequencia === "duas") {
    const dias = [dia, +pl.dia2 || dia].sort((a, b) => a - b);
    fora: for (let k = 0; k < 300; k++) for (const dd of dias) {
      const d = somaMeses(pl.inicio.slice(0, 8) + "01", k, dd);
      if (d < pl.inicio) continue; if (d > lim) break fora; if (!out.includes(d)) out.push(d);
    }
  }
  return out;
}
/* valor de cada cobrança (no parcelado, a última parcela acerta os centavos) */
export function valorDaCobranca(pl, k, n) {
  if (pl.frequencia !== "parcelado") return Number(pl.valor);
  const parc = Math.floor(pl.valorTotal / n * 100) / 100;
  return k < n - 1 ? parc : Math.round((pl.valorTotal - parc * (n - 1)) * 100) / 100;
}
export function rotuloCobranca(pl, data, k, n) {
  if (pl.frequencia === "parcelado") return "parcela " + (k + 1) + "/" + n;
  if (INTERVALO[pl.frequencia]) return MESES[+data.slice(5, 7) - 1] + "/" + data.slice(0, 4);
  return data.slice(8, 10) + "/" + data.slice(5, 7);
}
export function textoFrequencia(pl) {
  if (pl.frequencia === "parcelado") return moeda(pl.valorTotal) + " em " + pl.parcelas + "x de " + moeda(valorDaCobranca(pl, 0, pl.parcelas)) + ", dia " + pl.inicio.slice(8, 10);
  if (pl.frequencia === "duas") return moeda(pl.valor) + " nos dias " + pl.inicio.slice(8, 10) + " e " + String(pl.dia2).padStart(2, "0");
  if (pl.frequencia === "semanal") return moeda(pl.valor) + " toda semana";
  return moeda(pl.valor) + " · " + FREQUENCIAS[pl.frequencia].toLowerCase() + ", dia " + pl.inicio.slice(8, 10);
}

/* cria as cobranças que faltam (id fixo plano_data: nunca duplica) */
export async function manterEmDia(db, user, planos, prs) {
  const ate = somaDias(hojeISO(), HORIZONTE_DIAS), existe = new Set(prs.map((p) => p.id));
  let lote = writeBatch(db), n = 0, total = 0;
  for (const pl of planos) {
    if (pl.status !== "ativo") continue;
    const datas = datasDoPlano(pl, ate), N = pl.frequencia === "parcelado" ? datas.length : 0;
    for (let k = 0; k < datas.length; k++) {
      const id = pl.id + "_" + datas[k];
      if (existe.has(id)) continue;
      lote.set(doc(db, "pagarReceber", id), {
        tipo: "receber", descricao: pl.servico + " · " + rotuloCobranca(pl, datas[k], k, N), valor: valorDaCobranca(pl, k, N), vencimento: datas[k],
        contaId: pl.contaId, restrito: !!pl.restrito, status: "aberto", pagoEm: "", lancamentoId: "", grupoRepeticao: "",
        clienteId: pl.clienteId, clienteNome: pl.clienteNome, servico: pl.servico, planoId: pl.id, obs: "",
        criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email
      });
      existe.add(id); n++; total++;
      if (n >= 400) { await lote.commit(); lote = writeBatch(db); n = 0; }
    }
  }
  if (n) await lote.commit();
  return total;
}
