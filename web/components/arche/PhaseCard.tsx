type PhaseCardProps = { title: string; body: string };

export function PhaseCard({ title, body }: PhaseCardProps) {
  return (
    <div
      data-arche="Phase Card"
      className="flex w-[499px] shrink-0 flex-col items-center gap-[10px] tablet:w-[312px] tablet:gap-0 phone:w-[312px] phone:gap-0"
    >
      <div data-arche="Heading" className="flex w-[197px] justify-center">
        <h3 className="arche-card-title w-full text-center text-black">{title}</h3>
      </div>
      <p className="arche-body w-full text-center">{body}</p>
    </div>
  );
}
