/* Clínica Automatizada: os dados clínicos. Só a Bia lê e grava (regra "fichas" do banco: papel admin).
   Tudo mora na coleção "fichas", separado pelo campo tipo:
     {clienteId}      ficha   anamnese, para quem é (criança ou adulto) e objetivos
     s_{agendaId}     sessao  registro de uma sessão da Agenda (nota de chegada e de saída, anotações, resumo, sala)
     a_{código}       acao    o que foi combinado, com prazo e data em que foi feito
   Nada clínico vai para a Agenda nem para o cadastro, que a equipe lê. Só o status do horário vira "Realizado". */
import { auth, db, hojeISO } from "./comum.js?v=202612291358";
import {
  collection, doc, onSnapshot, query, where, setDoc, updateDoc, deleteDoc, addDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const lista = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
const F = (id) => doc(db, "fichas", id);

export const ouvirClientes = (cb, erro) => onSnapshot(collection(db, "clientes"), (s) => cb(lista(s)), erro);
export const ouvirAgendaDoDia = (dia, cb, erro) => onSnapshot(query(collection(db, "agenda"), where("data", "==", dia)), (s) => cb(lista(s)), erro);
export const ouvirAcoesAbertas = (cb, erro) => onSnapshot(query(collection(db, "fichas"), where("tipo", "==", "acao"), where("feita", "==", "")), (s) => cb(lista(s)), erro);
/* tudo de um cliente: a ficha, as sessões, as ações e os horários dele na Agenda */
export function ouvirCliente(id, cb, erro) {
  let fichas = null, agenda = null;
  const juntar = () => { if (fichas && agenda) cb(montar(id, fichas, agenda)); };
  const a = onSnapshot(query(collection(db, "fichas"), where("clienteId", "==", id)), (s) => { fichas = lista(s); juntar(); }, erro);
  const b = onSnapshot(query(collection(db, "agenda"), where("clienteId", "==", id)), (s) => { agenda = lista(s); juntar(); }, erro);
  return () => { a(); b(); };
}

/* junta a Agenda com os registros. A sessão é numerada pela ordem das que aconteceram (ou estão acontecendo). */
function montar(id, fichas, agenda) {
  const reg = {}; fichas.filter((f) => f.tipo === "sessao").forEach((s) => { reg[s.agendaId] = s; });
  const naAgenda = new Set(agenda.map((x) => x.id));
  const horarios = agenda.filter((x) => x.tipo !== "compromisso")
    .concat(Object.values(reg).filter((s) => !naAgenda.has(s.agendaId)).map((s) => ({ id: s.agendaId, data: s.data, hora: s.hora, servico: s.servico, status: "Realizado", foraDaAgenda: true })))
    .sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora));
  let n = 0;
  const todas = horarios.map((h) => {
    const r = reg[h.id] || null, valeu = !!r || h.status === "Realizado";
    return { ...h, reg: r, valeu, n: valeu ? ++n : 0 };
  });
  return {
    ficha: fichas.find((f) => f.id === id) || { id, anamnese: {}, objetivos: [] },
    todas, sessoes: todas.filter((s) => s.valeu),
    proximas: todas.filter((s) => !s.valeu && !["Cancelado", "Faltou", "Não vou"].includes(s.status) && !s.excluido && s.data >= hojeISO()),
    faltas: todas.filter((s) => s.status === "Faltou").length,
    acoes: fichas.filter((f) => f.tipo === "acao").sort((x, y) => (x.criada + x.id).localeCompare(y.criada + y.id))
  };
}

export const gravarFicha = (id, mud) => setDoc(F(id), { tipo: "ficha", clienteId: id, ...mud, atualizadoEm: serverTimestamp() }, { merge: true });
export const gravarSessao = (h, mud) => setDoc(F("s_" + h.id), { tipo: "sessao", agendaId: h.id, clienteId: h.clienteId, data: h.data, hora: h.hora || "", servico: h.servico || "", ...mud, atualizadoEm: serverTimestamp() }, { merge: true });
export function novaAcao(clienteId, texto, quem, prazo, agendaId) {
  const id = "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  return setDoc(F(id), { tipo: "acao", clienteId, texto, quem: quem || "", prazo: prazo || "", criada: hojeISO(), feita: "", agendaId: agendaId || "", atualizadoEm: serverTimestamp() });
}
export const marcarAcao = (id, feita) => updateDoc(F(id), { feita: feita ? hojeISO() : "", atualizadoEm: serverTimestamp() });
export const apagarAcao = (id) => deleteDoc(F(id));

