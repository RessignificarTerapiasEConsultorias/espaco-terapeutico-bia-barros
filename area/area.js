/* Área restrita: login, primeiro acesso (criar senha), trocar senha, "esqueci a senha" e painel por papel.
   O papel vem da própria conta (claim "papel"). Quem bloqueia de verdade são as regras do banco (firestore.rules):
   sem criar a própria senha, a pessoa não lê nem grava nada. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, sendSignInLinkToEmail, signOut,
  updatePassword, reauthenticateWithCredential, EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, serverTimestamp, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { desenharAniversarios } from "./aniversarios.js?v=202612292043";
import { montarCasca } from "./casca.js?v=202612292043";
import { desenharHoje } from "./painel-hoje.js?v=202612292043";
import { validarSenhaNova, traduzirErro, olhinhos } from "./senha.js?v=202612292043";
import { verificarSessao, encerrar, motivoSaida, marcarSenhaNova, sairDeTodos, vigiarSessao } from "./sessao.js?v=202612292043";

const app = initializeApp(window.FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);
auth.languageCode = "pt-BR";

const $ = (id) => document.getElementById(id);
let senhaDoLogin = "";      // senha usada agora no login (fica só na memória da página)
let modoSenha = "criar";    // "criar" (primeiro acesso) ou "trocar"

const NOMES = {
  "contatobiabarros.biabarros@gmail.com": "Bia",
  "robertowa2010@gmail.com": "Roberto",
  "mauriciopinho@live.com": "Maurício",
  "atendimentobiabarros@gmail.com": "Michelle"
};

const PAPEIS = {
  admin: "Administradora: acesso a tudo.",
  consultor: "Consultoria: clientes, agenda, vendas e financeiro.",
  recepcao: "Recepção: clientes, agenda e vendas de produtos.",
  financeiro: "Financeiro: DRE.",
  consulta: "Consulta: ver os clientes e as vendas da gráfica (sem valores de atendimento e sem mudar nada).",
  pendente: "Seu acesso está sendo configurado. Em breve os módulos aparecem aqui."
};

// Módulos do painel e quem vê cada um. "pronto: false" = em construção.
const MODULOS = [
  { titulo: "Clientes", desc: "Cadastro numerado de todos os clientes, inclusive quem ainda não fechou contrato.", papeis: ["admin", "consultor", "recepcao", "consulta"], pronto: true, link: "clientes.html" },
  { titulo: "Agenda", desc: "Horários, confirmações pelo WhatsApp e faltas.", papeis: ["admin", "consultor", "recepcao"], pronto: true, link: "agenda.html" },
  { titulo: "Vendas", desc: "Vendas da gráfica e dos serviços, com total do dia e do mês.", papeis: ["admin", "consultor", "recepcao", "consulta"], pronto: true, link: "vendas.html" },
  { titulo: "Recibo", desc: "Preencha o recibo do Espaço e baixe em PDF ou imprima.", papeis: ["admin", "consultor", "recepcao", "financeiro", "pendente"], pronto: true, link: "recibo.html" },
  { titulo: "Clínica Automatizada", desc: "Fichas, anamnese, sessão com registro, evolução e videochamada. Só a Bia vê.", papeis: ["admin"], pronto: true, link: "clinica.html" },
  { titulo: "Resultados dos testes", desc: "Travas Mentais, Travas em Família e outros. Só a Bia vê.", papeis: ["admin"], pronto: false },
  { titulo: "Contratos", desc: "Contrato de cada cliente a partir do modelo, assinado pelo celular com link no WhatsApp.", papeis: ["admin", "consultor"], pronto: true, link: "contratos.html" },
  { titulo: "Cobranças", desc: "Planos de cobrança de cada cliente, atrasados com aviso pelo WhatsApp e o que entra nos próximos dias.", papeis: ["admin", "consultor", "financeiro"], pronto: true, link: "cobrancas.html" },
  { titulo: "Financeiro e DRE", desc: "Entradas, custos e despesas, contas a pagar e receber, DRE do ano, painel e leituras do mês.", papeis: ["admin", "consultor", "recepcao", "financeiro"], pronto: true, link: "dre.html" },
  { titulo: "Finanças da casa", desc: "Renda e gastos pessoais, separados do Espaço. O pró-labore entra aqui.", papeis: ["admin", "consultor", "financeiro"], pronto: true, link: "dre.html?livro=casa" }
];

function mostrar(id) {
  ["telaLogin", "telaSenha", "telaPainel", "carregando"].forEach((t) => { $(t).hidden = t !== id; });
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }


function abrirSenha(modo) {
  modoSenha = modo;
  const f = $("formSenha"); f.reset(); $("msgSenha").textContent = "";
  const precisaAtual = modo === "trocar" || !senhaDoLogin;
  $("rotuloAtual").hidden = !precisaAtual;
  $("senhaTitulo").textContent = modo === "trocar" ? "Trocar senha" : "Crie a sua senha";
  $("senhaAjuda").textContent = modo === "trocar"
    ? "Digite a senha atual e a nova senha duas vezes."
    : (senhaDoLogin ? "É o seu primeiro acesso. Crie uma senha só sua e digite duas vezes."
                    : "É o seu primeiro acesso. Digite a senha provisória que você recebeu e crie uma senha só sua.");
  $("btnSenha").textContent = modo === "trocar" ? "Salvar nova senha" : "Salvar e entrar";
  $("cancelarSenha").textContent = modo === "trocar" ? "Cancelar" : "Sair";
  mostrar("telaSenha");
  (precisaAtual ? $("senhaAtual") : $("senhaNova")).focus();
}

async function abrirPainel(user) {
  const token = await user.getIdTokenResult(true);
  const papel = token.claims.papel || "pendente";
  window.__papel = papel;
  const nome = NOMES[(user.email || "").toLowerCase()] || "";
  const h = new Date().getHours(), saud = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  $("ola").textContent = nome ? saud + ", " + nome : saud;
  $("hojeTxt").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const oculto = (() => { try { return localStorage.getItem("ocultarValores") === "1"; } catch (e) { return false; } })();
  montarCasca({ papel, email: user.email, nome: nome || user.email, oculto,
    sair: () => $("sair").click(), sairTodos: () => $("sairTodos").click(), trocarSenha: () => $("trocarSenha").click() });
  if (oculto) document.body.classList.add("valores-ocultos");
  // botão principal de cada um: Bia e Michelle agendam e vendem; Roberto lança
  const eq = ["admin", "consultor", "recepcao"].includes(papel), fin = ["admin", "consultor", "recepcao", "financeiro"].includes(papel);
  $("mdAcoes").innerHTML = (eq ? '<a class="btn contorno" href="vendas.html">+ Venda</a><a class="btn" href="agenda.html?novo=1">+ Agendar</a>'
    : fin ? '<a class="btn" href="dre.html?aba=lancar">+ Lançar</a>'
    : papel === "consulta" ? '<a class="btn contorno" href="vendas.html">Vendas da gráfica</a><a class="btn" href="clientes.html">Ver clientes</a>' : "");
  $("quemSou").textContent = user.email;
  $("papelTxt").textContent = PAPEIS[papel] || PAPEIS.pendente;
  const meus = MODULOS.filter((m) => m.papeis.includes(papel));
  $("modulos").innerHTML = meus.map((m) => m.pronto
    ? '<a class="modulo" href="' + esc(m.link) + '"><h2>' + esc(m.titulo) + "</h2><p>" + esc(m.desc) + '</p><span class="selo ok">Abrir →</span></a>'
    : '<article class="modulo"><h2>' + esc(m.titulo) + "</h2><p>" + esc(m.desc) + '</p><span class="selo">Em construção</span></article>').join("");
  mostrar("telaPainel");
  desenharHoje($("hoje"), db, papel).catch(() => {});
  // aviso de aniversários (equipe que atende os clientes)
  if (["admin", "consultor", "recepcao", "consulta"].includes(papel)) {
    getDocs(collection(db, "clientes")).then((snap) => {
      desenharAniversarios($("aniversarios"), snap.docs.map((d) => ({ id: d.id, ...d.data() })), 30);
    }).catch(() => {});
  }
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    senhaDoLogin = ""; mostrar("telaLogin");
    const m = motivoSaida(); if (m) { $("msgEntrar").textContent = m; }
    return;
  }
  mostrar("carregando");
  // confere a sessão antes de mostrar qualquer coisa (12 horas, troca de senha, "sair de todos")
  const s = await verificarSessao(auth, db, user);
  if (!s.ok) { await encerrar(auth, s.motivo); return; }
  if (s.senhaDefinida) abrirPainel(user);
  else abrirSenha("criar");
});
vigiarSessao(auth, db, () => {});

/* ---------- Entrar ---------- */
$("formEntrar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgEntrar"); msg.textContent = "";
  const email = $("entrarEmail").value.trim(), senha = $("entrarSenha").value;
  if (!email || !senha) { msg.textContent = "Preencha o e-mail e a senha."; return; }
  const b = e.target.querySelector("button[type=submit]"); b.disabled = true;
  try { senhaDoLogin = senha; await signInWithEmailAndPassword(auth, email, senha); }
  catch (err) { senhaDoLogin = ""; msg.textContent = traduzirErro(err.code); }
  finally { b.disabled = false; $("entrarSenha").value = ""; }
});

