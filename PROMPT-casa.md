Estou continuando o trabalho no meu portfólio (repo `Inwtn/isaac-reis`, Next.js 16 + three.js/R3F, "um filme em quinze planos" com estética de gravura japonesa/ukiyo-e). Leia o `CLAUDE.md` da raiz antes de mexer em qualquer coisa: ele tem o conceito, a direção de arte (o que eu já rejeitei), as fontes, as ferramentas de dev (`?tune`, `?studio`, `?perf`) e como testar.

## Regras
- Fale comigo em português. Eu reajo a prints: quando mudar algo visual, me mostre o resultado (screenshot), não descreva.
- Trabalhe na branch `print-style`. NÃO dê push e NÃO mexa na `main` sem eu pedir. A produção (Vercel) publica a `main`.
- Commits sem identidade git configurada: `git -c user.name="Isaac Reis" -c user.email="<meu email>" commit ...`.
- Nunca rode `npm run build` com o `next start` rodando: pare o servidor, faça o build e suba de novo (`npx next start -p 3000`).
- Os arquivos usam CRLF: scripts de substituição precisam tratar `\r\n`.
- `AGENTS.md` e `components/world/Woodblock.tsx` estão fora do git e não devem entrar em commit.

## O que já foi feito na `print-style` (depois do commit 79285be, que está na main)
1. **Música** (`lib/flute.ts`): síntese WebAudio em estilo de meditação chinesa: guqin com slides e harmônicos, xiao respondendo, singing bowl, drone suave, pentatônica em D (modo yu). Os sons são pré-renderizados aos poucos. A variante `?musica=flauta` foi removida.
2. **Fontes**:
   - Todos os títulos (h2/h3, nomes do índice, links dos projetos) usam Reggae One (família `Ink`, variável `--title`, em `public/fonts.css` e `app/globals.css`).
   - O resto do texto usa IM Fell English.
   - O loader e o nome do herói ficaram como antes.
3. **Loader**: mostra só "アイザック・アルメイダ" (sem "Isaac Almeida"). Ele espera os rolos (kakejiku) terminarem de pintar (`soonLeft()` em `lib/idle.ts`, limite de 6 s). Depois do clique, a fila de pintura pausa 3,5 s (`film.moved`) para a abertura em tinta do dragão não travar.
4. **Herói**: removi a caixa "Isaac Almeida / Scroll to begin." de cima do dragão (o `HeroCaption`).
5. **Pétalas** mais coloridas (`components/world/World.tsx`, shader `Air`).
6. **Correções**: o InkHand não quebra mais com canvas de tamanho zero; o scroll ficou mais fluido.
7. **Ambientação** (o mais recente):
   - **Hora do dia** (`lib/daylight.ts`): uma volta da câmera é um dia.
     - Amanhecer no começo, dia nos projetos, tarde dourada no jardim zen, pôr do sol nas lanternas, noite no ema e no Fuji, amanhecer de novo na emenda do loop.
     - À noite: céu índigo, estrelas, lua, vaga-lumes, halos nas lanternas.
     - `setHour(film.u)` roda em `Sky`. Céu, nuvens, névoa, montanhas, água e neblina leem os uniforms `DAY`.
     - O `OldFilm.tsx` multiplica o quadro por `day.grade`, mas as luzes continuam brilhando à noite.
     - Para ajustar as cores, edite as `KEYS` em `daylight.ts`.
   - **Chão** (`lib/river.ts` + `groundMaterial` em `components/world/materials.ts`):
     - Um rio à direita do caminho, que desvia dos objetos dos planos. A máscara fica numa canvas: R = água, G = caminho.
     - Caminho de terra com pedras de passagem.
     - Arrozais alagados e reflexo do céu e do sol/lua na água.
     - As árvores ficam fora do rio (`riverGap`).
   - **Montanhas** (`rangeMaterial`): camadas sálvia → índigo → azul pálido, com a crista escura (bokashi).

## Como testar
- `npm run build`, depois `npx next start -p 3000`.
- Abra a página, clique para entrar e rode no console: `window.__nosnap = true; window.__go(i)` (i = 0..14).
- Momentos do dia: 1 = amanhecer, 5 = dia, 11 = dourado, 12 = pôr do sol, 13/14 = noite.

## Ideias pendentes (ainda não pedi)
- Testar no celular (enquadramento do herói, legendas vs. objetos).
- Torii, lanternas e ema desenhados como pintura, igual às árvores.
- Analytics: se eu quiser de volta, portar da branch `legacy-portfolio`.

## Próximo passo
[escreva aqui o que quer mudar]
