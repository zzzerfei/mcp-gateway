// HTTP-error-to-copy mapping for the permissions page.
//
// The backend collapses several failures into 409/400 with a generic message
// ("冲突" / "请求不合法"). The UI knows which action it just attempted, so it
// can add the context the wireframes require while keeping the status visible.

import { ApiRequestError } from "../../../api/client.ts";

export function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

export function roleCreateError(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 409) return "角色名已存在（409）";
    if (error.status === 403) return "无权限创建角色（403）";
    if (error.status === 400) return "角色名需小写字母开头，2–32 位";
  }
  return errorText(error);
}

export function roleDeleteError(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 409) return "不能删除：内置角色，或仍被活动 Key 引用（409）";
    if (error.status === 403) return "无权限删除角色（403）";
  }
  return errorText(error);
}
