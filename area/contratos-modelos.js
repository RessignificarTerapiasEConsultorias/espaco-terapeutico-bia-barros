/* Modelos de contrato do Espaço Terapêutico Bia Barros.
   O texto final de cada contrato pode ser editado antes de enviar; depois que alguém assina, não muda mais.
   IMPORTANTE: modelo de partida. A Bia (e, se quiser, um advogado) deve revisar antes do primeiro uso. */

export const ESPACO = {
  nome: "ESPAÇO TERAPÊUTICO BIA BARROS",
  cnpj: "64.284.406/0001-26",
  endereco: "Centro Comercial Salete, sobreloja, Centro, Campos dos Goytacazes/RJ",
  cidade: "Campos dos Goytacazes/RJ"
};

/* Cada modelo: título, descrição do serviço (cláusula do objeto) e cláusulas próprias. */
export const MODELOS = {
  terapia: {
    nome: "Terapia (sessões)", titulo: "Contrato de prestação de serviços terapêuticos",
    objeto: "atendimento terapêutico ({{servico}}), em sessões individuais de aproximadamente {{duracao}} minutos, com frequência {{frequencia}}",
    extra: []
  },
  avaliacao: {
    nome: "Avaliação neuropsicopedagógica", titulo: "Contrato de prestação de serviços de avaliação neuropsicopedagógica",
    objeto: "avaliação neuropsicopedagógica, composta por entrevista inicial (anamnese), sessões de aplicação de instrumentos e testes, análise dos resultados, elaboração de relatório e sessão de devolutiva",
    extra: [
      "O número de sessões de avaliação é definido pela profissional conforme a necessidade do caso, sem alteração do valor contratado.",
      "O relatório é entregue na sessão de devolutiva, após a quitação integral do valor contratado. O relatório é documento sigiloso, destinado ao CONTRATANTE e, com sua autorização, à escola ou a outros profissionais."
    ]
  },
  intervencao: {
    nome: "Intervenção pedagógica / neuropsicopedagógica", titulo: "Contrato de prestação de serviços de intervenção",
    objeto: "intervenção ({{servico}}), em sessões de aproximadamente {{duracao}} minutos, com frequência {{frequencia}}, conforme plano de intervenção definido pela profissional",
    extra: ["O plano de intervenção pode ser revisto ao longo do acompanhamento, com aviso prévio ao CONTRATANTE."]
  },
  grupo: {
    nome: "Grupo (Therapy Sênior, mentoria…)", titulo: "Contrato de participação em grupo",
    objeto: "participação no grupo {{servico}}, com encontros de aproximadamente {{duracao}} minutos, com frequência {{frequencia}}",
    extra: ["Por se tratar de atividade em grupo, os encontros não realizados por ausência do participante não são repostos individualmente.",
      "O participante se compromete a manter em sigilo o que for compartilhado pelos demais membros do grupo."]
  }
};