/* ---------- Criar / trocar senha ---------- */
$("formSenha").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msgSenha"); msg.textContent = ""; msg.className = "msg";
  const user = auth.currentUser; if (!user) return mostrar("telaLogin");
  const atual = $("rotuloAtual").hidden ? senhaDoLogin : $("senhaAtual").value;
  const nova = $("senhaNova").value, confirma = $("senhaConfirma").value;
  if (!atual) { msg.textContent = "Digite a senha atual."; return; }
  const erro = validarSenhaNova(nova, confirma, atual);
  if (erro) { msg.textContent = erro; return; }
  const b = $("btnSenha"); b.disabled = true;
  try {
    // confirma que a senha atual está certa (e renova o login, exigido para trocar a senha)
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, atual));
    await updatePassword(user, nova);
    await marcarSenhaNova(db, user.uid);   // derruba os outros aparelhos
    senhaDoLogin = "";
    if (modoSenha === "trocar") { await abrirPainel(user); alert("Senha alterada. Os outros aparelhos conectados foram desconectados."); }
    else abrirPainel(user);
  } catch (err) {
    msg.textContent = err.code === "auth/invalid-credential" || err.code === "auth/wrong-password"
      ? "A senha atual está incorreta." : traduzirErro(err.code);
  } finally { b.disabled = false; }
});

