/* Contratos: gerar o contrato do cliente a partir do modelo, mandar o link de assinatura pelo WhatsApp,
   a Bia assina pelo Espaço, acompanhar quem já assinou, cancelar. */
import { db, $, esc, exigirAcesso, hojeISO, dataBonita, moeda, numeroCliente, primeiroNome, linkWhats, aviso, erroBanco } from "./comum.js?v=202612291913";
import { collection, doc, onSnapshot, query, where, addDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { MODELOS, montarTexto, impressao, aparelho, campoAssinatura } from "./contratos-modelos.js?v=202612291913";
import { textoFrequencia } from "./entradas.js?v=202612291913";

const { user, papel } = await exigirAcesso(["admin", "consultor"], "Contratos");
const ehBia = papel === "admin";

let clientes = [], contratos = [], planos = [], filtro = "pendentes", assinando = null, valores = {};
onSnapshot(collection(db, "valoresClientes"), (snap) => { valores = {}; snap.docs.forEach((d) => { valores[d.id] = d.data(); }); }, () => {});
const link = (id) => new URL("assinar.html?c=" + id, location.href).href;

onSnapshot(collection(db, "clientes"), (snap) => {
  clientes = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.excluido).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
  $("listaClientes").innerHTML = clientes.map((c) => '<option value="' + esc(numeroCliente(c.numero) + " · " + c.nome) + '">').join("");
}, (e) => aviso(erroBanco(e), true));
onSnapshot(collection(db, "planos"), (snap) => { planos = snap.docs.map((d) => ({ id: d.id, ...d.data() })); }, () => {});
onSnapshot(collection(db, "contratos"), (snap) => { contratos = snap.docs.map((d) => ({ id: d.id, ...d.data() })); desenhar(); }, (e) => aviso(erroBanco(e), true));

/* ---------- lista ---------- */
const situacao = (c) => c.status === "cancelado" ? "cancelado" : c.assinaturaCliente && c.assinaturaEspaco ? "assinado" : "pendente";
function desenhar() {
  const b = $("busca").value.trim().toLowerCase();
  let l = contratos.filter((c) => ({ pendentes: situacao(c) === "pendente", assinados: situacao(c) === "assinado", cancelados: situacao(c) === "cancelado", todos: true }[filtro]));
  if (b) l = l.filter((c) => (c.clienteNome + " " + (c.dados && c.dados.contratante || "")).toLowerCase().includes(b));
  l.sort((x, y) => (y.criadoEm?.seconds || 0) - (x.criadoEm?.seconds || 0));
  $("lista").innerHTML = l.length ? l.map((c) => {
    const st = situacao(c), cli = clientes.find((x) => x.id === c.clienteId), tel = cli && cli.whatsapp;
    const nomeC = (c.dados && c.dados.contratante) || c.clienteNome;
    const zap = tel && st === "pendente" && !c.assinaturaCliente ? linkWhats(tel, "Olá, " + primeiroNome(nomeC) + "! Aqui é do Espaço Terapêutico Bia Barros. Segue o link do seu contrato (" + c.titulo.toLowerCase() +
      ") para ler e assinar pelo celular: " + link(c.id) + " · Qualquer dúvida, é só chamar!") : "";
    return '<div class="item ct-item"><span class="item-corpo"><b>' + esc(c.clienteNome) + " · " + esc(MODELOS[c.modelo] ? MODELOS[c.modelo].nome : c.titulo) + "</b>" +
      "<small>" + (st === "cancelado" ? '<span class="selo-st canc">cancelado</span>' : st === "assinado" ? '<span class="selo-st ok">assinado por todos</span>' : '<span class="selo-st">aguardando</span>') +
      " Cliente: " + (c.assinaturaCliente ? "✓ " + esc(c.assinaturaCliente.nome) + " em " + esc(dataBonita(isoDe(c.assinadoClienteEm), false)) : "⏳ não assinou") +
      " · Espaço: " + (c.assinaturaEspaco ? "✓ assinado" : "⏳ falta a Bia") + "</small>" +
      "<small>Criado em " + esc(c.criadoEm ? dataBonita(isoDe(c.criadoEm), false) : "—") + " por " + esc(c.criadoPorEmail || "") + "</small></span>" +
      '<span class="item-acoes">' +
        '<a class="btn contorno peq" target="_blank" rel="noopener" href="' + esc(link(c.id)) + '">Ver / PDF</a>' +
        (st !== "cancelado" && !c.assinaturaCliente ? (zap ? '<a class="btn peq zap" target="_blank" rel="noopener" href="' + esc(zap) + '">Enviar no WhatsApp</a>' : "") +
          '<button type="button" class="link" data-copiar="' + esc(c.id) + '">Copiar link</button>' : "") +
        (st !== "cancelado" && ehBia && !c.assinaturaEspaco ? '<button type="button" class="btn peq" data-assinar="' + esc(c.id) + '">Assinar pelo Espaço</button>' : "") +
        (st !== "cancelado" ? '<button type="button" class="link" data-cancelar="' + esc(c.id) + '">Cancelar</button>' : "") +
      "</span></div>";
  }).join("") : '<p class="vazio">' + ({ pendentes: "Nenhum contrato aguardando assinatura.", assinados: "Nenhum contrato assinado por todos ainda.", cancelados: "Nenhum cancelado.", todos: "Nenhum contrato ainda. Toque em + Novo contrato." }[filtro]) + "</p>";
}
const isoDe = (t) => { const d = t && t.toDate ? t.toDate() : new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
$("filtros").addEventListener("click", (e) => {
  const b = e.target.closest("[data-f]"); if (!b) return;
  filtro = b.dataset.f; $("filtros").querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("ativo", x === b)); desenhar();
});
$("busca").addEventListener("input", desenhar);

