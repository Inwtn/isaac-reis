# Isaac Almeida — Portfólio

Portfólio em Next.js com uma cidade espacial em pixel art desenhada em Canvas 2D. A rolagem move as camadas da cidade, do terreno e das estrelas. Depois do contato, a travessia recomeça. Os três sinais opcionais ficam salvos no mesmo navegador.

```sh
pnpm install
pnpm dev
```

Abra http://127.0.0.1:3000. Para validar a produção, execute `pnpm build`, inicie `pnpm start` e rode `pnpm verify` em outro terminal.

O site abre em inglês em `/` e tem versão portuguesa em `/pt`. O seletor PT/EN fica sempre visível ao lado do menu e mantém a seção em que o visitante está.

- Edite perfil e contato em `content/site.ts`.
- Edite a lista e os detalhes dos trabalhos em `content/projects.ts`.
- A arte do cenário está em `src/components/pixel-world.ts`, o avatar completo em `public/isaac-avatar-full.png`, a coleção em `src/components/Journey.tsx` e o layout em `app/orbit.module.css`.

Com movimento reduzido, o cenário fica estático e a página termina no contato. Links diretos como `/#contact` funcionam sem JavaScript.

## Estatísticas privadas

Na seção de contato, clique três vezes no ponto amarelo de **Let’s talk.** para abrir o painel. Em português, o acesso fica no **?** de **Vamos conversar?** A senha é verificada no servidor. O painel mostra visitas (sessões de navegação), visualizações de páginas, países e cidades aproximados, páginas mais vistas e domínios que trouxeram visitas. Os dados começam a ser registrados somente depois da configuração abaixo; não há histórico anterior.

1. Conecte um banco Upstash Redis ao projeto na Vercel. A integração cria `KV_REST_API_URL` e `KV_REST_API_TOKEN` automaticamente. Se usar uma conta Upstash separada, configure `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` no lugar dessas variáveis.
2. Configure `ANALYTICS_PASSWORD` e `ANALYTICS_SESSION_SECRET` como segredos de produção. Use uma senha longa e um segredo aleatório separado.
3. Faça um novo deploy. Para testar localmente, use `.env.local` com os nomes mostrados em `.env.example`.

O servidor não armazena endereços IP nem URLs completas de referência. O identificador de visita fica no `sessionStorage` do navegador; os dados de país e cidade vêm dos cabeçalhos de geolocalização da Vercel. Fora da Vercel, a localização aparece como desconhecida.
