/* Tela do cliente: recebe a cena da tela da sessão (clinica.js) e desenha. Nada é guardado aqui. */
(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); };
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var lista = function (l, max) { return "<ul>" + l.slice(0, max).map(function (a) { var s = [a.q, a.p].filter(Boolean).join(" · "); return "<li>" + esc(a.t) + (s ? "<small>" + esc(s) + "</small>" : "") + "</li>"; }).join("") + "</ul>" + (l.length > max ? '<p class="sub">e mais ' + (l.length - max) + "</p>" : ""); };
  var capa = function (t, s) { return '<div class="capa"><h2>' + t + "</h2><p>" + s + "</p></div>"; };
  var CENAS = {
    espera: function () { return ["", capa("Espaço Bia Barros", "Já vamos começar")]; },
    capa: function (d) { return ["", capa("Que bom ter você aqui, " + esc(d.nome), "Educar, acolher, incluir e transformar.")]; },
    sessoes: function (d) { var tem = d.sessoes.some(function (s) { return s.antes !== null || s.depois !== null; }); return ["O caminho, sessão a sessão", tem ? "<div>" + Diagonal.sessoes(d.sessoes, { w: 1200, h: 520, f: 19, tema: true }) + '<p class="leg"><span>Como chegou</span><span>Como saiu</span></p></div>' : capa("Este é o começo", "A cada sessão, o caminho aparece aqui.")]; },
    acoes: function (d) { if (!d.soma) return ["O que combinamos", capa("Vamos combinar o próximo passo", "")]; return ["O que combinamos", '<div class="duas"><div>' + Diagonal.acoes(d.soma, { w: 760, h: 470, f: 19 }) + "</div><div>" + (d.abertas.length ? '<p class="sub">Para fazer</p>' + lista(d.abertas, 4) : '<p class="sub">Tudo feito 💚</p>') + (d.feitas.length ? '<p class="sub">Já feitas</p><ul>' + d.feitas.slice(0, 3).map(function (a) { return '<li class="ok">' + esc(a.t) + "</li>"; }).join("") + "</ul>" : "") + "</div></div>"]; },
    objetivos: function (d) { return ["Onde queremos chegar", d.objetivos.length ? '<ul class="obj">' + d.objetivos.slice(0, 7).map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") + "</ul>" : capa("Onde queremos chegar?", "Vamos escrever juntos.")]; },
    resumo: function (d) { return [d.tema || "A sessão de hoje", '<div class="duas' + (d.abertas.length ? "" : " so") + '"><p class="res">' + esc(d.resumo || "Daqui a pouco, o resumo de hoje aparece aqui.") + "</p>" + (d.abertas.length ? '<div><p class="sub">Combinado para a próxima</p>' + lista(d.abertas, 4) + "</div>" : "") + "</div>"]; }
  };
  var ultimo = "";
  function desenhar(d) {
    var marca = JSON.stringify(d); if (marca === ultimo) return; ultimo = marca;
    var c = (CENAS[d.cena] || CENAS.espera)(d); document.body.dataset.cena = d.cena; $("tit").textContent = c[0]; $("cena").innerHTML = c[1]; $("quem").textContent = c[0] ? d.nome || "" : ""; $("pe").textContent = d.pe || "";
    document.title = d.titulo || "Tela da sessão · Espaço Bia Barros";
  }
  desenhar({ cena: "espera" });
  if ("BroadcastChannel" in window) { var canal = new BroadcastChannel("clinica-tela"); canal.onmessage = function (e) { if (e.data && e.data.cena) desenhar(e.data); }; canal.postMessage({ pronta: true }); }
  $("cheia").addEventListener("click", function () { try { document.documentElement.requestFullscreen(); } catch (e) {} });
})();
