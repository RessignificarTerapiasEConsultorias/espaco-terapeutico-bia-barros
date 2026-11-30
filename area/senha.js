/* Regras de senha usadas em todas as telas da área restrita. */
export function validarSenhaNova(nova, confirma, atual) {
  if (!nova || nova.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (!/[A-Za-zÀ-ÿ]/.test(nova) || !/\d/.test(nova)) return "Use letras e números na senha.";
  if (nova !== confirma) return "As duas senhas não são iguais. Digite de novo.";
  if (atual && nova === atual) return "A nova senha não pode ser igual à senha atual.";
  return "";
}

export function traduzirErro(code) {
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(code))
    return "E-mail ou senha incorretos.";
  if (code === "auth/too-many-requests") return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (code === "auth/network-request-failed") return "Sem conexão. Confira a internet e tente de novo.";
  if (code === "auth/weak-password") return "Senha fraca. Use pelo menos 8 caracteres, com letras e números.";
  if (code === "auth/expired-action-code" || code === "auth/invalid-action-code") return "Este link expirou ou já foi usado. Peça um novo em “Esqueci a senha”.";
  if (code === "auth/requires-recent-login") return "Por segurança, saia e entre de novo antes de trocar a senha.";
  return "Não foi possível concluir agora. Tente de novo.";
}

/* Liga o botão de mostrar/ocultar senha. */
export function olhinhos(raiz) {
  raiz.querySelectorAll("[data-ver]").forEach((b) => {
    b.addEventListener("click", () => {
      const i = document.getElementById(b.getAttribute("data-ver"));
      const ver = i.type === "password";
      i.type = ver ? "text" : "password";
      b.textContent = ver ? "Ocultar" : "Mostrar";
    });
  });
}
