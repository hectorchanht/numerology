"use client";

import { useLocale, LOCALES, LOCALE_NAMES, LOCALE_SWITCH_ARIA, HTML_LANG, type Locale } from "@/lib/i18n";
import { go } from "@/lib/nav";
import { Icon, type IconName } from "@/components/Icon";
import { ThemeToggle } from "@/components/ThemeToggle";

/** iOS 風格分段控件(單選)。 */
export function Seg<T extends string>({
  value,
  options,
  onChange,
  compact,
  label,
  tabs,
  disabled,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  compact?: boolean;
  label?: string;
  /** 切換畫面(唔係揀值)用:tablist / tab 語義。 */
  tabs?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className={`seg${compact ? " compact" : ""}`} role={tabs ? "tablist" : "group"} aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={o.value === value ? "on" : ""}
          disabled={disabled}
          {...(tabs
            ? {
                role: "tab",
                "aria-selected": o.value === value,
                // roving tabindex:Tab 鍵只停當前 tab,左右箭嘴喺 tabs 之間移
                tabIndex: o.value === value ? 0 : -1,
                onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
                  const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                  if (!step) return;
                  e.preventDefault();
                  const i = options.findIndex((x) => x.value === value);
                  const next = options[(i + step + options.length) % options.length]!;
                  onChange(next.value);
                },
              }
            : { "aria-pressed": o.value === value })}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 列表內的開關行(整行可撳)。 */
export function ToggleRow({
  icon,
  label,
  sub,
  checked,
  onChange,
}: {
  icon: IconName;
  label: string;
  sub?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button type="button" className="row" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <Icon name={icon} className="ic" />
      <span className="lbl">
        {label}
        {sub ? <span className="sub">{sub}</span> : null}
      </span>
      <span className={`toggle${checked ? " on" : ""}`} aria-hidden="true" />
    </button>
  );
}

/** 頂欄語言掣:原生 select,幾多種語言都係一個掣嘅闊度(320px 放唔落五格分段)。設定頁同側欄照用分段控件。 */
function NavLocale() {
  const { locale, setLocale } = useLocale();
  return (
    <span className="nav-locale">
      <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)} aria-label={LOCALE_SWITCH_ARIA[locale]}>
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={HTML_LANG[l]}>{LOCALE_NAMES[l]}</option>
        ))}
      </select>
      <Icon name="chevDown" small />
    </span>
  );
}

/** 頂部導航列:左邊 logo(或返回鍵)+ eyebrow,右邊 icon 按鈕;最右 [主題][齒輪 = 設定](桌面移去側欄)。 */
export function ScreenNav({
  eyebrow,
  onBack,
  children,
  gear = true,
}: {
  eyebrow?: React.ReactNode;
  onBack?: () => void;
  children?: React.ReactNode;
  gear?: boolean;
}) {
  const { t } = useLocale();
  return (
    <div className="nav">
      {onBack ? (
        <button type="button" className="icon-btn lead" onClick={onBack} aria-label={t("nav.back")}>
          <Icon name="back" />
        </button>
      ) : (
        <>
          <img className="logo logo-dark" src="/logo.png" width={28} height={28} alt="" aria-hidden="true" />
          <img className="logo logo-light" src="/logo-light.png" width={28} height={28} alt="" aria-hidden="true" loading="lazy" />
        </>
      )}
      <span className="eyebrow">{eyebrow}</span>
      <span className="nav-actions">
        {children}
        {/* nav-global:桌面由側欄提供,喺度隱藏;語言切換排喺主題切換之前 */}
        <span className="nav-global">
          <NavLocale />
        </span>
        <ThemeToggle className="nav-global" />
        {gear ? (
          <button type="button" className="icon-btn nav-global" onClick={() => go("settings")} aria-label={t("nav.settings")}>
            <Icon name="gear" />
          </button>
        ) : null}
      </span>
    </div>
  );
}

/** 未有命盤時的佔位:引導返「起盤」,避免死胡同。 */
export function EmptyChart() {
  const { t } = useLocale();
  return (
    <div className="card empty">
      <Icon name="grid" />
      <div className="empty-t">{t("chart.empty")}</div>
      <p className="note">{t("chart.emptyHint")}</p>
      <button type="button" className="btn block" onClick={() => go("home")}>
        <Icon name="home" />
        {t("chart.goHome")}
      </button>
    </div>
  );
}
