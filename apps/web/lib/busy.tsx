import { useCallback, useMemo, useState, type ReactNode } from "react";

/**
 * 慢按鈕(design lint T28 / Dawn-App-Playbook §E):異步按鈕撳落 → disabled + 原位 spinner
 * (同尺寸,icon 換 spinner,label 保留),直至回覆返嚟。
 * 核心 runner 唔依賴 React,方便 node:test 直接測;useBusy 只係包一層 state。
 */
export interface BusyRunner {
  /** 同一 key 進行中 → 直接返 undefined(防雙擊重複提交),否則執行 fn,完成/失敗都會解除 busy。 */
  run<T>(key: string, fn: () => Promise<T>): Promise<T | undefined>;
  has(key: string): boolean;
}

export function createBusyRunner(onChange: (keys: ReadonlySet<string>) => void): BusyRunner {
  const keys = new Set<string>();
  const emit = () => onChange(new Set(keys));
  return {
    async run(key, fn) {
      // 同步判斷:React 未 re-render 之前嘅第二下 click 都擋得住
      if (keys.has(key)) return undefined;
      keys.add(key);
      emit();
      try {
        return await fn();
      } finally {
        keys.delete(key);
        emit();
      }
    },
    has: (key) => keys.has(key),
  };
}

/** 按鈕 busy 時嘅屬性:disabled 防重複提交 + aria-busy 俾讀屏/CSS(全色 + 底部進度條)。 */
export function busyProps(busy: boolean): { disabled: boolean; "aria-busy": boolean } {
  return { disabled: busy, "aria-busy": busy };
}

export function useBusy(): { busy: (key: string) => boolean; run: BusyRunner["run"] } {
  const [keys, setKeys] = useState<ReadonlySet<string>>(() => new Set());
  const runner = useMemo(() => createBusyRunner(setKeys), []);
  const busy = useCallback((key: string) => keys.has(key), [keys]);
  return { busy, run: runner.run };
}

/** 同 Icon 一樣尺寸(22px / small 18px)嘅 spinner;放喺 icon 原位。 */
export function Spinner({ small }: { small?: boolean }) {
  return <span className={small ? "spinner sm" : "spinner"} aria-hidden="true" />;
}

/** busy 時以 Spinner 取代 icon(label 唔郁)。 */
export function BusyIcon({ busy, small, children }: { busy: boolean; small?: boolean; children: ReactNode }) {
  return busy ? <Spinner small={small} /> : <>{children}</>;
}
