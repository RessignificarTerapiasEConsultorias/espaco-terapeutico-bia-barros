/* Recibo: preenchimento, valor por extenso, dados do cadastro, PDF e impressão. Nada é salvo no banco. */
import { db, $, esc, exigirAcesso, lerValor, mascaraTel, numeroCliente, aviso } from "./comum.js?v=202612282141";
import { collection, getDocs, getDoc, doc, query, orderBy, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const { papel } = await exigirAcesso(["admin", "consultor", "recepcao", "financeiro", "pendente"], "Recibo");

const PADRAO = { cnpj: "64.284.406/0001-26", enderecoEspaco: "Centro Comercial Salete, sobreloja · Centro" };
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function preencherPadrao() {
  $("cnpj").value = PADRAO.cnpj;
  $("enderecoEspaco").value = PADRAO.enderecoEspaco;
  const h = new Date();
  $("dia").value = String(h.getDate()).padStart(2, "0");
  $("mes").value = MESES[h.getMonth()];
  $("ano").value = String(h.getFullYear());
}
preencherPadrao();
mascaraTel($("telefone"));

/* ---------- valor por extenso ---------- */
const UN = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CEM = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
function ate999(n) {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100, p = [];
  if (c) p.push(CEM[c]);
  if (r < 20) { if (r) p.push(UN[r]); }
  else { p.push(DEZ[Math.floor(r / 10)] + (r % 10 ? " e " + UN[r % 10] : "")); }
  return p.join(" e ");
}
function inteiroPorExtenso(n) {
  if (n === 0) return "zero";
  const grupos = [["", ""], ["mil", "mil"], ["milhão", "milhões"], ["bilhão", "bilhões"]];
  const partes = []; let i = 0;
  while (n > 0 && i < grupos.length) {
    const g = n % 1000;
    if (g) partes.unshift({ g, txt: i === 1 && g === 1 ? "mil" : ate999(g) + (i ? " " + (g === 1 ? grupos[i][0] : grupos[i][1]) : "") });
    n = Math.floor(n / 1000); i++;
  }
  // "e" antes do último grupo quando ele é < 100 ou centena redonda
  return partes.map((p, k) => (k > 0 && k === partes.length - 1 && (p.g < 100 || p.g % 100 === 0) ? "e " : "") + p.txt).join(" ");
}
export function porExtenso(valor) {
  const total = Math.round(valor * 100), reais = Math.floor(total / 100), cent = total % 100;
  if (!total) return "";
  const r = reais ? inteiroPorExtenso(reais) + (reais === 1 ? " real" : (reais % 1000000 === 0 ? " de reais" : " reais")) : "";
  const c = cent ? inteiroPorExtenso(cent) + (cent === 1 ? " centavo" : " centavos") : "";
  return [r, c].filter(Boolean).join(" e ");
}

let extensoManual = false;
$("extenso").addEventListener("input", () => { extensoManual = $("extenso").value.trim() !== ""; });
function sincronizarValor(origem) {
  const v = lerValor($(origem).value);
  const outro = origem === "valor" ? "valorTopo" : "valor";
  if (document.activeElement !== $(outro)) $(outro).value = $(origem).value;
  if (!extensoManual) $("extenso").value = porExtenso(v);
}
["valor", "valorTopo"].forEach((id) => {
  $(id).addEventListener("input", () => sincronizarValor(id));
  $(id).addEventListener("blur", () => {
    const v = lerValor($(id).value);
    if (v) { const t = v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); $("valor").value = t; $("valorTopo").value = t; }
  });
});
$("saldo").addEventListener("blur", () => { const v = lerValor($("saldo").value); if (v) $("saldo").value = v.toLocaleString("pt-BR", { minimumFractionDigits: 2 }); });

/* marcar a caixa ao escrever no campo dela */
[["outro", "refOutro"], ["parcelas", "formaCredito"], ["saldo", "sitParcial"], ["saldoAte", "sitParcial"]].forEach(([campo, caixa]) =>
  $(campo).addEventListener("input", () => { if ($(campo).value.trim()) $(caixa).checked = true; }));

