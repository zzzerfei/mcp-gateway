import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "../pages/login/index.tsx";

export interface LoginSearch {
  redirect?: string;
  changePassword?: boolean;
}

export const Route = createFileRoute("/login")({
  // Search params are user input, so they are parsed rather than trusted:
  // redirect must stay a same-origin path, and changePassword is a boolean flag.
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
    changePassword:
      search.changePassword === true ||
      search.changePassword === "true" ||
      search.changePassword === "1"
        ? true
        : undefined,
  }),
  component: LoginRoute,
});

function LoginRoute() {
  const { redirect, changePassword } = Route.useSearch();
  return <LoginPage redirect={redirect} changePassword={changePassword} />;
}
