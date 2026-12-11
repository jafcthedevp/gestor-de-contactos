type AvatarSize = "sm" | "lg";

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: "size-10 text-base",
  lg: "size-20 text-3xl",
};

/**
 * R10: sin foto se muestra la inicial del primer nombre (no se guarda ningún archivo).
 * Es decorativo: el nombre siempre está escrito al lado, así que se oculta a lectores de pantalla.
 */
export function InitialAvatar({ name, size = "sm" }: { readonly name: string; readonly size?: AvatarSize }) {
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase("es-PE") ?? "?";
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-zinc-200 font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 ${SIZE_CLASSES[size]}`}
    >
      {initial}
    </span>
  );
}
