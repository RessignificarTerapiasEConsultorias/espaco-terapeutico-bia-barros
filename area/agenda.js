/* Agenda: dia e semana, status, confirmação pelo WhatsApp e aviso de horário em conflito. */
import {
  db, auth, $, esc, exigirAcesso, hojeISO, somaDias, deISO, dataBonita, diaSemana, moeda, lerValor,
  linkWhats, numeroCliente, primeiroNome, aviso, erroBanco, opcoes
} from "./comum.js?v=202612302036";
import { SERVICOS, STATUS_AGENDA, STATUS_FORA, FORMAS_PAGAMENTO, PROFISSIONAIS, HORARIO_BIA, SERVICOS_PRODUTO, MODALIDADES } from "./listas.js?v=202612302036";
import { desenharAniversarios, diasAte } from "./aniversarios.js?v=202612302036";
import {
  collection, doc, onSnapshot, query, where, orderBy, addDoc, updateDoc, setDoc, getDocs, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ---------- Google Agenda da Bia (via Apps Script) ---------- */
const URL_GOOGLE = window.AGENDA_GOOGLE_URL || "";
// mesma chave do Apps Script (apps-script/Codigo.gs, chave_): se mudar algo daqui, o evento é atualizado
const chaveGoogle = (i) => [i.data, i.hora, Number(i.duracao) || 50, i.clienteNome || "", i.servico || "", i.profissional || "", i.status || "", i.obs || ""].join("|");
async function chamarGoogle(corpo) {
  if (!URL_GOOGLE) return null;
  const token = await auth.currentUser.getIdToken();
  // corpo em texto simples: evita a checagem extra do navegador (CORS) no Apps Script
  const r = await fetch(URL_GOOGLE, { method: "POST", body: JSON.stringify({ ...corpo, token }) });
  return r.json();
}
// depois de salvar: tenta na hora; se falhar, o Apps Script pega no próximo ciclo de 5 minutos
const avisarGoogle = (id) => { chamarGoogle({ acao: "item", id }).catch(() => {}); };
function seloGoogle(i) {
  if (!URL_GOOGLE) return "";
  if (i.gSync === chaveGoogle(i)) return '<span class="g-ok" title="Já está na Google Agenda da Bia">✓ Google</span>';
  if (i.gErro) return '<span class="g-erro" title="' + esc(i.gErro) + '">⚠ Google</span>';
  return '<span class="g-pend" title="Vai para a Google Agenda em instantes">⏳ Google</span>';
}

const { user, papel } = await exigirAcesso(["admin", "consultor", "recepcao"], "Agenda");
// valor da sessão fica em valoresAgenda/{id} (e o valor combinado em valoresClientes): a recepção não vê
const veValores = ["admin", "consultor"].includes(papel);
if (!veValores) document.querySelectorAll(".so-valores").forEach((e) => e.remove());
let valoresAg = {}, valoresCli = {}, pararValores = null;
if (veValores) onSnapshot(collection(db, "valoresClientes"), (snap) => { valoresCli = {}; snap.docs.forEach((d) => { valoresCli[d.id] = d.data(); }); }, () => {});
const valorDe = (i) => (valoresAg[i.id] || {}).valor || 0;
const combinado = (c) => (c && (valoresCli[c.id] || {}).valorCombinado) || 0;

opcoes($("servico"), SERVICOS, "Escolha");
opcoes($("status"), STATUS_AGENDA);
opcoes($("forma"), FORMAS_PAGAMENTO, "—");
$("listaProf").innerHTML = PROFISSIONAIS.map((p) => '<option value="' + esc(p) + '">').join("");

let dia = hojeISO();
let visao = "dia";
let itens = [];
let clientes = [];
let editando = null;
let pararAgenda = null;
let bloqueios = [], detalhes = {}, pararBloq = null, pararDet = null; // compromissos que já estavam na Google Agenda da Bia

const CORES = { Agendado: "azul", Confirmado: "verde", Realizado: "cinza", Faltou: "vermelho", "Não vou": "vermelho", Remarcar: "amarelo", Cancelado: "cinza riscado" };
const fora = (i) => STATUS_FORA.includes(i.status) || i.excluido;

/* ---------- e-mail ao cliente só depois da confirmação pelo WhatsApp ----------
   O robô da Google Agenda (Apps Script) manda e-mail quando a marca eAviso/eLembrete não bate com o horário.
   Enquanto ninguém mandou a confirmação pelo WhatsApp, o site já grava as marcas: nenhum e-mail sai.
   Ao mandar pelo WhatsApp, as marcas são limpas (emailLiberado): daí em diante o cliente recebe a confirmação e o lembrete por e-mail. */
function semEmail(d, antigo) {
  if (antigo && antigo.emailLiberado) return {};
  const status = d.status || (antigo && antigo.status), data = d.data || (antigo && antigo.data), hora = d.hora || (antigo && antigo.hora);
  return { eAviso: status === "Cancelado" ? "cancelado" : data + " " + hora, eLembrete: data + " " + hora };
}
const liberarEmail = (i) => { if (i && i.id && !i.emailLiberado) { i.emailLiberado = true; updateDoc(doc(db, "agenda", i.id), { emailLiberado: true, eAviso: "", eLembrete: "" }).catch(() => {}); } };

/* ---------- histórico de cada cliente (quantas vezes veio, quais dias está marcado) ---------- */
const hist = {};                 // clienteId -> [agendamentos de todas as datas]
const pedindo = new Set();
async function carregarHistorico(ids) {
  const faltam = [...new Set(ids)].filter((id) => id && !hist[id] && !pedindo.has(id));
  if (!faltam.length) return;
  faltam.forEach((id) => pedindo.add(id));
  try {
    for (let k = 0; k < faltam.length; k += 30) {
      const parte = faltam.slice(k, k + 30);
      const s = await getDocs(query(collection(db, "agenda"), where("clienteId", "in", parte)));
      parte.forEach((id) => { hist[id] = hist[id] || []; });
      s.docs.forEach((d) => { const x = { id: d.id, ...d.data() }; const l = hist[x.clienteId]; if (!l.some((y) => y.id === x.id)) l.push(x); });
    }
  } catch (e) { /* sem rede: tenta de novo na próxima */ }
  faltam.forEach((id) => pedindo.delete(id));
  desenhar();
}
function juntarNoHistorico(lista) {
  lista.forEach((x) => { const l = hist[x.clienteId]; if (!l) return; const k = l.findIndex((y) => y.id === x.id); if (k >= 0) l[k] = x; else l.push(x); });
}
/* 1ª, 2ª, 3ª… daquele serviço para o cliente (sem contar cancelados, "não vou" e excluídos) */
function ordemNoServico(i) {
  const l = hist[i.clienteId]; if (!l || !i.servico || fora(i) || sublocacao(i)) return "";
  const mesmos = l.filter((x) => x.servico === i.servico && !fora(x)).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  const n = mesmos.findIndex((x) => x.id === i.id) + 1;
  return n ? n + "ª " + (/consulta/i.test(i.servico) ? "consulta" : /avalia/i.test(i.servico) ? "da avaliação" : "sessão") : "";
}
const ddmm = (d) => d.slice(8, 10) + "/" + d.slice(5, 7);
function desenharHistorico(cli, ignorar) {
  const el = $("historicoCli");
  if (!cli) { el.hidden = true; el.innerHTML = ""; return; }
  const l = hist[cli.id];
  el.hidden = false;
  if (!l) { el.innerHTML = '<p class="ajuda">Carregando os dias de ' + esc(primeiroNome(cli.nome)) + "…</p>"; carregarHistorico([cli.id]).then(() => desenharHistorico(cli, ignorar)); return; }
  const hoje = hojeISO(), ord = l.filter((x) => !x.excluido && x.tipo !== "compromisso").sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  const veio = ord.filter((x) => x.status === "Realizado"), faltou = ord.filter((x) => x.status === "Faltou" || x.status === "Não vou");
  const vem = ord.filter((x) => x.data >= hoje && ["Agendado", "Confirmado", "Remarcar"].includes(x.status));
  const marca = (x) => '<span class="h-dia' + (x.id === ignorar ? " este" : "") + '">' + ddmm(x.data) + (x.data.slice(0, 4) !== hoje.slice(0, 4) ? "/" + x.data.slice(2, 4) : "") + " " + esc(x.hora) + (x.servico ? " · " + esc(x.servico) : "") + "</span>";
  const dc = diasAte(cli.nascimento);
  el.innerHTML = '<p class="h-titulo">📋 ' + esc(primeiroNome(cli.nome)) + ": " + veio.length + (veio.length === 1 ? " vez que veio" : " vezes que veio") +
      (faltou.length ? " · " + faltou.length + " falta(s)/não vou" : "") + " · " + vem.length + " marcado(s) daqui para a frente" +
      (dc !== null && dc <= 30 ? " · 🎂 " + (dc === 0 ? "aniversário hoje!" : "aniversário: faltam " + dc + (dc === 1 ? " dia" : " dias")) : "") + "</p>" +
    (vem.length ? '<p class="h-linha"><b>Vai vir:</b> ' + vem.slice(0, 12).map(marca).join("") + (vem.length > 12 ? " …" : "") + "</p>" : "") +
    (veio.length ? '<p class="h-linha"><b>Já veio:</b> ' + veio.slice(-12).reverse().map(marca).join("") + (veio.length > 12 ? " …" : "") + "</p>" : "") +
    (faltou.length ? '<p class="h-linha"><b>Faltou / não foi:</b> ' + faltou.slice(-6).reverse().map(marca).join("") + "</p>" : "") +
    (!ord.length ? '<p class="ajuda">Primeiro agendamento deste cliente.</p>' : "");
}

/* ---------- clientes (para escolher no agendamento) ---------- */
onSnapshot(query(collection(db, "clientes"), orderBy("numero", "desc")), (snap) => {
  clientes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  desenharAniversariosAgenda();
  $("listaClientes").innerHTML = clientes.filter((c) => !c.excluido).sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR", { sensitivity: "base" })).map((c) => '<option value="' + esc(rotulo(c)) + '"' + (rotuloLongo(c) ? ' label="' + esc(rotulo(c) + " — " + rotuloLongo(c)) + '"' : "") + ">").join("");
  const pre = new URLSearchParams(location.search).get("cliente");
  if (pre && clientes.length) {
    history.replaceState(null, "", location.pathname);
    const c = clientes.find((x) => x.id === pre);
    if (c) abrir(null, c);
  }
}, () => {});
const rotulo = (c) => numeroCliente(c.numero) + " · " + c.nome;
// na lista de escolha, mostra também o responsável e o apelido (ex.: "mãe do Miguel"), para achar por qualquer um deles
const rotuloLongo = (c) => [c.responsavel ? "resp.: " + c.responsavel : "", c.apelido || ""].filter(Boolean).join(" · ");
const quemE = (i) => { const c = clientes.find((x) => x.id === i.clienteId); return c ? [c.apelido ? "“" + c.apelido + "”" : "", c.responsavel ? "resp.: " + c.responsavel : ""].filter(Boolean).join(" · ") : ""; };
const acharCliente = (txt) => clientes.find((c) => !c.excluido && rotulo(c) === txt.trim());
// 🎂 na linha do atendimento quando o aniversário do cliente está perto (contagem regressiva de 7 dias)
const anivTxt = (i) => { const c = clientes.find((x) => x.id === i.clienteId); const n = c ? diasAte(c.nascimento) : null;
  return n === null || n > 7 ? "" : "🎂 " + (n === 0 ? "aniversário hoje" : n === 1 ? "aniversário amanhã" : "aniversário: faltam " + n + " dias"); };

/* ---------- período e leitura ---------- */
function periodo() {
  if (visao === "dia") return [dia, dia];
  if (visao === "mes") { const [a, m] = dia.split("-").map(Number); return [dia.slice(0, 7) + "-01", dia.slice(0, 7) + "-" + String(new Date(a, m, 0).getDate()).padStart(2, "0")]; }
  const d = deISO(dia); const seg = somaDias(dia, -((d.getDay() + 6) % 7)); // semana de segunda a domingo
  return [seg, somaDias(seg, 6)];
}

/* aniversários contados a partir do dia que está na tela (hoje, se o período mostrado inclui hoje) */
function desenharAniversariosAgenda() {
  const [ini, fim] = periodo(), h = hojeISO();
  const ref = visao === "dia" ? dia : (h >= ini && h <= fim ? h : ini);
  desenharAniversarios($("aniversarios"), clientes, 30, ref);
}
function carregar() {
  $("dia").value = dia;
  const [ini, fim] = periodo();
  desenharAniversariosAgenda();
  $("tituloDia").textContent = visao === "mes" ? MESES_NOME[Number(dia.slice(5, 7)) - 1] + " de " + dia.slice(0, 4) : visao === "dia" ? dataBonita(dia) : "Semana de " + dataBonita(ini, false) + " a " + dataBonita(fim, false);
  if (pararAgenda) pararAgenda();
  const q = ini === fim
    ? query(collection(db, "agenda"), where("data", "==", ini))
    : query(collection(db, "agenda"), where("data", ">=", ini), where("data", "<=", fim));
  pararAgenda = onSnapshot(q, (snap) => {
    // cliente respondeu pelo link enquanto a agenda estava aberta: avisa
    snap.docChanges().forEach((ch) => {
      if (ch.type !== "modified") return;
      const x = ch.doc.data(), velho = itens.find((y) => y.id === ch.doc.id);
      if (x.confResposta && velho && (velho.confResposta !== x.confResposta || velho.confRecado !== x.confRecado))
        aviso((x.confResposta === "ok" ? "✅ " + x.clienteNome + " confirmou " : "🔄 " + x.clienteNome + " pediu para remarcar ") + dataBonita(x.data, false).slice(0, 5) + " às " + x.hora + ".");
    });
    itens = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
    juntarNoHistorico(itens);
    desenhar();
    carregarHistorico(itens.filter((i) => i.clienteId && i.tipo !== "compromisso").map((i) => i.clienteId));
  }, (e) => { $("resumo").textContent = erroBanco(e); });

  // compromissos da Google Agenda da Bia: a equipe vê só o horário; o título e o Meet, só a Bia
  const faixa = (col) => ini === fim ? query(collection(db, col), where("data", "==", ini))
    : query(collection(db, col), where("data", ">=", ini), where("data", "<=", fim));
  if (pararBloq) pararBloq();
  if (pararDet) pararDet();
  if (pararValores) pararValores();
  if (veValores) pararValores = onSnapshot(faixa("valoresAgenda"), (snap) => { valoresAg = {}; snap.docs.forEach((d) => { valoresAg[d.id] = d.data(); }); desenhar(); }, () => {});
  pararBloq = onSnapshot(faixa("bloqueios"), (snap) => { bloqueios = snap.docs.map((d) => ({ id: d.id, ...d.data() })); desenhar(); }, () => {});
  if (papel === "admin") pararDet = onSnapshot(faixa("bloqueios_detalhe"), (snap) => {
    detalhes = {}; snap.docs.forEach((d) => { detalhes[d.id] = d.data(); }); desenhar();
  }, () => {});
}

/* ---------- visão do MÊS: calendário com horário e nome de cada um ---------- */
const MESES_NOME = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
function desenharMes(lista) {
  const [ini, fim] = periodo(), hoje = hojeISO();
  const primeiro = deISO(ini), vazios = (primeiro.getDay() + 6) % 7;   // semana começa na segunda
  const porDia = {};
  lista.forEach((i) => { (porDia[i.data] = porDia[i.data] || []).push({ t: "a", i, k: i.hora }); });
  bloqueios.forEach((b) => { (porDia[b.data] = porDia[b.data] || []).push({ t: "b", i: b, k: b.diaTodo ? "00:00" : b.hora }); });
  // 🎂 aniversário de cliente no próprio dia do calendário
  clientes.filter((c) => !c.excluido && c.status !== "Não seguiu" && /^\d{4}-\d{2}-\d{2}$/.test(c.nascimento || "")).forEach((c) => {
    const d = ini.slice(0, 4) + "-" + c.nascimento.slice(5);
    if (d >= ini && d <= fim) (porDia[d] = porDia[d] || []).push({ t: "n", i: c, k: "00:00" });
  });
  let h = '<div class="cal-mes"><div class="cal-cab">' + ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => "<span>" + d + "</span>").join("") + '</div><div class="cal-grade">';
  for (let k = 0; k < vazios; k++) h += '<div class="cal-dia vazio"></div>';
  for (let d = ini; d <= fim; d = somaDias(d, 1)) {
    const l = (porDia[d] || []).sort((a, b) => a.k.localeCompare(b.k));
    const fds = [0, 6].includes(deISO(d).getDay());
    h += '<div class="cal-dia' + (d === hoje ? " hoje" : "") + (fds ? " fds" : "") + '"><button type="button" class="cal-n" data-dia="' + d + '" title="Ver o dia">' + Number(d.slice(8)) + "</button>" +
      l.map(({ t, i }) => t === "n" ? '<span class="cal-it aniv" title="Aniversário">🎂 ' + esc(primeiroNome(i.nome)) + "</span>" : t === "b"
        ? '<span class="cal-it bloq" title="Ocupado na Google Agenda da Bia">' + (i.diaTodo ? "dia todo" : esc(i.hora)) + " 🔒 " + esc((detalhes[i.id] || {}).titulo || "Ocupado") + "</span>"
        : '<button type="button" class="cal-it abre ' + (CORES[i.status] || "") + (fora(i) ? " fora" : "") + '" data-id="' + esc(i.id) + '" title="' + esc(i.hora + " · " + (i.clienteNome || "") + " · " + (i.servico || "") + " · " + i.status) + '">' +
          "<b>" + esc(i.hora) + "</b> " + (i.tipo === "compromisso" ? "📌 " : "") + (i.modalidade === "Online" ? "💻 " : "") + esc(i.clienteNome || "—") + "</button>").join("") +
      "</div>";
  }
  h += "</div></div>";
  $("lista").innerHTML = h;
}

