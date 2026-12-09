# Gerador de Senhas

Aplicação web acadêmica desenvolvida na disciplina de DevOps do CEUB. O
projeto gera senhas seguras, permite gerenciá-las em um cofre autenticado e
mantém o código coberto por testes automatizados e integração contínua.

**Versão do projeto: `2.1.8`**

## Funcionalidades entregues

### Frontend

- Geração rápida de senhas com 15 caracteres.
- Geração personalizada por tamanho e grupos de caracteres:
  maiúsculas, minúsculas, números e símbolos.
- Uso de APIs criptograficamente seguras para sortear caracteres.
- Interface com modo claro e escuro.
- Cadastro e login de usuários.
- Cofre de senhas com:
  - cadastro, edição e exclusão de credenciais;
  - pesquisa por serviço ou descrição;
  - exibição protegida e cópia da senha;
  - geração de uma senha diretamente no formulário do cofre.
- Alteração da senha mestra e exclusão da conta.
- Tratamento de sessão expirada e retorno automático para o login.

### Backend

- API Express servida junto com o frontend.
- Persistência PostgreSQL por meio de um adaptador de banco.
- Cadastro e autenticação com hash bcrypt da senha mestra.
- Sessões com token aleatório no cliente e somente o hash SHA-256 persistido.
- Uma sessão ativa por usuário, renovada a cada requisição e expirada após
  oito horas de inatividade.
- Cofre individual por usuário, com isolamento por `usuario_id`.
- Criptografia AES-256-GCM das senhas armazenadas, usando IV e tag de
  autenticação aleatórios para cada credencial.
- Auditoria do cofre, com identificação de senhas fracas, reutilizadas e
  cálculo de pontuação geral.
- Geração de senhas no backend com `crypto.randomInt`, incluindo ao menos um
  caractere de cada grupo habilitado e embaralhamento do resultado.
- Validação de entrada nas rotas de autenticação e do cofre, com respostas
  HTTP apropriadas.
- Logs estruturados em JSON e métricas Prometheus de requisições HTTP,
  latência e recursos do processo Node.js.
- Dashboard provisionado no Grafana, com métricas e logs consultados do
  Prometheus e do Loki.

## Arquitetura e estrutura

```text
.
├── .github/workflows/ci.yml     # pipeline de integração contínua
├── .github/workflows/release.yml # testes e publicação de imagem versionada
├── .github/workflows/deploy-staging.yml # homologação simulada e rollback
├── .github/workflows/security.yml # análise de segurança com Trivy
├── backend/
│   ├── app.js                   # Express, instrumentação e rota /metrics
│   ├── logger.js                # logs estruturados em JSON
│   ├── server.js                # inicialização do servidor e do banco
│   ├── db.js                    # validação da URL e conexão PostgreSQL
│   ├── models.js                # modelos, persistência e regras de negócio
│   ├── crypto/cripto.js         # AES-256-GCM
│   ├── middleware/sessao.js     # autenticação por Bearer token
│   └── routes/                  # rotas de autenticação e cofre
├── docker/
│   └── schema.test.sql          # esquema PostgreSQL usado nos testes
├── scripts/
│   ├── setup-env.cjs            # configuração inicial local
│   └── test-docker.cjs          # execução da suíte com Docker Compose
├── src/
│   ├── index.html               # interface
│   ├── style.css                # estilos e temas
│   └── app/                     # módulos do frontend
├── tests/                       # testes unitários e de integração
├── observability/
│   ├── prometheus.yml           # coleta de métricas da aplicação
│   ├── loki-config.yml          # armazenamento e retenção de logs
│   ├── alloy-config.alloy       # coleta de logs dos contêineres
│   └── grafana/                 # fontes de dados e dashboard provisionados
├── Dockerfile.test
├── Dockerfile
├── docker-compose.yml
├── docker-compose.staging.yml
├── docker-compose.test.yml
├── docker-compose.coverage.yml
├── package.json
└── README.md
```

O frontend usa módulos JavaScript separados por responsabilidade. O backend
usa classes de domínio (`Usuario`, `Senha`, `GerenciadorSessao`,
`GeradorSenha` e `AuditorCofre`) e um adaptador que converte os placeholders
internos das consultas para o formato do PostgreSQL.