/* ---------- preencher com um cliente do cadastro (quem tem acesso a Clientes) ---------- */
if (["admin", "consultor", "recepcao"].includes(papel)) {
  try {
    const snap = await getDocs(query(collection(db, "clientes"), orderBy("numero", "desc")));
    const clientes = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.excluido)
      .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR", { sensitivity: "base" }));
    const rotulo = (c) => numeroCliente(c.numero) + " · " + c.nome;
    // na lista aparece também o responsável e o apelido, para achar por qualquer um deles
    $("listaClientes").innerHTML = clientes.map((c) => '<option value="' + esc(rotulo(c)) + '"' +
      ((c.responsavel || c.apelido) ? ' label="' + esc(rotulo(c) + " — " + [c.responsavel ? "resp.: " + c.responsavel : "", c.apelido || ""].filter(Boolean).join(" · ")) + '"' : "") + ">").join("");
    $("caixaCliente").hidden = !clientes.length;
    const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    $("cliente").addEventListener("change", async () => {
      const c = clientes.find((x) => rotulo(x) === $("cliente").value.trim());
      if (!c) return;
      // quem paga é o responsável, quando há; senão o próprio paciente
      const pagaResp = !!c.responsavel;
      $("nome").value = pagaResp ? c.responsavel : c.nome || "";
      $("documento").value = (pagaResp ? c.cpfResponsavel : c.cpf) || "";
      $("paciente").value = pagaResp ? c.nome || "" : "";
      $("telefone").value = c.whatsapp || "";
      document.querySelectorAll("input[name=ref]").forEach((x) => { x.checked = !!(c.interesse && c.interesse.startsWith(x.value)); });
      // as sessões do mês deste cliente (Agenda): datas e serviço na descrição, o mês no período
      const hoje = new Date(), mes = hoje.getFullYear() + "-" + String(hoje.getMonth() + 1).padStart(2, "0");
      let sessoes = [];
      try {
        sessoes = (await getDocs(query(collection(db, "agenda"), where("clienteId", "==", c.id)))).docs.map((d) => ({ id: d.id, ...d.data() }))
          .filter((x) => x.data && x.data.startsWith(mes) && x.tipo !== "compromisso" && !["Cancelado", "Não vou"].includes(x.status) && !x.excluido).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
      } catch (e) { /* sem agenda: segue */ }
      if (sessoes.length) {
        const serv = [...new Set(sessoes.map((x) => x.servico).filter(Boolean))].join(", ");
        $("descricao").value = sessoes.length + (sessoes.length === 1 ? " sessão" : " sessões") + (serv ? " de " + serv : "") + ": " +
          sessoes.map((x) => x.data.slice(8, 10) + "/" + x.data.slice(5, 7) + (x.status === "Faltou" ? " (falta)" : "")).join(", ") + ".";
        $("periodo").value = MESES[hoje.getMonth()] + " de " + hoje.getFullYear();
        if (!c.interesse) document.querySelectorAll("input[name=ref]").forEach((x) => { if (serv.startsWith(x.value)) x.checked = true; });
      }
      // valor combinado: só quem vê valores (Bia e consultoria)
      if (["admin", "consultor"].includes(papel)) {
        try {
          const v = await getDoc(doc(db, "valoresClientes", c.id));
          const vc = v.exists() ? Number(v.data().valorCombinado) || 0 : 0;
          if (vc && !lerValor($("valor").value)) { const t = vc.toLocaleString("pt-BR", { minimumFractionDigits: 2 }); $("valor").value = t; $("valorTopo").value = t; sincronizarValor("valor"); }
        } catch (e) { /* sem acesso: segue */ }
      }
      const falta = [];
      if (!$("documento").value) falta.push(pagaResp ? "o CPF do responsável" : "o CPF");
      aviso(falta.length ? "Dados de " + c.nome + " preenchidos. Falta " + falta.join(" e ") + " no cadastro: complete em Clientes para vir sozinho da próxima vez."
        : "Dados de " + c.nome + " preenchidos" + (sessoes.length ? ", com " + (sessoes.length === 1 ? "a sessão do mês" : "as " + sessoes.length + " sessões do mês") : "") + ". Confira e baixe.", falta.length > 0);
    });
  } catch (e) { /* sem acesso ao cadastro: segue sem a busca */ }
}