function linhaBloqueio(b) {
  const d = detalhes[b.id];
  const titulo = d ? d.titulo : "Ocupado · Bia (Google Agenda)";
  const sub = d ? ["Google Agenda da Bia", d.local].filter(Boolean).join(" · ") : "Compromisso que já estava na agenda dela";
  return '<div class="item agenda-item bloqueio">' +
    '<span class="hora">' + (b.diaTodo ? "Dia<small>todo</small>" : esc(b.hora) + "<small>" + esc(b.duracao) + " min</small>") + "</span>" +
    '<span class="item-corpo"><b>🔒 ' + esc(titulo) + "</b><small>" + esc(sub) + "</small></span>" +
    (d && /^https:\/\/meet\.google\.com\//.test(d.meet || "") ? '<span class="item-acoes"><a class="btn peq contorno" target="_blank" rel="noopener" href="' + esc(d.meet) + '">Entrar no Meet</a></span>' : "") +
  "</div>";
}

function desenhar() {
  const visiveis = itens.filter((i) => !i.excluido);
  const ativos = visiveis.filter((i) => !fora(i));
  const conf = ativos.filter((i) => i.status === "Confirmado").length;
  const falta = ativos.filter((i) => i.status === "Agendado").length;
  $("resumo").textContent = ativos.length
    ? ativos.length + (ativos.length === 1 ? " atendimento" : " atendimentos") + " · " + conf + " confirmado(s)" + (falta ? " · " + falta + " a confirmar" : "") +
      (visiveis.filter((i) => i.confResposta === "nao" || i.status === "Não vou").length ? " · " + visiveis.filter((i) => i.confResposta === "nao" || i.status === "Não vou").length + " avisou(aram) que não vem" : "") +
      (ativos.filter((i) => i.confResposta === "remarcar").length ? " · " + ativos.filter((i) => i.confResposta === "remarcar").length + " quer(em) remarcar" : "")
    : "Nenhum atendimento " + (visao === "dia" ? "neste dia." : visao === "mes" ? "neste mês." : "nesta semana.");
  if (visao === "mes") { desenharMes(visiveis); return; }
  if (!visiveis.length && !bloqueios.length) { $("lista").innerHTML = '<p class="vazio">Agenda livre. Toque em “+ Novo agendamento”.</p>'; return; }

  const tudo = visiveis.map((i) => ({ t: "a", i, k: i.data + i.hora }))
    .concat(bloqueios.map((b) => ({ t: "b", i: b, k: b.data + (b.diaTodo ? "00:00" : b.hora) })))
    .sort((x, y) => x.k.localeCompare(y.k));
  let html = "", ultimoDia = "";
  tudo.forEach(({ t, i }) => {
    if (visao === "semana" && i.data !== ultimoDia) { ultimoDia = i.data; html += '<h3 class="sep-dia">' + esc(dataBonita(i.data)) + "</h3>"; }
    if (t === "b") { html += linhaBloqueio(i); return; }
    const wa = mensagemConfirmacao(i);
    html +=
      '<div class="item agenda-item' + (fora(i) ? " apagado" : "") + '">' +
        '<span class="hora">' + esc(i.hora) + "<small>" + esc(i.duracao || 50) + " min</small></span>" +
        '<button type="button" class="item-corpo abre" data-id="' + esc(i.id) + '"><b>' + (i.tipo === "compromisso" ? "📌 " : "") + esc(i.clienteNome || "—") + "</b>" +
          "<small>" + esc([i.clienteNumero ? numeroCliente(i.clienteNumero) : "", quemE(i), i.modalidade === "Online" ? "💻 online" : "", i.servico, i.pacoteTexto || ordemNoServico(i), i.serieId ? "horário fixo" : "", i.profissional, anivTxt(i)].filter(Boolean).join(" · ")) +
          (valorDe(i) ? " · " + moeda(valorDe(i)) + (i.pago ? " (pago)" : " (a receber)") : (i.pago ? " · pago" : "")) + " " + seloGoogle(i) + "</small>" + linhaResposta(i) + "</button>" +
        '<span class="item-acoes">' +
          (papel === "admin" && i.clienteId && i.tipo !== "compromisso" && !["Cancelado", "Faltou"].includes(i.status) ? '<a class="btn peq contorno" href="clinica.html#/s/' + esc(i.clienteId) + "/" + esc(i.id) + '">🌿 Sessão</a>' : "") +
          (wa && ["Agendado", "Remarcar"].includes(i.status) && i.tipo !== "compromisso" ? '<button type="button" class="btn peq zap" data-zap="' + esc(i.id) + '">' + rotuloZap(i) + "</button>" : "") +
          (podeRemarcar(i) ? '<button type="button" class="btn peq ' + (i.confPedidoData ? "" : "contorno") + '" data-rem="' + esc(i.id) + '">' + (i.confPedidoData ? "Aceitar novo horário" : "Remarcar") + "</button>" : "") +
          '<select class="status-rapido chip ' + (CORES[i.status] || "") + '" data-id="' + esc(i.id) + '" aria-label="Status">' +
            STATUS_AGENDA.map((s) => "<option" + (s === i.status ? " selected" : "") + ">" + esc(s) + "</option>").join("") +
          "</select>" +
        "</span>" +
      "</div>";
  });
  $("lista").innerHTML = html;
}

/* ---------- confirmação pelo link (página pública c.html) ----------
   Cada horário ganha um código secreto (confToken). A mensagem leva dois links: "Vou comparecer" e "Preciso remarcar".
   O cliente toca, a página grava a resposta e o status muda sozinho (Confirmado / Remarcar). */
function novoToken() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", r = new Uint8Array(22);
  crypto.getRandomValues(r);
  return Array.from(r, (x) => abc[x % abc.length]).join("");
}
const linkResposta = (tk, r) => new URL("../c.html?k=" + tk + "&r=" + r, location.href).href;
function resumoConfirmacao(i) {
  const c = clientes.find((x) => x.id === i.clienteId);
  return { agendaId: i.id, data: i.data, hora: i.hora, servico: i.servico || "", profissional: i.profissional && !/equipe/i.test(i.profissional) ? i.profissional : "",
    nome: primeiroNome((c && c.responsavel) || i.clienteNome), paraQuem: c && c.responsavel ? primeiroNome(c.nome) : "", cancelado: i.status === "Cancelado",
    prof: /bia/i.test(i.profissional || "") ? "bia" : "", modalidade: i.modalidade === "Online" ? "Online" : "Presencial" };
}
/* cria o código do horário (ou um novo, se mudou dia/hora: o link antigo deixa de valer) e o resumo público */
async function garantirConfirmacao(i, novo) {
  if (!i || !i.id || i.tipo === "compromisso") return "";
  if (i.confToken && !novo) {
    setDoc(doc(db, "confirmacoes", i.confToken), { ...resumoConfirmacao(i), atualizadoEm: serverTimestamp() }, { merge: true }).catch(() => {});
    return i.confToken;
  }
  const tk = novoToken(), b = writeBatch(db);
  b.set(doc(db, "confirmacoes", tk), { ...resumoConfirmacao(i), resposta: "", recado: "", criadoEm: serverTimestamp() });
  b.update(doc(db, "agenda", i.id), { confToken: tk, confResposta: "", confRecado: "", confPedidoData: "", confPedidoHora: "", confModalidade: "", avisos: {} });
  if (i.confToken) b.set(doc(db, "confirmacoes", i.confToken), { cancelado: true, atualizadoEm: serverTimestamp() }, { merge: true });
  await b.commit();
  i.confToken = tk; i.confResposta = ""; i.confRecado = "";
  return tk;
}
const marcarCancelado = (i) => { if (i && i.confToken) setDoc(doc(db, "confirmacoes", i.confToken), { cancelado: true, atualizadoEm: serverTimestamp() }, { merge: true }).catch(() => {}); };
const horaDe = (ts) => { try { const d = ts.toDate(); return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); } catch (e) { return ""; } };
const ETAPAS = { vespera: "véspera", manha: "manhã", hora: "1h antes" };
const avisosTxt = (i) => { const a = i.avisos || {}; const f = Object.keys(ETAPAS).filter((k) => a[k]); return f.length ? " · avisos: " + f.map((k) => ETAPAS[k] + " ✓").join(", ") : ""; };
/* qual lembrete cabe agora: véspera (dia anterior ou antes), manhã (no dia) ou 1h antes (faltando 1h30 ou menos) */
function etapaAviso(i) {
  const hoje = hojeISO();
  if (i.data > hoje) return "vespera";
  if (i.data < hoje) return "";
  const agora = new Date(), falta = minutos(i.hora) - (agora.getHours() * 60 + agora.getMinutes());
  return falta <= 90 ? "hora" : "manha";
}
const remarcadoTxt = (i) => i.remarcadoDe ? '<span class="conf-resp pend">↪ remarcado de ' + esc(i.remarcadoDe) + (i.remarcadoPor ? " (pedido " + (i.remarcadoPor === "cliente" ? "do cliente" : "do Espaço") + ")" : "") + "</span>" : "";
function linhaResposta(i) {
  if (i.tipo === "compromisso") return "";
  if (i.confResposta === "ok") return '<span class="conf-resp ok">✅ confirmou pelo link' + (i.confModalidade ? " · vem " + esc(i.confModalidade.toLowerCase()) : "") + (i.confEm ? " · " + esc(horaDe(i.confEm)) : "") + "</span>";
  if (i.confResposta === "nao") return '<span class="conf-resp nao">❌ avisou que não vem' + (i.confEm ? " · " + esc(horaDe(i.confEm)) : "") + " · sem reposição (regra do cartão)" + (i.confRecado ? "<br>“" + esc(i.confRecado) + "”" : "") + "</span>";
  if (i.confResposta === "remarcar") return '<span class="conf-resp re">🔄 pediu para remarcar' +
    (i.confPedidoData ? " para <u>" + esc(diaSemana(i.confPedidoData) + ", " + dataBonita(i.confPedidoData, false).slice(0, 5) + " às " + i.confPedidoHora) + "</u>" : "") +
    (i.confEm ? " · " + esc(horaDe(i.confEm)) : "") +
    (i.confRecado ? "<br>“" + esc(i.confRecado) + "”" : "") + "</span>";
  if (i.confToken && ["Agendado", "Remarcar"].includes(i.status)) return '<span class="conf-resp pend">⏳ aguardando a resposta do link' + avisosTxt(i) + "</span>" + remarcadoTxt(i);
  return remarcadoTxt(i);
}
/* abre o WhatsApp com a mensagem (cria o código antes, se ainda não tiver) */
async function abrirZap(i) {
  const tel = telConfirmacao(i); if (!tel) return;
  const w = window.open("about:blank", "_blank");
  try { await garantirConfirmacao(i); } catch (e) { /* sem rede: vai sem os links */ }
  const etapa = i.confResposta ? "" : etapaAviso(i);
  const url = linkWhats(tel, textoConfirmacao(i, etapa));
  if (w) w.location.href = url; else location.href = url;
  if (etapa) updateDoc(doc(db, "agenda", i.id), { ["avisos." + etapa]: serverTimestamp() }).catch(() => {});
  liberarEmail(i);
}
function rotuloZap(i) {
  if (i.confResposta) return "WhatsApp";
  const e = etapaAviso(i), a = i.avisos || {};
  if (!e || !Object.keys(a).length) return "Confirmar";
  return a[e] ? "Reenviar (" + ETAPAS[e] + ")" : "Lembrar (" + ETAPAS[e] + ")";
}

