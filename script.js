/* Espaço Terapêutico Bia Barros: menu, links de WhatsApp com mensagem pronta e formulário de contato.
   O formulário não guarda nada: só monta a mensagem e abre o WhatsApp do Espaço. */
(function () {
  var WHATSAPP = "5522996134616";

  function linkWa(texto) {
    return "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(texto);
  }

  // menu do celular
  var btn = document.getElementById("menuBtn");
  var menu = document.getElementById("menu");
  btn.addEventListener("click", function () {
    var aberto = menu.classList.toggle("aberto");
    btn.setAttribute("aria-expanded", aberto ? "true" : "false");
  });
  menu.addEventListener("click", function (e) {
    if (e.target.tagName === "A") { menu.classList.remove("aberto"); btn.setAttribute("aria-expanded", "false"); }
  });

  // botões com mensagem pronta (data-wa)
  document.querySelectorAll("[data-wa]").forEach(function (a) {
    a.href = linkWa(a.getAttribute("data-wa"));
    a.target = "_blank";
    a.rel = "noopener";
  });

  // máscara do WhatsApp
  var form = document.getElementById("formContato");
  var campoWa = form.elements.whats;
  campoWa.addEventListener("input", function () {
    var d = campoWa.value.replace(/\D/g, "").slice(0, 11);
    var v = d;
    if (d.length > 2) v = "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length > 7) v = "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    campoWa.value = v;
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var erro = document.getElementById("erroForm");
    var nome = form.elements.nome.value.trim();
    var tel = campoWa.value.replace(/\D/g, "");
    var assunto = form.elements.assunto.value;
    var msg = form.elements.msg.value.trim();
    if (nome.length < 2) { erro.textContent = "Escreva o seu nome."; form.elements.nome.focus(); return; }
    if (tel.length < 10) { erro.textContent = "Confira o seu WhatsApp com DDD."; campoWa.focus(); return; }
    if (!assunto) { erro.textContent = "Escolha o que você procura."; form.elements.assunto.focus(); return; }
    erro.textContent = "";
    var texto = "Olá, vim pelo site do Espaço Terapêutico Bia Barros.\n" +
      "Nome: " + nome + "\n" +
      "WhatsApp: " + campoWa.value + "\n" +
      "Procuro: " + assunto + (msg ? "\nMensagem: " + msg : "");
    window.open(linkWa(texto), "_blank", "noopener");
  });

  document.getElementById("ano").textContent = new Date().getFullYear();
})();