/* avisa a Google Agenda da Bia, como a tela da Agenda faz; se falhar, o Apps Script pega no próximo ciclo de 5 minutos */
async function avisarGoogle(id) {
  if (!window.AGENDA_GOOGLE_URL) return;
  try { await fetch(window.AGENDA_GOOGLE_URL, { method: "POST", body: JSON.stringify({ acao: "item", id, token: await auth.currentUser.getIdToken() }) }); } catch (e) { /* fica para o próximo ciclo */ }
}
async function mudarHorario(id, mud, user) { await updateDoc(doc(db, "agenda", id), { ...mud, atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email }); avisarGoogle(id); }
export const statusHorario = (id, status, user) => mudarHorario(id, { status }, user);
export const mudarModalidade = (id, modalidade, user) => mudarHorario(id, { modalidade }, user);
export async function criarHorario(c, dados, user) {
  const h = { duracao: 50, servico: "Terapia", profissional: "Bia Barros", status: "Confirmado", modalidade: "Presencial", forma: "", pago: false, obs: "", ...dados,
    clienteId: c.id, clienteNome: c.nome, clienteNumero: c.numero || null, clienteWhatsapp: c.whatsapp || "" };
  const ref = await addDoc(collection(db, "agenda"), { ...h, criadoEm: serverTimestamp(), criadoPor: user.uid, criadoPorEmail: user.email });
  avisarGoogle(ref.id); return ref.id;
}

/* ---------- anamnese ---------- */
const PERGUNTAS_CRIANCA = [
  ["O motivo", [["motivo", "O que trouxe a família até aqui?"], ["desde", "Desde quando percebem isso? Mudou algo na época?"], ["tentou", "O que já tentaram? O que ajudou um pouco?"]]],
  ["Desenvolvimento", [["gestacao", "Gestação e parto"], ["marcos", "Primeiros anos: andar, falar, desfralde"], ["saude", "Saúde, alergias, remédios em uso e laudos que já existem"], ["acompanha", "Outros profissionais que acompanham (médico, fono, TO, psicóloga)"]]],
  ["Dia a dia", [["sono", "Sono: hora de dormir, acorda à noite, dorme com quem"], ["alimentacao", "Alimentação"], ["telas", "Telas: quanto tempo e como fica na hora de desligar"], ["rotina", "Rotina, tarefas e hora de brincar"]]],
  ["Escola", [["escola", "Escola, série, turno e professora"], ["aprende", "Leitura, escrita, contas e lição de casa"], ["escolaconvive", "Como é com os colegas e com a professora"]]],
  ["Emoções e convivência", [["emocoes", "Como reage quando erra, espera ou ouve não"], ["acalma", "O que acalma e o que irrita"], ["gosta", "Do que gosta e no que é bom"], ["familia", "Quem mora com a criança e como é a relação"]]],
  ["O caminho", [["esperam", "O que a família espera do acompanhamento"], ["autoriza", "Contato com a escola e outros profissionais: a família autoriza?"]]]
];
const PERGUNTAS_ADULTO = [
  ["O motivo", [["motivo", "O que trouxe você até aqui?"], ["desde", "Desde quando sente isso? Aconteceu algo na época?"], ["tentou", "O que já tentou? O que ajudou?"]]],
  ["Saúde", [["saude", "Saúde, remédios em uso e diagnósticos que já recebeu"], ["acompanha", "Já fez ou faz terapia? Acompanha com médico?"], ["sono", "Sono e energia"], ["alimentacao", "Alimentação e atividade física"]]],
  ["História", [["infancia", "Infância e família de origem"], ["marcantes", "Momentos que marcaram"], ["familia", "Família e relacionamentos hoje"]]],
  ["Dia a dia", [["trabalho", "Trabalho, estudo e rotina"], ["emocoes", "Emoções mais presentes e quando aparecem"], ["apoio", "Com quem pode contar"], ["acalma", "O que faz bem"]]],
  ["O caminho", [["esperam", "O que espera do acompanhamento"], ["mudanca", "Como vai saber que melhorou?"]]]
];
export const perguntas = (publico) => publico === "adulto" ? PERGUNTAS_ADULTO : PERGUNTAS_CRIANCA;

/* ---------- sala de vídeo (Daily) ----------
   A sala abre dentro do site. A chave da Daily fica no servidor; daqui só vai o login da Bia, que a função confere. */
export const URL_SALA = "https://gobjhepmnijoceirwgow.supabase.co/functions/v1/sala-bia";
export async function pedirSala(corpo, token) {
  let r;
  try { r = await fetch(URL_SALA, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(corpo) }); }
  catch (e) { return { erro: "Sem conexão com a sala. Confira a internet e tente de novo." }; }
  let j = {}; try { j = await r.json(); } catch (e) { /* sem corpo */ }
  if (!r.ok && !j.erro) j.erro = "A sala não respondeu agora. Tente de novo em instantes.";
  return j;
}
export const linkDaSala = (codigo) => new URL("../sala/?c=" + encodeURIComponent(codigo), location.href).href;

/* Prontos, mas ainda desligados. Ligar aqui só depois do combinado com a Bia e da autorização de quem é atendido. */
export const RECURSOS = { gravacao: false, transcricao: false, ia: false };