/* mensagem de confirmação personalizada (a mesma no botão "Confirmar" da lista e logo depois de agendar) */
const ENDERECO_ESPACO = "Centro Comercial Salete, sobreloja · Centro, Campos dos Goytacazes";
function telConfirmacao(i) { const c = clientes.find((x) => x.id === i.clienteId); return (c && c.whatsapp) || i.clienteWhatsapp || ""; }
const REGRAS = "⚠️ Chegue 15 min antes. Remarcação só até 48h antes (depois pode haver multa). Falta sem aviso: a sessão conta como realizada.";
function textoConfirmacao(i, etapa) {
  const c = clientes.find((x) => x.id === i.clienteId);
  const nome = primeiroNome((c && c.responsavel) || i.clienteNome);
  const paraQuem = c && c.responsavel ? " de " + primeiroNome(c.nome) : "";
  const dd = dataBonita(i.data, false).slice(0, 5);
  const prof = i.profissional && !/equipe/i.test(i.profissional) ? " com " + i.profissional : "";
  // sem opção de remarcar pelo link (decisão da equipe: a Bia não tem horários livres); a Michelle remarca pela Agenda quando der
  const links = i.confToken ? "✅ *Vou comparecer:*\n" + linkResposta(i.confToken, "ok") + "\n\n❌ *Não vou poder ir:*\n" + linkResposta(i.confToken, "nao") : "";
  const onde = i.modalidade === "Online" ? "💻 Online (o link da sessão vai por aqui)" : "📍 " + ENDERECO_ESPACO;
  if (etapa === "manha" || etapa === "hora") {
    return (etapa === "manha" ? "Bom dia, " + nome + "! ☀️\n\nLembrando do atendimento" + paraQuem + " *hoje às " + i.hora + "*"
      : "Oi, " + nome + "! Daqui a pouco, *às " + i.hora + "*, é o atendimento" + paraQuem) +
      (i.servico ? " (" + i.servico + prof + ")" : "") + ".\n" + onde + "\n\n" +
      (links ? "Ainda não recebemos a sua confirmação. É só tocar em uma opção:\n\n" + links + "\n\n" : "Pode confirmar, por favor? ") + "💚";
  }
  return "Olá, " + nome + "! Tudo bem? 😊\n\nAqui é do Espaço Terapêutico Bia Barros. " +
    (i.remarcadoDe && i.remarcadoAgora ? "O atendimento" + paraQuem + " foi *remarcado*" + (i.remarcadoPor === "cliente" ? ", como você pediu" : "") + ". O novo horário é:\n\n"
      : "Passando para confirmar o atendimento" + paraQuem + ":\n\n") +
    "📅 " + diaSemana(i.data) + ", " + dd + ", às " + i.hora + "\n" +
    (i.servico ? "🌿 " + i.servico + prof + (i.pacoteTexto ? " (" + i.pacoteTexto + ")" : "") + "\n" : "") +
    onde + "\n\n" +
    (links ? links + "\n\n" + REGRAS + "\n\nQualquer dúvida, é só responder aqui. 💚"
      : "Podemos confirmar? Se precisar remarcar, é só responder esta mensagem.\n\n" + REGRAS + " 💚");
}
function mensagemConfirmacao(i) {
  const tel = telConfirmacao(i);
  return tel ? linkWhats(tel, textoConfirmacao(i)) : "";
}
/* logo depois de agendar (ou mudar dia/hora): já oferece a confirmação no WhatsApp, pronta para mandar */
function oferecerConfirmacao(i) {
  const tel = telConfirmacao(i);
  if (!tel || i.tipo === "compromisso" || !["Agendado", "Remarcar"].includes(i.status)) return;
  $("zapPara").textContent = "Para " + i.clienteNome + " · WhatsApp " + tel;
  $("zapTexto").value = textoConfirmacao(i);
  const atualizar = () => { $("zapAbrir").href = linkWhats(tel, $("zapTexto").value); };
  $("zapTexto").oninput = atualizar; atualizar();
  $("zapAbrir").onclick = () => { liberarEmail(i); setTimeout(() => $("dlgZap").close(), 300); };
  $("dlgZap").showModal();
}

