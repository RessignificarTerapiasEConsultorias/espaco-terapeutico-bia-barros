/* Segurança da sessão, usada em todas as telas da área restrita.
   - O login vale no máximo 12 horas.
   - Trocar a senha ou tocar em "Sair de todos os aparelhos" derruba os outros aparelhos
     (campo sessaoMinimaEm em usuarios/{uid}). As regras do banco aplicam o mesmo bloqueio. */
import { signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const SESSAO_MAX_HORAS = 12;
const FOLGA_S = 60;

/* Confere a sessão. Devolve { ok, motivo, papel, senhaDefinida }. */
export async function verificarSessao(auth, db, user) {
  let tok;
  try { tok = await user.getIdTokenResult(true); }       // força renovar: falha se a senha mudou em outro aparelho
  catch (e) { return { ok: false, motivo: "Sua senha foi trocada ou a sessão foi encerrada. Entre de novo." }; }
  const entrou = Number(tok.claims.auth_time || 0);
  if (Date.now() / 1000 - entrou > SESSAO_MAX_HORAS * 3600) return { ok: false, motivo: "Por segurança, o acesso vale por " + SESSAO_MAX_HORAS + " horas. Entre de novo." };
  let u = null;
  try { const d = await getDoc(doc(db, "usuarios", user.uid)); u = d.exists() ? d.data() : null; } catch (e) { /* sem leitura: trata como sem senha definida */ }
  if (u && u.sessaoMinimaEm && entrou < u.sessaoMinimaEm.toMillis() / 1000 - FOLGA_S)
    return { ok: false, motivo: "A senha foi trocada ou alguém tocou em “Sair de todos os aparelhos”. Entre de novo." };
  return { ok: true, papel: tok.claims.papel || "pendente", senhaDefinida: !!(u && u.senhaDefinida === true) };
}

/* Encerra a sessão deste aparelho guardando o motivo para mostrar na tela de login. */
export async function encerrar(auth, motivo) {
  try { if (motivo) sessionStorage.setItem("motivoSaida", motivo); } catch (e) {}
  try { await signOut(auth); } catch (e) {}
}
export function motivoSaida() {
  try { const m = sessionStorage.getItem("motivoSaida"); sessionStorage.removeItem("motivoSaida"); return m || ""; } catch (e) { return ""; }
}

/* Marca a senha como criada e derruba os outros aparelhos (chamar logo depois de trocar a senha). */
export function marcarSenhaNova(db, uid) {
  return setDoc(doc(db, "usuarios", uid), { senhaDefinida: true, senhaDefinidaEm: serverTimestamp(), sessaoMinimaEm: serverTimestamp() }, { merge: true });
}

/* "Sair de todos os aparelhos": invalida todas as sessões, inclusive esta. */
export async function sairDeTodos(auth, db) {
  const user = auth.currentUser; if (!user) return;
  await setDoc(doc(db, "usuarios", user.uid), { sessaoMinimaEm: serverTimestamp() }, { merge: true });
  await encerrar(auth, "Você saiu de todos os aparelhos. Entre de novo.");
}

/* Reconfere a sessão de tempos em tempos enquanto a página fica aberta. */
export function vigiarSessao(auth, db, aoCair) {
  setInterval(async () => {
    const user = auth.currentUser; if (!user) return;
    const r = await verificarSessao(auth, db, user);
    if (!r.ok) { await encerrar(auth, r.motivo); aoCair(r.motivo); }
  }, 5 * 60 * 1000);
}
