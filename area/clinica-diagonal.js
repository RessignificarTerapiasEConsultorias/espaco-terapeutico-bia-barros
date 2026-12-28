/* Gráficos na diagonal da Clínica Automatizada (clinica.js e tela.js). Só desenham o que recebem.
   sessoes: cada sessão é uma linha inclinada, de como chegou até como saiu. acoes: combinadas e feitas, somando no tempo. */
(function (raiz) {
  "use strict";
  const esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  const dm = function (iso) { return String(iso).slice(8, 10) + "/" + String(iso).slice(5, 7); };
  const nota = function (v) { return String(Math.round(v * 10) / 10).replace(".", ","); };
  const n1 = function (v) { return Math.round(v * 10) / 10; };
  const texto = function (x, y, t, o) { return '<text x="' + n1(x) + '" y="' + n1(y) + '" text-anchor="' + (o.a || "middle") + '" font-size="' + n1(o.t) + '" font-weight="' + (o.p || 400) + '" fill="var(' + (o.c || "--t-suave") + ')">' + esc(t) + "</text>"; };
  const reta = function (a, b, cor, larg, tr) { return '<line x1="' + n1(a[0]) + '" y1="' + n1(a[1]) + '" x2="' + n1(b[0]) + '" y2="' + n1(b[1]) + '" stroke="var(' + cor + ')" stroke-width="' + n1(larg) + '" stroke-linecap="round"' + (tr ? ' stroke-dasharray="' + n1(larg) + " " + n1(larg * 2.6) + '"' : "") + "/>"; };
  const bola = function (p, r, cor) { return '<circle cx="' + n1(p[0]) + '" cy="' + n1(p[1]) + '" r="' + n1(r) + '" fill="var(' + cor + ')" stroke="var(--t-cartao)" stroke-width="' + n1(r * 0.35) + '"/>'; };
  const caixa = function (W, H, rot, g) { return '<svg class="diag" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(rot) + '">' + g + "</svg>"; };
  function quebra(t, cabe) {
    const l = [""]; String(t).split(/\s+/).forEach(function (p) { const u = l[l.length - 1]; if (!u || (u + " " + p).length <= cabe) l[l.length - 1] = u ? u + " " + p : p; else l.push(p); });
    const r = l.slice(0, 2).map(function (x) { return x.length > cabe ? x.slice(0, cabe - 1) + "…" : x; }); if (l.length > 2 && !/…$/.test(r[1])) r[1] = r[1].slice(0, cabe - 1) + "…"; return r;
  }

  /* l: [{ n, data, tema, antes, depois }]; o: { w, h, f (letra), tema } */
  function sessoes(l, o) {
    const W = o.w, H = o.h, f = o.f, E = f * 2, V = (W - E - f * 0.6) / Math.max(1, l.length), temas = o.tema && V > f * 7, T = f * 2, B = f * (temas ? 5.6 : 3.2), y = function (v) { return T + (1 - v / 10) * (H - T - B); };
    const cheio = V > f * 3.4, cada = Math.max(1, Math.ceil(f * 3 / V)), r = Math.min(f * 0.5, V * 0.16), grosso = Math.min(f * 0.42, V * 0.13);
    let g = "", ant = null;
    [0, 5, 10].forEach(function (v) { g += '<line x1="' + E + '" x2="' + W + '" y1="' + n1(y(v)) + '" y2="' + n1(y(v)) + '" stroke="var(--t-linha)"/>' + texto(E - f * 0.6, y(v) + f * 0.32, v, { a: "end", t: f * 0.85 }); });
    const volta = [], corpo = l.map(function (s, i) {
      const x = E + V * i, a = s.antes == null ? null : [x + V * 0.2, y(s.antes)], b = s.depois == null ? null : [x + V * 0.8, y(s.depois)], ini = a || b; let h = "";
      if (ant && ini) volta.push(reta(ant, ini, "--t-suave", Math.max(1.4, grosso * 0.4), true));
      if (a && b) h += reta(a, b, s.depois > s.antes ? "--t-ok" : s.depois < s.antes ? "--t-erro" : "--t-suave", grosso);
      if (a) h += bola(a, r, "--t-suave") + (cheio ? texto(a[0], a[1] + (b && s.depois < s.antes ? -f * 0.85 : f * 1.55), nota(s.antes), { t: f * 1.15, p: 700 }) : "");
      if (b) h += bola(b, r, "--t-ouro-bruto") + (cheio ? texto(b[0], b[1] + (a && s.depois < s.antes ? f * 1.55 : -f * 0.85), nota(s.depois), { t: f * 1.15, p: 700, c: "--t-ouro" }) : "");
      if (!ini) h += texto(x + V / 2, y(5) - f * 0.5, cheio ? "sem nota" : "–", { t: f * 0.8 });
      if (i % cada === 0 || i === l.length - 1 && i % cada > cada / 2) h += texto(x + V / 2, H - B + f * 1.6, (V > f * 5 ? "Sessão " : "S") + s.n, { t: f, p: 700, c: "--t-titulo" }) + texto(x + V / 2, H - B + f * 2.8, dm(s.data), { t: f * 0.85 });
      if (temas && s.tema) quebra(s.tema, Math.floor(V / (f * 0.52))).forEach(function (t, k) { h += texto(x + V / 2, H - B + f * (4.1 + k * 1.1), t, { t: f * 0.88, c: "--t-texto" }); });
      if (ini) ant = b || a;
      return '<g class="tl-jc" style="animation-delay:' + Math.min(i * 0.12, 1.6) + 's">' + h + "</g>";
    }).join("");
    return caixa(W, H, "Como chegou e como saiu de cada sessão", g + volta.join("") + corpo);
  }

  /* soma: [{ data, comb, feitas }] em ordem; vem de somar() */
  function acoes(p, o) {
    const W = o.w, H = o.h, f = o.f, E = f * 2, D = f * 8.6, T = f * 1.4, B = f * 2.2, topo = Math.max(1, p[p.length - 1].comb), y = function (v) { return T + (1 - v / topo) * (H - T - B); }, x = function (i) { return E + f + i * (W - E - D - f) / Math.max(1, p.length - 1); };
    let g = ""; const passo = Math.max(1, Math.ceil(topo / 5));
    for (let v = 0; v <= topo; v += passo) g += '<line x1="' + E + '" x2="' + n1(W - D + f) + '" y1="' + n1(y(v)) + '" y2="' + n1(y(v)) + '" stroke="var(--t-linha)"/>' + texto(E - f * 0.6, y(v) + f * 0.32, v, { a: "end", t: f * 0.85 });
    const linha = function (k, cor, larg) { const q = p.map(function (e, i) { return [x(i), y(e[k])]; }); return '<polyline fill="none" stroke="var(' + cor + ')" stroke-width="' + n1(larg) + '" stroke-linejoin="round" stroke-linecap="round" points="' + q.map(function (z) { return n1(z[0]) + "," + n1(z[1]); }).join(" ") + '"/>' + q.map(function (z) { return bola(z, f * 0.36, cor); }).join(""); };
    const u = p[p.length - 1], m = p.length - 1, yc = y(u.comb), yf = u.comb === u.feitas ? yc + f * 1.3 : Math.max(y(u.feitas), yc + f * 1.3);
    g += '<polygon fill="var(--t-ok)" opacity=".13" points="' + p.map(function (e, i) { return n1(x(i)) + "," + n1(y(e.feitas)); }).join(" ") + " " + n1(x(m)) + "," + n1(y(0)) + " " + n1(x(0)) + "," + n1(y(0)) + '"/>';
    g += linha("comb", "--t-ouro-bruto", f * 0.24) + linha("feitas", "--t-ok", f * 0.36);
    g += texto(x(m) + f * 0.9, yc + f * 0.35, u.comb + (u.comb === 1 ? " combinada" : " combinadas"), { a: "start", t: f, p: 700, c: "--t-ouro" }) + texto(x(m) + f * 0.9, yf + f * 0.35, u.feitas + (u.feitas === 1 ? " feita" : " feitas"), { a: "start", t: f, p: 700, c: "--t-ok" });
    p.forEach(function (e, i) { g += texto(x(i), H - f * 0.5, e.inicio ? "início" : dm(e.data), { t: f * 0.85 }); });
    return caixa(W, H, u.feitas + " de " + u.comb + " ações feitas", g);
  }
  /* acs: [{ criada, feita }] (datas; feita vazia = em aberto) */
  function somar(acs, hoje) {
    const dias = []; acs.forEach(function (a) { [a.criada, a.feita].forEach(function (d) { if (d && dias.indexOf(d) < 0) dias.push(d); }); }); if (dias.indexOf(hoje) < 0) dias.push(hoje); dias.sort();
    const p = dias.map(function (d) { return { data: d, comb: acs.filter(function (a) { return a.criada <= d; }).length, feitas: acs.filter(function (a) { return a.feita && a.feita <= d; }).length }; });
    return p.length > 7 ? p.slice(-8) : [{ inicio: true, data: "", comb: 0, feitas: 0 }].concat(p);
  }
  raiz.Diagonal = { sessoes: sessoes, acoes: acoes, somar: somar };
})(window);