/* ---------- navegação ---------- */
const mudarMes = (n) => { const [a, m] = dia.split("-").map(Number); const d = new Date(a, m - 1 + n, 1); dia = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-01"; };
$("ant").addEventListener("click", () => { if (visao === "mes") mudarMes(-1); else dia = somaDias(dia, visao === "dia" ? -1 : -7); carregar(); });
$("prox").addEventListener("click", () => { if (visao === "mes") mudarMes(1); else dia = somaDias(dia, visao === "dia" ? 1 : 7); carregar(); });
$("hoje").addEventListener("click", () => { dia = hojeISO(); carregar(); });
$("dia").addEventListener("change", () => { if ($("dia").value) { dia = $("dia").value; carregar(); } });
function verComo(v) {
  visao = v;
  [["dia", "vDia"], ["semana", "vSemana"], ["mes", "vMes"]].forEach(([k, id]) => $(id).classList.toggle("ativo", k === v));
  document.body.classList.toggle("agenda-mes", v === "mes");
  try { localStorage.setItem("agendaVisao", v); } catch (e) { /* sem armazenamento */ }
  carregar();
}
$("vDia").addEventListener("click", () => verComo("dia"));
$("vSemana").addEventListener("click", () => verComo("semana"));
$("vMes").addEventListener("click", () => verComo("mes"));

$("lista").addEventListener("click", (e) => {
  const z = e.target.closest("[data-zap]"); if (z) { const i = itens.find((x) => x.id === z.dataset.zap); if (i) abrirZap(i); return; }
  const r = e.target.closest("[data-rem]"); if (r) { const i = itens.find((x) => x.id === r.dataset.rem); if (i) abrirRemarcar(i); return; }
  const n = e.target.closest(".cal-n"); if (n) { dia = n.dataset.dia; verComo("dia"); return; }
  const b = e.target.closest(".abre"); if (b) abrir(b.dataset.id);
});
$("lista").addEventListener("change", async (e) => {
  const s = e.target.closest(".status-rapido"); if (!s) return;
  try {
    const velho = itens.find((x) => x.id === s.dataset.id);
    await updateDoc(doc(db, "agenda", s.dataset.id), { status: s.value, ...semEmail({ status: s.value }, velho), atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email }); aviso("Status: " + s.value); avisarGoogle(s.dataset.id);
    if (STATUS_FORA.includes(s.value)) marcarCancelado(velho);
    publicarLivres();
  }
  catch (err) { aviso(erroBanco(err), true); desenhar(); }
});

/* ---------- formulário ---------- */
$("novo").addEventListener("click", () => abrir(null));
// ao escolher o cliente, já traz o valor combinado no cadastro (se o campo estiver vazio)
$("cliente").addEventListener("change", () => {
  const c = acharCliente($("cliente").value);
  if (veValores && combinado(c) && !lerValor($("valor").value)) $("valor").value = String(combinado(c).toFixed(2)).replace(".", ",");
  if (c && c.interesse && !$("servico").value) $("servico").value = c.interesse;
  desenharHistorico(c, editando);
  atualizarProduto();
});
$("servico").addEventListener("change", atualizarProduto);

/* ---------- serviço vendido como produto (Therapy Sênior) ----------
   A sessão fica ligada ao que foi vendido (coleção "pacotes", sem valores: a recepção também vê).
   O pacote nasce em Vendas/Cobranças ao vender, ou aqui mesmo ("+ Registrar como foi vendido"). */
let pacotesCli = [], usoPacote = {}, pacoteAtual = "";
$("pModalidade").innerHTML = Object.entries(MODALIDADES).map(([k, v]) => '<option value="' + k + '">' + esc(v) + "</option>").join("");
const ehProduto = () => modo === "atendimento" && SERVICOS_PRODUTO.includes($("servico").value);
const textoPacote = (p, usadas) => {
  if (p.modalidade === "mensal") return "Mensalidade";
  if (p.modalidade === "avulsa") return "Sessão avulsa" + (usadas ? " (já usada)" : "");
  const total = Number(p.sessoes) || 0;
  return (p.modalidade === "instituicao" ? "Instituição" : "Pacote") + (total ? " de " + total + " sessões · usadas " + usadas : " · " + usadas + " sessão(ões)");
};
function cheio(p) { const t = p.modalidade === "avulsa" ? 1 : Number(p.sessoes) || 0; return t > 0 && (usoPacote[p.id] || 0) >= t; }
async function atualizarProduto() {
  const mostra = ehProduto();
  $("caixaProduto").hidden = !mostra;
  if (!mostra) return;
  $("tProduto").textContent = $("servico").value;
  const c = acharCliente($("cliente").value);
  $("rotNasc").hidden = !c || !!c.nascimento;
  pacotesCli = []; usoPacote = {};
  if (c) {
    try {
      const [ps, ag] = await Promise.all([
        getDocs(query(collection(db, "pacotes"), where("clienteId", "==", c.id))),
        getDocs(query(collection(db, "agenda"), where("clienteId", "==", c.id)))
      ]);
      pacotesCli = ps.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.servico === $("servico").value);
      ag.docs.forEach((d) => { const x = d.data(); if (x.pacoteId && !STATUS_FORA.includes(x.status) && !x.excluido && d.id !== editando) usoPacote[x.pacoteId] = (usoPacote[x.pacoteId] || 0) + 1; });
    } catch (e) { /* sem rede: só deixa registrar */ }
  }
  const visiveis = pacotesCli.filter((p) => p.ativo !== false || p.id === pacoteAtual)
    .sort((a, b) => (cheio(a) - cheio(b)) || String(b.criadoEm && b.criadoEm.seconds || 0).localeCompare(String(a.criadoEm && a.criadoEm.seconds || 0)));
  $("pacote").innerHTML = '<option value="">' + (c ? "Escolha o que foi vendido" : "Escolha o cliente primeiro") + "</option>" +
    visiveis.map((p) => '<option value="' + esc(p.id) + '">' + esc(textoPacote(p, usoPacote[p.id] || 0) + (cheio(p) ? " · completo" : "")) + "</option>").join("") +
    (c ? '<option value="__novo">+ Registrar como foi vendido</option>' : "");
  const livre = visiveis.find((p) => !cheio(p));
  $("pacote").value = pacoteAtual && visiveis.some((p) => p.id === pacoteAtual) ? pacoteAtual : livre ? livre.id : c && !visiveis.length ? "__novo" : "";
  mostrarNovoPacote();
}
function mostrarNovoPacote() {
  $("novoPacote").hidden = $("pacote").value !== "__novo";
  const m = $("pModalidade").value;
  $("rotSessoes").hidden = m === "avulsa" || m === "mensal";
}
$("pacote").addEventListener("change", mostrarNovoPacote);
$("pModalidade").addEventListener("change", mostrarNovoPacote);

