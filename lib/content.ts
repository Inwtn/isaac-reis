// Everything the film says, in English and Portuguese. One "shot" per stop of the camera.
export type L = { en: string; pt: string };
export const t = (en: string, pt: string): L => ({ en, pt });

export const site = {
  name: 'Isaac Almeida',
  kana: 'アイザック・アルメイダ',
  email: 'isaacreis.dev@gmail.com',
  github: 'https://github.com/Inwtn',
  linkedin: 'https://www.linkedin.com/in/isaacalmeida-dev',
  role: t('Software engineer, developer and creator of digital products', 'Engenheiro de software, desenvolvedor e criador de produtos digitais'),
};

export type Project = {
  id: string; kanji: string; name: L; kind: L; lede: L; notes: L[]; stack: string; links: { label: L; href: string }[]; role?: L; year?: string;
};
// no 'Case study' links: the /work/ pages of the previous site do not exist on this one (404)
const LV = t('Live demo', 'Demo ao vivo'), CD = t('Code', 'Código');
export const projects: Project[] = [
  { id: 'ordely', kanji: '整', name: t('Ordely', 'Ordely'), kind: t('ERP, sales management', 'ERP, gestão comercial'),
    lede: t('A platform that brings operations, processes and decisions into one place.', 'Uma plataforma para organizar operações, processos e decisões em um único lugar.'),
    notes: [t('Orders, stock and finance in one flow', 'Pedidos, estoque e financeiro no mesmo fluxo'), t('Permissions by team', 'Permissões por equipe'), t('Reports for quick decisions', 'Relatórios para decidir rápido')],
    stack: 'TypeScript, Next.js, NestJS, PostgreSQL, product, systems', links: [{ label: LV, href: 'https://ordely-app.vercel.app/' }, { label: CD, href: 'https://github.com/Inwtn/Ordely-Sales-Management' }], role: t('Product design and full-stack build: data model, permissions, reports.', 'Desenho do produto e desenvolvimento completo: modelo de dados, permissões, relatórios.'), year: '2026' },
  { id: 'radar', kanji: '探', name: t('Radar', 'Radar'), kind: t('Research, opportunities', 'Pesquisa, oportunidades'),
    lede: t('A radar for public exams, calls for proposals and job openings across Brazil.', 'Um radar de concursos, editais e oportunidades profissionais em todo o Brasil.'),
    notes: [t('Notices collected automatically', 'Coleta automática de editais'), t('Filters by field, region and deadline', 'Filtros por área, região e prazo'), t('Alerts when something new appears', 'Alertas quando algo novo aparece')],
    stack: 'JavaScript, Node.js, HTML, CSS, data, automation', links: [{ label: LV, href: 'https://concursos-ti-brasil.vercel.app/' }, { label: CD, href: 'https://github.com/Inwtn/concursos-ti-brasil' }], role: t('Scrapers, the alert pipeline and the search interface.', 'Coletores, o fluxo de alertas e a interface de busca.'), year: '2026' },
  { id: 'mneme', kanji: '記', name: t('MNEME', 'MNEME'), kind: t('Financial research platform', 'Plataforma de pesquisa financeira'),
    lede: t('Market research with the data in plain sight: source, date, experiment and risk checks in one place.', 'Pesquisa de mercado com os dados à vista: origem, data, experimento e controles de risco no mesmo lugar.'),
    notes: [t('Pipelines keep dates and sources reproducible', 'Pipelines preservam datas e origem para reproduzir análises'), t('Time-ordered validation reduces leakage', 'Validação cronológica reduz vazamento de informação futura'), t('Risk checks before every simulation', 'Controles de risco antes de cada simulação')],
    stack: 'Python, TypeScript, data, local AI', links: [{ label: LV, href: 'https://mneme-1b8.pages.dev/' }, { label: CD, href: 'https://github.com/Inwtn/MNEME' }], role: t('Contributed to data, research, services, interface and infrastructure.', 'Contribuição em dados, pesquisa, serviços, interface e infraestrutura.'), year: '2026' },
  { id: 'recon', kanji: '照', name: t('Bank Reconciliation', 'Conciliação bancária'), kind: t('Finance API', 'API financeira'),
    lede: t('Drop in an OFX or CSV statement. See what matched, what didn’t, and what still needs review.', 'Importe um extrato OFX ou CSV. O sistema mostra o que bateu, o que divergiu e o que ainda precisa de revisão.'),
    notes: [t('Compares amount, type and date', 'Compara valor, natureza e data'), t('One-day tolerance for settlement', 'Tolerância de um dia na compensação'), t('Separate read and admin roles', 'Perfis de leitura e administração separados')],
    stack: 'Java, Spring Boot, PostgreSQL, Testcontainers', links: [{ label: CD, href: 'https://github.com/Inwtn/bank-reconciliation' }], role: t('Open source project: API, matching rules and tests.', 'Projeto open source: API, regras de conciliação e testes.'), year: '2025' },
  { id: 'sync', kanji: '同', name: t('Finance Sync API', 'Finance Sync API'), kind: t('Integration', 'Integração'),
    lede: t('A small API that sends financial entries to Google Sheets as they arrive.', 'Uma API pequena que leva lançamentos financeiros para o Google Sheets assim que eles chegam.'),
    notes: [t('Date, type, category, description, amount', 'Data, tipo, categoria, descrição, valor'), t('Controller, DTO and service kept apart', 'Controller, DTO e serviço separados'), t('Google auth by service account', 'Autenticação do Google por conta de serviço')],
    stack: 'Java, Spring Boot, Google Sheets API', links: [{ label: CD, href: 'https://github.com/Inwtn/API-Finance-Sync' }], role: t('Personal project: the API from end to end.', 'Projeto pessoal: a API de ponta a ponta.'), year: '2025' },
  { id: 'stream', kanji: '映', name: t('StreamHub', 'StreamHub'), kind: t('WebRTC application', 'Aplicação WebRTC'),
    lede: t('Private screen sharing for up to five viewers. The video is never stored on the server.', 'Compartilhamento de tela em sala privada para até cinco pessoas. O vídeo não fica gravado no servidor.'),
    notes: [t('Server handles rooms and signaling only', 'O servidor cuida só das salas e da sinalização'), t('Separate host and viewer credentials', 'Credenciais separadas para anfitrião e espectador'), t('Connection metrics per participant', 'Métricas de conexão por participante')],
    stack: 'TypeScript, React, WebRTC, Socket.IO', links: [{ label: LV, href: 'https://streamhub-inwtn.onrender.com/' }, { label: CD, href: 'https://github.com/Inwtn/streamhub' }], role: t('Open source project: signaling server, client and diagnostics.', 'Projeto open source: servidor de sinalização, cliente e diagnósticos.'), year: '2025' },
  { id: 'lupa', kanji: '視', name: t('Lupa.NET', 'Lupa.NET'), kind: t('Static analysis', 'Análise estática'),
    lede: t('Look inside a .NET assembly without running it: decompiled C#, IL, metadata and references in one local view.', 'Olhe dentro de um assembly .NET sem executá-lo: C# reconstruído, IL, metadados e referências numa interface local.'),
    notes: [t('Service bound to the machine’s loopback', 'Serviço preso ao loopback da máquina'), t('Inspects methods without invoking them', 'Inspeciona métodos sem invocá-los'), t('Notes export as text or JSON', 'Notas exportáveis em texto ou JSON')],
    stack: 'C#, Node.js, PowerShell, ILSpy', links: [{ label: CD, href: 'https://github.com/Inwtn/lupa-net' }], role: t('Personal open source tool: analyzer, local service and interface.', 'Ferramenta pessoal open source: analisador, serviço local e interface.'), year: '2025' },
  { id: 'lab', kanji: '実', name: t('Experiments', 'Experimentos'), kind: t('Digital lab', 'Laboratório digital'),
    lede: t('Prototypes, interfaces and studies of new ways to interact. This site is one of them.', 'Protótipos, interfaces e estudos de novas formas de interação. Este site é um deles.'),
    notes: [t('Interaction prototypes', 'Protótipos de interação'), t('3D and simulation on the web', '3D e simulação na web'), t('Applied AI automation', 'Automação com IA aplicada')],
    stack: 'Three.js, GLSL, research', links: [{ label: t('GitHub', 'GitHub'), href: 'https://github.com/Inwtn' }], role: t('Research and prototypes, including this site.', 'Pesquisa e protótipos, incluindo este site.'), year: '2026' },
];

