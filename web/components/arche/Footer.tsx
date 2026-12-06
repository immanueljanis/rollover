import { FOOTER } from "./content";
import { Logo } from "./primitives/Logo";
import { MenuLink } from "./primitives/MenuLink";

const COLUMN_NAMES = ["Left", "Middle", "Right"] as const;

export function Footer({ anchorBase = "" }: { anchorBase?: string }) {
  return (
    <footer
      data-arche="Desktop"
      className="arche-rails relative z-[1] flex w-full shrink-0 flex-col pt-[48px] pb-[30px] phone:gap-[40px]"
    >
      <div
        data-arche="Content"
        className="arche-border-y relative flex h-[158px] items-center justify-between gap-[10px] p-[30px] phone:h-auto phone:flex-col phone:items-stretch phone:gap-[50px] phone:p-[15px]"
      >
        <div
          data-arche="Left Content"
          className="flex h-full min-w-0 flex-1 flex-col justify-between tablet:w-[324px] tablet:flex-none phone:contents"
        >
          <div data-arche="Logo" className="flex h-[22px] items-center phone:order-0 phone:h-[40px] phone:items-start">
            <Logo className="h-[22px]" href={`${anchorBase}#hero`} />
          </div>
          <p className="arche-eyebrow text-black phone:order-2 phone:pb-[5px]">{FOOTER.rights}</p>
        </div>
        <ul data-arche="Right Content" className="flex shrink-0 gap-[32px] tablet:gap-[42px] phone:order-1 phone:justify-between phone:gap-0">
          {FOOTER.columns.map((column, i) => (
            <li key={COLUMN_NAMES[i]} data-arche={COLUMN_NAMES[i]} className="flex flex-col gap-[6px]">
              {column.map((link) => (
                <MenuLink key={link.label} {...link} />
              ))}
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
