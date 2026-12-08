# Design system do Treino CCST

Interface retrô de computador com as cores do Mulher Digital. Petróleo é a base, limão é o destaque e laranja dá o contraste. Todo o visual está em `css/estilo.css`.

## Como o CSS está organizado

1. Tokens base. Paleta, fontes, espaços e forma.
2. Papéis semânticos por tema. Nomes como `--janela`, `--texto` e `--ok-bg`, que mudam entre claro e escuro.
3. Base. Corpo da página, títulos, foco e sprites.
4. Componentes. Janela, botão, chip, barra de progresso, estatística, alternativa e diálogo.
5. Estrutura das telas. Topo, home, questão, resultado.
6. Responsivo, movimento reduzido e impressão.

Nenhuma cor aparece fora da seção 1. Um componente usa os papéis da seção 2 e só usa um token da paleta direto quando a cor é igual nos dois temas, como o limão do acerto.

## Paleta

| Token | Hex | Uso |
|---|---|---|
| `--cor-petroleo` | #135a6b | Fundo da página no tema claro, barra de título no escuro |
| `--cor-petroleo-escuro` | #0b3a46 | Topo, rodapé, barra de título no claro |
| `--cor-petroleo-noite` | #06252d | Fundo da página no tema escuro |
| `--cor-petroleo-janela` | #0e3640 | Janela no tema escuro |
| `--cor-petroleo-claro` | #7fb8c4 | Contornos no tema escuro |
| `--cor-petroleo-nevoa` | #d6eaee | Alternativa selecionada no claro |
| `--cor-limao` | #c8e65a | Destaque, acerto, foco sobre petróleo |
| `--cor-laranja` | #f26a2e | Botão primário, erro |
| `--cor-laranja-escuro` | #a83a0c | Texto do botão de perigo no claro |
| `--cor-laranja-claro` | #ffb08a | Fundo de erro no claro, perigo no escuro |
| `--cor-creme` | #fff6e6 | Janela no tema claro |
| `--cor-creme-escuro` | #f3e6cc | Superfície secundária no claro |
| `--cor-tinta` | #10232a | Texto e contornos |
| `--cor-tinta-suave` | #3f5c63 | Texto secundário no claro |
| `--cor-nevoa-escura` | #b9d3d8 | Texto secundário no escuro |
| `--cor-branco` | #ffffff | Título da home, texto no topo |

## Tipografia

- `--fonte-display` é Space Mono. Serve para barras de título, chips, números, botões grandes e títulos `h1` e `h2` das janelas.
- `--fonte-texto` é Atkinson Hyperlegible. Serve para todo o texto corrido, enunciados e alternativas.
- O enunciado usa `--texto-l` (19px) com entrelinha 1,6 e no máximo 70 caracteres por linha.
- Sem internet, as duas fontes caem para fontes do sistema.

## Espaço e forma

- Espaços em base 4px, de `--esp-1` (4px) a `--esp-7` (48px).
- Raios `--raio-p` (4px) para botões e chips pequenos e `--raio-m` (8px) para janelas e cartões.
- Bordas `--borda` (2px) e `--borda-forte` (3px).
- Sombras sólidas deslocadas `--sombra-p` (3px) e `--sombra-m` (6px), sempre com `--sombra-cor`.
- Alvo de toque mínimo `--alvo-min` (44px).

## Componentes

**Janela** (`.janela`). Bloco de conteúdo com `.janela-barra` e `.janela-corpo`. A barra tem um nome de arquivo e os botões decorativos `_ □ ×`. Ela é `aria-hidden`, então o título real fica dentro do corpo. No JavaScript, gere com `janela(titulo, corpo, { tag, cls, attrs })`.

**Botão** (`.btn`). Secundário por padrão. Variantes `.prim` (laranja, ação principal, um por área), `.perigo` (apagar e reiniciar, com ícone ⚠), `.grande` e `.mini`. Todos têm no mínimo 44px de altura. O estado desabilitado usa borda tracejada e texto suave.

