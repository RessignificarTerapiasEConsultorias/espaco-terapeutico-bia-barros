/* Preços da gráfica: a Bia (e a consultoria) mudam o cardápio sem mexer em código.
   Fica em config/precosGrafica { grupos: [{ grupo, itens: [{ nome, valor }] }] }. Sem o documento, Vendas usa a lista de fábrica (listas.js). */
import { db, $, esc, exigirAcesso, lerValor, aviso, erroBanco } from "./comum.js?v=202612180422";
import { PRECOS_GRAFICA } from "./listas.js?v=202612180422";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const { user } = await exigirAcesso(["admin", "consultor"], "Preços da gráfica");
let grupos = JSON.parse(JSON.stringify(PRECOS_GRAFICA));
// no banco cada item é { nome, valor } (o Firestore não guarda lista dentro de lista)
try { const s = await getDoc(doc(db, "config", "precosGrafica")); if (s.exists() && Array.isArray(s.data().grupos)) grupos = s.data().grupos.map((g) => ({ grupo: g.grupo, itens: (g.itens || []).map((i) => [i.nome, Number(i.valor) || 0]) })); } catch (e) { /* usa a de fábrica */ }

const reais = (v) => (Number(v) || 0).toFixed(2).replace(".", ",");
function desenhar() {
  $("grupos").innerHTML = grupos.map((g, gi) => '<section class="painel-caixa precos-g" data-g="' + gi + '"><h2>' + esc(g.grupo) + "</h2>" +
    g.itens.map(([n, v], ii) => '<div class="preco-l" data-i="' + ii + '"><input class="p-nome" value="' + esc(n) + '" maxlength="80" aria-label="Nome do item">' +
      '<label class="p-val">R$ <input class="p-v" inputmode="decimal" value="' + (v ? reais(v) : "") + '" placeholder="na hora" aria-label="Valor"></label>' +
      '<button type="button" class="link p-x" aria-label="Tirar item">Tirar</button></div>').join("") +
    '<button type="button" class="btn contorno peq p-add">+ Item neste grupo</button></section>').join("");
}
function ler() {
  document.querySelectorAll(".precos-g").forEach((sec) => {
    const g = grupos[+sec.dataset.g];
    g.itens = [...sec.querySelectorAll(".preco-l")].map((l) => [l.querySelector(".p-nome").value.trim(), lerValor(l.querySelector(".p-v").value)]).filter(([n]) => n);
  });
}
$("grupos").addEventListener("click", (e) => {
  const sec = e.target.closest(".precos-g"); if (!sec) return;
  if (e.target.closest(".p-add")) { ler(); grupos[+sec.dataset.g].itens.push(["", 0]); desenhar(); const ns = document.querySelectorAll('.precos-g[data-g="' + sec.dataset.g + '"] .p-nome'); ns[ns.length - 1].focus(); }
  if (e.target.closest(".p-x")) { const l = e.target.closest(".preco-l"); ler(); grupos[+sec.dataset.g].itens.splice(+l.dataset.i, 1); desenhar(); }
});
$("salvar").addEventListener("click", async () => {
  ler(); $("msg").textContent = "";
  const b = $("salvar"); b.disabled = true;
  try {
    await setDoc(doc(db, "config", "precosGrafica"), { grupos: grupos.map((g) => ({ grupo: g.grupo, itens: g.itens.map(([nome, valor]) => ({ nome, valor: Number(valor) || 0 })) })), atualizadoEm: serverTimestamp(), atualizadoPorEmail: user.email });
    aviso("Preços salvos. O cardápio de Vendas já mudou.");
  } catch (err) { $("msg").textContent = erroBanco(err); }
  finally { b.disabled = false; }
});
$("restaurar").addEventListener("click", () => {
  if (!confirm("Voltar todos os itens e valores para a lista de fábrica? (Só vale depois de tocar em Salvar preços.)")) return;
  grupos = JSON.parse(JSON.stringify(PRECOS_GRAFICA)); desenhar();
});
desenhar();
