import { ASSETS, BUYER, BUYER_SHORT, HERO, PRIMARY, PRIMARY_SHORT } from "./content";
import { Button } from "./primitives/Button";
import { Eyebrow } from "./primitives/Eyebrow";
import { LoadFade } from "./primitives/LoadFade";
import { TextReveal } from "./primitives/TextReveal";

const HERO_FADE = "linear-gradient(180deg, #F5F5F5 11.638%, rgba(245,245,245,.68) 53.448%, rgba(245,245,245,0) 84.483%, rgba(245,245,245,0) 94.828%)";

export function Hero() {
  return (
    <section
      id="hero"
      data-arche="Hero Section"
      className="relative isolate flex h-[92vh] w-full scroll-mt-[100px] flex-col justify-center"
    >
      <div
        data-arche="Background Image"
        className="absolute bottom-0 left-1/2 h-[92.048vh] w-[1440px] -translate-x-1/2 tablet:top-1/2 tablet:bottom-auto tablet:h-[92.13vh] tablet:w-[811px] tablet:-translate-y-1/2 phone:top-1/2 phone:bottom-auto phone:h-[776px] phone:w-full phone:-translate-y-1/2"
      >
        <picture className="block h-full w-full">
          <source media="(max-width: 809.98px)" srcSet={ASSETS.heroPhone} />
          <source media="(max-width: 1439.98px)" srcSet={ASSETS.heroTablet} />
          <img
            src={ASSETS.heroDesktop}
            alt={HERO.imageAlt}
            width={1672}
            height={941}
            fetchPriority="high"
            className="block h-full w-full object-cover object-center"
          />
        </picture>
        <div
          aria-hidden
          className="absolute bottom-0 left-0 h-[227px] w-full rotate-180 phone:bottom-[-68px] phone:h-[295px]"
          style={{ background: HERO_FADE }}
        />
      </div>
      <div
        data-arche="Heading"
        className="relative flex h-full flex-col justify-center gap-[16px] px-[30px] py-[100px] phone:px-[15px]"
      >
        <Eyebrow text={HERO.eyebrow} textClassName="phone:w-[158px]" />
        <TextReveal
          as="h1"
          text={HERO.title}
          preset="heroTitle"
          className="arche-h1 w-[581px] text-black tablet:w-[385px] phone:w-[238px]"
          phoneFade={{ delay: 0.4 }}
        />
        <TextReveal
          text={HERO.body}
          preset="eyebrow"
          className="arche-body w-[665px] tablet:w-[516px] phone:w-[274px]"
          phoneFade={{ delay: 0.6 }}
        />
        <div
          data-arche="Button Content"
          className="flex items-center gap-[24px] pt-[20px] phone:gap-[16px] phone:pt-[10px]"
        >
          <LoadFade delay={0.6} className="phone:hidden">
            <Button variant="primaryLarge" {...PRIMARY} />
          </LoadFade>
          <LoadFade delay={0.6} className="phone:hidden">
            <Button variant="secondary" {...BUYER} />
          </LoadFade>
          <LoadFade delay={0.6} className="hidden phone:block">
            <Button variant="primarySmall" {...PRIMARY_SHORT} />
          </LoadFade>
          <LoadFade delay={0.6} className="hidden phone:block">
            <Button variant="secondarySmall" {...BUYER_SHORT} />
          </LoadFade>
        </div>
      </div>
    </section>
  );
}
