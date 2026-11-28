/* Área restrita: login, "esqueci a senha" e painel conforme o papel da pessoa.
   O papel vem da própria conta (claim "papel") e as regras do banco (firestore.rules) é que garantem o acesso.
   Esconder um módulo aqui é só visual: quem bloqueia de verdade são as regras. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const app = initializeApp(window.FIREBASE_CONFIG);
const auth = getAuth(app);
auth.languageCode = "pt-BR";

const $ = (id) => document.getElementById(id);

const NOMES = {
  "contatobiabarros.biabarros@gmail.com": "Bia",
  "robertowa2010@gmail.com": "Roberto",
  "lucaspessanha310825@gmail.com": "Lucas"
};

const PAPEIS = {
  admin: "Administradora: acesso a tudo.",
  recepcao: "Recepção: clientes, agenda e vendas.",
  financeiro: "Financeiro: DRE.",
  pendente: "Seu acesso está sendo configurado. Em breve os módulos aparecem aqui."
};

// Módulos do painel e quem vê cada um. "pronto: false" = em construção.
const MODULOS = [
  { titulo: "Clientes", desc: "Cadastro numerado de todos os clientes, inclusive quem ainda não fechou contrato.", papeis: ["admin", "recepcao"], pronto: false },
  { titulo: "Agenda", desc: "Horários, confirmações e faltas.", papeis: ["admin", "recepcao"], pronto: false },
  { titulo: "Vendas", desc: "Vendas da gráfica e dos serviços.", papeis: ["admin", "recepcao"], pronto: false },
  { titulo: "Fichas e anamnese", desc: "Informações clínicas dos pacientes. Só a Bia vê.", papeis: ["admin"], pronto: false },
  { titulo: "Resultados dos testes", desc: "Travas Mentais, Travas em Família e outros. Só a Bia vê.", papeis: ["admin"], pronto: false },
  { titulo: "Financeiro e DRE", desc: "Entradas, saídas e resultado do mês.", papeis: ["admin", "financeiro"], pronto: false }
];

function mostrar(id) {
  ["telaLogin", "telaPainel", "carregando"].forEach((t) => { $(t).hidden = t !== id; });
}

function traduzirErro(code) {
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(code))
    return "E-mail ou senha incorretos. Se for seu primeiro acesso, use “Esqueci a senha”.";
  if (code === "auth/too-many-requests") return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (code === "auth/network-request-failed") return "Sem conexão. Confira a internet e tente de novo.";
  return "Não foi possível entrar agora. Tente de novo.";
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

onAuthStateChanged(auth, async (user) => {
  if (!user) { mostrar("telaLogin"); return; }
  const token = await user.getIdTokenResult(true);
  const papel = token.claims.papel || "pendente";
  const nome = NOMES[(user.email || "").toLowerCase()] || "";
  $("ola").textContent = nome ? "Olá, " + nome : "Olá";
  $("quemSou").textContent = user.email;
  $("papelTxt").textContent = PAPEIS[papel] || PAPEIS.pendente;
  const meus = MODULOS.filter((m) => m.papeis.includes(papel));
  $("modulos").innerHTML = meus.map((m) =>
    '<article class="modulo"><h2>' + esc(m.titulo) + '</h2><p>' + esc(m.desc) + '</p>' +
    (m.pronto ? "" : '<span class="selo">Em construção</span>') + "</article>").join("");
  mostrar("telaPainel");
});

$("formEntrar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, msg = $("msgEntrar");
  msg.textContent = ""; msg.className = "msg";
  const email = f.email.value.trim(), senha = f.senha.value;
  if (!email || !senha) { msg.textContent = "Preencha o e-mail e a senha."; return; }
  f.querySelector("button[type=submit]").disabled = true;
  try { await signInWithEmailAndPassword(auth, email, senha); }
  catch (err) { msg.textContent = traduzirErro(err.code); }
  finally { f.querySelector("button[type=submit]").disabled = false; }
});

$("formEsqueci").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, msg = $("msgEsqueci");
  const email = f.email.value.trim();
  msg.className = "msg";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = "Digite um e-mail válido."; return; }
  f.querySelector("button[type=submit]").disabled = true;
  try { await sendPasswordResetEmail(auth, email); } catch (err) { /* resposta igual para não revelar quem tem conta */ }
  msg.className = "msg ok";
  msg.textContent = "Se este e-mail tiver acesso, o link chega em alguns minutos. Confira também a caixa de spam.";
  f.querySelector("button[type=submit]").disabled = false;
});

$("irEsqueci").addEventListener("click", () => {
  $("formEntrar").hidden = true; $("formEsqueci").hidden = false;
  $("formEsqueci").email.value = $("formEntrar").email.value;
});
$("voltarEntrar").addEventListener("click", () => { $("formEsqueci").hidden = true; $("formEntrar").hidden = false; });
$("sair").addEventListener("click", () => signOut(auth));
