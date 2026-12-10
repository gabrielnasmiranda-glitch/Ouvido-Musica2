# Configuração da sincronização no Cloudflare Pages

O site mantém o `localStorage` como cópia local e modo offline. Quando uma conta online está autenticada, o progresso e o instrumento selecionado são sincronizados com uma API Pages Functions e um banco D1. Senhas não fazem parte dos dados sincronizados; no D1, a senha de autenticação é armazenada como hash com salt.

## Preparar o D1

1. No painel Cloudflare, crie um banco D1 para o projeto.
2. Abra o console SQL do banco e execute todo o conteúdo de [`schema.sql`](./schema.sql).
3. No projeto Pages, acesse **Settings → Functions → D1 database bindings**.
4. Adicione a vinculação com o nome de variável `DB` e selecione o banco criado.
5. Publique novamente o projeto. A pasta `functions/` na raiz contém os endpoints usados pelo app.

O projeto Pages deve publicar esta pasta como raiz do site. Para testar as Functions, use um deploy de Preview/Production do Pages; `node server.js` serve apenas os arquivos estáticos e não executa Pages Functions.

## Contas existentes e sincronização

- O progresso e a preferência de instrumento continuam salvos localmente e são usados offline.
- Após configurar o D1, saia e entre novamente em cada conta local para vinculá-la à conta online. Se o usuário ainda não existir no D1, a conta é criada e o progresso local inicial é enviado.
- Quando a conta online já tem progresso e não há alterações locais pendentes, o progresso online é baixado. Alterações locais pendentes são enviadas primeiro.
- A conta local administrativa padrão (`adm`) não é vinculada nem sincronizada.
- Contas online exigem senha com pelo menos 8 caracteres. Contas locais antigas com senha menor continuam funcionando offline, mas precisam de uma senha compatível para serem vinculadas. A senha é enviada apenas ao endpoint de autenticação do próprio site e não é incluída no payload de progresso.
- O cookie de sessão é HttpOnly e SameSite=Strict. Em produção, publique o site em HTTPS.
- O login limita tentativas inválidas por usuário e endereço IP.

Se o D1 ainda não estiver vinculado, o app continua no modo local e mostra o estado da sincronização na tela inicial.
