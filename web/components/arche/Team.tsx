import { ASSETS, TEAM } from "./content";
import { Eyebrow } from "./primitives/Eyebrow";
import { TextReveal } from "./primitives/TextReveal";
import { TeamCard } from "./TeamCard";

export function Team() {
  return (
    <section
      id="team"
      data-arche="Team Section"
      className="relative flex w-full flex-col pt-[200px] pb-[200px] tablet:py-[100px] phone:pt-[100px] phone:pb-0"
    >
      <div
        data-arche="Content"
        className="arche-border-t relative isolate flex flex-col items-center px-[30px] pb-[100px] phone:px-[15px]"
      >
        <div
          data-arche="Text"
          className="relative z-[1] flex w-[1335px] flex-col gap-[24px] pt-[48px] pb-[30px] tablet:w-full tablet:pt-[30px] phone:w-full phone:pt-[30px]"
        >
          <Eyebrow text={TEAM.eyebrow} />
          <div data-arche="Heading" className="flex flex-col gap-[10px]">
            <TextReveal as="h2" text={TEAM.title} preset="heading" className="arche-h2 text-black" />
            <TextReveal
              text={TEAM.body}
              preset="body"
              phoneFade={{ delay: 0.6 }}
              className="arche-body w-[770px] tablet:w-[653px] phone:w-[335px]"
            />
          </div>
        </div>
        <div
          data-arche="Background Image"
          className="absolute inset-0 tablet:top-[calc(63.279%-25.05vh)] tablet:right-auto tablet:bottom-auto tablet:left-[-1px] tablet:h-[50.093vh] tablet:w-[811px] phone:top-[calc(57.418%-474px)] phone:bottom-auto phone:h-[948px] phone:px-[1px]"
        >
          <picture className="block h-full w-full">
            <source media="(max-width: 809.98px)" srcSet={ASSETS.teamPhone} />
            <img
              src={ASSETS.teamDesktop}
              alt=""
              width={1946}
              height={745}
              loading="lazy"
              decoding="async"
              className="block h-full w-full object-contain object-bottom"
            />
          </picture>
        </div>
        <div
          data-arche="Content"
          className="relative z-[1] flex w-[1335px] gap-[24px] tablet:w-full phone:w-full phone:flex-col"
        >
          {TEAM.members.map((member) => (
            <TeamCard key={member.name} {...member} />
          ))}
        </div>
      </div>
    </section>
  );
}