$("cancelarSenha").addEventListener("click", () => {
  if (modoSenha === "trocar") abrirPainel(auth.currentUser); else signOut(auth);
});
$("trocarSenha").addEventListener("click", () => abrirSenha("trocar"));

/* ---------- Esqueci a senha ---------- */
$("formEsqueci").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, msg = $("msgEsqueci");
  const email = f.email.value.trim();
  msg.className = "msg";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = "Digite um e-mail válido."; return; }
  const b = f.querySelector("button[type=submit]"); b.disabled = true;
  try {
    // Link de acesso por e-mail: volta direto para redefinir.html, onde a pessoa cria a senha nova
    // (lá a senha nova é recusada se for igual à atual).
    const destino = new URL("redefinir.html", location.href).href;
    await sendSignInLinkToEmail(auth, email, { url: destino, handleCodeInApp: true });
    try { localStorage.setItem("emailRedefinir", email); } catch (e) {}
  } catch (err) { /* resposta igual para não revelar quem tem conta */ }
  msg.className = "msg ok";
  msg.textContent = "Se este e-mail tiver acesso, o link chega em alguns minutos. Confira também a caixa de spam.";
  b.disabled = false;
});

$("irEsqueci").addEventListener("click", () => {
  $("formEntrar").hidden = true; $("formEsqueci").hidden = false;
  $("formEsqueci").email.value = $("entrarEmail").value;
});
$("voltarEntrar").addEventListener("click", () => { $("formEsqueci").hidden = true; $("formEntrar").hidden = false; });
$("sair").addEventListener("click", () => signOut(auth));
$("sairTodos").addEventListener("click", async () => {
  if (!confirm("Sair de todos os aparelhos?\n\nTodos os celulares e computadores conectados com o seu login, inclusive este, vão pedir a senha de novo.")) return;
  try { await sairDeTodos(auth, db); } catch (e) { alert("Não foi possível agora. Tente de novo."); }
});
olhinhos(document);
