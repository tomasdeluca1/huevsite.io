interface Props {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE = {
  sm: "h-5 w-auto md:h-6",
  md: "h-8 w-auto md:h-9",
  lg: "h-10 w-auto sm:h-12 md:h-14",
};

export function TasteMasterBadge({ size = "md", className = "" }: Props) {
  return (
    <img
      src="/badges/taste-master.png"
      alt="Taste Master"
      width={720}
      height={240}
      className={`${SIZE[size]} object-contain ${className}`.trim()}
    />
  );
}