/* confere e grava o vínculo com o produto; devolve os campos para a sessão (ou null se faltar algo) */
async function vinculoProduto(c, msg, antigo) {
  if (!ehProduto()) return { pacoteId: "", pacoteSessao: null, pacoteTexto: "" };
  if (!c) { msg.textContent = "Escolha o cliente da lista."; return null; }
  if (!c.nascimento) {
    const n = $("nascProduto").value;
    if (!n) { msg.textContent = "No " + $("servico").value + " a data de nascimento é obrigatória."; $("nascProduto").focus(); return null; }
    await updateDoc(doc(db, "clientes", c.id), { nascimento: n, atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email });
    c.nascimento = n;
  }
  let id = $("pacote").value;
  if (!id) { msg.textContent = "Escolha o produto vendido (ou “+ Registrar como foi vendido”)."; $("pacote").focus(); return null; }
  let p;
  if (id === "__novo") {
    const mod = $("pModalidade").value;
    const sessoes = mod === "avulsa" ? 1 : mod === "mensal" ? 0 : Math.round(Number($("pSessoes").value) || 0);
    if ((mod === "pacote") && !(sessoes > 0)) { msg.textContent = "Quantas sessões tem o pacote?"; $("pSessoes").focus(); return null; }
    p = { clienteId: c.id, clienteNome: c.nome, servico: $("servico").value, modalidade: mod, sessoes, ativo: true, origem: "agenda",
      criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email };
    const ref = await addDoc(collection(db, "pacotes"), p);
    id = ref.id; p.id = id; pacotesCli.push(p);
  } else p = pacotesCli.find((x) => x.id === id) || {};
  const mesmo = antigo && antigo.pacoteId === id && antigo.pacoteSessao;
  const usadas = usoPacote[id] || 0;
  if (!mesmo && cheio(p) && !confirm(textoPacote(p, usadas) + ": já está completo.\n\nAgendar mesmo assim? (combine com a Bia a renovação)")) return null;
  const n = mesmo ? antigo.pacoteSessao : usadas + 1;
  const total = p.modalidade === "avulsa" ? 1 : Number(p.sessoes) || 0;
  const texto = p.modalidade === "mensal" ? "mensalidade · sessão " + n
    : p.modalidade === "avulsa" ? "sessão avulsa" : "sessão " + n + (total ? " de " + total : "") + (p.modalidade === "instituicao" ? " · instituição" : "");
  return { pacoteId: id, pacoteSessao: n, pacoteTexto: texto };
}
document.querySelectorAll("[data-fechar]").forEach((b) => b.addEventListener("click", () => $("dlg").close()));

/* Atendimento (com cliente) ou Compromisso (reunião, palestra, médico...: sem cliente, sem valor) */
let modo = "atendimento";
function escolherModo(m) {
  modo = m;
  $("modos").querySelectorAll("[data-modo]").forEach((b) => b.classList.toggle("ativo", b.dataset.modo === m));
  document.querySelectorAll("#form .so-compromisso").forEach((e) => { e.hidden = m !== "compromisso"; });
  document.querySelectorAll("#form .so-atendimento").forEach((e) => { e.hidden = m === "compromisso"; });
  $("rotProf").textContent = m === "compromisso" ? "Com quem (de quem é o compromisso)" : "Profissional";
  $("caixaProduto").hidden = !ehProduto();
  if (m === "compromisso") desenharHistorico(null);
}
$("modos").addEventListener("click", (e) => { const b = e.target.closest("[data-modo]"); if (b) { escolherModo(b.dataset.modo); (modo === "compromisso" ? $("titulo") : $("cliente")).focus(); } });

