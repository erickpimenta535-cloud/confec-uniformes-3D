# Raiz Uniformes — site institucional com personalizador 3D e análise por IA

Projeto em React + Vite + Three.js com servidor Node/Express para análise de imagens por IA.

## Requisitos
- Node.js 20 ou superior recomendado
- VS Code
- Chave da OpenAI API para habilitar a análise de imagens

## Instalação no VS Code
1. Extraia o ZIP e abra a pasta `confec_uniformes_site` no VS Code.
2. No terminal, execute:

```bash
npm install
```

3. Copie `.env.example` para `.env` na raiz do projeto.
4. Abra `.env` e configure sua chave:

```env
OPENAI_API_KEY=sua_chave_da_api
OPENAI_MODEL=gpt-5.4-mini
PORT=3000
```

5. Inicie o projeto:

```bash
npm run dev
```

6. Acesse `http://localhost:3000`.

## Como funciona a análise por IA
1. No personalizador, escolha **uma prancha completa** com os diferentes lados do uniforme.
2. Clique em **Analisar com IA**.
3. O servidor envia a imagem para um modelo com visão pela OpenAI Responses API.
4. A IA retorna caixas delimitadoras normalizadas para camisa frente/costas, short frente/costas e mangas independentes quando estiverem visíveis.
5. O navegador recorta as regiões identificadas e preenche os campos correspondentes do personalizador. Os recortes aparecem para conferência e podem ser substituídos manualmente.

A imagem é processada em memória pelo servidor e encaminhada à API para análise; o projeto não salva a prancha no disco. As imagens recortadas permanecem no navegador durante a sessão.

## Limitações importantes
- A análise visual estima as caixas de cada peça. Em pranchas com fundo complexo, peças sobrepostas, baixa resolução ou perspectiva, os recortes podem precisar de correção manual.
- Esta integração faz detecção e recorte por caixas; ela não cria uma máscara perfeita de remoção de fundo nem reconstrói automaticamente tecido, costuras ou mapas UV profissionais.
- Para resultado industrial, use modelos GLB/GLTF com mapas UV separados para frente, costas, mangas e shorts. A IA organiza a referência; o mapeamento UV é que faz a textura acompanhar a malha 3D.
- O uso da API pode gerar cobrança na conta da API. A assinatura do ChatGPT não inclui automaticamente créditos da API.
- Não exponha `OPENAI_API_KEY` no React, em arquivos `src/` ou no GitHub. O `.env` já está ignorado pelo `.gitignore`.

## Personalizações
- `src/main.jsx`: identidade institucional, número de WhatsApp e campos do orçamento.
- `src/JerseyPreview3D.jsx`: geometria, câmera, materiais e texturas do visualizador.
- `src/styles.css`: estilos visuais.
- `server/index.js`: endpoint de análise da imagem e integração com a API.


## Configuração da IA (Google Gemini)

O servidor usa a Gemini API para analisar a prancha de uniforme. A chave fica somente no servidor, no arquivo `.env`.

1. Abra `.env` na pasta `confec_uniformes_site`.
2. Substitua `COLE_SUA_CHAVE_GEMINI_AQUI` pela chave criada no Google AI Studio.
3. Salve o arquivo.
4. Execute `npm install` e `npm run dev`.

O arquivo `.env.example` é apenas um modelo de configuração. O `.env` é o arquivo efetivamente lido pelo servidor. Os dois ficam na raiz, no mesmo nível de `package.json`. O `.gitignore` já impede que `.env` seja enviado ao Git.

Modelo padrão: `gemini-3.8-flash`. A disponibilidade e os limites gratuitos dependem do projeto/conta e devem ser conferidos no AI Studio. O projeto limita as análises por IP para evitar chamadas repetidas.
