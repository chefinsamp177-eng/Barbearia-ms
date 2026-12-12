# BARBEARIA M.S.

Site responsivo para apresentação da barbearia, serviços e agendamentos pelo WhatsApp. O frontend pode ser publicado no GitHub Pages; o Supabase opcional fornece disponibilidade compartilhada, reserva atômica e o painel administrativo.

## Publicação inicial

1. Adicione a logo original como `logo-ms.png` na raiz do repositório. Até o arquivo ser adicionado, o site usa automaticamente `assets/logo-placeholder.svg` como fallback.
2. Em `config.js`, revise os horários provisórios em `fallbackSchedule`, informe o endereço e atualize o link do mapa. O WhatsApp oficial já está configurado como `5511927919421`.
3. Publique o repositório em **Settings → Pages**, escolhendo a branch `main` e a pasta raiz.

Sem configurar o Supabase, o formulário abre o WhatsApp com a mensagem preenchida; a disponibilidade é apenas provisória e precisa ser confirmada pela barbearia. Essa modalidade não fornece painel administrativo nem impede reservas duplicadas entre visitantes.

## Ativar disponibilidade e administração com Supabase

1. Crie um projeto Supabase e execute todo o arquivo `supabase/schema.sql` no **SQL Editor**. O script cria os serviços informados, os horários iniciais de todos os dias, das 13:30 às 23:30, em intervalos de uma hora, além das regras de acesso e das funções de consulta/reserva. Ajuste os dias e horários no painel depois.
2. Em **Authentication → Users**, crie o usuário do proprietário com e-mail e senha. Não habilite cadastro público.
3. No SQL Editor, torne esse usuário administrador, substituindo o UUID pelo `id` exibido na lista de usuários:

   ```sql
   insert into public.admin_users (user_id)
   values ('UUID-DO-USUARIO-AQUI');
   ```

4. Copie a URL do projeto e a chave pública `anon`/publishable para `supabaseUrl` e `supabaseAnonKey` em `config.js`. A chave pública é destinada ao navegador; **nunca** coloque a chave `service_role` no site.
5. Publique novamente no GitHub Pages. A área administrativa fica em `/admin.html`.

Com o Supabase ativo, a função `create_booking` registra cada solicitação como **Aguardando** e serializa reservas do mesmo dia para impedir sobreposição, incluindo bloqueios e duração do serviço. O cliente então segue para o WhatsApp oficial e ainda precisa enviar a mensagem para falar com a barbearia. No painel, o proprietário confirma/cancela pedidos, cadastra serviços, ajusta valores e duração, configura horários por dia e bloqueia períodos.

O painel também permite adicionar novos serviços. Para mudar o nome de um serviço já usado em agendamentos, prefira editar o cadastro pelo painel — não exclua o registro, pois os atendimentos mantêm a referência histórica.

## Conteúdo editável

- **Serviços, preços, categorias e duração inicial:** `config.js`; com Supabase ativo, os valores publicados são geridos no painel.
- **Horários provisórios e dados do negócio:** `config.js`.
- **Fotos:** URLs de demonstração do Unsplash no `index.html`; substitua por imagens próprias com autorização.
- **Avaliação exibida:** é um texto ilustrativo sinalizado no site; troque por uma avaliação real autorizada antes da publicação.
- **Logo:** `index.html` espera a imagem original em `logo-ms.png`; o SVG em `assets/logo-placeholder.svg` é apenas um espaço reservado/fallback.

Fotos e fontes externas dependem da conexão com os respectivos provedores. O site não coleta dados de pagamento.

## Atualizar a tabela de serviços

A tabela atual é a lista oficial de `config.js`. Para aplicar a nova lista no Supabase já configurado, execute `supabase/update-services.sql` no **SQL Editor**. A migração atualiza os serviços e preços, renomeia serviços antigos quando possível e desativa os serviços substituídos sem apagar agendamentos históricos. Projetos sem Supabase usam automaticamente a lista de `config.js`.

Para aplicar imediatamente o funcionamento diário das 13:30 às 23:30 em intervalos de uma hora no Supabase já configurado, execute `supabase/update-hours.sql` no **SQL Editor**.