/* texto do contrato a partir dos dados do formulário */
export function montarTexto(m, d) {
  const M = MODELOS[m];
  const sub = (s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => (d[k] != null && String(d[k]).trim() !== "" ? String(d[k]).trim() : "____"));
  const menor = d.paciente && d.paciente.trim() && d.paciente.trim().toLowerCase() !== d.contratante.trim().toLowerCase();
  const cl = [];
  cl.push("CLÁUSULA 1 – DO OBJETO. O presente contrato tem por objeto a prestação, pela CONTRATADA, de " + sub(M.objeto) +
    (menor ? ", em favor de " + sub("{{paciente}}") + " (doravante ATENDIDO), sob a responsabilidade do CONTRATANTE" : "") + ".");
  cl.push("CLÁUSULA 2 – DO INÍCIO E DO LOCAL. Os atendimentos terão início em " + sub("{{inicio}}") + " e serão realizados na sede da CONTRATADA, em dias e horários combinados entre as partes" +
    " e registrados na agenda do Espaço.");
  cl.push("CLÁUSULA 3 – DO VALOR E DO PAGAMENTO. Pelos serviços, o CONTRATANTE pagará " + sub("{{valor}}") + ", " + sub("{{pagamento}}") +
    ". O atraso no pagamento superior a 10 (dez) dias poderá suspender os atendimentos até a regularização.");
  cl.push("CLÁUSULA 4 – DAS FALTAS E REMARCAÇÕES. O cancelamento ou a remarcação devem ser avisados com pelo menos 24 (vinte e quatro) horas de antecedência, pelo WhatsApp do Espaço." +
    " A falta sem aviso nesse prazo será considerada sessão realizada, para fins de pagamento. Atrasos do CONTRATANTE não prorrogam o horário da sessão." +
    " As sessões desmarcadas pela CONTRATADA serão repostas em data combinada.");
  cl.push("CLÁUSULA 5 – DO SIGILO E DOS DADOS PESSOAIS. A CONTRATADA mantém sigilo sobre as informações do atendimento, nos termos dos códigos de ética profissionais aplicáveis." +
    " Os dados pessoais e as informações de saúde são tratados apenas para a prestação do serviço, a emissão de recibos e o cumprimento de obrigações legais, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018)," +
    " podendo o CONTRATANTE solicitar acesso, correção ou exclusão quando permitido em lei. Informações só serão compartilhadas com escola, médicos ou outros profissionais com autorização do CONTRATANTE," +
    " salvo nos casos previstos em lei.");
  cl.push("CLÁUSULA 6 – DAS OBRIGAÇÕES DO CONTRATANTE. Comparecer às sessões no horário combinado, informar dados verdadeiros e mudanças relevantes de saúde, medicação ou rotina" +
    (menor ? ", acompanhar o ATENDIDO na chegada e na saída e participar das orientações quando solicitado" : "") + ".");
  M.extra.forEach((t, i) => cl.push("CLÁUSULA " + (7 + i) + " – " + t));
  const n = 7 + M.extra.length;
  cl.push("CLÁUSULA " + n + " – DA VIGÊNCIA E DA RESCISÃO. Este contrato vigora por prazo " + sub("{{vigencia}}") + " e pode ser encerrado por qualquer das partes, a qualquer tempo, mediante aviso com" +
    " 7 (sete) dias de antecedência, sendo devidos apenas os valores dos serviços já prestados ou agendados dentro desse prazo.");
  cl.push("CLÁUSULA " + (n + 1) + " – DA ASSINATURA ELETRÔNICA. As partes reconhecem a validade da assinatura eletrônica deste contrato, feita pela página segura do Espaço," +
    " com registro de nome, data, hora e aparelho, nos termos da Medida Provisória nº 2.200-2/2001 e da Lei nº 14.063/2020.");
  cl.push("CLÁUSULA " + (n + 2) + " – DO FORO. Fica eleito o foro da Comarca de " + ESPACO.cidade + " para dirimir eventuais dúvidas oriundas deste contrato.");
  if (d.observacoes && d.observacoes.trim()) cl.push("OBSERVAÇÕES: " + d.observacoes.trim());
  const partes = "CONTRATADA: " + ESPACO.nome + ", inscrita no CNPJ sob o nº " + ESPACO.cnpj + ", com sede em " + ESPACO.endereco + ".\n\n" +
    "CONTRATANTE: " + sub("{{contratante}}") + (d.cpf && d.cpf.trim() ? ", CPF " + d.cpf.trim() : ", com CPF informado na assinatura eletrônica") + (d.endereco && d.endereco.trim() ? ", residente em " + d.endereco.trim() : "") + ".";
  return M.titulo.toUpperCase() + "\n\n" + partes + "\n\nAs partes acima identificadas têm entre si justo e contratado o seguinte:\n\n" + cl.join("\n\n") + "\n\n" + ESPACO.cidade + ", " + sub("{{dataContrato}}") + ".";
}

/* impressão digital do texto (SHA-256): prova de que o texto assinado é exatamente este */
export async function impressao(texto) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

/* aparelho em palavras simples (sem guardar o IP) */
export function aparelho() {
  const u = navigator.userAgent;
  const so = /iPhone|iPad/.test(u) ? "iPhone/iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Mac OS/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "outro";
  const nav = /Edg\//.test(u) ? "Edge" : /SamsungBrowser/.test(u) ? "Samsung Internet" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : /Safari\//.test(u) ? "Safari" : "navegador";
  return (/Mobi|Android|iPhone/.test(u) ? "celular" : "computador") + " · " + so + " · " + nav;
}

/* Campo de assinatura: desenhar com o dedo ou o mouse */
export function campoAssinatura(canvas) {
  const ctx = canvas.getContext("2d");
  let desenhando = false, vazio = true, ult = null;
  const ajustar = () => {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#1f2a12";
    vazio = true;
  };
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener("pointerdown", (e) => { desenhando = true; ult = pos(e); canvas.setPointerCapture(e.pointerId); e.preventDefault(); });
  canvas.addEventListener("pointermove", (e) => {
    if (!desenhando) return; const p = pos(e);
    ctx.beginPath(); ctx.moveTo(ult.x, ult.y); ctx.lineTo(p.x, p.y); ctx.stroke(); ult = p; vazio = false; e.preventDefault();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((t) => canvas.addEventListener(t, () => { desenhando = false; }));
  canvas.style.touchAction = "none";
  ajustar();
  return {
    limpar: ajustar,
    vazio: () => vazio,
    /* PNG pequeno (fundo branco, até 600 px de largura) para caber no banco */
    png: () => {
      const w = Math.min(600, canvas.width), h = Math.round(canvas.height * w / canvas.width);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(canvas, 0, 0, w, h);
      return c.toDataURL("image/png");
    }
  };
}