### Diagrama da arquitetura

```mermaid
flowchart LR
    Browser["Navegador"]
    App["Aplicação Express<br/>Frontend, API e /metrics"]
    DB[("PostgreSQL<br/>configurado externamente")]
    Prom["Prometheus"]
    Alloy["Grafana Alloy"]
    Loki["Loki"]
    Grafana["Grafana<br/>Dashboard"]

    Browser -->|"HTTP :3000"| App
    App -->|"consultas parametrizadas"| DB
    Prom -->|"scrape a cada 15 s"| App
    App -->|"logs JSON no stdout"| Alloy
    Alloy -->|"envio de logs"| Loki
    Prom -->|"fonte de métricas"| Grafana
    Loki -->|"fonte de logs"| Grafana
```

O Compose principal inicia a aplicação e a stack de observabilidade; ele não
cria um PostgreSQL. A aplicação conecta-se ao banco indicado por
`DATABASE_URL` (por exemplo, uma instância PostgreSQL existente). Para testes
e staging, os Compose correspondentes criam um PostgreSQL temporário. As portas
publicadas pelo Compose principal são limitadas ao próprio computador
(`127.0.0.1`).

O Prometheus consulta `/metrics`, que expõe contadores e histogramas HTTP e
métricas padrão do Node.js. O middleware registra método, padrão de rota,
status e duração, sem incluir query strings ou corpos das requisições nos
logs. O endpoint `/metrics` é excluído da própria contagem. O Alloy lê os logs
do contêiner `app` pela API Docker e os encaminha ao Loki. As métricas e os
logs ficam disponíveis no dashboard provisionado do Grafana.

## Requisitos

- Git.
- Node.js 22 (versão usada na CI e na imagem Docker).
- npm.
- PostgreSQL acessível pela aplicação, para execução local ou com Compose.
- Docker Desktop com Docker Compose para executar a stack de observabilidade
  ou os testes de integração descartáveis.

## Execução local

### Aplicação sem Docker

1. Clone o repositório e entre na pasta:

   ```bash
   git clone https://github.com/BirdMelo/devops_gerador_senha.git
   cd devops_gerador_senha
   ```

2. Instale as dependências e crie o arquivo local de configuração:

   ```bash
   npm run setup
   ```

3. Configure no `.env` local `CHAVE_CRIPTOGRAFIA` como uma chave hexadecimal
   de 64 caracteres e `DATABASE_URL` como uma connection string PostgreSQL
   (`postgres://` ou `postgresql://`). O PostgreSQL precisa estar acessível e
   conter as tabelas da aplicação. Não compartilhe nem versione esses valores.

   `docker/schema.test.sql` contém o esquema usado pelos testes. Em um banco
   descartável vazio, aplique esse arquivo com uma ferramenta PostgreSQL
   (`psql -f docker/schema.test.sql`, após configurar `PGHOST`, `PGPORT`,
   `PGDATABASE` e `PGUSER`; a senha pode ser solicitada pelo `psql`). Não
   aplique esse esquema a produção nem a um banco com dados existentes.

4. Inicie a aplicação:

   ```bash
   npm start
   ```

5. Acesse <http://localhost:3000>. O frontend deve ser acessado pelo servidor,
   e não abrindo `src/index.html` diretamente.

Para desenvolvimento com recarga automática, use:

```bash
npm run dev
```

### Aplicação e observabilidade com Docker Compose

1. Inicie o Docker Desktop e configure `.env` com `DATABASE_URL` e
   `CHAVE_CRIPTOGRAFIA`, conforme descrito acima. O Compose usa essas variáveis
   para configurar o contêiner da aplicação.
2. Na raiz do projeto, execute:

   ```bash
   docker compose up --build -d
   docker compose ps
   ```

3. Acesse os serviços locais:

   | Serviço | Endereço |
   |---|---|
   | Aplicação | <http://localhost:3000> |
   | Métricas em formato Prometheus | <http://localhost:3000/metrics> |
   | Prometheus | <http://localhost:9090> |
   | Estado da coleta no Prometheus | <http://localhost:9090/targets> |
   | Grafana | <http://localhost:3001> |