export const journey = [
  { when: t('Sep 2026 to present', 'set. 2026 até hoje'), what: t('Software engineer, 3D Lab', 'Engenheiro de software, 3D Lab'), text: t('Internal ERP modules, integrations and automation with generative AI.', 'Módulos do ERP interno, integrações e automação com IA generativa.') },
  { when: t('Feb 2025 to Jun 2026', 'fev. 2025 a jun. 2026'), what: t('Software developer', 'Desenvolvedor de software'), text: t('REST APIs and microservices with Java and Spring Boot.', 'APIs REST e microsserviços com Java e Spring Boot.') },
  { when: t('Oct 2020 to Feb 2025', 'out. 2020 a fev. 2025'), what: t('Financial analyst, Benericks Cocktail Co', 'Analista financeiro, Benericks Cocktail Co'), text: t('Cash flow, reconciliation and month-end close.', 'Fluxo de caixa, conciliação bancária e fechamento.') },
  { when: t('2025 to present', '2025 até hoje'), what: t('Systems Analysis and Development, Newton Paiva', 'Análise e Desenvolvimento de Sistemas, Newton Paiva'), text: t('', '') },
];
export const stack = ['Java, Spring Boot', 'PHP, Laravel', 'Python', 'TypeScript', 'React, Next.js', 'Node.js', 'PostgreSQL, MySQL', 'Docker', 'WebRTC', 'LLMs, RAG', 'Three.js, GLSL', 'GSAP'];

