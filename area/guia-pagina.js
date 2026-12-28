/* Guia do sistema: todas as trilhas e roteiros da orientação guiada, com ✓ no que a pessoa já fez (neste aparelho).
   Tocar num roteiro leva para a tela dele já com o guia ligado (pagina.html?guia=ID). */
import { $, esc, exigirAcesso } from "./comum.js?v=202612281809";

const { papel } = await exigirAcesso(["admin", "consultor", "recepcao", "financeiro", "pendente", "consulta"], "Guia do sistema");
const TRILHAS = [
  ["🌱", "Primeiros passos", "Para o primeiro dia: entrar, conhecer a tela inicial, andar pelo sistema e pedir ajuda.",
    [["pp-entrar", "./"], ["pp-senha", "./"], ["pp-meudia", "./"], ["pp-andar", "./"], ["pp-olho", "./"], ["pp-ajuda", "./"], ["pp-sair", "./"]]],
  ["👥", "Clientes", "Cadastrar, achar e cuidar do cadastro.", [["cli-novo", "clientes.html"], ["cli-achar", "clientes.html"], ["cli-aniv", "clientes.html"]]],
  ["📅", "Agenda", "Marcar, confirmar, lembrar e acompanhar o dia.",
    [["ag-novo", "agenda.html"], ["ag-senior", "agenda.html"], ["ag-dia", "agenda.html"], ["ag-lembretes", "agenda.html"], ["ag-remarcar", "agenda.html"]]],
  ["🌿", "Clínica Automatizada", "Fichas, sessões, evolução e videochamada. Só a Bia vê.",
    [["cl-comecar", "clinica.html"], ["cl-ficha", "clinica.html"], ["cl-sessao", "clinica.html"], ["cl-online", "clinica.html"], ["cl-projetar", "clinica.html"], ["cl-evolucao", "clinica.html"]]],
  ["🖨️", "Gráfica e vendas", "Vender no balcão, corrigir e fazer recibo.", [["vd-nova", "vendas.html"], ["vd-editar", "vendas.html"], ["vd-relatorio", "vendas.html"], ["rc", "recibo.html"]]],
  ["💰", "Financeiro", "Lançar, pagar, receber e entender o resultado.",
    [["dre-mapa", "dre.html"], ["dre-lancar", "dre.html"], ["dre-pr", "dre.html"], ["dre-pl", "dre.html"], ["dre-ler", "dre.html"], ["dre-plano", "dre.html"], ["casa-mapa", "dre.html?livro=casa"]]],
  ["📝", "Cobranças e contratos", "Planos de pagamento e contrato assinado no celular.", [["cob-plano", "cobrancas.html"], ["cob-dia", "cobrancas.html"], ["ct-novo", "contratos.html"]]],
  ["⚙️", "Ajustes", "As configurações do sistema.", [["pr-precos", "precos.html"]]]
];
const R = {}; (window.GUIA_ROTEIROS || []).forEach((r) => { R[r.id] = r; });
const feitos = (window.GUIA_FEITOS ? window.GUIA_FEITOS() : []);
const pode = (id) => R[id] && (!R[id].papeis || R[id].papeis.includes(papel));
const link = (pg, id) => pg + (pg.includes("?") ? "&" : "?") + "guia=" + id;
let total = 0, ok = 0, proximo = null;
$("trilhas").innerHTML = TRILHAS.map(([ic, nome, sub, itens]) => {
  const meus = itens.filter(([id]) => pode(id)); if (!meus.length) return "";
  const f = meus.filter(([id]) => feitos.includes(id)).length; total += meus.length; ok += f;
  meus.forEach(([id, pg]) => { if (!proximo && !feitos.includes(id)) proximo = link(pg, id); });
  return '<section class="painel-caixa trilha"><h2>' + ic + " " + esc(nome) + '</h2><p class="ajuda">' + esc(sub) + "</p>" +
    '<div class="tr-prog"><i style="width:' + Math.round(f / meus.length * 100) + '%"></i></div><p class="ajuda tr-n">' + f + " de " + meus.length + " feitos</p>" +
    meus.map(([id, pg]) => { const r = R[id], fe = feitos.includes(id);
      return '<a class="tr-rot' + (fe ? " feito" : "") + '" href="' + esc(link(pg, id)) + '"><span class="tr-ic">' + (fe ? "✅" : r.i) + '</span><span><b>' + esc(r.t) + "</b><small>" + esc(r.s || "") + '</small></span><span class="tr-ir">' + (fe ? "Rever" : "Começar") + " →</span></a>"; }).join("") + "</section>";
}).join("");
$("resumo").innerHTML = "Todos os roteiros, por assunto. Toque em um e eu te levo até a tela certa e mostro passo a passo. <b>Você já fez " + ok + " de " + total + ".</b>";
if (proximo) $("continuar").href = proximo; else { $("continuar").textContent = "✓ Tudo feito!"; $("continuar").removeAttribute("href"); }
$("consultoria").href = "https://wa.me/558192864351?text=" + encodeURIComponent("Olá, Maurício! Estou no sistema do Espaço Bia Barros e fiquei com uma dúvida no Guia do sistema.");
