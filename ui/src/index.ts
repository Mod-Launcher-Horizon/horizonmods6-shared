/** Design tokens live in tokens.css; import it once at the app/site root. */
export const statusColor = { ok: "var(--hz-ok)", warn: "var(--hz-amber)", off: "var(--hz-off)", bad: "var(--hz-danger)" } as const;
export type Status = keyof typeof statusColor;
export * from "./cover-art";