/* ---------- versão "papel" (PDF e impressão): campos viram texto ---------- */
function versaoPapel() {
  const orig = $("folha");
  const copia = orig.cloneNode(true);
  copia.id = "folhaPapel";
  const origCampos = orig.querySelectorAll("input, textarea");
  copia.querySelectorAll("input, textarea").forEach((el, i) => {
    const o = origCampos[i];
    if (o.type === "checkbox" || o.type === "radio") {
      const s = document.createElement("span");
      s.className = "caixa-marca"; s.textContent = o.checked ? "✓" : "";
      el.replaceWith(s);
    } else {
      const s = document.createElement("span");
      s.className = "txt" + (o.tagName === "TEXTAREA" ? " multi" : "") + (o.classList.contains("curto") ? " curto" : "") + (o.classList.contains("curto2") ? " curto2" : "");
      s.textContent = o.value;
      if (o.closest(".r-valor") || o.id === "numero") { s.style.border = "0"; s.style.fontWeight = "600"; s.style.fontSize = o.id === "numero" ? "14px" : "15px"; }
      el.replaceWith(s);
    }
  });
  return copia;
}

function nomeArquivo() {
  const partes = ["Recibo", $("numero").value.trim(), $("nome").value.trim()].filter(Boolean).join(" - ");
  return partes.replace(/[\\/:*?"<>|]+/g, "") + ".pdf";
}

function conferir() {
  if (!$("nome").value.trim()) { aviso("Preencha o nome de quem pagou.", true); $("nome").focus(); return false; }
  if (!lerValor($("valor").value)) { aviso("Preencha o valor.", true); $("valor").focus(); return false; }
  return true;
}

let html2pdfPronto = null;
function carregarHtml2pdf() {
  if (window.html2pdf) return Promise.resolve();
  if (!html2pdfPronto) html2pdfPronto = new Promise((ok, erro) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
    s.onload = ok; s.onerror = () => { html2pdfPronto = null; erro(new Error("falha ao carregar")); };
    document.head.appendChild(s);
  });
  return html2pdfPronto;
}

$("baixar").addEventListener("click", async () => {
  if (!conferir()) return;
  const b = $("baixar"); b.disabled = true; b.textContent = "Gerando PDF…";
  const area = document.createElement("div");
  area.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;background:#fff";
  const papelEl = versaoPapel(); papelEl.classList.add("exportando");
  area.appendChild(papelEl); document.body.appendChild(area);
  try {
    await carregarHtml2pdf();
    await document.fonts.ready;
    await window.html2pdf().set({
      margin: 0, filename: nomeArquivo(), image: { type: "jpeg", quality: 0.96 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }, pagebreak: { mode: ["avoid-all"] }
    }).from(papelEl).save();
    aviso("PDF baixado.");
  } catch (e) {
    aviso("Não deu para gerar o PDF aqui. Use Imprimir e escolha “Salvar como PDF”.", true);
  } finally {
    area.remove(); b.disabled = false; b.textContent = "Baixar PDF";
  }
});

/* Impressão (botão ou Ctrl+P): troca a folha pela versão papel só durante a impressão */
let guardada = null;
window.addEventListener("beforeprint", () => {
  if (guardada) return;
  guardada = $("folha");
  const p = versaoPapel();
  guardada.style.display = "none";
  guardada.after(p);
});
window.addEventListener("afterprint", () => {
  const p = document.getElementById("folhaPapel");
  if (p) p.remove();
  if (guardada) { guardada.style.display = ""; guardada = null; }
});
$("imprimir").addEventListener("click", () => { if (conferir()) window.print(); });

$("limpar").addEventListener("click", () => {
  if (!confirm("Limpar todos os campos do recibo?")) return;
  $("folha").querySelectorAll("input, textarea").forEach((el) => {
    if (el.type === "checkbox") el.checked = false;
    else if (el.type === "radio") el.checked = el.value === "integral" || el.value === "cliente";
    else el.value = "";
  });
  $("cliente").value = ""; extensoManual = false;
  preencherPadrao();
});
