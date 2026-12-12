import { cn } from "@/lib/utils";

const artwork = {
  horizontal: {
    light: "/brand/ipcc-horizontal.svg",
    dark: "/brand/ipcc-horizontal-escura.svg",
    width: 271,
    height: 102,
  },
  compact: {
    light: "/brand/ipcc-compacta.svg",
    dark: "/brand/ipcc-compacta-escura.svg",
    width: 102,
    height: 73,
  },
  seal: {
    light: "/brand/ipcc-selo.svg",
    dark: "/brand/ipcc-selo-escuro.svg",
    width: 107,
    height: 111,
  },
} as const;

interface IPCCBrandProps {
  className?: string;
  layout?: keyof typeof artwork | "responsive";
  background?: "light" | "dark";
  decorative?: boolean;
}

export function IPCCBrand({
  className,
  layout = "horizontal",
  background = "light",
  decorative = false,
}: IPCCBrandProps) {
  const asset = artwork[layout === "responsive" ? "horizontal" : layout];
  const image = (
    <img
      src={asset[background]}
      alt={decorative ? "" : "Igreja Presbiteriana de Casa Caiada"}
      width={asset.width}
      height={asset.height}
      className={cn("block h-auto max-w-full", className)}
    />
  );

  if (layout !== "responsive") return image;

  const compact = artwork.compact;
  return (
    <picture>
      <source
        media="(width < 640px)"
        srcSet={compact[background]}
        width={compact.width}
        height={compact.height}
      />
      {image}
    </picture>
  );
}
