import { HeaderAuth, HeroCta } from "@/components/auth-buttons";
import { PublicTools } from "@/components/public-tools";
import { Wordmark } from "@/components/wordmark";

const steps = [
  { title: "List what you can spare", body: "Add a tool with its category, condition and a short description. Neighbors see it straight away." },
  { title: "Neighbors ask, you decide", body: "A borrower picks dates. You get an email and approve or decline. Nothing is lent without your say." },
  { title: "Get it back", body: "Mark it returned when it's home. If a tool runs late, the borrower gets a daily reminder." },
];

export default function Home() {
  return (
    <>
      <header className="mx-auto flex max-w-4xl items-center justify-between px-4 py-5 sm:px-6">
        <Wordmark />
        <HeaderAuth />
      </header>

      <main className="mx-auto max-w-4xl px-4 sm:px-6">
        <section className="pb-20 pt-16 sm:pb-28 sm:pt-28">
          <h1 className="max-w-3xl text-balance text-5xl font-semibold leading-[1.04] tracking-[-0.035em] sm:text-7xl">
            Borrow what you need.<br />Lend what you don&apos;t.
          </h1>
          <p className="mt-8 max-w-xl text-pretty text-lg text-muted">
            A tool-lending board for your neighborhood. Share the drill you use twice a year, borrow the ladder you need this weekend.
          </p>
          <div className="mt-10"><HeroCta /></div>
        </section>

        <section id="available" aria-labelledby="available-title" className="scroll-mt-6 pb-24">
          <h2 id="available-title" className="mb-5 text-xl font-semibold tracking-tight">Available right now</h2>
          <PublicTools />
          <p className="mt-3 text-sm text-muted">Sign in to see who owns what and to request a loan.</p>
        </section>

        <section aria-labelledby="how" className="border-t border-line py-20">
          <h2 id="how" className="text-xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title}>
                <span className="text-sm text-muted">Step {i + 1}</span>
                <h3 className="mt-1 font-semibold">{s.title}</h3>
                <p className="mt-2 text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-6 text-sm text-muted sm:px-6">
          <Wordmark />
          <p>Neighbors sharing tools.</p>
        </div>
      </footer>
    </>
  );
}
