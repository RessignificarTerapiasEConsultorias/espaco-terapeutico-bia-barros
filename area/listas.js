/* Listas usadas nos módulos. Para mudar preço, serviço ou opção, é só editar aqui. */

export const SERVICOS = [
  "Acolhimento Avaliativo",
  "Avaliação Neuropsicopedagógica",
  "Consulta",
  "Intervenção Pedagógica",
  "Orientação para pais",
  "Terapia",
  "Terapia de casal",
  "Therapy Sênior",
  "Terapia ABA",
  "Mentoria para mediadores",
  "Sublocação de sala",
  "Palestra / empresa (NR-1)",
  "Gráfica / Produções",
  "Outro"
];

export const ORIGENS = [
  "Indicação",
  "Instagram",
  "Site",
  "WhatsApp",
  "Palestra ou evento",
  "Escola",
  "Igreja",
  "Empresa (NR-1)",
  "Médico ou profissional",
  "Gráfica (balcão)",
  "Passou na frente",
  "Outro"
];

// Do primeiro contato até virar paciente (ou não seguir).
// Lead: contato captado (evento, palestra, formulário, panfleto) com quem ainda não houve conversa.
export const STATUS_CLIENTE = [
  "Lead",
  "Novo contato",
  "Em conversa",
  "Agendado",
  "Em atendimento",
  "Concluído",
  "Não seguiu"
];

// "Não vou" = o cliente avisou (WhatsApp, telefone) que não vem: libera o horário e fica registrado, sem reposição.
export const STATUS_AGENDA = ["Agendado", "Confirmado", "Realizado", "Faltou", "Não vou", "Remarcar", "Cancelado"];
// fora da agenda (não conta como atendimento nem ocupa o horário)
export const STATUS_FORA = ["Cancelado", "Não vou"];

// Em que linha do DRE cada serviço entra (contas do plano do Espaço). Serviço fora da lista vai para "Serviços lançados em Vendas".
export const CONTA_DO_SERVICO = {
  "Terapia": "padrao-01", "Terapia de casal": "padrao-01", "Avaliação Neuropsicopedagógica": "padrao-02", "Acolhimento Avaliativo": "padrao-02", "Consulta": "conta-consulta",
  "Intervenção Pedagógica": "padrao-03", "Orientação para pais": "padrao-04", "Therapy Sênior": "padrao-05",
  "Terapia ABA": "padrao-06", "Mentoria para mediadores": "conta-mentoria", "Sublocação de sala": "padrao-09"
};

export const FORMAS_PAGAMENTO = ["Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito", "A receber"];

// serviços vendidos como produto: a sessão agendada fica ligada ao que foi vendido (pacote, avulsa, mensalidade, instituição)
export const SERVICOS_PRODUTO = ["Therapy Sênior"];
export const MODALIDADES = { pacote: "Pacote de sessões", avulsa: "Sessão avulsa", mensal: "Mensalidade", instituicao: "Instituição (asilo, empresa)" };

export const PROFISSIONAIS = ["Bia Barros", "Roberto William", "Bia Barros e Roberto William", "Equipe do Espaço"];

// Horário de atendimento da Bia no Espaço. Fora disso a Agenda avisa (às vezes ela encaixa às 8h).
export const HORARIO_BIA = { inicio: "08:00", fim: "19:00" };

// Cardápio da Bia Barros Produções (valores por unidade). Encadernação entra quando começar.
export const PRECOS_GRAFICA = [
  { grupo: "Impressão e cópia", itens: [
    ["Impressão P&B (1 a 5 folhas)", 1.5],
    ["Impressão P&B (6 a 50 folhas)", 1.0],
    ["Impressão P&B (acima de 50)", 0.8],
    ["Frente e verso (adicional)", 0.5],
    ["Impressão colorida (texto)", 3.0],
    ["Impressão colorida (página cheia)", 5.0],
    ["Cópia P&B (1 a 50)", 0.5],
    ["Cópia P&B (acima de 50)", 0.35],
    ["Cópia colorida", 3.0],
    ["Digitalizar documento", 2.0],
    ["Guia Detran / boleto (página)", 1.5],
    ["Pesquisa em site (Detran, banco…)", 0]
  ]},
  { grupo: "Plastificação", itens: [
    ["Plastificação documento", 3.0],
    ["Plastificação meia folha (A5)", 3.0],
    ["Plastificação folha A4", 5.0],
    ["Plastificação A4 impresso aqui", 4.0],
    ["Plastificação cartão pequeno", 1.5]
  ]},
  { grupo: "Cartões e papelaria", itens: [
    ["Cartão de visita 100 un.", 45.0],
    ["Cartão de visita 100 un. frente e verso", 60.0],
    ["Cartão de visita 200 un. frente e verso", 100.0],
    ["Arte do cartão ou etiqueta", 15.0],
    ["Etiquetas com nome (cartela 30)", 18.0],
    ["Kit etiquetas escolares (60)", 28.0],
    ["Etiquetas p/ objetos (cartela 30)", 22.0],
    ["Canetinha quadro branco", 6.0],
    ["Bloquinho de anotações", 8.0]
  ]}
];

// "Como conheceu?" na venda do balcão: mede qual divulgação traz gente.
export const COMO_CONHECEU = [
  "Passou na frente",
  "Cartório / Detran",
  "Padaria Moca",
  "Portaria de prédio",
  "Salão, barbearia ou comércio",
  "Instagram",
  "Anúncio pago",
  "Indicação",
  "Já é cliente do Espaço",
  "Outro"
];
