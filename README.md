# Treino para o exame CCST

Simulados de treino para o exame **Cisco CCST Cybersecurity (100-160)**, com questões da apostila do **Mulher Digital**.
Roda direto no navegador, sem servidor e sem instalação.

## Como executar

Dê um duplo clique em `index.html` (ou arraste o arquivo para o navegador).
O progresso fica salvo no próprio navegador (`localStorage`).

## O que tem

- 230 questões da apostila, em **5 sets de 46 questões**, cada um com cronômetro de 50 minutos. (Nove questões abertas convertidas em verdadeiro/falso ficaram de fora, por não completarem um set.)
- Feedback imediato (acerto/erro, resposta correta e justificativa da apostila) e resultados por set e geral, com desempenho por tema.
- Tema claro/escuro, salvamento de progresso e do tempo restante (o cronômetro continua correndo se a página for fechada).

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `index.html` | página do site |
| `css/estilo.css` | estilos (design system da pasta `design site`) |
| `js/app.js` | lógica do site |
| `js/questoes.js` | questões e sets (**gerado**, não editar à mão) |
| `assets/` | objetos pixel art (computador, lupa, modem e cadeado) com fundo transparente, derivados de `design site/` |
| `design site/` | referências originais do design system e das imagens |
| `tools/gerar_questoes.py` | gera `js/questoes.js` a partir da apostila: `python tools/gerar_questoes.py` |
| `tools/processar_imagens.py` | gera os arquivos de `assets/`: `python tools/processar_imagens.py` (requer Pillow e NumPy) |
| `Apostila completa CCST Cybersecurity 100-160.html` | apostila (fonte das questões) |

## Observações sobre as questões

- Enunciados, alternativas e numeração são transcritos da apostila sem alteração. Os gabaritos seguem as resoluções da apostila.
- Questões de completar frases viraram alternativas selecionáveis usando só as opções do próprio enunciado
  (na q82, a resposta "Reconhecimento passivo" não estava entre as opções e foi incluída a partir da resolução).
- As 39 questões abertas (formato flashcard) viraram **verdadeiro/falso**: o enunciado original é mantido, seguido de uma
  "resposta proposta". Nas verdadeiras, a proposta é a resposta da apostila; nas falsas, é um termo contrastante citado na
  própria resolução (por exemplo, IDS no lugar de IPS).
- Os temas seguem as seções da apostila.

## Fonte dos títulos

Os títulos usam **League Spartan**. Se a fonte não estiver instalada, o site a carrega do Google Fonts quando há internet;
sem internet, usa uma fonte sem serifa semelhante. Para uso 100% offline, salve o arquivo da fonte em `fonts/` e
referencie-o em `css/estilo.css` (comentário no início do arquivo).
