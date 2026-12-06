// Login page presentation.
//
// The Dec 5 auth model replaces the old Admin Token form: email + password or
// email verification code, with the JWT living in an httpOnly cookie. The
// first bootstrap owner must change the seeded password before the console
// opens, so the same card also renders the force-change stage.
//
// Everything stateful arrives as props; the connector in index.tsx owns the
// mutations. That is what lets the storybook stories pin default / code-sent /
// error / force-change without a network.

import type { FormEvent } from "react";
import { Button } from "../../components/basics/Button/Button.tsx";
import { FormField } from "../../components/basics/FormField/FormField.tsx";
import { SegmentedControl } from "../../components/basics/SegmentedControl/SegmentedControl.tsx";
import { TextInput } from "../../components/basics/TextInput/TextInput.tsx";
import { DemoAccountCard } from "../../components/business/DemoAccountCard/DemoAccountCard.tsx";
import { ErrorBanner } from "../../components/composites/ErrorBanner/ErrorBanner.tsx";
import { GATEWAY_BRAND } from "../../config/navigation.tsx";

export type LoginMode = "password" | "code";
export type LoginStage = "login" | "force-change";

export interface LoginFieldErrors {
  email?: string;
  password?: string;
  code?: string;
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}

export interface LoginViewProps {
  stage?: LoginStage;
  mode: LoginMode;
  onModeChange: (mode: LoginMode) => void;

  email: string;
  onEmailChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  code: string;
  onCodeChange: (value: string) => void;
  onSendCode: () => void;
  sendingCode?: boolean;
  codeCooldownSeconds?: number;
  devCode?: string | null;

  currentPassword: string;
  onCurrentPasswordChange: (value: string) => void;
  newPassword: string;
  onNewPasswordChange: (value: string) => void;
  confirmPassword: string;
  onConfirmPasswordChange: (value: string) => void;

  /** Present only when DEMO_MODE=true; absent means no card at all. */
  demo?: { email: string; password: string } | null;
  onFillDemo?: () => void;

  submitting?: boolean;
  error?: string | null;
  fieldErrors?: LoginFieldErrors;
  onSubmit: () => void;
}

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="bg-primary-6 text-neutral-bg-layout inline-flex size-12 items-center justify-center rounded-md font-mono text-xl font-semibold"
    >
      {GATEWAY_BRAND.mark ?? GATEWAY_BRAND.name.charAt(0)}
    </span>
  );
}

export function LoginView({
  stage = "login",
  mode,
  onModeChange,
  email,
  onEmailChange,
  password,
  onPasswordChange,
  code,
  onCodeChange,
  onSendCode,
  sendingCode = false,
  codeCooldownSeconds = 0,
  devCode,
  currentPassword,
  onCurrentPasswordChange,
  newPassword,
  onNewPasswordChange,
  confirmPassword,
  onConfirmPasswordChange,
  demo,
  onFillDemo,
  submitting = false,
  error,
  fieldErrors = {},
  onSubmit,
}: LoginViewProps) {
  const forceChange = stage === "force-change";
  const sendCodeDisabled = sendingCode || codeCooldownSeconds > 0;
  const showDemo = !forceChange && Boolean(demo);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <div className="bg-neutral-bg-layout flex min-h-dvh items-start justify-center px-md py-xl sm:items-center">
      <main className="grid w-full max-w-[54rem] gap-md lg:grid-cols-[minmax(0,26rem)_minmax(0,20rem)] lg:justify-center">
        <div className="border-neutral-border bg-neutral-bg-container flex w-full flex-col gap-lg rounded-md border p-lg sm:p-xl">
          <header className="flex flex-col items-center gap-sm text-center">
            <BrandMark />
            <h1 className="text-neutral-text-primary font-sans text-[22px] leading-[30px] font-medium">
              {forceChange ? "设置新密码" : "MCP 网关 · 治理控制台"}
            </h1>
            <p className="text-neutral-text-secondary font-sans text-sm">
              {forceChange
                ? "首次登录必须修改初始密码；新密码至少 10 位。"
                : "使用邮箱登录。登录态保存在 httpOnly Cookie 中，前端脚本读不到。"}
            </p>
          </header>

          <form className="flex flex-col gap-md" onSubmit={handleSubmit} noValidate>
            <FormField label="邮箱" required error={fieldErrors.email}>
              {(control) => (
                <TextInput
                  {...control}
                  type="email"
                  autoComplete="email"
                  value={email}
                  disabled={forceChange}
                  onChange={(event) => onEmailChange(event.target.value)}
                  placeholder="owner@example.com"
                />
              )}
            </FormField>

            {forceChange ? (
              <div className="flex flex-col gap-md">
                <FormField label="当前密码" required error={fieldErrors.currentPassword}>
                  {(control) => (
                    <TextInput
                      {...control}
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) => onCurrentPasswordChange(event.target.value)}
                    />
                  )}
                </FormField>

                <FormField
                  label="新密码"
                  required
                  hint="至少 10 位；不要复用初始密码。"
                  error={fieldErrors.newPassword}
                >
                  {(control) => (
                    <TextInput
                      {...control}
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(event) => onNewPasswordChange(event.target.value)}
                    />
                  )}
                </FormField>

                <FormField label="确认新密码" required error={fieldErrors.confirmPassword}>
                  {(control) => (
                    <TextInput
                      {...control}
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => onConfirmPasswordChange(event.target.value)}
                    />
                  )}
                </FormField>
              </div>
            ) : (
              <>
                <SegmentedControl
                  label="登录方式"
                  options={[
                    { value: "password", label: "密码登录" },
                    { value: "code", label: "邮箱验证码" },
                  ]}
                  value={mode}
                  onValueChange={(next) => onModeChange(next as LoginMode)}
                />

                {mode === "password" ? (
                  <FormField label="密码" required error={fieldErrors.password}>
                    {(control) => (
                      <TextInput
                        {...control}
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => onPasswordChange(event.target.value)}
                      />
                    )}
                  </FormField>
                ) : (
                  <FormField label="验证码" required error={fieldErrors.code}>
                    {(control) => (
                      <div className="flex items-start gap-sm">
                        <TextInput
                          {...control}
                          className="min-w-0 flex-1"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={code}
                          onChange={(event) => onCodeChange(event.target.value)}
                          placeholder="6 位数字"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          className="shrink-0 whitespace-nowrap"
                          disabled={sendCodeDisabled}
                          loading={sendingCode}
                          onClick={onSendCode}
                        >
                          {codeCooldownSeconds > 0
                            ? `${codeCooldownSeconds}s 后重发`
                            : "发送验证码"}
                        </Button>
                      </div>
                    )}
                  </FormField>
                )}
              </>
            )}

            {devCode ? (
              <ErrorBanner
                variant="info"
                title="测试模式"
                message={`本次验证码：${devCode}（仅本地测试环境返回）`}
              />
            ) : null}

            {error ? <ErrorBanner message={error} /> : null}

            <Button type="submit" loading={submitting} className="w-full">
              {forceChange ? "修改密码并进入" : "登录"}
            </Button>
          </form>
        </div>

        {showDemo && demo && onFillDemo ? (
          <DemoAccountCard
            email={demo.email}
            password={demo.password}
            onFill={onFillDemo}
            className="w-full self-start lg:mt-0"
          />
        ) : null}

        <p className="text-neutral-text-secondary mt-lg text-center font-sans text-xs lg:col-span-2">
          仅授权用户可访问 · v2.0
        </p>
      </main>
    </div>
  );
}