// The film: each shot is a stretch of the camera's loop, [start, end) in 0..1
export type Shot = { id: string; kanji: string; title: L; a: number; b: number; side?: 'r' | 'c'; place?: L }; // side: where the words are; left if not said, 'c' = across the foot of the frame
const P0 = 0.25, PW = 0.055;
export const shots: Shot[] = [
  { id: 'open', kanji: '序', title: t('Opening', 'Abertura'), a: 0, b: 0.08 },
  { id: 'about', kanji: '思', title: t('About', 'Sobre'), a: 0.08, b: 0.165 },
  { id: 'gate', kanji: '門', title: t('The gate', 'O portal'), a: 0.165, b: P0, side: 'c' },
  ...projects.map((p, i) => ({ id: p.id, kanji: p.kanji, title: p.name, a: P0 + i * PW, b: P0 + (i + 1) * PW })),
  { id: 'process', kanji: '道', title: t('Process', 'Processo'), a: P0 + 8 * PW, b: 0.765, side: 'r' },
  { id: 'journey', kanji: '歩', title: t('Experience', 'Trajetória'), a: 0.765, b: 0.85 },
  { id: 'tools', kanji: '具', title: t('Tools', 'Ferramentas'), a: 0.85, b: 0.915, side: 'r' },
  { id: 'contact', kanji: '縁', title: t('Contact', 'Contato'), a: 0.915, b: 1 },
];
export const shotAt = (u: number) => { const x = ((u % 1) + 1) % 1; return Math.max(0, shots.findIndex((s) => x >= s.a && x < s.b)); };
export const shotMid = (i: number) => (shots[i].a + shots[i].b) / 2;
