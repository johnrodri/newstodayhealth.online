# Radar de Licitaciones — Área de membros (Espanha)

Web app (MVP) do radar de licitações da Espanha para pequenas empresas.
Fontes oficiais: **TED** (Tenders Electronic Daily, UE) e **PLACSP**
(Plataforma de Contratación del Sector Público). Interface em espanhol.
Sem banco de dados, sem autenticação, sem variáveis de ambiente, sem
add-ons pagos.

## O que inclui

- **Radar:** licitações da Espanha ao vivo do TED (rota de servidor
  `/api/tenders`; a API do TED não envia cabeçalho CORS, por isso a chamada
  é sempre server-side). Se o TED falhar, cai para a amostra real de 60
  licitações do TED de 04/12/2026 (`data/ted-sample.json`), com banner claro
  «Modo muestra — datos reales de TED del 04/12/2026, no en vivo».
- **Filtros:** busca por texto (título/órgão/cidade), setor por CPV,
  região (19 regiões espanholas — o filtro é por região, não por cidade),
  valor mínimo/máximo (licitações sem valor publicado nunca são excluídas
  silenciosamente), prazo (7/15/30 dias) e ordenação por prazo/valor.
  Paginação de 15 por página.
- **PLACSP:** feed Atom oficial `sindicacion_643` (o feed 1044 devolvia
  erros de acesso — não é usado). O feed é uma cadeia cronológica pesada
  (~17 MB por página) e a sua própria data parou em 30/11/2026; a cobertura
  aqui é sempre **parcial** e o painel «Cobertura PLACSP» diz isso. O script
  `scripts/fetch-placsp-seed.mjs` (Node, sem dependências) baixa no máximo
  as 2 primeiras páginas em build-time e grava `public/data/placsp-seed.json`;
  nunca quebra o build — em caso de erro grava uma seed vazia com nota
  honesta. A rota `/api/placsp-sync` (GET) baixa no máximo 3 páginas e o
  frontend guarda o resultado em `localStorage` (`placsp_cache_v1`).
- **Favoritos** (`radar_favorites_v1`), **buscas guardadas**
  (`radar_saved_searches_v1`), **perfil da empresa** (`radar_profile_v1`) e
  **checklist** por licitação (`radar_checklist_v1`) — tudo em localStorage,
  sem registro. O aviso está visível em «Mi empresa» e no rodapé.
- **Bid/no-bid:** resumo determinístico calculado só a partir de campos
  reais do aviso (dias para o prazo, valor presente/ausente, CPV e região
  vs. perfil da empresa), com o aviso «Lee siempre los pliegos oficiales
  antes de decidir». Nada inventado.
- **Quién ganó antes:** adjudicações ao vivo do TED (`form-type=result`);
  se falhar, só as 3 adjudicações verificadas do TED (Iberdrola Clientes
  €4.957.640,16 · TED 757188-2026; Schindler €585.791,32 · TED 757006-2026;
  Orona €531.752,76 · TED 757134-2026), com link ao aviso oficial.
- **Plan Pro — 49 €/mês:** o que inclui, garantia de 14 dias e a nota
  honesta de que este MVP ainda não tem pagamento nem checkout real.

## Rodar localmente

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # corre o prebuild (seed PLACSP) e depois o build do Next.js
npm run start    # serve o build de produção
```

## Deploy na Vercel

1. Subir esta pasta para o repositório GitHub `johnrodri/newstodayhealth.online`
   (esta app NÃO vai para a pasta da página de vendas `radar-licitaciones-espana/`).
2. Na Vercel: **Import** o repositório, **Root Directory**:
   `radar-licitaciones-espana-app`.
3. Nenhuma variável de ambiente é necessária. Plano **Hobby** (gratuito).
4. O `vercel.json` já traz o cron diário `0 6 * * *` para
   `/api/placsp-sync`. **Atenção:** no plano Hobby o cron corre no máximo
   **uma vez por dia** — a sincronização de 15 minutos da versão anterior
   não é possível neste plano, e a interface diz isso.

## Estrutura

```
app/            layout, page (todas as abas), globals.css
app/api/        tenders · awards · placsp-sync
lib/            ted.ts · placsp.ts · types.ts · constants.ts · scoring.ts · checklist.ts
data/           ted-sample.json (60 licitações reais do TED, 04/12/2026)
public/data/    placsp-seed.json (gerado em build-time; vazio-com-nota se o feed falhar)
scripts/        fetch-placsp-seed.mjs (seed PLACSP, nunca quebra o build)
vercel.json     cron diário (Hobby: máx. 1/dia)
```
