# Mestre IA

RPG de navegador em que uma IA é a mestre. Cada partida começa com um mundo novo
(fantasia, cyberpunk, faroeste espacial, o que a mestre sortear), com NPCs que têm
personalidade, objetivo e segredo. Você escolhe opções ou escreve o que quer fazer.

Como começa uma partida:
1. Você escolhe uma caricatura e dá um nome ao personagem.
2. A mestre cria o mundo e propõe classes que fazem sentido nele.
3. Você escolhe uma classe, ou inventa a sua (a mestre ajusta, o código mantém justo).
4. A história começa.

## No jogo

- Barra de cima: seu retrato, vida, ouro e o lugar onde você está.
- Menu em forma de livro (`Esc`): **Diário** (tudo o que aconteceu, com busca), **Inventário**,
  **Personagem**, **Pessoas** (quem você conheceu e a última coisa que disseram), **Mundo** e **Sistema**.
- Atalhos: `J` diário, `I` inventário, `C` personagem, `P` pessoas, `M` mundo, `1`–`4` escolhem opções.

## Atualizar no seu PC

```bash
git pull
```

Depois pare o servidor (`Ctrl + C`) e rode `npm start` de novo.

## Rodar

Precisa só do Node.js 20 ou mais novo. Não tem dependências para instalar.

```bash
npm start
```

Abra http://localhost:3000. Sem configuração nenhuma, o jogo usa o **mestre falso**
(respostas prontas, grátis, sem internet), que serve para testar tudo.

## Usar uma IA de verdade

Copie `.env.example` para `.env` e escolha:

- `PROVIDER=gemini` + `GEMINI_API_KEY=...` (chave do Google AI Studio; confira os limites da faixa gratuita)
- `PROVIDER=ollama` + Ollama rodando no seu PC (`ollama pull llama3.1`)

O `.env` não vai para o git.

## Retratos realistas

Cada personagem (você e os NPCs) ganha um retrato gerado pelo [Pollinations](https://pollinations.ai).
Eles são feitos em segundo plano: a caricatura aparece primeiro e a arte entra sozinha quando fica pronta.
As imagens ficam salvas em `data/portraits/`, então cada uma só é gerada uma vez.

- Sem chave: grátis, uma imagem a cada ~45 s, com uma marquinha no canto.
- Com chave grátis de enter.pollinations.ai em `POLLINATIONS_KEY` no `.env`: mais rápido e sem marca.
- `IMAGES=off` no `.env` desliga e deixa só as caricaturas.

## Testes

```bash
npm test
```

## Como está organizado

| Pasta | O quê |
|---|---|
| `src/engine/rules.js` | Dados, testes de atributo, limites. Números são decididos aqui, nunca pela IA. |
| `src/engine/schema.js` | Valida e corrige o JSON que a IA devolve. |
| `src/engine/state.js` | Estado da partida e o que o navegador pode ver (sem segredos dos NPCs). |
| `src/engine/prompts.js` | Instruções da mestre, bíblia do mundo e crônica enviadas a cada turno. |
| `src/providers/` | A "tomada" de IA: mock, gemini, ollama. |
| `src/game.js` | Orquestra: pede à IA, refaz o pedido se vier formato errado, aplica. |
| `src/server.js` | Servidor HTTP sem dependências + API. |
| `public/avatars.js` | As caricaturas que o jogador pode escolher (usado pela tela e pelo servidor). |
| `public/` | Tela: HTML, CSS, JS e retratos gerados por código. |

## Status

- Mestre falso: validado (42 testes automáticos + jogo aberto no navegador, sem erros no console).
- Gemini: funcionando com a IA real (testado pelo Arthur no PC).
- Ollama: implementado, testado só com respostas simuladas.
- Retratos: testados com um Pollinations simulado; a chamada real ao Pollinations ainda não foi validada.
