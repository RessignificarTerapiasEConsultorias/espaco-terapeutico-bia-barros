/* Página do contrato pelo link (sem login): o cliente lê, assina com o dedo e baixa o PDF.
   O link tem um código longo e secreto; só quem recebeu o link consegue abrir. O texto não muda depois de assinado
   (as regras do banco travam) e a "impressão digital" (SHA-256) do texto aparece no comprovante. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, getDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { impressao, aparelho, campoAssinatura } from "./contratos-modelos.js?v=202612112048";

const db = getFirestore(initializeApp(window.FIREBASE_CONFIG));
const app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const quando = (t) => { try { const d = t.toDate ? t.toDate() : new Date(t); return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) + " (horário de Brasília)"; } catch (e) { return ""; } };
const id = new URLSearchParams(location.search).get("c") || "";

async function carregar() {
  if (!/^[A-Za-z0-9]{15,40}$/.test(id)) { app.innerHTML = '<p class="aviso-erro">Link incompleto. Peça ao Espaço para enviar o link de novo.</p>'; return; }
  let c;
  try { const d = await getDoc(doc(db, "contratos", id)); if (!d.exists()) throw new Error("x"); c = d.data(); }
  catch (e) { app.innerHTML = '<p class="aviso-erro">Não encontramos este contrato. Confira o link ou fale com o Espaço pelo WhatsApp (22) 99613-4616.</p>'; return; }
  const ok = await impressao(c.texto) === c.hash;
  desenhar(c, ok);
}

function blocoAssinatura(rotulo, a, em) {
  return '<div class="assin"><div class="img">' + (a ? '<img alt="Assinatura de ' + esc(a.nome) + '" src="' + esc(a.png) + '">' : '<span class="pend">aguardando assinatura</span>') + "</div>" +
    "<b>" + esc(a ? a.nome : rotulo) + "</b>" + (a ? "<small>" + esc(rotulo) + (a.documento ? " · CPF " + esc(a.documento) : "") + "</small>" : "") +
    (a ? "<small>Assinado em " + esc(quando(em)) + "</small>" : "") + "</div>";
}

function desenhar(c, textoOk) {
  const cancelado = c.status === "cancelado";
  const podeAssinar = !cancelado && !c.assinaturaCliente;
  app.innerHTML =
    (cancelado ? '<p class="aviso-erro">Este contrato foi cancelado pelo Espaço.</p>' : "") +
    (c.assinaturaCliente && !cancelado ? '<p class="aviso-ok">✓ Contrato assinado por ' + esc(c.assinaturaCliente.nome) + ". Você pode baixar uma cópia em PDF.</p>" : "") +
    (podeAssinar ? '<p class="aviso-ok" style="background:#FBF3E0;color:#6B4E12">Leia o contrato com atenção. A assinatura fica no final da página.</p>' : "") +
    '<div class="acoes-contrato"><button type="button" class="btn contorno peq" id="imprimir">Imprimir</button><button type="button" class="btn peq" id="baixar">Baixar PDF</button></div>' +
    '<article class="folha-contrato" id="folha"><div class="texto">' + esc(c.texto) + "</div>" +
      '<div class="assinaturas">' + blocoAssinatura("CONTRATANTE", c.assinaturaCliente, c.assinadoClienteEm) + blocoAssinatura("CONTRATADA · Espaço Terapêutico Bia Barros", c.assinaturaEspaco, c.assinadoEspacoEm) + "</div>" +
      '<div class="comprovante"><b>Comprovante de assinatura eletrônica</b><br>' +
        "Código do contrato: " + esc(id) + "<br>Impressão digital do texto (SHA-256): " + esc(c.hash) + (textoOk ? " ✓ confere" : " ⚠ não confere") + "<br>" +
        (c.assinaturaCliente ? "Contratante: " + esc(c.assinaturaCliente.nome) + " · " + esc(quando(c.assinadoClienteEm)) + " · " + esc(c.assinaturaCliente.aparelho || "") + "<br>" : "") +
        (c.assinaturaEspaco ? "Contratada: " + esc(c.assinaturaEspaco.nome) + " · " + esc(quando(c.assinadoEspacoEm)) + " · " + esc(c.assinaturaEspaco.aparelho || "") + "<br>" : "") +
        (cancelado ? "Situação: cancelado" : "") + "</div></article>" +
    (podeAssinar ?
      '<section class="caixa-assinar" id="caixaAssinar"><h2>Assinar o contrato</h2>' +
        '<p class="ajuda">Confira seus dados e assine no quadro abaixo com o dedo (no celular) ou com o mouse.</p>' +
        '<label for="aNome">Nome completo</label><input type="text" id="aNome" maxlength="120" autocomplete="name" value="' + esc(c.dados && c.dados.contratante || "") + '">' +
        '<label for="aCpf">CPF</label><input type="text" id="aCpf" maxlength="14" inputmode="numeric" placeholder="000.000.000-00" value="' + esc(c.dados && c.dados.cpf || "") + '">' +
        '<label>Assinatura</label><canvas class="quadro-assinatura" id="quadro" aria-label="Quadro para desenhar a assinatura"></canvas>' +
        '<div class="linha-acoes"><button type="button" class="link" id="limparAss">Limpar assinatura</button></div>' +
        '<label class="marcar"><input type="checkbox" id="aLi"> Li e concordo com todas as cláusulas deste contrato.</label>' +
        '<p class="msg" id="aMsg" role="alert"></p>' +
        '<div class="linha-acoes"><span></span><button type="button" class="btn" id="aOk">Assinar contrato</button></div></section>' : "");
  document.getElementById("imprimir").addEventListener("click", () => window.print());
  document.getElementById("baixar").addEventListener("click", () => baixarPDF(c));
  if (!podeAssinar) return;
  const quadro = campoAssinatura(document.getElementById("quadro"));
  document.getElementById("limparAss").addEventListener("click", () => quadro.limpar());
  document.getElementById("aCpf").addEventListener("input", (e) => {
    const d = e.target.value.replace(/\D/g, "").slice(0, 11);
    e.target.value = d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  });
  document.getElementById("aOk").addEventListener("click", async () => {
    const msg = document.getElementById("aMsg"); msg.textContent = "";
    const nome = document.getElementById("aNome").value.trim(), cpf = document.getElementById("aCpf").value.trim();
    if (nome.split(/\s+/).length < 2) { msg.textContent = "Escreva o nome completo."; return; }
    if (!cpfValido(cpf)) { msg.textContent = "Confira o CPF."; return; }
    if (quadro.vazio()) { msg.textContent = "Desenhe a sua assinatura no quadro."; return; }
    if (!document.getElementById("aLi").checked) { msg.textContent = "Marque “Li e concordo” para assinar."; return; }
    const b = document.getElementById("aOk"); b.disabled = true; b.textContent = "Assinando…";
    try {
      await updateDoc(doc(db, "contratos", id), {
        assinaturaCliente: { nome, documento: cpf, png: quadro.png(), aparelho: aparelho(), hash: c.hash },
        assinadoClienteEm: serverTimestamp()
      });
      await carregar();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      msg.textContent = "Não deu para assinar agora. Verifique a internet e tente de novo. Se continuar, fale com o Espaço.";
      b.disabled = false; b.textContent = "Assinar contrato";
    }
  });
}

function cpfValido(v) {
  const d = v.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +d[9] && dv(10) === +d[10];
}

let html2pdfPronto = null;
function carregarHtml2pdf() {
  if (window.html2pdf) return Promise.resolve();
  if (!html2pdfPronto) html2pdfPronto = new Promise((ok, erro) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
    s.onload = ok; s.onerror = () => { html2pdfPronto = null; erro(new Error("falha")); };
    document.head.appendChild(s);
  });
  return html2pdfPronto;
}
async function baixarPDF(c) {
  const b = document.getElementById("baixar"); b.disabled = true; b.textContent = "Gerando…";
  try {
    await carregarHtml2pdf();
    const nome = "Contrato - " + ((c.dados && c.dados.contratante) || "Espaco Bia Barros").replace(/[^\w\sÀ-ú-]/g, "") + ".pdf";
    await window.html2pdf().set({ margin: [12, 12, 14, 12], filename: nome, image: { type: "jpeg", quality: 0.95 }, html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }, pagebreak: { mode: ["css", "legacy"] } }).from(document.getElementById("folha")).save();
  } catch (e) { alert("Não deu para gerar o PDF. Use Imprimir e escolha “Salvar como PDF”."); }
  finally { b.disabled = false; b.textContent = "Baixar PDF"; }
}

carregar();
