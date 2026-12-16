import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowDown, ArrowRight, ArrowUpRight, Menu, X, Instagram, MessageCircle,
  Shirt, Trophy, Users, Scissors, Upload, Image as ImageIcon, CheckCircle2,
  MapPin, Clock3, Heart, ChevronDown, Sparkles, ScanSearch, LoaderCircle
} from "lucide-react";
import "./styles.css";
import JerseyPreview3D from "./JerseyPreview3D.jsx";

const WHATSAPP_NUMBER = "5511999999999"; // TROQUE pelo WhatsApp da confecção, com DDI e DDD.

const products = [
  { name: "Uniformes de futebol", type: "Esportivo", description: "Identidade para o time dentro e fora de campo.", tag: "Mais procurado", icon: Trophy },
  { name: "Uniformes de vôlei", type: "Esportivo", description: "Conforto e personalidade para cada partida.", tag: "Personalizável", icon: Users },
  { name: "Uniformes de basquete", type: "Esportivo", description: "Modelos pensados para acompanhar o movimento.", tag: "Personalizável", icon: Shirt },
  { name: "Uniformes empresariais", type: "Profissional", description: "Sua marca presente na rotina da equipe.", tag: "Corporativo", icon: Scissors },
];

const models = ["Futebol tradicional", "Futebol gola V", "Futebol gola redonda", "Vôlei", "Basquete", "Empresarial"];

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [model, setModel] = useState(models[0]);
  const [teamName, setTeamName] = useState("");
  const [number, setNumber] = useState("10");
  const [color, setColor] = useState("#174d38");
  const [quantity, setQuantity] = useState("15");
  const [notes, setNotes] = useState("");
  const [artwork, setArtwork] = useState({ front: "", back: "", shortFront: "", shortBack: "" });
  const [artNames, setArtNames] = useState({});
  const [fullSheet, setFullSheet] = useState("");
  const [fullSheetName, setFullSheetName] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisMessage, setAnalysisMessage] = useState("");
  const [detectedParts, setDetectedParts] = useState([]);
  const referenceFileRef = useRef(null);
  const fileRefs = { front: useRef(null), back: useRef(null), shortFront: useRef(null), shortBack: useRef(null) };

  const goTo = (id) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const handleArtwork = (key, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    if (!file.type.startsWith("image/")) { alert("Selecione um arquivo de imagem."); return; }
    if (file.size > 8 * 1024 * 1024) { alert("Cada imagem deve ter no máximo 8 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      setArtwork(prev => ({ ...prev, [key]: String(reader.result) }));
      setArtNames(prev => ({ ...prev, [key]: file.name }));
    };
    reader.readAsDataURL(file);
  };

  const handleReferenceBoard = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setAnalysisMessage("Use uma imagem JPG, PNG ou WEBP.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setAnalysisMessage("A prancha deve ter no máximo 8 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFullSheet(String(reader.result));
      setFullSheetName(file.name);
      setDetectedParts([]);
      setAnalysisMessage("Imagem carregada. Clique em Analisar com IA para separar as peças.");
    };
    reader.onerror = () => setAnalysisMessage("Não foi possível ler essa imagem. Tente outro arquivo.");
    reader.readAsDataURL(file);
  };

  const cropDetectedPart = (imageDataUrl, box) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const x = Math.max(0, Math.floor((box.x / 1000) * img.naturalWidth));
      const y = Math.max(0, Math.floor((box.y / 1000) * img.naturalHeight));
      const width = Math.min(img.naturalWidth - x, Math.ceil((box.width / 1000) * img.naturalWidth));
      const height = Math.min(img.naturalHeight - y, Math.ceil((box.height / 1000) * img.naturalHeight));
      if (width < 24 || height < 24) { reject(new Error("A IA encontrou uma área pequena demais para recortar.")); return; }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) { reject(new Error("Não foi possível preparar o recorte da imagem.")); return; }
      ctx.drawImage(img, x, y, width, height, 0, 0, width, height);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("Não foi possível abrir a imagem para recorte."));
    img.src = imageDataUrl;
  });

  const analyzeUniformBoard = async () => {
    if (!fullSheet) {
      setAnalysisMessage("Primeiro escolha uma imagem com a prancha do uniforme.");
      return;
    }
    setIsAnalyzing(true);
    setAnalysisMessage("A IA está analisando a prancha e procurando frente, costas e shorts...");
    setDetectedParts([]);
    try {
      const response = await fetch("/api/analyze-uniform", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl: fullSheet })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Não foi possível analisar a imagem.");
      const roles = {
        shirt_front: { key: "front", label: "Camisa — frente" },
        shirt_back: { key: "back", label: "Camisa — costas" },
        short_front: { key: "shortFront", label: "Short — frente" },
        short_back: { key: "shortBack", label: "Short — costas" },
        left_sleeve: { key: null, label: "Manga esquerda" },
        right_sleeve: { key: null, label: "Manga direita" }
      };
      if (!payload.analysis || !Array.isArray(payload.analysis.parts)) {
        throw new Error("A resposta da IA veio incompleta. Tente novamente com uma imagem mais nítida.");
      }
      const nextArtwork = {};
      const nextNames = {};
      const visibleParts = [];
      for (const part of payload.analysis.parts) {
        const info = roles[part.role];
        if (!info) continue;
        const cropped = await cropDetectedPart(fullSheet, part);
        visibleParts.push({ ...part, label: info.label, preview: cropped });
        if (info.key && (!nextArtwork[info.key] || Number(part.confidence || 0) > Number(nextArtwork[`${info.key}Confidence`] || 0))) {
          nextArtwork[info.key] = cropped;
          nextArtwork[`${info.key}Confidence`] = Number(part.confidence || 0);
          nextNames[info.key] = `IA — ${info.label}`;
        }
      }
      if (!visibleParts.length) {
        throw new Error("Não encontrei partes de uniforme com confiança suficiente. Tente uma imagem frontal, nítida e com fundo simples.");
      }
      const cleanArtwork = { ...artwork };
      Object.entries(nextArtwork).forEach(([key, value]) => { if (!key.endsWith("Confidence")) cleanArtwork[key] = value; });
      setArtwork(cleanArtwork);
      setArtNames(prev => ({ ...prev, ...nextNames }));
      setDetectedParts(visibleParts);
      const filled = Object.keys(nextNames).length;
      const lowConfidence = visibleParts.some(part => Number(part.confidence || 0) < 65);
      const missing = payload.analysis.missing_parts?.length
        ? ` Não identificadas: ${payload.analysis.missing_parts.join(", ")}.`
        : "";
      setAnalysisMessage(`${payload.analysis.summary || "Análise concluída."} ${filled} área(s) aplicada(s) ao personalizador.${missing} ${lowConfidence ? "Confira com atenção os recortes de menor confiança." : "Confira os recortes antes de solicitar o orçamento."}`);
    } catch (error) {
      setAnalysisMessage(error.message || "Erro inesperado durante a análise.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const sendQuote = () => {
    if (!quantity || Number(quantity) < 1) {
      alert("Informe uma quantidade válida.");
      return;
    }
    const message = [
      "Olá! Vim pelo site e gostaria de conversar sobre um orçamento.",
      "",
      `Modelo/kit: ${model}`,
      `Nome do time/empresa: ${teamName || "Não informado"}`,
      `Número de referência: ${number || "Não informado"}`,
      `Quantidade aproximada: ${quantity} peças`,
      `Cor principal: ${color}`,
      `Observações: ${notes || "Nenhuma"}`,
      "",
      `Imagens selecionadas: ${Object.entries(artNames).filter(([,v]) => v).map(([k,v]) => `${k}: ${v}`).join("; ") || "Nenhuma"}`,
      "As imagens devem ser anexadas manualmente nesta conversa do WhatsApp."
    ].join("\n");
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <header className="header">
        <a className="brand" href="#inicio" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark"><Shirt size={22} strokeWidth={2.2} /></span>
          <span>RAIZ<span className="brand-light"> UNIFORMES</span><small>VESTINDO HISTÓRIAS</small></span>
        </a>
        <button className="mobile-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="Abrir menu">
          {menuOpen ? <X /> : <Menu />}
        </button>
        <nav className={menuOpen ? "nav nav-open" : "nav"}>
          <a href="#inicio" onClick={() => setMenuOpen(false)}>Início</a>
          <a href="#historia" onClick={() => setMenuOpen(false)}>Nossa história</a>
          <a href="#colecoes" onClick={() => setMenuOpen(false)}>O que fazemos</a>
          <a href="#galeria" onClick={() => setMenuOpen(false)}>Galeria</a>
          <button className="nav-cta" onClick={() => goTo("monte-kit")}>Monte seu kit <ArrowUpRight size={16} /></button>
        </nav>
      </header>

      <main>
        <section className="hero" id="inicio">
          <div className="hero-bg"></div>
          <div className="hero-content">
            <div className="eyebrow"><span></span> FEITO COM PROPÓSITO. FEITO PARA VESTIR.</div>
            <h1>Mais que um uniforme.<br /><em>Uma história</em> para vestir.</h1>
            <p>Tradição, dedicação e identidade em cada detalhe. Conheça quem está por trás dos uniformes que representam equipes e pessoas.</p>
            <div className="hero-actions">
              <button className="button button-primary" onClick={() => goTo("historia")}>Conheça nossa história <ArrowRight size={17} /></button>
              <button className="button button-ghost" onClick={() => goTo("monte-kit")}>Monte seu kit <ArrowUpRight size={17} /></button>
            </div>
            <div className="hero-note"><span className="note-line"></span> IDENTIDADE QUE UNE. QUALIDADE QUE PERMANECE.</div>
          </div>
          <div className="hero-side-label">DESDE 20XX · FEITO NO BRASIL</div>
          <a className="scroll-cue" href="#historia"><ArrowDown size={16} /> ROLE PARA CONHECER</a>
        </section>

        <section className="intro section-wrap" id="historia">
          <div className="section-kicker">01 / QUEM SOMOS</div>
          <div className="intro-grid">
            <div>
              <h2>Toda grande história<br />começa com <em>um propósito.</em></h2>
              <p className="lead">A nossa começou com o desejo de transformar ideias em uniformes que carregam identidade, união e orgulho.</p>
            </div>
            <div className="story-copy">
              <p>A <strong>Raiz Uniformes</strong> nasceu de um sonho: criar peças que representassem muito mais do que uma equipe. Desde o começo, acreditamos que cada uniforme conta uma história — de amizade, dedicação, trabalho e conquistas.</p>
              <p>Com atenção aos detalhes e compromisso em cada etapa, seguimos construindo nossa trajetória ao lado de pessoas, times e empresas que confiam no nosso trabalho.</p>
              <p>Hoje, nosso objetivo continua o mesmo: entregar qualidade, valorizar cada projeto e fazer parte de novas histórias.</p>
              <span className="signature">Nossa história continua sendo escrita com você.</span>
            </div>
          </div>
          <div className="stats-row">
            <div><strong>01</strong><span>Uma história feita de dedicação</span></div>
            <div><strong>100%</strong><span>Compromisso em cada detalhe</span></div>
            <div><strong>∞</strong><span>Possibilidades de criar</span></div>
          </div>
          <p className="placeholder-note">Personalize este texto com a história verdadeira da confecção antes de publicar.</p>
        </section>

        <section className="values-band">
          <div className="values-inner">
            <div><span className="value-icon"><Heart size={21}/></span><div><b>Feito com cuidado</b><small>Respeito por cada projeto.</small></div></div>
            <div><span className="value-icon"><Scissors size={21}/></span><div><b>Atenção aos detalhes</b><small>Da ideia ao acabamento.</small></div></div>
            <div><span className="value-icon"><Users size={21}/></span><div><b>Feito para pessoas</b><small>Identidade que conecta.</small></div></div>
          </div>
        </section>

        <section className="collections section-wrap" id="colecoes">
          <div className="section-heading">
            <div><div className="section-kicker">02 / NOSSO TRABALHO</div><h2>O que fazemos<span className="dot">.</span></h2></div>
            <p>Cada modalidade tem seu jeito de jogar, trabalhar e se expressar. Criamos uniformes que acompanham cada identidade.</p>
          </div>
          <div className="collection-grid">
            {products.map((item, index) => {
              const Icon = item.icon;
              return <article className="collection-card" key={item.name}>
                <div className={`collection-art art-${index + 1}`}><Icon size={36} strokeWidth={1.25}/><span>0{index + 1}</span></div>
                <div className="collection-info"><small>{item.type} · {item.tag}</small><h3>{item.name}</h3><p>{item.description}</p><button onClick={() => { setModel(item.name.replace("Uniformes de ", "")); goTo("monte-kit"); }}>Conhecer modelos <ArrowUpRight size={15}/></button></div>
              </article>;
            })}
          </div>
        </section>

        <section className="gallery-section" id="galeria">
          <div className="section-wrap">
            <div className="section-heading gallery-heading">
              <div><div className="section-kicker">03 / PORTFÓLIO</div><h2>Ideias que viram<br /><em>identidade.</em></h2></div>
              <p>Uma seleção de referências para inspirar o próximo uniforme da sua equipe.</p>
            </div>
            <div className="gallery-grid">
              <div className="gallery-tile gallery-one"><div><small>01 / ESPORTIVO</small><b>Dentro de campo,<br/>uma só identidade.</b></div></div>
              <div className="gallery-tile gallery-two"><div><small>02 / PERSONALIDADE</small><b>Detalhes que<br/>fazem diferença.</b></div></div>
              <div className="gallery-tile gallery-three"><div><small>03 / EQUIPE</small><b>Feitos para<br/>jogar juntos.</b></div></div>
            </div>
            <p className="placeholder-note light-note">As imagens desta galeria são ilustrativas. Substitua por fotos reais dos trabalhos da confecção.</p>
          </div>
        </section>

        <section className="customizer section-wrap" id="monte-kit">
          <div className="section-kicker">04 / SUA IDEIA, SEU KIT</div>
          <div className="customizer-heading">
            <div><h2>Comece a criar<br /><em>seu próximo kit.</em></h2><p>Escolha um modelo, envie uma referência e conte um pouco do que imaginou. Nossa equipe conversa com você para desenvolver a proposta.</p></div>
            <div className="customizer-stamp"><Shirt size={26}/><span>DO SEU JEITO</span></div>
          </div>
          <div className="builder">
            <div className="builder-controls">
              <label className="field-label">01 — MODELO DO UNIFORME</label>
              <div className="model-options">
                {models.map((item) => <button key={item} className={model === item ? "model-option selected" : "model-option"} onClick={() => setModel(item)}>{item}{model === item && <CheckCircle2 size={16}/>}</button>)}
              </div>
              <label className="field-label" htmlFor="team">02 — NOME DA EQUIPE OU EMPRESA</label>
              <input id="team" className="field" value={teamName} onChange={e => setTeamName(e.target.value)} placeholder="Ex.: Time Estrela" />
              <div className="two-fields">
                <div><label className="field-label" htmlFor="number">NÚMERO DE REFERÊNCIA</label><input id="number" className="field" value={number} onChange={e => setNumber(e.target.value)} maxLength={3}/></div>
                <div><label className="field-label" htmlFor="quantity">QUANTIDADE</label><input id="quantity" className="field" type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)}/></div>
              </div>
              <label className="field-label">03 — COR PRINCIPAL</label>
              <div className="color-row">
                {["#174d38", "#172b50", "#9f2028", "#17191b", "#e5e0d5", "#e2a82e"].map(c => <button key={c} aria-label={`Selecionar cor ${c}`} className={color === c ? "color-dot active" : "color-dot"} style={{backgroundColor:c}} onClick={() => setColor(c)}/>)}
                <input aria-label="Escolher outra cor" type="color" value={color} onChange={e => setColor(e.target.value)} />
              </div>
              <label className="field-label" htmlFor="notes">04 — CONTE SUA IDEIA</label>
              <textarea id="notes" className="field textarea" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Fale sobre escudo, patrocinadores, cores, nomes ou outros detalhes..." rows="4"/>
              <label className="field-label">05 — SEPARAR UMA PRANCHA COMPLETA COM IA</label>
              <div className="ai-reference-panel">
                <div className="ai-panel-title"><span className="ai-panel-icon"><Sparkles size={18}/></span><div><b>Assistente de uniformes</b><small>Identifica frente, costas e shorts na mesma imagem.</small></div><span className="ai-tag">IA VISUAL</span></div>
                <input ref={referenceFileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleReferenceBoard}/>
                <div className="ai-actions">
                  <button type="button" className="upload-box ai-choose" onClick={() => referenceFileRef.current?.click()}>
                    <span className="upload-icon"><Upload size={17}/></span><span><b>{fullSheetName || "Escolher prancha completa"}</b><small>Uma imagem com os vários lados do kit · até 8 MB</small></span><ImageIcon size={18}/>
                  </button>
                  <button type="button" className="button button-primary ai-analyze" disabled={!fullSheet || isAnalyzing} onClick={analyzeUniformBoard}>
                    {isAnalyzing ? <><LoaderCircle size={17} className="ai-spinner"/> Analisando...</> : <><ScanSearch size={17}/> Analisar com IA</>}
                  </button>
                </div>
                {fullSheet && <div className="ai-source-preview"><img src={fullSheet} alt="Prancha completa selecionada"/><span>Imagem de referência original</span></div>}
                {analysisMessage && <div className={isAnalyzing ? "ai-status is-loading" : "ai-status"} role="status">{analysisMessage}</div>}
                {detectedParts.length > 0 && <div className="ai-detected-grid">
                  {detectedParts.map((part, index) => <div className="ai-detected-card" key={`${part.role}-${index}`}><img src={part.preview} alt={part.label}/><div><b>{part.label}</b><small>Confiança estimada: {part.confidence}%</small></div></div>)}
                </div>}
              </div>
              <label className="field-label">06 — AJUSTAR OU ENVIAR PARTES MANUALMENTE</label>
              <p className="upload-guidance">A IA preenche os campos abaixo automaticamente. Você também pode substituir qualquer recorte manualmente, caso queira corrigir uma área.</p>
              <div className="art-upload-grid">
                {[
                  ["front","Camisa — frente"],["back","Camisa — costas"],
                  ["shortFront","Short — frente"],["shortBack","Short — costas"]
                ].map(([key,label]) => <div className="art-upload-item" key={key}>
                  <input ref={fileRefs[key]} type="file" accept="image/*" hidden onChange={e => handleArtwork(key,e)}/>
                  <button type="button" className="upload-box" onClick={() => fileRefs[key].current?.click()}>
                    <span className="upload-icon"><Upload size={17}/></span>
                    <span><b>{artNames[key] || label}</b><small>{artwork[key] ? "Imagem carregada · clique para trocar" : "PNG, JPG ou WEBP · até 8 MB"}</small></span>
                    <ImageIcon size={17}/>
                  </button>
                  {artwork[key] && <div className="uploaded-reference"><img src={artwork[key]} alt={label}/><div><b>{label}</b><small>{artNames[key]}</small></div><button type="button" onClick={() => {setArtwork(prev=>({...prev,[key]:""}));setArtNames(prev=>({...prev,[key]:""}));}}>Remover</button></div>}
                </div>)}
              </div>
              <button className="button button-primary quote-button" onClick={sendQuote}>Conversar sobre meu projeto <MessageCircle size={17}/></button>
              <small className="privacy-note">A solicitação será aberta no WhatsApp. O envio da imagem deve ser feito na conversa.</small>
            </div>
            <div className="preview-panel">
              <div className="preview-top"><span>PRÉ-VISUALIZAÇÃO DA IDEIA</span><span className="live-dot">● AO VIVO</span></div>
              <div className="shirt-stage shirt-stage-3d">
                <JerseyPreview3D color={color} teamName={teamName} number={number} model={model} artwork={artwork}/>
              </div>
              <div className="preview-controls-hint">ARRASTE PARA GIRAR 360° · ROLE PARA APROXIMAR · CAMISA + SHORT</div>
              <div className="preview-caption"><div><small>MODELO SELECIONADO</small><b>{model}</b></div><div><small>QUANTIDADE</small><b>{quantity || "—"} peças</b></div></div>
              <div className="preview-help"><CheckCircle2 size={17}/><span>Esta é uma prévia ilustrativa para ajudar a visualizar sua ideia. A arte final será alinhada com a equipe.</span></div>
            </div>
          </div>
        </section>

        <section className="closing">
          <div className="closing-content"><div className="section-kicker">05 / VAMOS CONVERSAR?</div><h2>Sua equipe tem uma história.<br/><em>Vista ela.</em></h2><p>Conte sua ideia para nossa equipe e vamos conversar sobre as possibilidades.</p><a className="button button-primary" href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Olá! Conheci o site e gostaria de conversar sobre uniformes.")}`} target="_blank" rel="noreferrer">Fale com a gente <ArrowUpRight size={17}/></a></div>
        </section>
      </main>

      <footer className="footer">
        <a className="brand footer-brand" href="#inicio"><span className="brand-mark"><Shirt size={21}/></span><span>RAIZ<span className="brand-light"> UNIFORMES</span><small>VESTINDO HISTÓRIAS</small></span></a>
        <span>© {new Date().getFullYear()} Raiz Uniformes. Todos os direitos reservados.</span>
        <div className="footer-links"><a href="#historia">Nossa história</a><a href="#monte-kit">Monte seu kit</a><a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noreferrer"><MessageCircle size={16}/> WhatsApp</a></div>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);