/* "Errei, quero apagar": a recepção (Michelle) apaga o que ELA lançou nas últimas 24 horas.
   O que é restrito (serviço, salário...) some da lista dela depois de salvo; por isso este aparelho guarda
   uma anotação do que ela lançou escondido, só para poder desfazer. Depois de 24h a anotação some
   e só a Bia, a consultoria ou o Roberto apagam. */
import { doc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, esc, moeda, aviso, erroBanco } from "./comum.js?v=202612112022";

const CHAVE = "lancadosEscondidos";
export const JANELA_MS = 24 * 60 * 60 * 1000;

/* foi lançado por esta pessoa há menos de 24h? (sem data ainda = acabou de salvar) */
export function meuRecente(x, user) {
  if (!x || x.criadoPor !== user.uid) return false;
  const t = x.criadoEm && x.criadoEm.toMillis ? x.criadoEm.toMillis() : Date.now();
  return Date.now() - t < JANELA_MS - 5 * 60 * 1000;   // 5 min de folga para o relógio do aparelho
}

function ler() {
  try { return (JSON.parse(localStorage.getItem(CHAVE) || "[]") || []).filter((i) => Date.now() - i.em < JANELA_MS - 5 * 60 * 1000); }
  catch (e) { return []; }
}
function gravar(l) { try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch (e) { /* sem espaço: segue */ } }

/* anota um lançamento escondido que acabou de ser feito por esta pessoa */
export function anotarEscondido(col, id, uid, texto, valor) {
  const l = ler(); l.unshift({ col, id, uid, texto, valor, em: Date.now() }); gravar(l.slice(0, 50)); desenhar();
}

let caixa = null, uidAtual = "";
function desenhar() {
  if (!caixa) return;
  const l = ler().filter((i) => i.uid === uidAtual);
  caixa.hidden = !l.length;
  caixa.innerHTML = '<p class="rotulo">🔒 Você lançou e não aparece para você (dá para apagar até 24h depois)</p>' +
    l.map((i) => '<div class="item"><span class="item-corpo"><b>' + esc(i.texto) + "</b><small>" +
      new Date(i.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + "</small></span>" +
      '<span class="item-acoes"><b class="valor">' + moeda(i.valor) + '</b><button type="button" class="link" data-apagar-esc="' + esc(i.col + "/" + i.id) + '">Apagar</button></span></div>').join("");
}

/* mostra a caixa (só para a recepção) dentro do elemento indicado */
export function caixaEscondidos(el, user) {
  caixa = el; uidAtual = user.uid; desenhar();
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-apagar-esc]"); if (!b) return;
    const [col, id] = b.dataset.apagarEsc.split("/");
    const item = ler().find((i) => i.col === col && i.id === id);
    if (!item || !confirm("Apagar “" + item.texto + "” (" + moeda(item.valor) + ")?")) return;
    try { await deleteDoc(doc(db, col, id)); aviso("Apagado."); }
    catch (err) { aviso(/permission|permiss/i.test(String(err && err.code || err)) ? "Passou de 24h: peça para a Bia apagar." : erroBanco(err), true); }
    gravar(ler().filter((i) => !(i.col === col && i.id === id))); desenhar();
  });
}
