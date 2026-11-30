# Agenda do site → Google Agenda e e-mails da Bia

Tudo roda na conta Google da Bia (**contatobiabarros.biabarros@gmail.com**):
- os eventos entram na Google Agenda dela;
- os e-mails automáticos aos clientes saem do Gmail dela, com o nome "Espaço Terapêutico Bia Barros".
  As respostas dos clientes vão para **atendimentobiabarros@gmail.com** (a equipe). Para receber no e-mail da Bia,
  deixe `RESPONDER_PARA: ''` no topo do Codigo.gs.

## O que acontece sozinho

| Quando | Google Agenda da Bia | E-mail ao cliente (se tiver e-mail no cadastro) |
|---|---|---|
| Michelle agenda | cria o evento | "Atendimento agendado" |
| Muda data ou hora | move o evento | "Atendimento remarcado" |
| Status Confirmado / Realizado / Faltou / Remarcar | muda a cor (verde / cinza / vermelho / amarelo) | não manda |
| Cancelado | apaga o evento | "Atendimento cancelado" |
| Véspera, a partir das 9h | — | "Lembrete: amanhã às …" |

Se o cliente for criança, o e-mail vai para o cadastro dele, falando com o responsável.
Cada e-mail é mandado uma vez só para cada situação.

Para não deixar nada para trás:
1. **Na hora:** o site avisa o Apps Script logo depois de salvar.
2. **A cada 5 minutos:** o Apps Script confere a agenda sozinho e faz o que ficou pendente, e manda os lembretes.
3. **Botão "Sincronizar com Google"** (Agenda do site): sincroniza tudo de 30 dias atrás em diante,
   inclusive o que foi lançado antes da configuração.

Na primeira sincronização (função `instalar`), os agendamentos que já existiam vão para a agenda,
mas **não** disparam e-mail para os clientes.

## Instalação (uma vez)

### 1. Dar à conta da Bia acesso ao banco do site (na conta contato@ressignificar…, dona do projeto)
1. Abrir https://console.cloud.google.com/iam-admin/iam?project=espaco-terapeutico-bia-barros
2. **Conceder acesso** → Novos principais: `contatobiabarros.biabarros@gmail.com`
3. Papéis: **Cloud Datastore User** e **Service Usage Consumer** (clique em "Adicionar outro papel" para o segundo) → **Salvar**.

Isso libera só o banco de dados do site, não o resto do projeto.

### 2. Colar o código (no script.google.com, logado como a Bia)
1. No Apps Script aberto: apagar o conteúdo de `Código.gs` e colar o **Codigo.gs** desta pasta.
2. Engrenagem (**Configurações do projeto**) → marcar **Mostrar arquivo de manifesto "appsscript.json"**.
   Voltar ao editor, abrir `appsscript.json` e colar o **appsscript.json** desta pasta.
3. Salvar (ícone de disquete).

### 3. Instalar
1. Na barra de cima, escolher a função **instalar** → **Executar** → autorizar com a conta da Bia
   ("app não verificado": **Avançado → Acessar … (não seguro)** → Permitir; o script é dela mesma).
2. No registro deve aparecer: `Instalado na conta contatobiabarros… Agenda: …`.
   Se aparecer "Sem permissão no banco do site", o passo 1 ainda não fez efeito: espere 2 minutos e rode de novo.
3. Opcional: rodar **testarEmail** — a Bia recebe 2 e-mails de exemplo (confirmação e lembrete).

### 4. Publicar para o site conseguir chamar
1. **Implantar → Nova implantação** → tipo **App da Web**.
2. Executar como: **Eu (contatobiabarros…)**. Quem pode acessar: **Qualquer pessoa**.
3. **Implantar** e copiar o **URL do app da Web** (termina em `/exec`).
4. Esse URL vai em `firebase-config.js` (`window.AGENDA_GOOGLE_URL`). Aí aparece o botão "Sincronizar com Google".

"Qualquer pessoa" só quer dizer que o endereço responde. O script confere o login de quem chamou
direto no Firebase e só aceita a Bia, a Michelle e a consultoria.

## Se mudar o código depois
Implantar → **Gerenciar implantações** → lápis → Versão: **Nova versão** → Implantar. O URL continua o mesmo.

## Quando a Bia trocar a senha do Google (recomendado depois da configuração)
O Google pode pedir nova autorização para scripts que mandam e-mail. Depois da troca:
abrir o Apps Script logado como ela e rodar **instalar** de novo (1 minuto). O URL do site não muda.
