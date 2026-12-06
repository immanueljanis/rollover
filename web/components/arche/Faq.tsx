import { Accordion } from "./Accordion";
import { FAQ } from "./content";
import { Eyebrow } from "./primitives/Eyebrow";
import { Reveal } from "./primitives/Reveal";
import { Square } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

export function Faq() {
  return (
    <section
      id="faq"
      data-arche="FAQ Section"
      className="arche-border-t relative flex w-full scroll-mt-[100px] flex-col items-center gap-[24px] px-[30px] pb-[200px] tablet:pb-[100px] phone:scroll-mt-0 phone:px-[15px] phone:pb-[100px]"
    >
      <Reveal
        delay={0.1}
        name="Question Content"
        className="flex w-[1335px] flex-col justify-between tablet:w-full phone:w-full phone:justify-center phone:gap-[24px]"
      >
        <div
          data-arche="Text"
          className="flex flex-col gap-[24px] pt-[48px] pb-[30px] tablet:pt-[30px] phone:gap-[16px] phone:pt-[30px]"
        >
          <Eyebrow text={FAQ.eyebrow} />
          <div data-arche="Heading" className="flex flex-col gap-[10px]">
            <TextReveal as="h2" text={FAQ.title} preset="heading" className="arche-h2 text-black" />
            <TextReveal
              text={FAQ.body}
              preset="body"
              phoneFade={{ delay: 0.6 }}
              className="arche-body w-[680px] tablet:w-[653px] phone:w-[335px]"
            />
          </div>
        </div>
        <div data-arche="Accordion" className="relative h-[398px] w-full shrink-0 tablet:w-[750px] phone:w-[360px]">
          <Accordion />
          <span className="pointer-events-none absolute inset-0 z-[1]">
            <Square />
          </span>
        </div>
      </Reveal>
    </section>
  );
}
