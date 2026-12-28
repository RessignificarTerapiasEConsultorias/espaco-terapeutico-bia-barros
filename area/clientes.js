/* Cadastro de clientes com número sequencial. Sem dados clínicos (esses ficam na ficha, só da Bia). */
import { db, $, esc, exigirAcesso, mascaraTel, soDigitos, lerValor, moeda, linkWhats, numeroCliente, primeiroNome, aviso, erroBanco, opcoes, dataBonita, hojeISO } from "./comum.js?v=202612282141";
import { SERVICOS, ORIGENS, STATUS_CLIENTE } from "./listas.js?v=202612282141";
import { desenharAniversarios, diasAte } from "./aniversarios.js?v=202612282141";
import {
  collection, doc, onSnapshot, query, orderBy, runTransaction, updateDoc, setDoc, serverTimestamp, getDocs, where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { encerrarPlano } from "./entradas.js?v=202612282141";

const { user, papel } = await exigirAcesso(["admin", "consultor", "recepcao", "consulta"], "Clientes");
// "consulta" (Daniel): só vê o cadastro. Sem valores, sem cadastrar, sem mudar nada (as regras do banco também bloqueiam).
const soLeitura = papel === "consulta";
if (soLeitura) { $("novo").hidden = true; $("salvar").hidden = true; document.body.classList.add("so-leitura"); }
// valor combinado, cobrança e desconto ficam em valoresClientes/{id}: a recepção (Michelle) não vê nem grava
const veValores = ["admin", "consultor"].includes(papel);
if (!veValores) document.querySelectorAll(".so-valores").forEach((e) => e.remove());
let valores = {};
if (veValores) onSnapshot(collection(db, "valoresClientes"), (snap) => { valores = {}; snap.docs.forEach((d) => { valores[d.id] = d.data(); }); desenhar(); }, () => {});

opcoes($("fStatus"), STATUS_CLIENTE, "Todos os status");
opcoes($("fOrigem"), ORIGENS, "Todas as origens");
opcoes($("origem"), ORIGENS, "Escolha");
opcoes($("interesse"), SERVICOS, "Escolha");
opcoes($("status"), STATUS_CLIENTE);
mascaraTel($("whatsapp"));

let clientes = [];
let editando = null; // id do cliente aberto, ou null para novo

const CORES = { "Lead": "laranja", "Novo contato": "azul", "Em conversa": "amarelo", "Agendado": "lilas", "Em atendimento": "verde", "Concluído": "cinza", "Não seguiu": "vermelho" };

onSnapshot(query(collection(db, "clientes"), orderBy("numero", "desc")), (snap) => {
  // cadastro excluído (ex.: repetido) fica guardado no banco, mas some de todas as listas
  clientes = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.excluido);
  desenhar();
  abrirPeloEndereco();
}, (e) => { $("contagem").textContent = erroBanco(e); });