function abrir(id, clientePre) {
  editando = id;
  const i = id ? itens.find((x) => x.id === id) : null;
  $("form").reset(); $("msgForm").textContent = "";
  escolherModo(i && i.tipo === "compromisso" ? "compromisso" : "atendimento");
  $("titulo").value = i && i.tipo === "compromisso" ? i.clienteNome || "" : "";
  $("local").value = i ? i.local || "" : "";
  $("modos").hidden = !!i;   // depois de criado, não troca de tipo
  const c = clientePre || (i && clientes.find((x) => x.id === i.clienteId));
  $("cliente").value = c ? rotulo(c) : (i ? i.clienteNome : "");
  $("data").value = i ? i.data : dia;
  $("hora").value = i ? i.hora : "";
  $("duracao").value = String(i ? i.duracao || 50 : 50);
  $("servico").value = i ? i.servico || "" : (c && c.interesse) || "";
  $("profissional").value = i ? i.profissional || "" : "Bia Barros";
  $("status").value = i ? i.status : "Agendado";
  $("modalidade").value = i && i.modalidade === "Online" ? "Online" : "Presencial";
  if (veValores) $("valor").value = i && valorDe(i) ? String(valorDe(i)).replace(".", ",") : (combinado(c) ? String(combinado(c).toFixed(2)).replace(".", ",") : "");
  $("forma").value = i ? i.forma || "" : "";
  $("pago").checked = !!(i && i.pago);
  $("obs").value = i ? i.obs || "" : "";
  pacoteAtual = i ? i.pacoteId || "" : "";
  atualizarProduto();
  $("dlgTitulo").textContent = i ? (modo === "compromisso" ? "Compromisso" : "Agendamento") : "Novo agendamento";
  const wa = i && i.tipo !== "compromisso" && mensagemConfirmacao(i);
  $("btnConfirmar").hidden = !wa;
  $("btnConfirmar").onclick = (ev) => { ev.preventDefault(); abrirZap(i); };
  $("excluir").hidden = !i;
  $("repetir").value = ""; mostrarRepetir();
  desenharHistorico(modo === "compromisso" ? null : c, id);
  $("dlg").showModal();
  (c ? $("hora") : $("cliente")).focus();
}

function gravarValor(id, data) {
  if (!veValores) return null;
  return setDoc(doc(db, "valoresAgenda", id), { valor: lerValor($("valor").value), data, atualizadoEm: serverTimestamp() });
}

const minutos = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgForm"); msg.textContent = "";
  const compromisso = modo === "compromisso";
  const c = compromisso ? null : acharCliente($("cliente").value);
  const antigo = editando ? itens.find((x) => x.id === editando) : null;
  if (compromisso && $("titulo").value.trim().length < 3) { msg.textContent = "Escreva o que é o compromisso (ex.: Reunião administrativa)."; $("titulo").focus(); return; }
  if (!compromisso && !c && !(antigo && $("cliente").value.trim() === antigo.clienteNome)) { msg.textContent = "Escolha um cliente da lista. Se for novo, cadastre primeiro em Clientes."; $("cliente").focus(); return; }
  const dados = {
    data: $("data").value, hora: $("hora").value, duracao: Number($("duracao").value),
    servico: $("servico").value, profissional: $("profissional").value.trim(), status: $("status").value, modalidade: $("modalidade").value,
    forma: $("forma").value, pago: $("pago").checked, obs: $("obs").value.trim()
  };
  if (c) Object.assign(dados, { clienteId: c.id, clienteNome: c.nome, clienteNumero: c.numero, clienteWhatsapp: c.whatsapp || "" });
  if (compromisso) {
    // o título vai em clienteNome para aparecer na lista e na Google Agenda ("Reunião administrativa · Compromisso"); sem cliente, sem e-mail
    const local = $("local").value.trim();
    Object.assign(dados, { tipo: "compromisso", clienteNome: $("titulo").value.trim(), clienteId: "", clienteNumero: null, clienteWhatsapp: "",
      servico: "Compromisso", local, forma: "", pago: false });
    // o local também vai nas observações (aparece na descrição do evento da Google Agenda)
    dados.obs = dados.obs.replace(/^Local: .*(\n|$)/, "");
    if (local) dados.obs = "Local: " + local + (dados.obs ? "\n" + dados.obs : "");
    if (!dados.profissional) dados.profissional = "Bia Barros";
  }
  if (!dados.data) { msg.textContent = "Escolha a data."; return; }
  if (!dados.hora) { msg.textContent = "Escolha o horário."; $("hora").focus(); return; }

  // horário em conflito com o mesmo profissional (só avisa; às vezes é proposital)
  const ini = minutos(dados.hora), fim = ini + dados.duracao;
  // fora do horário de atendimento da Bia (9h às 18h)
  if (!compromisso && /bia/i.test(dados.profissional) && (ini < minutos(HORARIO_BIA.inicio) || fim > minutos(HORARIO_BIA.fim))
    && !confirm("Fora do horário de atendimento da Bia (" + HORARIO_BIA.inicio.replace(":00", "h") + " às " + HORARIO_BIA.fim.replace(":00", "h") + ").\n\nAgendar mesmo assim?")) return;
  // compromisso que já estava na Google Agenda da Bia (vale para atendimentos com ela)
  const bloq = /bia/i.test(dados.profissional) && bloqueios.find((x) => x.data === dados.data &&
    (x.diaTodo || (minutos(x.hora) < fim && minutos(x.hora) + (x.duracao || 0) > ini)));
  if (bloq && !confirm("A Bia já tem um compromisso na Google Agenda " + (bloq.diaTodo ? "neste dia (dia todo)" : "às " + bloq.hora) + ".\n\nAgendar mesmo assim?")) return;
  const problema = choqueCom(dados, itens, editando);
  if (problema && !confirm(problema + "\n\nAgendar mesmo assim?")) return;

  const b = $("salvar"); b.disabled = true;
  let confirmar = null;
  try {
    // Therapy Sênior: nascimento obrigatório e sessão ligada ao produto vendido
    if (!compromisso) { const vinc = await vinculoProduto(c || (antigo && clientes.find((x) => x.id === antigo.clienteId)), msg, antigo); if (!vinc) return; Object.assign(dados, vinc); }
    if (editando) {
      await updateDoc(doc(db, "agenda", editando), { ...dados, ...semEmail(dados, antigo), atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email });
      await gravarValor(editando, dados.data);
      avisarGoogle(editando);
      aviso("Agendamento atualizado.");
      const mudouHora = antigo && (antigo.data !== dados.data || antigo.hora !== dados.hora);
      const atual = { ...antigo, ...dados, id: editando };
      if (STATUS_FORA.includes(dados.status)) marcarCancelado(antigo);
      else if (antigo && antigo.confToken && !compromisso) {
        // mudou dia/hora: link novo (o antigo deixa de valer); senão, só atualiza o resumo público
        await garantirConfirmacao(atual, mudouHora).catch(() => {});
      }
      if (mudouHora) confirmar = atual;
    } else {
      const novoRef = await addDoc(collection(db, "agenda"), { ...dados, ...semEmail(dados), criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email });
      await gravarValor(novoRef.id, dados.data);
      avisarGoogle(novoRef.id);
      // cliente que ainda estava em contato passa para "Agendado"
      if (c && ["Lead", "Novo contato", "Em conversa", "Não seguiu"].includes(c.status)) {
        updateDoc(doc(db, "clientes", c.id), { status: "Agendado", atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email }).catch(() => {});
      }
      aviso("Agendado: " + dados.clienteNome + ", " + dataBonita(dados.data, false) + " às " + dados.hora + ".");
      confirmar = { ...dados, id: novoRef.id };
    }
    // horário fixo: cria as próximas semanas (pula as que batem com outro horário)
    const base = editando ? { ...antigo, ...dados, id: editando } : confirmar;
    if ($("repetir").value && base) await repetirHorario(base, Number($("repetir").value), Math.min(52, Math.max(1, Number($("repVezes").value) || 0)));
    $("dlg").close();
    if (confirmar && confirmar.tipo !== "compromisso" && telConfirmacao(confirmar)) {
      try { await garantirConfirmacao(confirmar); } catch (e) { /* sem rede: a mensagem vai sem os links */ }
      oferecerConfirmacao(confirmar);
    }
    if (dados.data !== dia && visao === "dia") { dia = dados.data; carregar(); }
    publicarLivres();
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
});

