/* Base dos módulos da área restrita: Firebase, controle de acesso, topo da página e utilidades. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { verificarSessao, encerrar, vigiarSessao } from "./sessao.js?v=202612112155";

export const app = initializeApp(window.FIREBASE_CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* Só deixa a página abrir para quem está logado, já criou a própria senha e tem um dos papéis.
   (As regras do banco bloqueiam do mesmo jeito; isto só evita mostrar uma tela vazia.) */
export function exigirAcesso(papeis, titulo) {
  return new Promise((resolve) => {
    onAuthStateChanged(auth, async (user) => {
      if (!user) { location.href = "./"; return; }
      // sessão de até 12 horas, posterior à última troca de senha / "sair de todos"
      const s = await verificarSessao(auth, db, user);
      if (!s.ok) { await encerrar(auth, s.motivo); location.href = "./"; return; }
      if (!s.senhaDefinida || !papeis.includes(s.papel)) { location.href = "./"; return; }
      window.__papel = s.papel;
      montarTopo(titulo, user, s.papel);
      document.body.classList.add("pronto");
      vigiarSessao(auth, db, () => { location.href = "./"; });
      resolve({ user, papel: s.papel });
    });
  });
}

const OLHO_ABERTO = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const OLHO_FECHADO = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M2 12s3.6-7 10-7c2 0 3.8.7 5.2 1.6M22 12s-3.6 7-10 7c-2 0-3.8-.7-5.2-1.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 21L21 3" stroke="currentColor" stroke-width="2"/></svg>';

function montarTopo(titulo, user, papel) {
  const equipe = ["admin", "consultor", "recepcao"].includes(papel);
  const links = (equipe ? [["clientes.html", "Clientes"], ["agenda.html", "Agenda"], ["vendas.html", "Vendas"]] : [["./", "Painel"]])
    .concat(["admin", "consultor"].includes(papel) ? [["contratos.html", "Contratos"]] : [])
    .concat(papel === "recepcao" ? [] : [["cobrancas.html", "Cobranças"]])
    .concat(equipe || papel === "financeiro" ? [["dre.html", "DRE"]] : [])
    .concat([["recibo.html", "Recibo"]]);
  const h = document.createElement("header");
  h.className = "topo";
  h.innerHTML =
    '<a href="./" class="marca"><img src="../img/logo-espaco.png" alt="" width="36" height="37"><span>' + esc(titulo) + "</span></a>" +
    '<nav class="atalhos" aria-label="Módulos">' + links.map((l) => '<a href="' + l[0] + '">' + l[1] + "</a>").join("") + "</nav>" +
    '<div class="quem"><button type="button" class="olho' + (OCULTO ? " fechado" : "") + '" id="olhoValores" aria-pressed="' + OCULTO + '" title="' + (OCULTO ? "Mostrar os valores" : "Esconder os valores") + '" aria-label="' + (OCULTO ? "Mostrar os valores" : "Esconder os valores") + '">' + (OCULTO ? OLHO_FECHADO : OLHO_ABERTO) + '<span class="olho-txt">' + (OCULTO ? "Mostrar valores" : "Ocultar valores") + "</span></button>" +
    "<span>" + esc(user.email) + '</span><button class="link" type="button" id="sairTopo">Sair</button></div>';
  document.body.prepend(h);
  h.querySelectorAll(".atalhos a").forEach((a) => { if (location.pathname.endsWith(a.getAttribute("href"))) a.classList.add("ativo"); });
  $("sairTopo").addEventListener("click", () => signOut(auth).then(() => (location.href = "./")));
  $("olhoValores").addEventListener("click", () => {
    if (document.querySelector("dialog[open]") && !confirm("Trocar a visão dos valores recarrega a página. O que está aberto e não foi salvo se perde. Continuar?")) return;
    try { localStorage.setItem("ocultarValores", OCULTO ? "0" : "1"); } catch (e) { /* sem armazenamento */ }
    location.reload();
  });
  if (OCULTO) document.body.classList.add("valores-ocultos");
}

/* ---------- datas (sempre no fuso do aparelho, formato AAAA-MM-DD) ---------- */
export function hojeISO() { return isoDe(new Date()); }
export function isoDe(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
export function deISO(s) { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d); }
export function somaDias(iso, n) { const d = deISO(iso); d.setDate(d.getDate() + n); return isoDe(d); }
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export function dataBonita(iso, comDia = true) {
  const d = deISO(iso);
  const txt = String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
  return comDia ? DIAS[d.getDay()] + ", " + txt : txt;
}
export function diaSemana(iso) { return DIAS[deISO(iso).getDay()]; }

/* ---------- dinheiro e telefone ---------- */
/* 👁 olho do topo: esconde todos os valores da tela (para usar o notebook com gente por perto). Fica lembrado neste aparelho. */
export const OCULTO = (() => { try { return localStorage.getItem("ocultarValores") === "1"; } catch (e) { return false; } })();
export const MASCARA = "R$ •••••";
export const moedaSempre = (n) => (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });   // tabela de preços (pública)
export const moeda = (n) => OCULTO ? MASCARA : moedaSempre(n);
export function lerValor(txt) {
  const s = String(txt ?? "").replace(/[^\d,.-]/g, "");
  if (!s) return 0;
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
  return isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
export function mascaraTel(input) {
  input.addEventListener("input", () => {
    const d = input.value.replace(/\D/g, "").slice(0, 11);
    let v = d;
    if (d.length > 2) v = "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length > 7) v = "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    input.value = v;
  });
}
export const soDigitos = (s) => String(s ?? "").replace(/\D/g, "");
export function linkWhats(tel, texto) {
  let d = soDigitos(tel);
  if (!d) return "";
  if (d.length <= 11) d = "55" + d;
  return "https://wa.me/" + d + (texto ? "?text=" + encodeURIComponent(texto) : "");
}
export const numeroCliente = (n) => "nº " + String(n || 0).padStart(3, "0");
export const primeiroNome = (nome) => String(nome || "").trim().split(/\s+/)[0] || "";

/* ---------- avisos rápidos ---------- */
export function aviso(texto, erro = false) {
  let el = document.getElementById("avisoFlutuante");
  if (!el) { el = document.createElement("div"); el.id = "avisoFlutuante"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = texto;
  el.className = "aviso-flutuante mostrar" + (erro ? " erro" : "");
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.className = "aviso-flutuante"; }, 3200);
}
export function erroBanco(e) {
  console.error(e && e.code);
  if (e && e.code === "permission-denied") return "Você não tem permissão para isso.";
  if (e && e.code === "unavailable") return "Sem conexão. Confira a internet e tente de novo.";
  return "Não foi possível salvar. Tente de novo.";
}

/* Preenche um <select> a partir de uma lista. */
export function opcoes(select, lista, vazio) {
  select.innerHTML = (vazio ? '<option value="">' + esc(vazio) + "</option>" : "") +
    lista.map((o) => '<option value="' + esc(o) + '">' + esc(o) + "</option>").join("");
}
