// Login page connector.
//
// Owns the two auth mutations and the force-change branch; LoginView owns the
// markup. The JWT never appears here — the API sets an httpOnly cookie, so the
// only thing the page stores is the session payload read back from /auth/me.

import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  authKeys,
  sessionQueryOptions,
  useChangePassword,
  useCodeLogin,
  useDemoAccount,
  usePasswordLogin,
  useSendCode,
  useSession,
} from "../../api/auth.ts";
import { ApiRequestError } from "../../api/client.ts";
import { LoginView, type LoginFieldErrors, type LoginMode, type LoginStage } from "./LoginView.tsx";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_COOLDOWN_SECONDS = 60;

export interface LoginPageProps {
  /** Where to go after a successful login; must be an internal path. */
  redirect?: string;
  /** The guard sent us here because the bootstrap password must change. */
  changePassword?: boolean;
}

/** Only same-origin paths are honoured, so ?redirect= cannot become an open redirect. */
export function safeRedirectTarget(value: string | undefined): string {
  return value?.startsWith("/") && !value.startsWith("//") ? value : "/";
}

function authErrorText(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return "请求失败，请稍后重试";
  if (error.status !== 401) return error.message;
  switch (error.reason) {
    case "expired":
      return "验证码已过期，请重新获取";
    case "rate_limited":
      return "尝试次数过多，请稍后再试";
    case "not_found":
      return "邮箱或密码不正确";
    default:
      return "验证码或密码不正确";
  }
}

function validateLogin(mode: LoginMode, email: string, password: string, code: string) {
  const errors: LoginFieldErrors = {};
  if (!EMAIL_PATTERN.test(email)) errors.email = "请输入有效邮箱";
  if (mode === "password" && !password) errors.password = "请输入密码";
  if (mode === "code" && !/^\d{6}$/.test(code)) errors.code = "请输入 6 位数字验证码";
  return errors;
}

export function LoginPage({ redirect, changePassword = false }: LoginPageProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [stage, setStage] = useState<LoginStage>(changePassword ? "force-change" : "login");
  const [mode, setMode] = useState<LoginMode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});

  // Only the force-change entry point needs the session up front; querying
  // /me on a normal visit would 401 and is not useful.
  const session = useSession(changePassword);
  // Public and harmless: `{ enabled: false }` keeps the card out of the DOM.
  const demo = useDemoAccount();

  const sendCode = useSendCode();
  const passwordLogin = usePasswordLogin();
  const codeLogin = useCodeLogin();
  const changePasswordMutation = useChangePassword();

  useEffect(() => {
    if (session.data?.email) setEmail((current) => current || session.data.email);
  }, [session.data]);

  // The force-change URL is only meaningful with a live session; if the cookie
  // is gone (expired / another tab logged out), fall back to the login form.
  useEffect(() => {
    if (changePassword && session.isError) setStage("login");
  }, [changePassword, session.isError]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const finishLogin = async () => {
    try {
      // Re-read the session so the guard sees the same payload the cookie
      // carries (including the mustChangePassword flag).
      queryClient.removeQueries({ queryKey: authKeys.all });
      const sessionUser = await queryClient.fetchQuery(sessionQueryOptions());
      queryClient.setQueryData(authKeys.session(), sessionUser);
      setEmail(sessionUser.email);

      if (sessionUser.mustChangePassword) {
        // The code/dev-code notice belongs to the login step; the password
        // rotation screen should not keep displaying it.
        setDevCode(null);
        setCode("");
        setStage("force-change");
        return;
      }
      navigate({ href: safeRedirectTarget(redirect), replace: true });
    } catch (cause) {
      setError(authErrorText(cause));
    }
  };

  const handleSendCode = () => {
    const errors: LoginFieldErrors = {};
    if (!EMAIL_PATTERN.test(email)) errors.email = "请输入有效邮箱";
    setFieldErrors(errors);
    if (errors.email) return;

    setError(null);
    sendCode.mutate(email, {
      onSuccess: (result) => {
        if (result.ok) {
          setDevCode(result.value.devCode ?? null);
          setCooldown(CODE_COOLDOWN_SECONDS);
        } else {
          setError("发送验证码失败，请稍后重试");
        }
      },
      onError: (cause) => setError(authErrorText(cause)),
    });
  };

  const handleLogin = () => {
    const errors = validateLogin(mode, email, password, code);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setError(null);
    const onSuccess = () => void finishLogin();
    const onError = (cause: unknown) => setError(authErrorText(cause));

    if (mode === "password") {
      passwordLogin.mutate({ email, password }, { onSuccess, onError });
    } else {
      codeLogin.mutate({ email, code }, { onSuccess, onError });
    }
  };

  const handleFillDemo = () => {
    if (!demo.data?.email || !demo.data.password) return;
    setMode("password");
    setEmail(demo.data.email);
    setPassword(demo.data.password);
    setError(null);
    setFieldErrors({});
    setDevCode(null);
  };

  const demoAccount =
    demo.data?.enabled && demo.data.email && demo.data.password
      ? { email: demo.data.email, password: demo.data.password }
      : null;

  const handleChangePassword = () => {
    const errors: LoginFieldErrors = {};
    if (newPassword.length < 10) errors.newPassword = "新密码至少 10 位";
    if (confirmPassword !== newPassword) errors.confirmPassword = "两次输入的新密码不一致";
    if (!currentPassword) errors.currentPassword = "请输入当前密码";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setError(null);
    changePasswordMutation.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => void finishLogin(),
        onError: (cause) => setError(authErrorText(cause)),
      },
    );
  };

  return (
    <LoginView
      stage={stage}
      mode={mode}
      onModeChange={(next) => {
        setMode(next);
        setFieldErrors({});
        setError(null);
        setDevCode(null);
      }}
      email={email}
      onEmailChange={setEmail}
      password={password}
      onPasswordChange={setPassword}
      code={code}
      onCodeChange={setCode}
      onSendCode={handleSendCode}
      sendingCode={sendCode.isPending}
      codeCooldownSeconds={cooldown}
      devCode={devCode}
      currentPassword={currentPassword}
      onCurrentPasswordChange={setCurrentPassword}
      newPassword={newPassword}
      onNewPasswordChange={setNewPassword}
      confirmPassword={confirmPassword}
      onConfirmPasswordChange={setConfirmPassword}
      demo={demoAccount}
      onFillDemo={handleFillDemo}
      submitting={
        passwordLogin.isPending ||
        codeLogin.isPending ||
        changePasswordMutation.isPending ||
        session.isFetching
      }
      error={error}
      fieldErrors={fieldErrors}
      onSubmit={stage === "force-change" ? handleChangePassword : handleLogin}
    />
  );
}