/* ---------- horário em conflito ----------
   - o mesmo profissional em dois atendimentos ao mesmo tempo;
   - a sala: dois atendimentos PRESENCIAIS ao mesmo tempo (o online é de casa e não ocupa a sala).
   Online + sala sublocada (ou outro atendimento presencial de outra pessoa) no mesmo horário pode: é o caso da Bia atender de casa
   enquanto a sala está com quem sublocou. Só avisa; às vezes é proposital. */
const presencial = (x) => x.tipo !== "compromisso" && x.modalidade !== "Online";
const sublocacao = (x) => /subloca/i.test(x.servico || "");
function choqueCom(d, lista, ignorar) {
  const ini = minutos(d.hora), fim = ini + (Number(d.duracao) || 50);
  const bate = (x) => x.id !== ignorar && x.data === d.data && !fora(x) && minutos(x.hora) < fim && minutos(x.hora) + (Number(x.duracao) || 50) > ini;
  const p = lista.find((x) => bate(x) && (x.profissional || "") === (d.profissional || "") && !sublocacao(x) && !sublocacao(d));
  if (p) return "Já tem " + p.clienteNome + " às " + p.hora + " com " + (p.profissional || "o mesmo profissional") + ".";
  const s = d.tipo !== "compromisso" && d.modalidade !== "Online" && lista.find((x) => bate(x) && presencial(x));
  if (s) return "A sala já está ocupada às " + s.hora + " (" + s.clienteNome + (sublocacao(s) ? " · sala sublocada" : ", presencial") + "). Dá para marcar se este for online.";
  return "";
}

/* ---------- horário fixo: repetir toda semana ou a cada 2 semanas ---------- */
function mostrarRepetir() {
  const r = Number($("repetir").value), n = Math.min(52, Math.max(1, Number($("repVezes").value) || 0));
  $("rotRepVezes").hidden = !r;
  $("repAte").textContent = r && $("data").value ? "Até " + dataBonita(somaDias($("data").value, r * n), false) + " (" + n + " além deste)" : "";
}
$("repetir").addEventListener("change", mostrarRepetir);
$("repVezes").addEventListener("input", mostrarRepetir);
$("data").addEventListener("change", mostrarRepetir);
async function repetirHorario(base, passo, vezes) {
  const datas = Array.from({ length: vezes }, (_, k) => somaDias(base.data, passo * (k + 1)));
  let ag = [];
  try { ag = (await getDocs(query(collection(db, "agenda"), where("data", ">", base.data), where("data", "<=", datas[datas.length - 1])))).docs.map((d) => ({ id: d.id, ...d.data() })); } catch (e) { /* sem conferir */ }
  const serieId = base.serieId || base.id;
  const campos = ["hora", "duracao", "servico", "profissional", "modalidade", "obs", "tipo", "local", "clienteId", "clienteNome", "clienteNumero", "clienteWhatsapp", "pacoteId"];
  const criados = [], pulados = [];
  let jaTinha = 0;
  // é o mesmo horário que já existe (mesma série, ou mesmo cliente / mesmo compromisso na mesma hora)?
  const mesmo = (x, n) => !fora(x) && x.data === n.data && x.hora === n.hora &&
    ((x.serieId && x.serieId === serieId) || x.id === base.id || (n.clienteId ? x.clienteId === n.clienteId : x.tipo === "compromisso" && (x.clienteNome || "") === (n.clienteNome || "")));
  for (let k = 0; k < datas.length; k++) {
    const novo = { data: datas[k], status: "Agendado", forma: "", pago: false, serieId };
    campos.forEach((c) => { if (base[c] !== undefined && base[c] !== null) novo[c] = base[c]; });
    if (base.pacoteId && base.pacoteSessao) { novo.pacoteSessao = base.pacoteSessao + k + 1; novo.pacoteTexto = String(base.pacoteTexto || "").replace(/sessão \d+/, "sessão " + novo.pacoteSessao); }
    if (ag.some((x) => mesmo(x, novo))) { jaTinha++; continue; }   // já existe: não cria de novo
    const problema = choqueCom(novo, ag.filter((x) => !(x.serieId && x.serieId === serieId)), null);
    if (problema) { pulados.push(dataBonita(novo.data, false).slice(0, 5) + " (" + problema.split(" (")[0].replace(/\.$/, "") + ")"); continue; }
    const ref = await addDoc(collection(db, "agenda"), { ...novo, ...semEmail(novo), criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email });
    if (veValores && lerValor($("valor").value)) setDoc(doc(db, "valoresAgenda", ref.id), { valor: lerValor($("valor").value), data: novo.data, atualizadoEm: serverTimestamp() }).catch(() => {});
    avisarGoogle(ref.id);
    criados.push(novo.data);
  }
  if (!base.serieId) updateDoc(doc(db, "agenda", base.id), { serieId }).catch(() => {});
  if (base.clienteId) delete hist[base.clienteId];
  aviso("Horário fixo: " + (criados.length ? criados.length + " horário(s) criado(s) até " + dataBonita(criados[criados.length - 1], false) : "nenhum horário novo") +
    (jaTinha ? " · " + jaTinha + " já estava(m) na agenda" : "") +
    (pulados.length ? ". Não criei em " + pulados.join("; ") + ": marque esses à mão." : "."), !!pulados.length);
}

/* ---------- excluir um agendamento (lançado por engano) ----------
   Sai da lista, da Google Agenda da Bia e das contas de sessões. Fica guardado como cancelado (a Bia consegue ver no banco). */
$("excluir").addEventListener("click", async () => {
  const i = editando && itens.find((x) => x.id === editando); if (!i) return;
  if (!confirm("Excluir o agendamento de " + i.clienteNome + " (" + dataBonita(i.data, false).slice(0, 5) + " às " + i.hora + ")?\n\nEle sai da agenda e da Google Agenda da Bia. Se foi só uma falta ou desmarcação, use o status (Faltou, Não vou ou Cancelado).")) return;
  try {
    await updateDoc(doc(db, "agenda", i.id), { status: "Cancelado", excluido: true, ...semEmail({ status: "Cancelado" }, i), excluidoEm: serverTimestamp(), excluidoPorEmail: user.email, atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email });
    marcarCancelado(i); avisarGoogle(i.id);
    $("dlg").close(); aviso("Agendamento excluído.");
  } catch (err) { $("msgForm").textContent = erroBanco(err); }
});

/* ---------- remarcar (a pedido do cliente ou do Espaço) ----------
   Muda dia/hora, volta para "Agendado", guarda de onde veio, gera link novo e já abre a mensagem para o cliente. */