4. No Grafana, entre com o usuário `admin`. A senha padrão local é `admin`;
   defina `GRAFANA_ADMIN_PASSWORD` no ambiente antes de subir o Compose para
   usar outra senha. Em seguida abra **Dashboards → Observability → Gerador
   de Senhas - Observabilidade**.
5. Gere requisições pela aplicação e aguarde até dois intervalos de coleta
   (30 segundos) para visualizar as métricas. O painel de logs depende do
   Alloy e do Loki estarem ativos.

Para inspecionar os serviços e logs:

```bash
docker compose ps
docker compose logs app prometheus loki alloy grafana
```

Para parar os serviços, sem apagar os volumes de dados:

```bash
docker compose down
```

O Prometheus coleta a cada 15 segundos; o Loki mantém logs por sete dias.
Os dados de Prometheus, Loki, Alloy e Grafana persistem em volumes Docker.
`docker compose down -v` também remove esses volumes e apaga os dados locais
de observabilidade.

### O que o dashboard apresenta

- **Tráfego:** requisições por segundo no total e por padrão de rota.
- **Latência:** percentil 95 (p95) da duração das requisições observadas.
- **Erros:** percentual de respostas HTTP 5xx; respostas 4xx não entram nesse
  indicador.
- **Recursos:** CPU e memória residente do processo Node.js, não do host
  inteiro.
- **Logs:** eventos JSON da aplicação encaminhados ao Loki.

Uma taxa de erros ou tráfego igual a zero pode significar que não houve
requisições correspondentes no intervalo selecionado. O dashboard é
provisionado automaticamente; não é necessário cadastrar as fontes de dados
manualmente.

## Testes e cobertura

Os testes usam Jest, Babel, JSDOM e Supertest. Os testes locais não exigem
PostgreSQL:

```bash
npm run test:unit
npm run test:integration
npm run test:all
npm run test:coverage:all:local
```

Os testes que exercitam as rotas reais usam PostgreSQL descartável via Docker:

```bash
npm run test:integration:db
npm run test:docker
npm run test:coverage:docker
```

`npm run test:integration:db:local` exige um PostgreSQL de testes configurado
em `DATABASE_URL` e nunca deve apontar para um banco de produção. Os comandos
de Docker removem o container, volumes e órfãos ao terminar. A cobertura
completa é salva em `coverage/`.

## Integração contínua

O workflow `.github/workflows/ci.yml` é executado em pushes e pull requests.
Ele usa Node.js 22, instala dependências com `npm ci`, executa os testes locais,
executa a integração com PostgreSQL e publica o relatório de cobertura como
artefato do GitHub Actions.

O workflow `.github/workflows/security.yml` também é executado em pushes. Ele
usa Trivy para verificar o sistema de arquivos (incluindo dependências) e uma
imagem Docker construída no job, procurando vulnerabilidades HIGH e CRITICAL.
Atualmente, `exit-code: "0"` faz com que os achados não bloqueiem o workflow.

### Diagrama do pipeline de entrega

```mermaid
flowchart TD
    Push["Push"] --> CI["CI: Node.js 22, testes locais,<br/>PostgreSQL de teste e cobertura"]
    PR["Pull request"] --> CI
    Push --> Security["Trivy: arquivos e imagem<br/>HIGH/CRITICAL, sem bloqueio automático"]
    Tag["Tag vX.Y.Z"] --> ReleaseTests["Release: repetir testes<br/>locais e de integração"]
    ReleaseTests -->|sucesso| Publish["Construir imagem Docker<br/>e publicar no GHCR"]
    Publish --> Staging["Deploy de staging temporário<br/>com PostgreSQL de teste"]
    Staging --> Verify["Verificar login inválido<br/>esperado: HTTP 401"]
    Verify -->|"sempre, mesmo em falha"| Cleanup["Remover contêineres e volumes"]
    Rollback["Rollback simulado<br/>acionamento manual com tag anterior"] --> Staging
```

CI roda em pushes e pull requests; a análise Trivy roda em pushes. A release
é acionada por uma tag semântica (`vX.Y.Z`), repete os testes e só então
publica a imagem no GitHub Container Registry (GHCR). Depois, verifica a
imagem em staging temporário. Essa validação não representa um deploy
persistente de produção.

## Publicação, homologação e rollback

