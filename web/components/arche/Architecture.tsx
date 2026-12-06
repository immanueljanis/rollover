import { LOOP } from "./content";
import { Eyebrow } from "./primitives/Eyebrow";
import { TextReveal } from "./primitives/TextReveal";
import { ServicesCard } from "./ServicesCard";

export function Architecture() {
  return (
    <section
      id="architecture"
      data-arche="Architecture Section"
      className="relative flex w-full scroll-mt-[100px] flex-col gap-[32px] py-[100px] tablet:pt-0 phone:gap-[100px] phone:pt-0"
    >
      <div
        data-arche="Content"
        className="arche-border-t relative flex flex-col items-center gap-[32px] px-[30px] pb-[100px] phone:px-[15px] phone:pb-0"
      >
        <div
          data-arche="Text"
          className="flex w-[1335px] flex-col gap-[24px] pt-[48px] pb-[30px] tablet:w-full tablet:pt-[30px] phone:w-full phone:gap-[16px] phone:pt-[13px]"
        >
          <Eyebrow text={LOOP.eyebrow} />
          <div data-arche="Heading" className="flex flex-col gap-[10px]">
            <TextReveal as="h2" text={LOOP.title} preset="heading" className="arche-h2 text-black" />
            <TextReveal
              text={LOOP.body}
              preset="body"
              phoneFade={{ delay: 0.6 }}
              className="arche-body w-[500px] tablet:w-[435px] phone:w-[314px]"
            />
          </div>
        </div>
        <div
          data-arche="Content"
          className="flex w-[1335px] justify-center gap-[24px] tablet:w-full tablet:flex-col tablet:items-center phone:w-full phone:flex-col phone:items-center"
        >
          {LOOP.cards.map((card) => (
            <ServicesCard key={card.title} {...card} />
          ))}
        </div>
      </div>
    </section>
  );
}
