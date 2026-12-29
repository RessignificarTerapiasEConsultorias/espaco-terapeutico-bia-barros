/* Aniversários dos clientes (campo "Data de nascimento" do cadastro).
   Aparecem na Agenda, no Painel e na lista de Clientes, com o botão de mandar os parabéns pelo WhatsApp.
   Na Google Agenda da Bia, o robô (apps-script/Codigo.gs, aniversarios_) cria um evento de dia inteiro todo ano. */
// sem importar comum.js: este módulo também é usado no Painel (area.js), que inicia o Firebase por conta própria
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hojeISO = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const numeroCliente = (n) => "nº " + String(n || 0).padStart(3, "0");
const primeiroNome = (nome) => String(nome || "").trim().split(/\s+/)[0] || "";
function linkWhats(tel, texto) {
  let d = String(tel || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.length <= 11) d = "55" + d;
  return "https://wa.me/" + d + (texto ? "?text=" + encodeURIComponent(texto) : "");
}

/* dias até o próximo aniversário (0 = hoje); 29/02 conta em 28/02 nos anos que não são bissextos */
export function diasAte(nasc, hoje = hojeISO()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nasc || "")) return null;
  const [a, m, d] = hoje.split("-").map(Number);
  const mes = +nasc.slice(5, 7), dia = +nasc.slice(8, 10);
  const naData = (ano) => { const ult = new Date(ano, mes, 0).getDate(); return new Date(ano, mes - 1, Math.min(dia, ult)); };
  const h = new Date(a, m - 1, d);
  let p = naData(a); if (p < h) p = naData(a + 1);
  return Math.round((p - h) / 864e5);
}

/* idade que a pessoa faz (ou fez) no aniversário deste período */
export function idadeQueFaz(nasc, hoje = hojeISO()) {
  const n = diasAte(nasc, hoje); if (n === null) return null;
  const alvo = new Date(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10) + n);
  return alvo.getFullYear() - +nasc.slice(0, 4);
}

export function idadeHoje(nasc, hoje = hojeISO()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nasc || "")) return null;
  let i = +hoje.slice(0, 4) - +nasc.slice(0, 4);
  if (hoje.slice(5) < nasc.slice(5)) i--;
  return i;
}

export function mensagemParabens(c) {
  const resp = (c.responsavel || "").trim();
  const texto = resp
    ? "Olá, " + primeiroNome(resp) + "! Hoje é aniversário de " + primeiroNome(c.nome) + " e toda a equipe do Espaço Terapêutico Bia Barros deseja um dia muito feliz, cheio de carinho! 🎉💚"
    : "Olá, " + primeiroNome(c.nome) + "! Hoje é o seu aniversário e toda a equipe do Espaço Terapêutico Bia Barros deseja um dia muito feliz, cheio de saúde e alegria! 🎉💚";
  return linkWhats(c.whatsapp, texto);
}

/* clientes que fazem aniversário nos próximos `dias` dias (0 = só hoje), do mais próximo ao mais distante */
export function aniversariantes(clientes, dias = 7, hoje = hojeISO()) {
  return clientes.map((c) => ({ c, n: diasAte(c.nascimento, hoje) }))
    .filter((x) => x.n !== null && x.n <= dias && x.c.status !== "Não seguiu" && !x.c.excluido)
    .sort((a, b) => a.n - b.n || (a.c.nome || "").localeCompare(b.c.nome || "", "pt-BR"));
}

export const quando = (n) => n === 0 ? "é hoje! 🎉" : n === 1 ? "é amanhã" : "faltam " + n + " dias";

/* caixa "🎂 Aniversários" (some quando não há ninguém no período) */
/* ref = a data a partir da qual conta (padrão: hoje). Na Agenda, é o dia que a pessoa está vendo. */
export function desenharAniversarios(el, clientes, dias = 7, ref = hojeISO()) {
  if (!el) return;
  const ehHoje = ref === hojeISO();
  const l = aniversariantes(clientes, dias, ref);
  el.hidden = !l.length;
  if (!l.length) { el.innerHTML = ""; return; }
  const hoje = l.filter((x) => x.n === 0).length;
  const dm = ref.slice(8, 10) + "/" + ref.slice(5, 7);
  // contando de outro dia (Agenda em outra data): "3 dias depois de 04/01", não "faltam"
  const quandoRef = (n) => ehHoje ? quando(n) : n === 0 ? "no dia " + dm : n === 1 ? "1 dia depois de " + dm : n + " dias depois de " + dm;
  el.innerHTML = '<p class="aniv-titulo">🎂 Aniversários ' + (ehHoje ? (hoje ? "· <b>" + hoje + " hoje</b>" : "· contagem regressiva dos próximos " + dias + " dias")
      : "· a partir de " + dm + " (o dia que você está vendo) · " + (hoje ? "<b>" + hoje + " no dia</b>" : "próximos " + dias + " dias")) + "</p>" +
    l.map(({ c, n }) => {
      const wa = n === 0 && ehHoje && c.whatsapp ? mensagemParabens(c) : "";
      const idade = idadeQueFaz(c.nascimento, ref);
      return '<div class="aniv-item' + (n === 0 ? " hoje" : "") + '"><span class="aniv-cont' + (n <= 7 ? " perto" : "") + '">' + (n === 0 ? "🎂<small>" + (ehHoje ? "hoje" : "no dia") + "</small>" : n + "<small>" + (n === 1 ? "dia" : "dias") + "</small>") + "</span><span><b>" + esc(c.nome) + "</b> <small>" +
        esc([numeroCliente(c.numero), idade ? "faz " + idade + " anos" : "", c.nascimento.slice(8, 10) + "/" + c.nascimento.slice(5, 7), quandoRef(n)].filter(Boolean).join(" · ")) +
        "</small></span>" + (wa ? '<a class="btn peq zap" target="_blank" rel="noopener" href="' + esc(wa) + '">Parabéns no WhatsApp</a>' : "") + "</div>";
    }).join("");
}
