import { PaperLinkButton } from '../components/ui/PaperControls';

interface WorkspacePlaceholderPageProps {
  title: string;
  description: string;
}

export default function WorkspacePlaceholderPage({
  title,
  description,
}: WorkspacePlaceholderPageProps) {
  return (
    <main className="mx-auto max-w-[960px] px-4 py-14 sm:px-6 lg:px-8">
      <section className="surface-pulp relative rounded-[1px] p-8 sm:p-10">
        <span aria-hidden="true" className="slot-notch-top" />
        <h1 className="type-display text-4xl text-[var(--ink-charcoal)] sm:text-5xl">
          {title}
        </h1>
        <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-[var(--ink-muted)]">
          {description}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <PaperLinkButton to="/" variant="primary" withRivet>
            Volver a la portada interactiva
          </PaperLinkButton>
        </div>
      </section>
    </main>
  );
}