$("lista").addEventListener("click", async (e) => {
  const cp = e.target.closest("[data-copiar]"), as = e.target.closest("[data-assinar]"), ca = e.target.closest("[data-cancelar]");
  if (cp) { try { await navigator.clipboard.writeText(link(cp.dataset.copiar)); aviso("Link copiado. Cole no WhatsApp ou no e-mail do cliente."); } catch (err) { prompt("Copie o link:", link(cp.dataset.copiar)); } }
  if (as) {
    assinando = contratos.find((x) => x.id === as.dataset.assinar); if (!assinando) return;
    $("assQuem").textContent = assinando.clienteNome + " · " + assinando.titulo;
    $("assNome").value = "Bia Barros"; $("msgAss").textContent = ""; $("lerContrato").href = link(assinando.id);
    $("dlgAssinar").showModal(); quadroEspaco.limpar();
  }
  if (ca) {
    const c = contratos.find((x) => x.id === ca.dataset.cancelar); if (!c) return;
    const motivo = prompt("Cancelar o contrato de " + c.clienteNome + "? O link deixa de aceitar assinatura.\n\nMotivo (opcional):", ""); if (motivo === null) return;
    try { await updateDoc(doc(db, "contratos", c.id), { status: "cancelado", canceladoEm: serverTimestamp(), canceladoPorEmail: user.email, motivoCancelamento: motivo.trim() }); aviso("Contrato cancelado."); }
    catch (err) { aviso(erroBanco(err), true); }
  }
});