const podeRemarcar = (i) => i.tipo !== "compromisso" && ["Agendado", "Confirmado", "Remarcar"].includes(i.status);
const ehBia = (p) => /bia/i.test(p || "");
const doMesmo = (x, prof) => ehBia(prof) ? ehBia(x.profissional) : (x.profissional || "") === (prof || "");
/* horários de hora em hora, dentro do horário da Bia, sem bater com outro atendimento do mesmo profissional nem com a Google Agenda dela */
function livresNoDia(data, prof, duracao, ag, bl, ignorar) {
  const ini = minutos(HORARIO_BIA.inicio), fim = minutos(HORARIO_BIA.fim), out = [];
  const agora = new Date(), hoje = hojeISO(), minAgora = agora.getHours() * 60 + agora.getMinutes() + 60;
  for (let m = ini; m + duracao <= fim; m += 60) {
    if (data === hoje && m < minAgora) continue;
    const bate = ag.some((x) => x.id !== ignorar && x.data === data && !fora(x) && doMesmo(x, prof) &&
      minutos(x.hora) < m + duracao && minutos(x.hora) + (Number(x.duracao) || 50) > m)
      || (ehBia(prof) && bl.some((x) => x.data === data && (x.diaTodo || (minutos(x.hora) < m + duracao && minutos(x.hora) + (x.duracao || 0) > m))));
    if (!bate) out.push(String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"));
  }
  return out;
}
const lerDia = async (col, data) => (await getDocs(query(collection(db, col), where("data", "==", data)))).docs.map((d) => ({ id: d.id, ...d.data() }));
let remItem = null;
async function mostrarLivres() {
  const data = $("remData").value; $("remLivres").innerHTML = "";
  if (!data || !remItem) return;
  try {
    const [ag, bl] = await Promise.all([lerDia("agenda", data), lerDia("bloqueios", data)]);
    if ($("remData").value !== data) return;
    const l = livresNoDia(data, remItem.profissional, Number(remItem.duracao) || 50, ag, bl, remItem.id);
    $("remLivres").innerHTML = l.map((h) => '<button type="button" class="pilula' + (h === $("remHora").value ? " ativo" : "") + '" data-h="' + h + '">' + h + "</button>").join("");
  } catch (e) { $("remLivres").innerHTML = '<span class="ajuda">Não deu para ver os horários livres agora.</span>'; }
}
function abrirRemarcar(i) {
  remItem = i;
  $("formRemarcar").reset(); $("msgRem").textContent = "";
  $("remTitulo").textContent = i.confPedidoData ? "Aceitar o novo horário" : "Remarcar sessão";
  $("remAtual").textContent = i.clienteNome + " · " + (i.servico || "") + " · hoje marcado para " + diaSemana(i.data) + ", " + dataBonita(i.data, false).slice(0, 5) + " às " + i.hora;
  $("remPedido").hidden = !i.confPedidoData;
  if (i.confPedidoData) $("remPedido").textContent = "🔄 O cliente pediu pelo link: " + diaSemana(i.confPedidoData) + ", " + dataBonita(i.confPedidoData, false).slice(0, 5) + " às " + i.confPedidoHora + (i.confRecado ? " · “" + i.confRecado + "”" : "");
  $("remData").value = i.confPedidoData || "";
  $("remHora").value = i.confPedidoHora || "";
  $("remQuem").value = i.confResposta === "remarcar" || i.status === "Remarcar" ? "cliente" : "espaco";
  $("remLivresTit").textContent = "Horários livres " + (ehBia(i.profissional) ? "da Bia " : "") + "neste dia";
  $("dlgRemarcar").showModal();
  mostrarLivres();
  (i.confPedidoData ? $("remSalvar") : $("remData")).focus();
}
$("remData").addEventListener("change", mostrarLivres);
$("remLivres").addEventListener("click", (e) => {
  const b = e.target.closest("[data-h]"); if (!b) return;
  $("remHora").value = b.dataset.h;
  $("remLivres").querySelectorAll(".pilula").forEach((x) => x.classList.toggle("ativo", x === b));
});
document.querySelectorAll("[data-fechar-rem]").forEach((b) => b.addEventListener("click", () => $("dlgRemarcar").close()));
$("formRemarcar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const i = remItem, msg = $("msgRem"), data = $("remData").value, hora = $("remHora").value;
  if (!i) return;
  if (!data || !hora) { msg.textContent = "Escolha a nova data e o horário."; return; }
  if (data === i.data && hora === i.hora) { msg.textContent = "É o mesmo horário de agora. Escolha outro."; return; }
  if (data < hojeISO()) { msg.textContent = "Essa data já passou."; return; }
  const dur = Number(i.duracao) || 50;
  try {
    const [ag, bl] = await Promise.all([lerDia("agenda", data), lerDia("bloqueios", data)]);
    const m = minutos(hora);
    const choque = ag.find((x) => x.id !== i.id && !fora(x) && doMesmo(x, i.profissional) && minutos(x.hora) < m + dur && minutos(x.hora) + (Number(x.duracao) || 50) > m);
    if (choque && !confirm("Já tem " + choque.clienteNome + " às " + choque.hora + " neste dia.\n\nRemarcar mesmo assim?")) return;
    const bq = ehBia(i.profissional) && bl.find((x) => x.diaTodo || (minutos(x.hora) < m + dur && minutos(x.hora) + (x.duracao || 0) > m));
    if (bq && !confirm("A Bia tem um compromisso na Google Agenda " + (bq.diaTodo ? "neste dia" : "às " + bq.hora) + ".\n\nRemarcar mesmo assim?")) return;
  } catch (err) { /* sem conferir: segue */ }
  const b = $("remSalvar"); b.disabled = true;
  try {
    const de = dataBonita(i.data, false).slice(0, 5) + " às " + i.hora, quem = $("remQuem").value, motivo = $("remMotivo").value.trim();
    const obs = ("Remarcado de " + de + " (" + (quem === "cliente" ? "pedido do cliente" : "pedido do Espaço") + (motivo ? ": " + motivo : "") + ")" + (i.obs ? "\n" + i.obs : "")).slice(0, 1000);
    const mud = { data, hora, status: "Agendado", ...semEmail({ data, hora, status: "Agendado" }, i), remarcadoDe: de, remarcadoPor: quem, remarcacoes: (Number(i.remarcacoes) || 0) + 1, obs,
      confResposta: "", confRecado: "", confPedidoData: "", confPedidoHora: "", atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email };
    await updateDoc(doc(db, "agenda", i.id), mud);
    if (veValores && valorDe(i)) setDoc(doc(db, "valoresAgenda", i.id), { data, atualizadoEm: serverTimestamp() }, { merge: true }).catch(() => {});
    avisarGoogle(i.id);
    const atual = { ...i, ...mud, remarcadoAgora: true };
    $("dlgRemarcar").close();
    aviso("Remarcado: " + i.clienteNome + ", " + dataBonita(data, false) + " às " + hora + ".");
    if (telConfirmacao(atual)) {
      try { await garantirConfirmacao(atual, true); } catch (err) { /* sem rede: vai sem os links */ }
      oferecerConfirmacao(atual);
    } else marcarCancelado(i);
    publicarLivres();
  } catch (err) { msg.textContent = erroBanco(err); }
  finally { b.disabled = false; }
});

/* ---------- horários livres da Bia para o cliente escolher no link (disponibilidade/bia) ----------
   Só dia e hora livres, sem nome de ninguém. Atualiza enquanto a Agenda estiver aberta (e depois de cada mudança).
   Segunda a sexta, a partir de amanhã, nas próximas 3 semanas. */
const DIAS_LIVRES = 21, DIAS_SEMANA_ATENDE = [1, 2, 3, 4, 5];
let ultimoLivres = "", timerLivres = null;
const LIVRES_LIGADO = false;   // horários livres para o cliente escolher: desligado enquanto não houver remarcação pelo link
function publicarLivres() { if (!LIVRES_LIGADO) return; clearTimeout(timerLivres); timerLivres = setTimeout(() => calcularLivres().catch(() => {}), 2500); }
async function calcularLivres() {
  const de = somaDias(hojeISO(), 1), ate = somaDias(hojeISO(), DIAS_LIVRES);
  const faixa = (col) => getDocs(query(collection(db, col), where("data", ">=", de), where("data", "<=", ate)));
  const [sa, sb] = await Promise.all([faixa("agenda"), faixa("bloqueios")]);
  const ag = sa.docs.map((d) => ({ id: d.id, ...d.data() })), bl = sb.docs.map((d) => d.data());
  const slots = {};
  for (let d = de; d <= ate; d = somaDias(d, 1)) {
    if (!DIAS_SEMANA_ATENDE.includes(deISO(d).getDay())) continue;
    const l = livresNoDia(d, "Bia Barros", 50, ag, bl, null);
    if (l.length) slots[d] = l;
  }
  const txt = JSON.stringify(slots);
  if (txt === ultimoLivres) return;
  await setDoc(doc(db, "disponibilidade", "bia"), { slots, ate, atualizadoEm: serverTimestamp() });
  ultimoLivres = txt;
}
publicarLivres();
setInterval(publicarLivres, 15 * 60 * 1000);

/* ---------- botão: sincronizar tudo (inclusive o que foi lançado antes da configuração) ---------- */
if (URL_GOOGLE) {
  $("sincGoogle").hidden = false;
  $("sincGoogle").addEventListener("click", async () => {
    const b = $("sincGoogle"); b.disabled = true; b.textContent = "Sincronizando…";
    try {
      const r = await chamarGoogle({ acao: "tudo" });
      if (!r || !r.ok) aviso(/429|quota|RESOURCE_EXHAUSTED|limite gratuito/i.test((r && r.erro) || "") ? "O banco do site chegou ao limite gratuito de leituras de hoje. A sincronização volta sozinha de madrugada (por volta das 5h)." : "Não deu para sincronizar: " + ((r && r.erro) || "sem resposta"), true);
      else aviso("Google Agenda em dia: " + r.criados + " criado(s), " + r.atualizados + " atualizado(s), " + r.removidos + " removido(s)" +
        (r.importados ? " · da agenda da Bia: " + (r.importados.novos + r.importados.atualizados) + " trazido(s)" : "") + (r.erros ? ", " + r.erros + " com erro" : "") + ".", !!r.erros);
    } catch (e) { aviso("Sem conexão com a Google Agenda. Tente de novo.", true); }
    finally { b.disabled = false; b.textContent = "Sincronizar com Google"; }
  });
}

// lembra se a pessoa prefere ver por dia, semana ou mês
let visaoSalva = ""; try { visaoSalva = localStorage.getItem("agendaVisao") || ""; } catch (e) { /* sem armazenamento */ }
if (["semana", "mes"].includes(visaoSalva)) verComo(visaoSalva); else carregar();
