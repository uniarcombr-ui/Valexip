"use client";

import { useEffect, useState } from "react";
import styles from "./homepage-showcase.module.css";
import { BrandLogo } from "@/components/brand-logo";

type CampaignSlide = {
  id: string;
  store: string;
  headline: string;
  description: string;
  image: string;
  href: string | null;
  eyebrow: string;
  imageAlt: string;
};

// Fotos demonstrativas temporárias (Unsplash). Substitua cada URL por uma imagem
// oficial da loja quando houver uma campanha real cadastrada.
const campaignSlides: CampaignSlide[] = [
  {
    id: "demo-supermercado",
    store: "Mercado · Exemplo",
    headline: "Sua loja em evidência.",
    description: "Fotos e ofertas das lojas participantes.",
    image: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1600&q=85",
    href: null,
    eyebrow: "Imagem ilustrativa · Não é parceiro cadastrado",
    imageAlt: "Setor de frutas e verduras de um supermercado",
  },
  {
    id: "demo-moda",
    store: "Moda · Exemplo",
    headline: "Mais visibilidade para sua marca.",
    description: "Novidades e produtos em uma vitrine especial.",
    image: "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1600&q=85",
    href: null,
    eyebrow: "Imagem ilustrativa · Não é parceiro cadastrado",
    imageAlt: "Pessoas escolhendo roupas em uma loja",
  },
  {
    id: "demo-eletronicos",
    store: "Eletrônicos · Exemplo",
    headline: "Sua marca mais perto do público.",
    description: "Destaque para o que sua loja tem de melhor.",
    image: "https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=1600&q=85",
    href: null,
    eyebrow: "Imagem ilustrativa · Não é parceiro cadastrado",
    imageAlt: "Produtos eletrônicos expostos em uma loja",
  },
  {
    id: "demo-farmacia",
    store: "Farmácia · Exemplo",
    headline: "Uma vitrine para sua loja.",
    description: "Apresente sua loja aos consumidores da região.",
    image: "https://images.unsplash.com/photo-1576602976047-174e57a47881?auto=format&fit=crop&w=1600&q=85",
    href: null,
    eyebrow: "Imagem ilustrativa · Não é parceiro cadastrado",
    imageAlt: "Prateleiras de produtos em uma farmácia",
  },
  {
    id: "demo-restaurante",
    store: "Restaurante · Exemplo",
    headline: "Mais gente conhecendo seu negócio.",
    description: "Sua identidade e suas campanhas em destaque.",
    image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=85",
    href: null,
    eyebrow: "Imagem ilustrativa · Não é parceiro cadastrado",
    imageAlt: "Ambiente interno de um restaurante",
  },
];

export function HomepageShowcase() {
  const [activeSlide, setActiveSlide] = useState(0);
  const slide = campaignSlides[activeSlide];

  useEffect(() => {
    if (campaignSlides.length < 2) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;
    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % campaignSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  function moveSlide(direction: number) {
    setActiveSlide((current) => (current + direction + campaignSlides.length) % campaignSlides.length);
  }

  return (
    <main className={styles.page}>
      <header className={styles.header} aria-label="Cabeçalho APE — Assessoria de Promoção e Eventos">
        <BrandLogo className={styles.wordmark} imageClassName={styles.wordmarkImage} imageStyle={{ width: "clamp(150px, 42vw, 220px)", height: "auto" }} />
      </header>

      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroCopy}>
          <span className={styles.kicker}>APE — Assessoria de Promoção e Eventos</span>
          <h1 id="hero-title">Compre. Ganhe vantagens. Acompanhe seus cupons.</h1>
          <p>Benefícios e oportunidades nas lojas participantes.</p>
        </div>
        <div className={styles.heroNote} aria-hidden="true">
          <span className={styles.heroNoteIcon}>%</span>
          <span>Vantagens que aproximam<br />lojas e consumidores</span>
        </div>
      </section>

      <section className={styles.campaignSection} aria-labelledby="campaign-title">
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.kicker}>Vitrine de parceiros</span>
            <h2 id="campaign-title">Lojas em destaque</h2>
          </div>
          <span className={styles.slideCount}>{String(activeSlide + 1).padStart(2, "0")} / {String(campaignSlides.length).padStart(2, "0")}</span>
        </div>

        <div className={styles.carousel} aria-roledescription="carrossel" aria-label="Imagens demonstrativas de segmentos comerciais">
          <div className={styles.slide} key={slide.id}>
            <div className={styles.slideImage} style={{ backgroundImage: `url("${slide.image}")` }} role="img" aria-label={slide.imageAlt}>
              <span className={styles.demoImageTag}>Imagem demonstrativa</span>
              <span className={styles.brandStamp}><img src="/APE_Cabecalho_Site_1920x640.png" alt="" /><strong>APE</strong></span>
            </div>
            <div className={styles.slideContent}>
              <span className={styles.slideEyebrow}>{slide.eyebrow}</span>
              <span className={styles.slideStore}>{slide.store}</span>
              <h3>{slide.headline}</h3>
              <p>{slide.description}</p>
            </div>
          </div>
          <button className={styles.carouselArrow} type="button" onClick={() => moveSlide(-1)} aria-label="Campanha anterior">‹</button>
          <button className={styles.carouselArrowNext} type="button" onClick={() => moveSlide(1)} aria-label="Próxima campanha">›</button>
          <div className={styles.dots} aria-label="Selecionar campanha">
            {campaignSlides.map((item, index) => (
              <button key={item.id} type="button" className={index === activeSlide ? styles.activeDot : styles.dot} onClick={() => setActiveSlide(index)} aria-label={`Mostrar campanha demonstrativa ${index + 1}`} aria-current={index === activeSlide ? "true" : undefined} />
            ))}
          </div>
        </div>
        <p className={styles.carouselHint}>Imagens ilustrativas · Lojas participantes em breve</p>
      </section>

      <section className={styles.howSection} aria-labelledby="how-title">
        <span className={styles.kicker}>Em poucos passos</span>
        <h2 id="how-title">Como funciona</h2>
        <div className={styles.steps}>
          <article><span>01</span><h3>Compre</h3><p>Em uma loja participante.</p></article>
          <article><span>02</span><h3>Receba</h3><p>Seu cupom da compra.</p></article>
          <article><span>03</span><h3>Acompanhe</h3><p>Consulte seu cupom e resultados.</p></article>
        </div>
      </section>

      <section className={styles.storeCallout}>
        <div><span className={styles.kicker}>Para lojistas</span><h2>Sua loja merece esse destaque.</h2><p>Faça parte da APE.</p></div>
      </section>

      <footer className={styles.footer}>
        <BrandLogo className={styles.footerBrand} imageStyle={{ width: "150px", height: "auto" }} />
        <span>© APE — Assessoria de Promoção e Eventos</span>
      </footer>
    </main>
  );
}
