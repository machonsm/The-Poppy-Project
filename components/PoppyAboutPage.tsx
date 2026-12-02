"use client";

import Image from "next/image";
import { ArrowUpRight, Linkedin } from "lucide-react";
import { usePoppyLanguage } from "@/lib/use-poppy-language";
import { AnimatedBiography } from "@/components/AnimatedBiography";
import { PoppyFooter, PoppyHeader } from "@/components/PoppyChrome";
import { links } from "@/data/links";
import { FluidLink } from "@/components/ui/FluidButton";
import { sitePath } from "@/lib/site-path";
import { reportReleaseEnabled } from "@/lib/features";
import type { PoppyLanguage } from "@/lib/language-routes";

// Content from the original PL/EN About pages at femtechpo.pl,
// with the project name updated to the current Poppy Project brand.
const aboutCopy = {
  pl: {
    title: "Co robimy?",
    intro: "Poppy Project to polska platforma innowacji w zdrowiu kobiet.",
    story: [
      "Łączymy polski ekosystem zdrowia kobiet z szerszą europejską i globalną społecznością zdrowia kobiet i FemTech, działając na styku biznesu i wiedzy.",
      "Naszym celem jest pomóc polskim organizacjom, ekspertom i przedsiębiorcom zyskać widoczność oraz dostęp do międzynarodowych możliwości rozwoju, finansowania i współpracy."
    ],
    teamTitle: "Kim jesteśmy?",
    teamIntro: "Połączyła nas pasja do rozwijającego się rynku FemTech i jego roli w zdrowiu kobiet. Obydwie jesteśmy aktywnie zaangażowane w tym środowisku i chcemy użyć naszej wiedzy, aby przyspieszyć rozwój rynku i społeczności FemTech w Polsce.",
    team: [
      { name: "Karolina Frątczak", image: "karolina-fratczak-orbit-green-20260922", linkedin: links.karolinaLinkedin, role: "Analizy i inwestycje", bio: reportReleaseEnabled ? "Współzałożycielka Poppy Project i współautorka pierwszego europejskiego raportu o FemTechu. Europejski rynek zdrowia kobiet zna zarówno z perspektywy inwestorskiej, jak i mentorskiej, dzięki współpracy z Sie Ventures, GG Ventures i FemTech Lab. Doświadczenie inwestorskie, wykształcenie naukowe i umiejętność komunikacji pozwalają jej ocenić zarówno naukę stojącą za rozwiązaniem, jak i jego potencjał biznesowy. Na tej podstawie potrafi wydobyć jego wartość i zaprezentować go tak, by przekonała różnych uczestników ekosystemu innowacji. W Poppy Project przenosi tę perspektywę na polski grunt, analizując możliwości rozwoju nowych technologii w zdrowiu kobiet w Polsce oraz warunki, których do tego potrzebują." : "Konsultantka z zapleczem analitycznym i komercyjnym. Autorka pierwszego europejskiego raportu o FemTech, stworzonego we współpracy z Sie Ventures, gdzie wspiera proces inwestycyjny w firmy prowadzone przez kobiety." },
      { name: "Sandra Machoń", image: "sandra-machon-orbit-green-20260922", linkedin: links.sandraLinkedin, role: "Dane i technologie", bio: reportReleaseEnabled ? "Współzałożycielka Poppy Project. Swoje doświadczenie w FemTechu zdobyła w brytyjskiej firmie Elvie, gdzie analizowała dane użytkowniczek i rozwijała algorytmy dla wyrobów medycznych i wearables. Ma zaplecze badawcze w neuronauce i psychologii, a jako psychoterapeutka CBT w trakcie certyfikacji szczególnie interesuje się zdrowiem psychicznym kobiet w okresie połogu i okołomenopauzalnym. Dziś wspiera m.in. firmy FemTech w wykorzystaniu sztucznej inteligencji w produktach cyfrowych. Łącząc analitykę z psychologią, szuka w danych nie tylko wzorców, ale także odpowiedzi na pytania o ludzkie zachowania i potrzeby. W Poppy Project stawia na rozwój polskiego FemTechu w oparciu o naukę, rzetelne dane i zrozumienie specyfiki zdrowia kobiet." : "Data Scientist i pasjonatka FemTechu. Posiada doświadczenie z pracy w femtechowym start-upie Elvie, gdzie zajmowała się danymi, tworzeniem algorytmów i technologiami zdrowotnymi." }
    ],
    contactLabel: "Zróbmy coś razem",
    contactTitle: <>Masz pomysł?<br /><em>Porozmawiajmy.</em></>,
    contactAction: "Napisz do nas"
  },
  en: {
    title: "What do we do?",
    intro: "Poppy Project is a Polish platform for innovation in women’s health.",
    story: [
      "We connect Poland’s women’s health ecosystem with the broader European and global women’s health and FemTech community, working at the intersection of business and science.",
      "Our goal is to help Polish organisations, experts and entrepreneurs gain visibility and access to international opportunities for growth, funding and collaboration."
    ],
    teamTitle: "Who are we?",
    teamIntro: "We’re united by a shared passion for the growing FemTech market and its role in women’s health. Both of us are actively involved in this space, and we want to use our knowledge to accelerate the development of the FemTech market and community in Poland.",
    team: [
      { name: "Karolina Frątczak", image: "karolina-fratczak-orbit-green-20260922", linkedin: links.karolinaLinkedin, role: "Research & investment", bio: reportReleaseEnabled ? "Co-founder of Poppy Project and co-author of the first European FemTech report. She knows the European women's health market from both the investor and mentor sides through her work with Sie Ventures, GG Ventures and FemTech Lab. Her background in investment, science and communications means she can assess both the research behind a solution and its commercial potential, extracting the value that compels stakeholders across the innovation ecosystem. At Poppy Project, she brings this perspective to Poland, exploring the potential of women's health innovation in the Polish market and what it needs to grow." : "A consultant with an analytical and commercial background. Author of the first European report on FemTech, created in collaboration with Sie Ventures, where she supports the investment process for women-led companies." },
      { name: "Sandra Machoń", image: "sandra-machon-orbit-green-20260922", linkedin: links.sandraLinkedin, role: "Data & technology", bio: reportReleaseEnabled ? "Co-founder of Poppy Project with hands-on FemTech experience at Elvie, where she analysed user data and developed algorithms for medical devices and wearables. With a research background in neuroscience and psychology, she is an up-and-coming CBT psychotherapist, with a particular interest in women's mental health during the postpartum and menopause. Today, she supports companies, including FemTech startups, in integrating AI into digital products. Combining data analytics with psychology, she looks beyond patterns in data to better understand human behaviour and needs. At Poppy Project, she advocates for the growth of the Polish FemTech ecosystem grounded in scientific evidence, reliable data and a deeper understanding of women's health." : "A data scientist and FemTech enthusiast. She has experience working at the FemTech startup Elvie, where she focused on data, algorithm development, and health technologies." }
    ],
    contactLabel: "Let’s build something together",
    contactTitle: <>Have an idea?<br /><em>Let’s talk.</em></>,
    contactAction: "Write to us"
  }
};

