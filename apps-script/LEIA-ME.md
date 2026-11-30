# Agenda do site → Google Agenda da Bia

Quando alguém salva um agendamento na área restrita, o evento aparece na Google Agenda da Bia.
Ninguém precisa da senha do e-mail dela: ela só compartilha a agenda.

## Como garante que nada fica de fora

1. **Na hora:** o site avisa o Apps Script logo depois de salvar.
2. **A cada 5 minutos:** o Apps Script confere sozinho a agenda de ontem em diante e sincroniza o que estiver pendente.
3. **Botão "Sincronizar com Google"** (na Agenda do site): sincroniza tudo de 30 dias atrás em diante,
   inclusive o que foi lançado antes da configuração, e apaga da Google Agenda o que foi excluído no site.

Cada agendamento mostra no site: ✓ Google (já está lá), ⏳ Google (vai em instantes) ou ⚠ Google (deu erro).

| No site | Na Google Agenda |
|---|---|
| Agendado | evento azul |
| Confirmado | verde |
| Realizado | cinza |
| Faltou | vermelho |
| Remarcar | amarelo |
| Cancelado | o evento é apagado |

## Instalação (uma vez)

### 1. A Bia compartilha a agenda dela (no celular ou computador dela)
1. Abrir **calendar.google.com** no computador, logada como **contatobiabarros.biabarros@gmail.com**.
2. Na lateral esquerda, em "Minhas agendas", passar o mouse na agenda dela → **⋮** → **Configurações e compartilhamento**.
3. Em **Compartilhar com pessoas específicas** → **Adicionar pessoas** → `contato@ressignificarterapiaseconsultorias.com`.
4. Permissão: **Fazer alterações nos eventos** → Enviar.

### 2. Criar o Apps Script (na conta contato@ressignificarterapiaseconsultorias.com)
1. Abrir **script.google.com** → **Novo projeto**. Nome: `Agenda Espaço Bia Barros`.
2. Apagar o conteúdo de `Código.gs` e colar o arquivo **Codigo.gs** desta pasta.
3. Engrenagem (**Configurações do projeto**) → marcar **Mostrar arquivo de manifesto "appsscript.json"**.
   Voltar ao editor, abrir `appsscript.json` e colar o arquivo **appsscript.json** desta pasta.
4. Na barra de cima, escolher a função **instalar** → **Executar** → autorizar com a conta contato@ressignificar…
   (o Google mostra "app não verificado": **Avançado → Acessar Agenda Espaço Bia Barros (não seguro)** → Permitir; é o seu próprio script).
   No registro de execução deve aparecer "Instalado. Agenda: …".

### 3. Publicar para o site conseguir chamar
1. **Implantar → Nova implantação** → tipo **App da Web**.
2. Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**.
3. **Implantar** e copiar o **URL do app da Web** (termina em `/exec`).
4. Mandar esse URL para colocar em `firebase-config.js` (`window.AGENDA_GOOGLE_URL`).

"Qualquer pessoa" só quer dizer que o endereço responde. O script confere o login de quem chamou
direto no Firebase e só aceita a Bia, a Michelle e a consultoria.

## Se mudar o código depois
Implantar → **Gerenciar implantações** → lápis → Versão: **Nova versão** → Implantar. O URL continua o mesmo.

## Se a Bia trocar a senha do e-mail
Nada muda: o script roda na conta contato@ressignificar…, não na dela.
Só para de funcionar se ela tirar o compartilhamento da agenda.
