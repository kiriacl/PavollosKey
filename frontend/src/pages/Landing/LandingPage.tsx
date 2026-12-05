import workshopImage from '../../assets/locksmith-workshop.webp'
import { productName } from '../../brand'
import { LandingHeader } from '../../components/layout/LandingHeader'
import { Brand } from '../../components/ui/Brand'
import { Icon } from '../../components/ui/Icon'
import { panelHref } from '../../routes/routes'
import { usingMocks } from '../../services/http'
import { HeroPanel, PanelPreview } from './PanelPreview'
import { ServiceJourney } from './ServiceJourney'
import './landing.css'

const features = [
  { icon: 'users', title: 'Clientes', description: 'Consulte contatos e reúna os atendimentos de cada cliente no mesmo cadastro.' },
  { icon: 'requests', title: 'Solicitações', description: 'Registre chamados do balcão, telefone ou WhatsApp e acompanhe o que está em aberto.' },
  { icon: 'quote', title: 'Orçamentos', description: 'Monte propostas com itens e valores e registre a decisão do cliente.' },
  { icon: 'tools', title: 'Ordens de serviço', description: 'Distribua os trabalhos da oficina e acompanhe a execução até a conclusão.' },
] as const

function PanelAccess() {
  return (
    <a href={panelHref()} className="story-button story-button-primary">
      {usingMocks ? 'Abrir demonstração' : 'Acessar o sistema'}
      <Icon name="arrow" size={18} />
    </a>
  )
}

export function LandingPage() {
  return (
    <div className="landing">
      <LandingHeader />
      <main id="conteudo" tabIndex={-1}>
        <section id="inicio" className="story-hero" aria-labelledby="hero-title">
          <div className="story-container hero-composition">
            <div className="hero-copy">
              <p className="chapter-tag"><Icon name="shop" size={16} /> ERP para chaveiros</p>
              <h1 id="hero-title">Sua oficina, <span>do chamado à entrega.</span></h1>
              <p className="hero-description">Cadastre clientes, acompanhe solicitações e transforme orçamentos aprovados em ordens de serviço.</p>
              <div className="story-actions">
                <PanelAccess />
                <a href="#atendimento" className="story-button story-button-quiet">Ver como funciona <Icon name="diagonal" size={16} /></a>
              </div>
            </div>
            <div className="hero-visual">
              <img className="hero-photo" src={workshopImage} width="1280" height="960" fetchPriority="high" alt="Chaveiro com uma chave de latão em uma bancada de trabalho." />
              <HeroPanel />
            </div>
          </div>
        </section>

        <section id="funcionalidades" className="story-features" aria-labelledby="features-title">
          <div className="story-container">
            <div className="chapter-opening section-intro">
              <div><p className="chapter-tag">Recursos</p><h2 id="features-title">O dia a dia da oficina em um só painel</h2></div>
              <p>Consulte o que já foi atendido, veja quem está aguardando retorno e saiba quais serviços estão com a equipe.</p>
            </div>
            <ul className="feature-grid">
              {features.map(({ icon, title, description }) => (
                <li className="feature-card" key={title}>
                  <span className="feature-icon"><Icon name={icon} size={22} /></span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <ServiceJourney />

        <section id="projeto" className="story-product" aria-labelledby="product-title">
          <div className="story-container">
            <div className="chapter-opening section-intro">
              <div><p className="chapter-tag">Prévia do ERP</p><h2 id="product-title">Explore o painel</h2></div>
              <p>Selecione um módulo para conferir os indicadores e os registros que sua equipe acompanha pelo sistema.</p>
            </div>
            <PanelPreview />
            <p className="product-scope">Os exemplos exibem dados fictícios. Orçamentos, ordens de serviço, histórico, agenda de visitas e estoque estão disponíveis no painel conectado à API.</p>
          </div>
        </section>

        <section className="story-ending" aria-labelledby="ending-title">
          <div className="story-container">
            <div className="ending-composition">
              <div>
                <h2 id="ending-title">Abra o painel da sua oficina</h2>
                <p>{usingMocks ? 'Conheça a interface com os dados de demonstração.' : 'Entre com a conta da sua equipe para acompanhar a operação.'}</p>
              </div>
              <PanelAccess />
            </div>
          </div>
        </section>
      </main>
      <footer className="story-footer">
        <div className="story-container footer-composition">
          <Brand />
          <nav aria-label="Rodapé">
            <a href="#funcionalidades">Recursos</a>
            <a href="#projeto">Prévia do ERP</a>
            <a href={panelHref()}>Painel <Icon name="diagonal" size={15} /></a>
          </nav>
          <small>© {productName}</small>
        </div>
      </footer>
    </div>
  )
}
