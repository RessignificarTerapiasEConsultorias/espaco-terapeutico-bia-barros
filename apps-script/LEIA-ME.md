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

## Aniversários dos clientes
Uma vez por dia, o robô lê a **Data de nascimento** do cadastro de cada cliente e cria na Google Agenda da Bia
um evento de dia inteiro que se repete todo ano: **🎂 Aniversário: Nome do cliente**, com aviso no celular às 9h da véspera.
- Se a data ou o nome mudar no site, o evento é refeito no dia seguinte; se o cliente for apagado ou ficar como "Não seguiu", o evento some.
- Esses eventos **não** viram "Ocupado" na agenda do site.
- No site, o Painel, a Agenda e a lista de Clientes mostram os aniversários dos próximos 7 dias; no dia, aparece o botão **Parabéns no WhatsApp** com a mensagem pronta.
- Para desligar: no Codigo.gs, `ANIVERSARIOS: false`.

## Google Agenda → site
Os compromissos que já estão na Google Agenda da Bia (convites, reuniões, Meet, palestras, compromissos pessoais)
aparecem na Agenda do site, de ontem até 60 dias à frente, atualizados a cada 15 minutos:
- a **equipe** vê só **"🔒 Ocupado · Bia (Google Agenda)"** no horário, sem título;
- a **Bia** vê o título, o local e o botão **Entrar no Meet**.
Ao marcar um atendimento com a Bia em cima de um desses horários, o site avisa antes de salvar.
Convites recusados não entram. Para desligar, `IMPORTAR_GOOGLE: false` no topo do Codigo.gs.

As notificações chegam pelo app **Google Agenda** no celular da Bia (deixe as notificações do app ligadas).
Atendimentos que vêm do site ganham avisos 1 hora e 15 minutos antes (`LEMBRETES_AGENDA_MIN`).

Se o cliente for criança, o e-mail vai para o cadastro dele, falando com o responsável.
Cada e-mail é mandado uma vez só para cada situação.

Para não deixar nada para trás:
1. **Na hora:** o site avisa o Apps Script logo depois de salvar.
2. **A cada 15 minutos:** o Apps Script confere a agenda sozinho e faz o que ficou pendente, e manda os lembretes.
3. **Botão "Sincronizar com Google"** (Agenda do site): sincroniza tudo de 30 dias atrás em diante,
   inclusive o que foi lançado antes da configuração.

Na primeira sincronização (função `instalar`), os agendamentos que já existiam vão para a agenda,
mas **não** disparam e-mail para os clientes.

## Instalação (uma vez)

### 1. Criar o "robô da agenda" (no console do Firebase, na conta contato@ressignificar…)
O script da Bia entra no banco do site com esta conta, que só lê a agenda e os clientes e só grava as marcações de sincronização.
Não precisa mexer no Google Cloud nem dar acesso de projeto à conta da Bia.
1. Abrir https://console.firebase.google.com/project/espaco-terapeutico-bia-barros/authentication/users
2. **Adicionar usuário**.
   - E-mail: `robo-agenda@espaco-terapeutico-bia-barros.firebaseapp.com` (exatamente assim; é esse e-mail que as regras reconhecem)
   - Senha: crie uma senha forte (20+ caracteres). Ela só vai no passo 2.3; ninguém precisa decorar.
3. **Adicionar usuário**.

### 2. Colar o código (no script.google.com, logado como a Bia)
1. No Apps Script aberto: apagar o conteúdo de `Código.gs` e colar o **Codigo.gs** desta pasta.
2. Engrenagem (**Configurações do projeto**) → marcar **Mostrar arquivo de manifesto "appsscript.json"**.
   Voltar ao editor, abrir `appsscript.json` e colar o **appsscript.json** desta pasta.
3. Engrenagem (**Configurações do projeto**) → **Propriedades do script** → **Adicionar propriedade do script**:
   - `ROBO_EMAIL` = `robo-agenda@espaco-terapeutico-bia-barros.firebaseapp.com`
   - `ROBO_SENHA` = a senha criada no passo 1
   → **Salvar propriedades do script**.
4. Salvar o código (ícone de disquete).

### 3. Instalar
1. Na barra de cima, escolher a função **instalar** → **Executar** → autorizar com a conta da Bia
   ("app não verificado": **Avançado → Acessar … (não seguro)** → Permitir; o script é dela mesma).
2. No registro deve aparecer: `Instalado na conta contatobiabarros… Agenda: …`.
   Se aparecer erro do "robô da agenda", confira o e-mail e a senha nas Propriedades do script.
3. Opcional: rodar **testarEmail** — a Bia recebe 2 e-mails de exemplo (confirmação e lembrete).

### 4. Publicar para o site conseguir chamar
1. **Implantar → Nova implantação** → tipo **App da Web**.
2. Executar como: **Eu (contatobiabarros…)**. Quem pode acessar: **Qualquer pessoa**.
3. **Implantar** e copiar o **URL do app da Web** (termina em `/exec`).
4. Esse URL vai em `firebase-config.js` (`window.AGENDA_GOOGLE_URL`). Aí aparece o botão "Sincronizar com Google".

"Qualquer pessoa" só quer dizer que o endereço responde. O script confere o login de quem chamou
direto no Firebase e só aceita a Bia, a Michelle e a consultoria.

## Se mudar o código depois
Cole o Codigo.gs novo, salve e rode **instalar** uma vez. Depois:
Implantar → **Gerenciar implantações** → lápis → Versão: **Nova versão** → Implantar. O URL continua o mesmo.

## Quando a Bia trocar a senha do Google (recomendado depois da configuração)
O Google pode pedir nova autorização para scripts que mandam e-mail. Depois da troca:
abrir o Apps Script logado como ela e rodar **instalar** de novo (1 minuto). O URL do site não muda.