/* ---------- Bia assina pelo Espaço ---------- */
const quadroEspaco = campoAssinatura($("quadroEspaco"));
$("limparEspaco").addEventListener("click", () => quadroEspaco.limpar());
$("formAssinar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nome = $("assNome").value.trim();
  if (nome.length < 3) { $("msgAss").textContent = "Escreva o nome."; return; }
  if (quadroEspaco.vazio()) { $("msgAss").textContent = "Desenhe a assinatura no quadro."; return; }
  try {
    await updateDoc(doc(db, "contratos", assinando.id), { assinaturaEspaco: { nome, png: quadroEspaco.png(), aparelho: aparelho(), email: user.email, hash: assinando.hash }, assinadoEspacoEm: serverTimestamp() });
    $("dlgAssinar").close(); aviso("Contrato assinado pelo Espaço.");
  } catch (err) { $("msgAss").textContent = erroBanco(err); }
});
document.querySelectorAll("[data-fechar]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));

/* ---------- novo contrato ---------- */
$("cModelo").innerHTML = Object.entries(MODELOS).map(([k, m]) => '<option value="' + k + '">' + esc(m.nome) + "</option>").join("");
const CAMPOS = ["cContratante", "cCpf", "cPaciente", "cEndereco", "cServico", "cInicio", "cDuracao", "cFrequencia", "cValor", "cPagamento", "cVigencia", "cObs"];
let textoEditado = false;
function dados() {
  const v = (id) => $(id).value.trim();
  return { contratante: v("cContratante"), cpf: v("cCpf"), paciente: v("cPaciente"), endereco: v("cEndereco"), servico: v("cServico"), inicio: v("cInicio") ? dataBonita(v("cInicio"), false) : "",
    duracao: v("cDuracao"), frequencia: v("cFrequencia"), valor: v("cValor"), pagamento: v("cPagamento"), vigencia: v("cVigencia"), observacoes: v("cObs"), dataContrato: dataPorExtenso(hojeISO()) };
}
const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const dataPorExtenso = (iso) => +iso.slice(8, 10) + " de " + MES[+iso.slice(5, 7) - 1] + " de " + iso.slice(0, 4);
function gerar() { $("cTexto").value = montarTexto($("cModelo").value, dados()); textoEditado = false; }
$("gerar").addEventListener("click", () => { if (textoEditado && !confirm("Você mexeu no texto. Gerar de novo apaga essas mudanças. Continuar?")) return; gerar(); });
$("cTexto").addEventListener("input", () => { textoEditado = true; });
CAMPOS.concat(["cModelo"]).forEach((id) => $(id).addEventListener("change", () => { if (!textoEditado) gerar(); }));

/* ao escolher o cliente, preenche o que o sistema já sabe (cadastro e plano de cobrança) */
$("cCliente").addEventListener("change", () => {
  const c = clientes.find((x) => numeroCliente(x.numero) + " · " + x.nome === $("cCliente").value.trim()); if (!c) return;
  const resp = (c.responsavel || "").trim();
  $("cContratante").value = resp || c.nome;
  $("cPaciente").value = resp ? c.nome : "";
  $("cEndereco").value = [c.endereco, c.numeroEnd, c.complemento, c.bairro, c.cidade].filter(Boolean).join(", ");
  const it = c.interesse || "";
  $("cModelo").value = /Avalia|Acolhimento/.test(it) ? "avaliacao" : /Interven/.test(it) ? "intervencao" : /Therapy|Mentoria/.test(it) ? "grupo" : "terapia";
  $("cServico").value = it && it !== "Outro" ? it : "Terapia";
  const pl = planos.find((p) => p.clienteId === c.id && p.status === "ativo");
  if (pl) { $("cValor").value = textoFrequencia(pl); $("cPagamento").value = "conforme os vencimentos do plano de cobrança, por Pix, cartão ou dinheiro"; }
  else if ((valores[c.id] || {}).valorCombinado) { const v = valores[c.id]; $("cValor").value = moeda(v.valorCombinado) + (v.cobranca ? " " + v.cobranca.toLowerCase() : ""); }
  if ($("cModelo").value === "avaliacao") { $("cFrequencia").value = "conforme cronograma da avaliação"; $("cVigencia").value = "até a entrega do relatório e devolutiva"; }
  if (!textoEditado) gerar();
});
$("novo").addEventListener("click", () => {
  $("formNovo").reset(); $("msgNovo").textContent = ""; $("cInicio").value = hojeISO(); textoEditado = false; gerar(); $("dlgNovo").showModal(); $("cCliente").focus();
});
$("formNovo").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgNovo"); msg.textContent = "";
  const c = clientes.find((x) => numeroCliente(x.numero) + " · " + x.nome === $("cCliente").value.trim());
  const texto = $("cTexto").value.trim(), d = dados();
  if (!c) { msg.textContent = "Escolha o cliente da lista (cadastre em Clientes, se ainda não existir)."; return; }
  if (!d.contratante) { msg.textContent = "Escreva o nome do contratante."; return; }
  if (!d.valor) { msg.textContent = "Escreva o valor."; return; }
  if (texto.length < 200) { msg.textContent = "O texto do contrato está vazio."; return; }
  if (/____/.test(texto) && !confirm("Ainda tem campos em branco (____) no texto. Salvar mesmo assim? O cliente vai ver as lacunas.")) return;
  const b = $("salvar"); b.disabled = true;
  try {
    const ref = await addDoc(collection(db, "contratos"), {
      modelo: $("cModelo").value, titulo: MODELOS[$("cModelo").value].titulo, clienteId: c.id, clienteNome: c.nome, dados: d, texto, hash: await impressao(texto),
      status: "ativo", criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email
    });
    $("dlgNovo").close();
    aviso("Contrato criado. Agora é só mandar o link para " + primeiroNome(d.contratante) + ".");
    void ref;
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
});