export function PoppyAboutPage({ initialLanguage = "pl" }: { initialLanguage?: PoppyLanguage }) {
  const [language, setLanguage] = usePoppyLanguage(initialLanguage);
  const c = aboutCopy[language];

  return (
    <div className="pp-site pp-about-page">
      <PoppyHeader language={language} onLanguageChange={setLanguage} />
      <main id="main-content">
        <section className="pp-about-page__story pp-section" aria-labelledby="about-page-title">
          <div className="pp-container pp-about-page__story-grid">
            <div>
              <h1 id="about-page-title">{c.title}</h1>
              <p className="pp-about-page__lede">{c.intro}</p>
            </div>
            <div className="pp-about-page__mission">{c.story.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div>
          </div>
        </section>

        <section className="pp-about-page__team pp-section" id="zespol" aria-labelledby="team-title">
          <div className="pp-container">
            <div className="pp-section-heading"><h2 id="team-title">{c.teamTitle}</h2><p className="pp-about-page__team-intro">{c.teamIntro}</p></div>
            <div className="pp-team">
              {c.team.map(person => <article className={`pp-team__person pp-team__person--${person.image}`} key={person.image}>
                <div className="pp-team__portrait"><Image src={sitePath(`/team/${person.image}.webp`)} alt={person.name} width={900} height={900} sizes="(max-width: 650px) 90vw, 360px" /></div>
                <AnimatedBiography name={person.name} role={reportReleaseEnabled ? undefined : person.role} bio={person.bio} />
                <a
                  className="pp-team__linkedin"
                  href={person.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={language === "pl" ? `Profil LinkedIn: ${person.name}` : `LinkedIn profile: ${person.name}`}
                >
                  <Linkedin size={18} strokeWidth={1.8} aria-hidden="true" />
                  LinkedIn
                </a>
              </article>)}
            </div>
          </div>
        </section>

        <section className="pp-about-page__contact pp-section">
          <div className="pp-container"><div><p className="pp-eyebrow">{c.contactLabel}</p><h2>{c.contactTitle}</h2></div><FluidLink href={`mailto:${links.email}`}>{c.contactAction}<ArrowUpRight size={19} aria-hidden="true" /></FluidLink></div>
        </section>
      </main>
      <PoppyFooter language={language} />
    </div>
  );
}
