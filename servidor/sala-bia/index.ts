// Sala de sessão do Espaço Bia Barros: videochamada pela Daily, dentro do site dela.
// A Bia cria a sala pela Clínica e manda o link. Quem recebe o link entra sem login.
// Quem é a Bia: o login do sistema dela (Firebase), conferido aqui pela assinatura do Google e pelo papel "admin".
// A sala é privada: só entra quem recebe aqui uma senha de entrada (meeting token), e ela vence junto com a sala.
// Usa a mesma conta da Daily do site principal (segredo DAILY_API_KEY), com salas separadas pelo começo do nome ("b-").
// Publicar com verify_jwt desligado: o convidado não tem login e o login da Bia não é do Supabase.
//
//  {acao:"criar", horas?}          -> Bia: cria a sala e devolve o código
//  {acao:"ver", codigo}            -> quem tem o link: a sala existe? (não emite entrada)
//  {acao:"entrar", codigo, nome}   -> quem tem o link: endereço da sala e a senha de entrada. A Bia entra como dona.
//  {acao:"encerrar", codigo}       -> Bia: apaga a sala
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";

const PROJETO = "espaco-terapeutico-bia-barros", QUEM_ATENDE = "Bia";
const CHAVES = createRemoteJWKSet(new URL(Deno.env.get("FIREBASE_JWKS_URL") || "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const DAILY = (Deno.env.get("DAILY_API_URL") || "https://api.daily.co/v1").replace(/\/+$/, "");
const PREFIXO = "b-";                       // toda sala criada aqui começa assim
const HORAS_PADRAO = 24, HORAS_MAX = 72;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
type Obj = Record<string, any>;
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const chave = () => (Deno.env.get("DAILY_API_KEY") || "").trim();
const codigoValido = (c: string) => /^[A-Za-z0-9]{16,40}$/.test(c);

function codigoNovo(): string {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";   // sem 0/O, 1/l/I: fica mais fácil de ler em voz alta
  const b = crypto.getRandomValues(new Uint8Array(40));
  let s = "";
  for (const x of b) { if (x < letras.length * 4) s += letras[x % letras.length]; if (s.length === 22) break; }
  return s.length === 22 ? s : codigoNovo();
}
function limparNome(n: unknown): string {
  return String(n ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

/* chamada à Daily: devolve o status e o corpo, sem estourar */
async function daily(metodo: string, caminho: string, corpo?: Obj): Promise<{ status: number; ok: boolean; j: Obj }> {
  try {
    const r = await fetch(DAILY + caminho, { method: metodo, headers: { Authorization: "Bearer " + chave(), "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined });
    let j: Obj = {};
    try { j = await r.json(); } catch { /* sem corpo */ }
    return { status: r.status, ok: r.ok, j: j || {} };
  } catch (e) {
    console.log("daily", metodo, caminho, String(e));
    return { status: 0, ok: false, j: { error: "sem-conexao", info: String(e).slice(0, 120) } };
  }
}
const motivoDaily = (r: { status: number; j: Obj }) => String(r.j?.info || r.j?.error || ("resposta " + r.status)).slice(0, 200);

/* é a Bia? Só com o login do sistema dela em dia e o papel de administradora */
async function ehBia(req: Request): Promise<boolean> {
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return false;
  try {
    const { payload } = await jwtVerify(jwt, CHAVES, { issuer: "https://securetoken.google.com/" + PROJETO, audience: PROJETO, algorithms: ["RS256"] });
    return !!payload.sub && payload.papel === "admin";
  } catch { return false; }
}

/* freio simples contra abuso das ações abertas: por endereço de quem chama, por minuto */
const visitas = new Map<string, { n: number; ate: number }>();
function demais(req: Request, limite: number): boolean {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?", agora = Date.now();
  const v = visitas.get(ip);
  if (!v || v.ate < agora) { visitas.set(ip, { n: 1, ate: agora + 60000 }); if (visitas.size > 5000) visitas.clear(); return false; }
  v.n++;
  return v.n > limite;
}

const SEM_CHAVE = { erro: "A videochamada ainda não está ligada.", motivo: "sem_chave" };
const SO_BIA = () => resposta({ erro: "Entre de novo no sistema com o login da Bia.", motivo: "login" }, 401);
/* a sala ainda vale? devolve o vencimento em milissegundos (0 = sem vencimento) ou null se acabou */
function validade(sala: Obj): number | null {
  const exp = Number(sala?.config?.exp) || 0;
  if (exp && exp * 1000 <= Date.now()) return null;
  return exp * 1000;
}

async function criar(req: Request, corpo: Obj) {
  if (!(await ehBia(req))) return SO_BIA();
  if (!chave()) return resposta(SEM_CHAVE, 503);
  const horas = Math.min(HORAS_MAX, Math.max(1, Math.round(Number(corpo.horas)) || HORAS_PADRAO));
  const exp = Math.floor(Date.now() / 1000) + horas * 3600;
  const codigo = codigoNovo();
  const r = await daily("POST", "/rooms", { name: PREFIXO + codigo, privacy: "private", properties: { exp, eject_at_room_exp: true } });
  if (!r.ok || !r.j?.name) {
    console.log("criar", r.status, JSON.stringify(r.j).slice(0, 300));
    if (r.status === 401 || r.status === 403) return resposta({ erro: "A Daily não aceitou a chave. Confira se ela foi copiada inteira.", motivo: "chave_recusada" }, 502);
    return resposta({ erro: "A Daily não criou a sala: " + motivoDaily(r), motivo: "daily" }, 502);
  }
  return resposta({ ok: true, codigo, expira_em: new Date(exp * 1000).toISOString(), horas });
}

async function buscarSala(codigo: string) {
  if (!codigoValido(codigo)) return { erro: resposta({ erro: "Este link não é de uma sala.", motivo: "invalido" }, 400) };
  if (!chave()) return { erro: resposta({ erro: "A sala ainda não está disponível.", motivo: "indisponivel" }, 503) };
  const r = await daily("GET", "/rooms/" + PREFIXO + codigo);
  if (r.status === 404) return { erro: resposta({ erro: "Este link já terminou.", motivo: "terminou" }, 404) };
  if (!r.ok || !r.j?.url) { console.log("sala", r.status, JSON.stringify(r.j).slice(0, 200)); return { erro: resposta({ erro: "A sala não respondeu agora. Tente de novo em instantes.", motivo: "indisponivel" }, 502) }; }
  const vence = validade(r.j);
  if (vence === null) return { erro: resposta({ erro: "Este link já terminou.", motivo: "terminou" }, 410) };
  return { sala: r.j, vence };
}

async function ver(req: Request, corpo: Obj) {
  if (demais(req, 40)) return resposta({ erro: "Muitas tentativas. Espere um minuto.", motivo: "calma" }, 429);
  const b = await buscarSala(String(corpo.codigo || ""));
  if (b.erro) return b.erro;
  return resposta({ ok: true, com: QUEM_ATENDE, anfitriao: await ehBia(req), expira_em: b.vence ? new Date(b.vence).toISOString() : null });
}

async function entrar(req: Request, corpo: Obj) {
  if (demais(req, 20)) return resposta({ erro: "Muitas tentativas. Espere um minuto.", motivo: "calma" }, 429);
  const codigo = String(corpo.codigo || "");
  const b = await buscarSala(codigo);
  if (b.erro) return b.erro;
  const dono = await ehBia(req);
  const nome = dono ? QUEM_ATENDE : limparNome(corpo.nome);
  if (nome.length < 2) return resposta({ erro: "Escreva o seu nome para entrar.", motivo: "nome" }, 400);
  const exp = b.vence ? Math.floor(b.vence / 1000) : Math.floor(Date.now() / 1000) + HORAS_PADRAO * 3600;
  const t = await daily("POST", "/meeting-tokens", { properties: { room_name: PREFIXO + codigo, is_owner: dono, user_name: nome, exp } });
  if (!t.ok || !t.j?.token) { console.log("entrada", t.status, JSON.stringify(t.j).slice(0, 200)); return resposta({ erro: "Não consegui abrir a entrada da sala. Tente de novo em instantes.", motivo: "indisponivel" }, 502); }
  return resposta({ ok: true, url: b.sala!.url, token: t.j.token, anfitriao: dono, nome, com: QUEM_ATENDE, expira_em: b.vence ? new Date(b.vence).toISOString() : null });
}

async function encerrar(req: Request, corpo: Obj) {
  if (!(await ehBia(req))) return SO_BIA();
  const codigo = String(corpo.codigo || "");
  if (!codigoValido(codigo)) return resposta({ erro: "Este link não é de uma sala.", motivo: "invalido" }, 400);
  if (!chave()) return resposta(SEM_CHAVE, 503);
  const r = await daily("DELETE", "/rooms/" + PREFIXO + codigo);
  if (!r.ok && r.status !== 404) return resposta({ erro: "A Daily não encerrou a sala: " + motivoDaily(r), motivo: "daily" }, 502);
  return resposta({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta({ erro: "Método não permitido." }, 405);
  try {
    const corpo = await req.json().catch(() => ({})) as Obj;
    switch (String(corpo.acao || "")) {
      case "criar": return await criar(req, corpo);
      case "ver": return await ver(req, corpo);
      case "entrar": return await entrar(req, corpo);
      case "encerrar": return await encerrar(req, corpo);
      default: return resposta({ erro: "Ação desconhecida." }, 400);
    }
  } catch (e) { console.log("erro", String(e)); return resposta({ erro: "Erro inesperado." }, 500); }
});
