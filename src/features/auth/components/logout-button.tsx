import { Button } from "@/components/ui/button";
import { logoutAction } from "../actions";

/** Formulario con Server Action: funciona sin JavaScript. */
export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="secondary">
        Cerrar sesión
      </Button>
    </form>
  );
}