**Chip** (`.chip`). Etiqueta em pílula. Variantes `.chip-limao`, `.chip-laranja` e os estados do set `.estado.nao-iniciada`, `.em-andamento`, `.finalizada` (com ✓) e `.reiniciada` (com ↺).

**Barra de progresso em blocos** (`.trilho > i` e `.tema-linha .barra > i`). Blocos de 10px com intervalo de 3px. A largura vem do JavaScript.

**Cartão de estatística** (`.stat`). Número grande em Space Mono e rótulo embaixo. `.ok` leva ✓ e fundo limão, `.bad` leva ✗ e fundo laranja.

**Alternativa** (`.alt`). Estados `.sel` (selecionada, borda grossa), `.certa` (limão, borda grossa sólida, selo ✓), `.errada` (laranja, borda grossa tracejada, selo ✗) e `:disabled` (revisão, sem sombra). As mesmas regras valem para `.cel` (relacionar), `.sn-linha` (sim ou não), `.lac-n` (lacunas) e `.gc` (grade de questões).

**Diálogo** (`dialog.dialogo`). Uma janela com barra `aviso.exe`, título, texto e botões alinhados à direita. O botão de confirmar é `.prim`.

**Outros**. `.fb` (feedback com cabeçalho colorido), `.balao` (balão de fala), `.dica`, `.trava-info`, `.selo` (letras do relacionar, cores `.cor-0` a `.cor-5`) e `.brilho` (estrela de 4 pontas em SVG, gerada por `brilho(cor)`).

## Regras de uso

- Acerto e erro nunca dependem só de cor. Sempre há ✓ ou ✗ em texto, e o erro usa borda tracejada.
- Use um botão `.prim` por grupo de ações.
- Sprites pixel art recebem contorno creme e sombra pela classe `.sprite`. Não ponha texto dentro de imagens.
- Conteúdo gerado por CSS que só decora usa texto alternativo vazio, por exemplo `content: "✓" / ""`.
- Animações ficam dentro de `prefers-reduced-motion: no-preference` e o bloco de movimento reduzido zera transições.

## Contraste

Meta WCAG 2.1 AA. Texto normal 4,5:1. Texto grande, contornos de componentes e foco 3:1.

| Tema | Par | Contraste |
|---|---|---|
| claro | tinta sobre creme | 15,11:1 |
| claro | tinta-suave sobre creme-escuro | 5,82:1 |
| claro | creme sobre petróleo | 7,24:1 |
| claro | branco sobre petróleo-escuro | 12,30:1 |
| claro | tinta sobre laranja (primário) | 5,31:1 |
| claro | laranja-escuro sobre creme (perigo) | 5,98:1 |
| claro | tinta sobre limão (acerto) | 11,52:1 |
| claro | tinta sobre laranja-claro (erro) | 9,13:1 |
| claro | foco petróleo sobre creme | 7,24:1 |
| claro | foco limão sobre petróleo | 5,52:1 |
| escuro | creme sobre petróleo-janela | 12,08:1 |
| escuro | névoa-escura sobre petróleo-janela | 8,25:1 |
| escuro | laranja-claro sobre petróleo-janela (perigo) | 7,30:1 |
| escuro | tinta sobre petróleo-claro (letra) | 7,37:1 |
| escuro | borda petróleo-claro sobre petróleo-noite | 7,29:1 |
| escuro | foco limão sobre petróleo-janela | 9,21:1 |

Dois pares não passam e por isso não são usados. Branco sobre laranja fica em 3,05:1 e laranja sobre creme como texto fica em 2,85:1.

## Como adicionar um componente

1. Veja se um componente existente resolve com uma variante. Prefira `.btn.algo` a um botão novo.
2. Se precisar de uma cor nova, crie o token na seção 1, dê um papel na seção 2 para os dois temas e meça o contraste com os fundos onde ele aparece.
3. Escreva o CSS na seção 4 usando só papéis, espaços, raios, bordas e sombras dos tokens.
4. Garanta foco visível, alvo de 44px e um sinal que não seja só cor.
5. Teste nos dois temas, em 390px e em 1440px, e acrescente o componente a este documento.
