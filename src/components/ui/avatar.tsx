import Image from "next/image";

type AvatarSize = "sm" | "lg";

const SIZE_PIXELS: Record<AvatarSize, number> = { sm: 40, lg: 80 };

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: "size-10 text-base",
  lg: "size-20 text-3xl",
};

/**
 * R10: la foto del contacto o, si no tiene, la inicial del primer nombre (no se guarda ningún
 * archivo). Es decorativo: el nombre siempre está escrito al lado, así que se oculta a lectores
 * de pantalla (`alt=""`).
 *
 * `unoptimized`: la foto sale de una ruta que exige sesión, y el optimizador de imágenes de Next
 * la pediría sin la cookie del usuario. Ya viene en WebP de 160 px (R9), no necesita más.
 */
export function Avatar({
  name,
  photoUrl,
  size = "sm",
}: {
  readonly name: string;
  readonly photoUrl: string | null;
  readonly size?: AvatarSize;
}) {
  if (photoUrl !== null) {
    return (
      <Image
        src={photoUrl}
        alt=""
        width={SIZE_PIXELS[size]}
        height={SIZE_PIXELS[size]}
        unoptimized
        className={`shrink-0 rounded-full bg-zinc-200 object-cover dark:bg-zinc-800 ${SIZE_CLASSES[size]}`}
      />
    );
  }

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