O workflow `.github/workflows/release.yml` é acionado por tags `vX.Y.Z`. Ele
executa os testes e, se aprovados, publica a imagem no GitHub Container Registry
com tags semânticas e o SHA do commit. O workflow usa o `GITHUB_TOKEN` fornecido
pelo GitHub Actions, com permissão de escrita no registry; não lê o `.env` e
não usa as credenciais do Supabase.

Após a publicação, `.github/workflows/deploy-staging.yml` inicia a imagem em um
ambiente temporário com PostgreSQL de teste e verifica se a API autentica
contra esse banco (um login de teste com credenciais inválidas deve retornar
HTTP 401). Depois remove containers e dados. Esse deploy é uma simulação em
runner descartável, não um ambiente persistente. O banco e a chave usados nele
são exclusivos de teste; nenhum dado real é utilizado.

Antes de publicar uma versão, cadastre em **GitHub > Settings > Secrets and
variables > Actions** dois *repository secrets* para a homologação:

- `STAGING_DB_PASSWORD`: 32 caracteres hexadecimais aleatórios.
- `STAGING_CRYPTO_KEY`: 64 caracteres hexadecimais aleatórios.

Para gerar valores localmente sem reutilizar as credenciais do Supabase, rode
no PowerShell:

```powershell
node -e "console.log(require('node:crypto').randomBytes(16).toString('hex'))"
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Cadastre a primeira saída como `STAGING_DB_PASSWORD` e a segunda como
`STAGING_CRYPTO_KEY`. Não as coloque no repositório nem as envie em mensagens.
O workflow valida o formato e injeta os valores somente nos containers
temporários de homologação; não use aqui os valores reais do `.env`.

Para simular rollback, no GitHub abra **Actions > Deploy staging > Run
workflow** e informe a versão semântica anterior já publicada, sem o prefixo
`v` (por exemplo, `2.1.5`). O workflow sobe essa imagem anterior no mesmo
ambiente temporário e executa a verificação. Em um deploy persistente, o
rollback consiste em reapontar o serviço para a tag da última versão estável;
esse projeto ainda não configura um servidor persistente de produção.

Para executar localmente a aplicação conectada ao Supabase, use
`docker-compose.yml` e as variáveis locais de `.env`. Não reutilize essas
credenciais na simulação de homologação.

## Análise simplificada de riscos

| Risco | Severidade | Impacto | Controles existentes | Mitigação recomendada |
|---|---|---|---|---|
| Exposição de `DATABASE_URL` ou `CHAVE_CRIPTOGRAFIA` | Alta | Acesso ao banco ou perda de confidencialidade das senhas do cofre | `.env` ignorado pelo Git; secrets separados para staging | Usar um gestor de secrets, limitar acesso e rotacionar imediatamente qualquer segredo exposto |
| Acesso ao socket Docker pelo Alloy | Alta | Um processo com acesso à API do Docker pode controlar contêineres e recursos do host | Alloy incluído apenas na stack local e filtro dos logs pelo serviço `app` | Não expor essa stack a usuários não confiáveis; em produção, preferir coleta com permissões mínimas ou agente controlado |
| Senha padrão do Grafana | Alta | Acesso não autorizado ao dashboard e às fontes de dados | Portas publicadas apenas em `127.0.0.1`; cadastro público desabilitado | Definir `GRAFANA_ADMIN_PASSWORD` e não expor a porta sem autenticação e TLS |
| Certificado TLS do banco remoto não validado | Alta | Possibilidade de conexão a um endpoint PostgreSQL impostor | TLS habilitado para hosts externos | A configuração atual usa `rejectUnauthorized: false` para bancos remotos; antes de produção, habilitar validação da CA/certificado do banco |
| Endpoint `/metrics` sem autenticação | Média | Exposição de métricas internas se o serviço for publicado fora do host local | Porta da aplicação limitada a `127.0.0.1` no Compose principal | Manter a rota em rede privada ou protegê-la antes de publicar a aplicação externamente |
| Falha ou indisponibilidade do banco externo | Média | API pode falhar ao autenticar ou acessar o cofre | Testes de integração com PostgreSQL e verificação de staging | Configurar backups, monitorar o banco e testar restauração; o Compose local não fornece redundância do banco |
| Falta de alertas automáticos | Média | Falhas podem permanecer sem diagnóstico até alguém abrir o dashboard | Métricas e logs centralizados localmente | Configurar alertas, destinatários e um processo de resposta antes de operar em produção |
| Achados de segurança não bloqueiam o CI | Média | Imagens vulneráveis ainda podem seguir para publicação | Trivy verifica arquivos e imagem em pushes | Avaliar os resultados e adotar política de bloqueio por severidade e prazo de correção |

### Pós-mortem simplificado — cenário simulado

**Status:** exercício documental; não representa um incidente real conhecido.
O projeto não configura um ambiente persistente de produção.

- **Cenário:** a aplicação de uma nova versão não consegue completar a
  verificação em staging, por exemplo, porque o banco temporário ou a
  configuração de staging está indisponível.
- **Detecção:** a verificação do workflow não recebe a resposta HTTP 401
  esperada; o job falha e o passo de limpeza é executado mesmo assim.
- **Impacto esperado:** a versão não é validada em staging; nesse fluxo
  descartável, não há impacto em usuários nem em dados reais.
- **Resposta:** consultar os logs do job, validar a versão da imagem, o schema
  temporário e os secrets de staging; corrigir a causa e repetir a verificação.
  Para simular rollback, executar o workflow com uma versão anterior já
  publicada.
- **Causa raiz:** não é atribuída sem evidência; deve ser identificada a partir
  dos logs do job e dos serviços temporários.
- **Ações preventivas:** manter secrets de teste independentes, verificar a
  imagem antes da publicação e, antes de qualquer operação persistente, definir
  alertas, backups, critérios de rollback e responsáveis pela resposta.

## Segurança e dados

- Senhas mestras nunca são persistidas em texto puro; somente hashes bcrypt
  são armazenados.
- Senhas do cofre são cifradas com AES-256-GCM antes de serem persistidas.
- Tokens de sessão não são persistidos em texto puro.
- Consultas ao banco usam parâmetros, reduzindo o risco de injeção SQL.
- Dados do cofre são retornados somente após autenticação válida.
- O arquivo de variáveis de ambiente é ignorado pelo Git; mantenha-o apenas
  no ambiente local ou no gerenciador de segredos da infraestrutura.

## Histórico de evolução

- **v1 — base do frontend:** criação da interface HTML/CSS, geração rápida e
  personalizada e modo escuro.
- **v1.x — organização e qualidade:** separação do JavaScript em módulos,
  configuração de Babel/Jest, criação dos testes automatizados e do pipeline
  de CI.
- **v2.0 — backend:** inclusão do Express, autenticação, sessões, PostgreSQL,
  ORM/adaptador de persistência e cofre criptografado.
- **v2.1 — conta e cofre:** cadastro/login integrado ao frontend, cadastro,
  edição, exclusão e pesquisa de senhas, alteração da senha mestra, exclusão
  de conta e auditoria do cofre.
- **v2.1.3 — validação:** correções de funcionalidades, ampliação da suíte,
  testes de segurança e execução dos testes com PostgreSQL em Docker.
- **v2.1.4 — documentação e versão:** documentação consolidada do estado atual
  do projeto e sincronização do versionamento nos manifestos npm.
- **v2.1.5 — primeira publicação:** imagem versionada publicada no GitHub
  Container Registry.
- **v2.1.6 — entrega DevOps:** homologação simulada e fluxo de rollback
  documentado.
- **v2.1.8 — observabilidade:** instrumentação HTTP, logs centralizados e
  dashboard Grafana provisionado.

## Fluxo de desenvolvimento

O projeto segue Trunk-Based Development, usando `main` como branch principal e
branches curtas integradas por pull requests.

| Prefixo | Uso | Exemplo |
|---|---|---|
| `feature/` | Nova funcionalidade | `feature/html-css` |
| `fix/` | Correção de bug | `fix/erro-senha` |
| `chore/` | Manutenção, configuração ou dependência | `chore/config-ci` |

Os commits seguem prefixos convencionais:

- `feat:` — nova funcionalidade;
- `fix:` — correção;
- `chore:` — manutenção ou configuração;
- `test:` — testes;
- `docs:` — documentação.
