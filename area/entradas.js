/* Entradas de clientes (contas a receber do Espaço).
   Fluxo: a entrada fica "a receber" (com data prevista) ou "aguardando" (⚠️ esperando resposta/pagamento para começar).
   Quando o dinheiro entra, o botão "Dar entrada" transforma a conta numa VENDA REALIZADA:
   - aparece em Vendas (total do dia e do mês) e
   - sobe para o DRE na linha do serviço (Terapia, Avaliação…), porque a venda guarda a conta (contaId).
   Contas restritas (palestras/NR-1) não viram venda: a baixa delas continua sendo um lançamento restrito, que a recepção não vê. */
import { collection, doc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, moeda, hojeISO } from "./comum.js";
import { FORMAS_PAGAMENTO } from "./listas.js";

export const FORMAS_ENTRADA = FORMAS_PAGAMENTO.filter((f) => f !== "A receber").concat(["Permuta (mercadoria)", "Não informada"]);

/* vira venda? (Espaço, a receber, conta não restrita) */
export const viraVenda = (p) => p.tipo === "receber" && !p.restrito;

export async function darEntrada(db, user, p, { data, forma }) {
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
    criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email
  });
  lote.update(doc(db, "pagarReceber", p.id), { status: "pago", pagoEm: data, vendaId: ref.id, forma, baixaPorEmail: user.email });
  await lote.commit();
  return ref.id;
}

/* desfaz: a venda fica cancelada (sai dos totais e do DRE) e a entrada volta a ficar em aberto */
export async function desfazerEntrada(db, user, p) {
  const lote = writeBatch(db);
  if (p.vendaId) lote.update(doc(db, "vendas", p.vendaId), { status: "cancelada", canceladaEm: serverTimestamp(), canceladaPorEmail: user.email, motivoCancelamento: "Entrada desfeita" });
  lote.update(doc(db, "pagarReceber", p.id), { status: p.vencimento ? "aberto" : "aguardando", pagoEm: "", vendaId: "", forma: "" });
  await lote.commit();
}

/* Janela "Dar entrada": pergunta a data em que o dinheiro entrou e a forma de pagamento. */
let dlg = null;
export function janelaEntrada(p, destino) {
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
    dlg.querySelectorAll(".forma-e").forEach((x) => x.classList.remove("ativo"));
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
  });
}