// ordem alfabética sem ligar para acento e maiúscula (Ágata junto de Ana)
const comparaNome = (a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR", { sensitivity: "base" });
const ORDENS = {
  az: comparaNome,
  za: (a, b) => comparaNome(b, a),
  recentes: (a, b) => (b.numero || 0) - (a.numero || 0),
  numero: (a, b) => (a.numero || 0) - (b.numero || 0)
};
try { const o = localStorage.getItem("ordemClientes"); if (o && ORDENS[o]) $("ordem").value = o; } catch (e) {}
$("ordem").addEventListener("change", () => { try { localStorage.setItem("ordemClientes", $("ordem").value); } catch (e) {} });

const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function filtrados() {
  const b = semAcento($("busca").value.trim());
  const bd = soDigitos(b);
  const st = $("fStatus").value, og = $("fOrigem").value;
  return clientes.filter((c) => {
    if (st && c.status !== st) return false;
    if (og && c.origem !== og) return false;
    if (!b) return true;
    return semAcento(c.nome).includes(b)
      || semAcento(c.responsavel).includes(b)
      || semAcento(c.apelido).includes(b)
      || semAcento(c.bairro).includes(b)
      || (bd && bd.length >= 3 && (soDigitos(c.cpf).includes(bd) || soDigitos(c.cpfResponsavel).includes(bd))) || (bd && (soDigitos(c.whatsapp).includes(bd) || String(c.numero) === String(Number(bd))));
  }).sort(ORDENS[$("ordem").value] || comparaNome);
}

function seloAniv(c) {
  const n = diasAte(c.nascimento); if (n === null || n > 30) return "";
  return ' <span class="selo-aniv" title="Aniversário">🎂 ' + (n === 0 ? "hoje" : n === 1 ? "amanhã" : "faltam " + n + " dias") + "</span>";
}

function desenhar() {
  desenharAniversarios($("aniversarios"), clientes, 30);
  const l = filtrados();
  $("contagem").textContent = clientes.length + (clientes.length === 1 ? " cliente cadastrado" : " clientes cadastrados") +
    (l.length !== clientes.length ? " · " + l.length + " no filtro" : "");
  if (!l.length) {
    $("lista").innerHTML = '<p class="vazio">' + (clientes.length ? "Nenhum cliente encontrado com esse filtro." : "Nenhum cliente ainda. Toque em “+ Novo cliente” para cadastrar o primeiro.") + "</p>";
    return;
  }
  $("lista").innerHTML = l.map((c) =>
    '<button type="button" class="item" data-id="' + esc(c.id) + '">' +
      '<span class="num">' + numeroCliente(c.numero) + "</span>" +
      '<span class="item-corpo"><b>' + esc(c.nome) + "</b>" + seloAniv(c) + (c.dadosPendentes ? '<span class="selo-pendente">completar cadastro</span>' : "") +
        '<small>' + esc([c.apelido ? "“" + c.apelido + "”" : "", c.whatsapp, c.responsavel ? "resp.: " + c.responsavel : "", c.bairro, c.interesse, (valores[c.id] || {}).valorCombinado ? moeda(valores[c.id].valorCombinado) + (valores[c.id].cobranca ? " " + valores[c.id].cobranca.toLowerCase() : "") : ""].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="chip ' + (CORES[c.status] || "cinza") + '">' + esc(c.status || "—") + "</span>" +
    "</button>").join("");
}

["busca", "fStatus", "fOrigem", "ordem"].forEach((id) => $(id).addEventListener("input", desenhar));
$("lista").addEventListener("click", (e) => { const b = e.target.closest(".item"); if (b) abrir(b.dataset.id); });
$("novo").addEventListener("click", () => abrir(null));
document.querySelectorAll("[data-fechar]").forEach((b) => b.addEventListener("click", () => $("dlg").close()));

const CAMPOS = ["nome", "whatsapp", "email", "nascimento", "cpf", "responsavel", "cpfResponsavel", "apelido", "cep", "endereco", "numeroEnd", "complemento", "bairro", "cidade",
  "origem", "origemDetalhe", "interesse", "status", "observacao"];
const CAMPOS_VALOR = ["valorCombinado", "cobranca", "motivoDesconto"];

/* CPF: põe os pontos e o traço enquanto digita (000.000.000-00) */
const mascaraCpf = (v) => { const d = soDigitos(v).slice(0, 11); return d.length > 9 ? d.slice(0, 3) + "." + d.slice(3, 6) + "." + d.slice(6, 9) + "-" + d.slice(9) : d.length > 6 ? d.slice(0, 3) + "." + d.slice(3, 6) + "." + d.slice(6) : d.length > 3 ? d.slice(0, 3) + "." + d.slice(3) : d; };
["cpf", "cpfResponsavel"].forEach((id) => $(id).addEventListener("input", () => { $(id).value = mascaraCpf($(id).value); }));

/* CEP: preenche rua, bairro e cidade pelo ViaCEP (só o CEP sai do site). */
$("cep").addEventListener("input", async () => {
  const d = soDigitos($("cep").value).slice(0, 8);
  $("cep").value = d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d;
  if (d.length !== 8) { $("cepInfo").textContent = "Digite o CEP para preencher rua, bairro e cidade."; return; }
  $("cepInfo").textContent = "Buscando…";
  try {
    const r = await (await fetch("https://viacep.com.br/ws/" + d + "/json/")).json();
    if (r.erro) { $("cepInfo").textContent = "CEP não encontrado. Preencha à mão."; return; }
    if (r.logradouro) $("endereco").value = r.logradouro;
    if (r.bairro) $("bairro").value = r.bairro;
    $("cidade").value = [r.localidade, r.uf].filter(Boolean).join(" - ");
    $("cepInfo").textContent = "Endereço preenchido. Falta o número.";
    $("numeroEnd").focus();
  } catch (e) { $("cepInfo").textContent = "Sem conexão com a busca de CEP. Preencha à mão."; }
});

function abrir(id) {
  editando = id;
  const c = id ? clientes.find((x) => x.id === id) : null;
  if (id && !c) return;
  $("form").reset();
  $("msgForm").textContent = "";
  CAMPOS.forEach((k) => { $(k).value = c ? (c[k] || "") : ""; });
  if (veValores) {
    const v = (c && valores[c.id]) || {};
    $("cobranca").value = v.cobranca || ""; $("motivoDesconto").value = v.motivoDesconto || "";
    $("valorCombinado").value = v.valorCombinado ? Number(v.valorCombinado).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
  }
  if (!c) $("status").value = "Novo contato";
  $("cepInfo").textContent = "Digite o CEP para preencher rua, bairro e cidade.";
  $("dlgTitulo").textContent = c ? numeroCliente(c.numero) + " · " + c.nome : "Novo cliente";
  const wa = c && linkWhats(c.whatsapp, "Olá, " + primeiroNome(c.nome) + "! Aqui é do Espaço Terapêutico Bia Barros.");
  $("btnWhats").hidden = !wa; if (wa) $("btnWhats").href = wa;
  $("btnAgendar").hidden = !c; if (c) $("btnAgendar").href = "agenda.html?cliente=" + encodeURIComponent(c.id);
  $("btnFicha").hidden = !c || papel !== "admin"; if (c) $("btnFicha").href = "clinica.html#/c/" + c.id;   // ficha clínica: só a Bia
  $("infoRegistro").textContent = c && c.criadoEm ? "Cadastrado em " + dataBonita(isoDoTimestamp(c.criadoEm), false) + (c.criadoPorEmail ? " por " + c.criadoPorEmail : "") : "";
  if (soLeitura) {
    if (!c) return;
    $("form").querySelectorAll("input, select, textarea").forEach((e) => { e.disabled = true; });
    $("btnAgendar").hidden = true;
  }
  $("excluirCli").hidden = !c || soLeitura;
  $("dlg").showModal();
  if (!soLeitura) $("nome").focus();
}

function isoDoTimestamp(t) { const d = t.toDate ? t.toDate() : new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

let abriuPeloEndereco = false;
function abrirPeloEndereco() {
  if (abriuPeloEndereco) return;
  abriuPeloEndereco = true;
  const q = new URLSearchParams(location.search);
  if (q.get("novo")) abrir(null);
  else if (q.get("id")) abrir(q.get("id"));
  if (q.toString()) history.replaceState(null, "", location.pathname);
}

/* ---------- excluir cadastro (ex.: cliente cadastrado duas vezes) ----------
   Se for repetido, os agendamentos passam para o cadastro que fica, e os dados que faltam nele são completados com os deste.
   O cadastro excluído some das listas, mas continua guardado no banco (dá para a Bia recuperar). */
const mesmoNome = (a, b) => semAcento(a.nome).trim() === semAcento(b.nome).trim();
$("excluirCli").addEventListener("click", async () => {
  const c = clientes.find((x) => x.id === editando); if (!c) return;
  const msg = $("msgForm"); msg.textContent = "";
  const parecido = clientes.find((x) => x.id !== c.id && (mesmoNome(x, c) || (soDigitos(c.whatsapp).length >= 10 && soDigitos(x.whatsapp) === soDigitos(c.whatsapp))));
  let fica = null;
  if (parecido && confirm("Parece repetido de " + numeroCliente(parecido.numero) + " · " + parecido.nome + ".\n\nFica o " + numeroCliente(parecido.numero) + " e sai este (" + numeroCliente(c.numero) + ")?\nOs agendamentos deste passam para o " + numeroCliente(parecido.numero) + ".")) fica = parecido;
  if (!fica) {
    const r = prompt("Excluir " + numeroCliente(c.numero) + " · " + c.nome + ".\n\nSe for cadastro repetido, escreva o NÚMERO do cadastro que vai FICAR (ex.: 6): os agendamentos passam para ele.\nSe não for repetido, deixe em branco e toque em OK.", "");
    if (r === null) return;
    if (r.trim()) {
      fica = clientes.find((x) => x.id !== c.id && String(x.numero) === String(Number(soDigitos(r))));
      if (!fica) { msg.textContent = "Não achei o cadastro nº " + r.trim() + ". Nada foi excluído."; return; }
    } else if (!confirm("Excluir " + numeroCliente(c.numero) + " · " + c.nome + "? Ele some das listas.")) return;
  }
  const b = $("excluirCli"); b.disabled = true;
  try {
    let movidos = 0;
    if (fica) {
      const ag = await getDocs(query(collection(db, "agenda"), where("clienteId", "==", c.id)));
      for (const d of ag.docs) {
        await updateDoc(doc(db, "agenda", d.id), { clienteId: fica.id, clienteNome: fica.nome, clienteNumero: fica.numero, clienteWhatsapp: fica.whatsapp || d.data().clienteWhatsapp || "",
          atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email });
        movidos++;
      }
      // completa no cadastro que fica o que só este tinha (CPF, e-mail, nascimento, endereço…)
      const falta = {};
      CAMPOS.forEach((k) => { if (!fica[k] && c[k]) falta[k] = c[k]; });
      if (Object.keys(falta).length) await updateDoc(doc(db, "clientes", fica.id), { ...falta, atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email });
    }
    await updateDoc(doc(db, "clientes", c.id), { excluido: true, excluidoEm: serverTimestamp(), excluidoPorEmail: user.email, juntadoCom: fica ? fica.id : "",
      atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email });
    $("dlg").close();
    aviso(numeroCliente(c.numero) + " excluído" + (fica ? ". Ficou o " + numeroCliente(fica.numero) + (movidos ? ", com " + movidos + " agendamento(s) passado(s) para ele" : "") : "") + ".");
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
});

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgForm"); msg.textContent = "";
  const dados = {};
  CAMPOS.forEach((k) => { dados[k] = $(k).value.trim(); });
  const val = {};
  if (veValores) { CAMPOS_VALOR.forEach((k) => { val[k] = $(k).value.trim(); }); val.valorCombinado = lerValor(val.valorCombinado); }
  const gravarValores = (id) => veValores ? setDoc(doc(db, "valoresClientes", id), { ...val, atualizadoEm: serverTimestamp(), atualizadoPor: user.email }) : null;
  dados.dadosPendentes = false;   // salvou pela tela, com WhatsApp: o cadastro está completo
  if (dados.nome.length < 2) { msg.textContent = "Escreva o nome do cliente."; $("nome").focus(); return; }
  if (soDigitos(dados.whatsapp).length < 10) { msg.textContent = "Escreva o WhatsApp com DDD."; $("whatsapp").focus(); return; }
  if (dados.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) { msg.textContent = "Confira o e-mail."; $("email").focus(); return; }

  const tel = soDigitos(dados.whatsapp);
  const repetido = clientes.find((c) => c.id !== editando && soDigitos(c.whatsapp) === tel);
  if (repetido && !confirm("Já existe um cliente com esse WhatsApp: " + numeroCliente(repetido.numero) + " · " + repetido.nome + ".\n\nSalvar mesmo assim?")) return;

  const b = $("salvar"); b.disabled = true;
  try {
    if (editando) {
      const antes = clientes.find((c) => c.id === editando);
      await updateDoc(doc(db, "clientes", editando), { ...dados, atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email });
      await gravarValores(editando);
      aviso("Cliente atualizado.");
      // terminou ou abandonou o tratamento: oferece encerrar a cobrança (Bia e consultoria; a recepção não mexe em cobrança)
      if (["Concluído", "Não seguiu"].includes(dados.status) && antes && antes.status !== dados.status && ["admin", "consultor"].includes(papel)) {
        try {
          const ativos = (await getDocs(query(collection(db, "planos"), where("clienteId", "==", editando)))).docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.status === "ativo");
          if (ativos.length && confirm(dados.nome + " agora está como “" + dados.status + "”.\n\nEncerrar também a cobrança (" + ativos.map((p) => p.servico).join(", ") + ")?\nAs cobranças que vencem depois de hoje e ainda não foram pagas são canceladas. O que já foi pago continua no DRE.")) {
            let n = 0; for (const pl of ativos) n += await encerrarPlano(db, user, pl, hojeISO());
            aviso("Cobrança de " + dados.nome + " encerrada" + (n ? " (" + n + " futura(s) cancelada(s))" : "") + ".");
          }
        } catch (e) { aviso("Cliente salvo, mas não deu para encerrar a cobrança agora: encerre em Cobranças.", true); }
      }
    } else {
      // número sequencial: sobe o contador e cria o cliente na mesma gravação
      const novoRef = doc(collection(db, "clientes"));
      const numero = await runTransaction(db, async (tx) => {
        const cRef = doc(db, "contadores", "clientes");
        const c = await tx.get(cRef);
        const n = (c.exists() ? c.data().ultimo : 0) + 1;
        tx.set(cRef, { ultimo: n });
        tx.set(novoRef, { ...dados, numero: n, criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email });
        return n;
      });
      await gravarValores(novoRef.id);
      aviso("Cliente " + numeroCliente(numero) + " cadastrado.");
    }
    $("dlg").close();
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
});
