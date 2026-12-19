import { accents, accentIcon } from "./accents";
import { SyncProfile } from "./SyncProfile";
import { useEffect, useRef, useState } from "react";
import {
  Data,
  backup,
  csv,
  importBackup,
  today,
  conflicts,
  resolve,
  value,
} from "./model";
import { IconLabel } from "./TaskIcon";
import { Text } from "./i18n";
import { Modal, Field, TimeInput } from "./components";
import { connect, discoverSync, disconnect, sync, SyncStatus } from "./sync";
import { enablePush, disablePush } from "./push";
import {
  WidgetPlatform,
  widgetDownloads,
  widgetInstallCommand,
  widgetInstalled,
  widgetPlatform,
} from "./platform";
type Props = {
  data: Data;
  t: Text;
  action: (fn: (d: Data) => void, message?: string) => void;
  notice: (s: string) => void;
  onClose: () => void;
};
export function Settings({
  data,
  t,
  action,
  notice,
  onClose,
  onSync,
  confirm,
}: Props & {
  onSync: () => void;
  confirm: (c: { message: string; action: () => void }) => void;
}) {
  const prefs = data.preferences,
    importRef = useRef<HTMLInputElement>(null);
  const [prompt, setPrompt] = useState<any>(null);
  const [widget, setWidget] = useState<WidgetPlatform | null>(null);
  useEffect(() => {
    void widgetPlatform().then(setWidget);
  }, []);
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);
  const download = (contents: string, ext: string, type: string) => {
    const url = URL.createObjectURL(new Blob([contents], { type })),
      a = document.createElement("a");
    a.href = url;
    a.download = `vervetwodo-${today()}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  return (
    <Modal
      title={t("settings")}
      onClose={onClose}
      footer={
        <button className="primary" onClick={onClose}>
          {t("done")}
        </button>
      }
    >
      {[
        ["language", ["system", "en", "fr"]],
        ["theme", ["system", "light", "dark"]],
      ].map(([key, options]) => (
        <Field
          key={String(key)}
          label={t(key === "theme" ? "appearance" : String(key))}
        >
          <select
            value={prefs[key as "language" | "theme"]}
            onChange={(e) => {
              const v = e.target.value;
              action((d) => {
                d.preferences[key as "language" | "theme"] = v;
              });
            }}
          >
            {(options as string[]).map((v) => (
              <option value={v} key={v}>
                {t(v)}
              </option>
            ))}
          </select>
        </Field>
      ))}
      <Field label={t("accentTitle")}>
        <div className="accent-choice">
          <img src={accentIcon(prefs.accent || "default")} alt="" />
          <select aria-label={t("accentTitle")} value={prefs.accent || "default"} onChange={(e) => {
            const value = e.target.value;
            action((d) => { d.preferences.accent = value; });
          }}>
            {accents.map(key => <option key={key} value={key}>{t("accent_" + key)}</option>)}
          </select>
        </div>
      </Field>
      <label className="schedule-toggle rollover-setting"><IconLabel name="rollover" off={!prefs.rolloverDefault}>{t("rolloverDefault")}</IconLabel>
        <input
          type="checkbox"
          checked={prefs.rolloverDefault}
          onChange={(e) => {
            const checked = e.target.checked;
            action((d) => {
              d.preferences.rolloverDefault = checked;
            });
          }}
        />
      </label>
      <p className="hint">{t("rolloverDefaultHint")}</p>
      <label className="schedule-toggle rollover-setting">
        <IconLabel name="rollover" off={prefs.rolledLast === false}>{t("rolledLast")}</IconLabel>
        <input
          type="checkbox"
          checked={prefs.rolledLast !== false}
          onChange={(e) => {
            const checked = e.target.checked;
            action((d) => {
              d.preferences.rolledLast = checked;
            });
          }}
        />
      </label>
      <p className="hint">{t("rolledLastHint")}</p>
      <h3>{t("taskReminders")}</h3>
      <p className="hint">{t("webRemindersHint")}</p>
      <label className="toggle">
        <input
          type="checkbox"
          checked={prefs.reminders}
          onChange={async (e) => {
            const checked = e.target.checked;
            if (!checked && prefs.push) {
              try {
                await disablePush();
              } catch {
                notice("pushUpdateError");
                return;
              }
            }
            if (
              checked &&
              (!("Notification" in window) ||
                (await Notification.requestPermission()) !== "granted")
            ) {
              notice("notificationError");
              return;
            }
            action((d) => {
              d.preferences.reminders = checked;
            });
          }}
        />
        {t("taskReminders")}
      </label>
      {data.connected && (
        <button
          onClick={async () => {
            try {
              if (prefs.push) await disablePush();
              else await enablePush(data);
            } catch {
              notice("pushUnavailable");
            }
          }}
        >
          {t(prefs.push ? "disablePush" : "enablePush")}
        </button>
      )}
      {prefs.push && <p className="hint">{t("pushEnabled")}</p>}
      <TimeInput
        label={t("defaultReminderTime")}
        value={prefs.reminderTime}
        fallback="09:00"
        optional={false}
        t={t}
        onChange={(v) =>
          action((d) => {
            d.preferences.reminderTime = v;
          })
        }
      />
      <Field label={t("advanceMinutes")}>
        <input
          type="number"
          min="0"
          max="10080"
          value={prefs.advance}
          onChange={(e) => {
            const v = Math.max(0, Math.min(10080, Number(e.target.value)));
            action((d) => {
              d.preferences.advance = v;
            });
          }}
        />
      </Field>
      <button
        onClick={async () => {
          try {
            if (
              !("Notification" in window) ||
              (await Notification.requestPermission()) !== "granted"
            )
              throw Error();
            const reg = await navigator.serviceWorker.getRegistration();
            if (!reg) throw Error();
            await reg.showNotification(t("notificationTitle"), {
              body: t("notificationBody"),
              icon: "/icons/app-192.png",
            });
            notice("notificationSent");
          } catch {
            notice("notificationError");
          }
        }}
      >
        {t("notification")}
      </button>
      <h3>{t("data")}</h3>
      <div className="settings-actions">
        <button
          onClick={() => download(backup(data), "json", "application/json")}
        >
          {t("backup")}
        </button>
        <button
          onClick={() => download(csv(data), "csv", "text/csv;charset=utf-8")}
        >
          {t("exportCsv")}
        </button>
        <button onClick={() => importRef.current?.click()}>
          {t("importBackup")}
        </button>
        <button onClick={onSync}>{t("syncTitle")}</button>
        <button
          onClick={async () => {
            notice(
              (await navigator.storage?.persist?.())
                ? "storagePersistent"
                : "storageBestEffort",
            );
          }}
        >
          {t("persistentStorage")}
        </button>
      </div>
      <input
        hidden
        ref={importRef}
        type="file"
        accept=".json,application/json"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 64 * 1024 * 1024) {
            notice("invalidBackup");
            return;
          }
          const text = await file.text();
          confirm({
            message: "backupImportConfirm",
            action: () => action((d) => importBackup(d, text), "saved"),
          });
        }}
      />
      {widget && (
        <>
          <h3>{t("widgetTitle")}</h3>
          {widgetInstalled() ? (
            <p className="hint">{t("widgetInstalled")}</p>
          ) : (
            <>
              <p className="hint">{t("widgetHint")}</p>
              {widget === "macos" && (
                <>
                  <p className="hint">{t("widgetMacCommand")}</p>
                  <pre className="command">
                    <code>{widgetInstallCommand}</code>
                  </pre>
                  <div className="settings-actions">
                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(widgetInstallCommand);
                          notice("widgetCopied");
                        } catch {
                          notice("widgetCopyFailed");
                        }
                      }}
                    >
                      {t("widgetCopy")}
                    </button>
                  </div>
                  <p className="hint">{t("widgetMacDownloadIntro")}</p>
                </>
              )}
              <ol className="hint">
                {(widget === "macos"
                  ? ["widgetMacStep1", "widgetMacStep2", "widgetMacStep3"]
                  : ["widgetWindowsStep1", "widgetWindowsStep2", "widgetWindowsStep3"]
                ).map((key) => (
                  <li key={key}>{t(key)}</li>
                ))}
              </ol>
            </>
          )}
          <div className="settings-actions">
            <a className="button" href={widgetDownloads[widget]}>
              {t(widget === "macos" ? "widgetDownloadMac" : "widgetDownloadWindows")}
            </a>
          </div>
        </>
      )}
      <h3>{t("about")}</h3>
      <p>{t("appName")} Web · 1.0.0</p>
      <p className="hint">{t("offlineReady")}</p>
      <div className="settings-actions">
        <button
          onClick={async () => {
            if (prompt) {
              await prompt.prompt();
              setPrompt(null);
            } else notice("installHint");
          }}
        >
          {t("install")}
        </button>
        <button
          onClick={async () => {
            try {
              const reg = await navigator.serviceWorker.getRegistration();
              if (!reg) throw Error();
              await reg.update();
              notice(reg.waiting ? "updateReady" : "upToDate");
            } catch {
              notice("checkUpdatesError");
            }
          }}
        >
          {t("checkUpdates")}
        </button>
      </div>
      <p className="hint">{t("keyboard")}</p>
      <p className="hint">
        <a href="/LICENSE.txt" target="_blank" rel="noreferrer">
          GPL-3.0
        </a>{" "}
        · VerveDo / super12138 · Camille Studio
      </p>
    </Modal>
  );
}
export function SyncSettings({
  data,
  t,
  action,
  notice,
  onClose,
  status,
}: Props & { status: SyncStatus }) {
  const [draftAddress, setDraftAddress] = useState<string>();
  const [discovery, setDiscovery] = useState<Awaited<ReturnType<typeof discoverSync>>>();
  useEffect(() => {
    let active = true;
    void discoverSync().then(result => { if (active) setDiscovery(result); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const defaultAddress = discovery?.publicOrigin?.startsWith("https://")
    ? discovery.publicOrigin : discovery?.syncOrigin || "https://tasks.camille.studio";
  const legacyAddress = /^https:\/\/vervetwodo(?:-emy)?\.195-15-214-30\.sslip\.io\/?$/;
  const previousAddress = data.syncAddress ?? (data.syncOrigin && data.syncOrigin !== discovery?.syncOrigin
    ? data.syncOrigin : defaultAddress);
  const savedAddress = legacyAddress.test(previousAddress) ? "https://tasks.camille.studio" : previousAddress;
  const address = draftAddress ?? savedAddress;
  const [feedback, setFeedback] = useState("");
  const [code, setCode] = useState(""),
    [busy, setBusy] = useState(false);
  const [connectionOpen,setConnectionOpen]=useState(false);
  const hosted = /^https:\/\/tasks\.camille\.studio\/?$/i.test(address.trim());
  const [reveal, setReveal] = useState(false);
  const expired = status === "signIn";
  const issues = conflicts(data);
  return (
    <Modal
      title={t("syncTitle")}
      onClose={onClose}
      footer={<button onClick={onClose}>{t("close")}</button>}
    >
      {data.connected && !expired && <>
        <SyncProfile key={data.syncOrigin} t={t} workspace={data.syncOrigin || ""} />
        <p className="sync-state" role="status">{t(status)}</p>
        <button className="connection-toggle" disabled={busy} aria-expanded={connectionOpen}
          onClick={() => { setConnectionOpen(!connectionOpen); setCode(""); setReveal(false); setFeedback(""); }}>
          {t("connectionOptions")}
        </button>
      </>}
      {expired && <p role="status">{t("syncExpired")}</p>}
      {(!data.connected || connectionOpen || expired) && (
        <form className="sync-login" aria-busy={busy} onSubmit={async (event) => {
          event.preventDefault();
          if (busy || !code.trim()) return;
          setBusy(true);
          setReveal(false);
          setFeedback("");
          try {
            await connect(code.trim(), address);
            setCode("");
            setDraftAddress(undefined);
            setConnectionOpen(false);
          } catch (error) {
            const reason = error instanceof Error ? error.message : "";
            setFeedback(reason === "signIn" ? (hosted ? "syncSharedInvalid" : "syncInvalidCode")
              : ["unknownSyncServer", "rateLimited", "invalidSyncUrl", "storageError"].includes(reason)
                ? reason : "syncUnavailable");
          } finally {
            setBusy(false);
          }
        }}>
          <p id="sync-help">{t(hosted ? "syncSharedHint" : "syncWebDescription")}</p>
          <label htmlFor="sync-code">{t("syncCode")}</label>
          <div className="sync-credential">
            <input id="sync-code" type={reveal ? "text" : "password"} autoComplete="off"
              autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={code}
              aria-describedby="sync-help sync-feedback" aria-invalid={feedback.endsWith("Invalid") || feedback === "syncInvalidCode"}
              disabled={busy} placeholder={data.connected && address === savedAddress ? "********" : ""}
              onChange={(e) => { setCode(e.target.value); setFeedback(""); }} />
            <button type="button" disabled={busy || !code} aria-controls="sync-code"
              onClick={() => setReveal(!reveal)}>{t(reveal ? "syncHide" : "syncShow")}</button>
          </div>
          <div id="sync-feedback" role="status">{feedback && t(feedback)}</div>
          <button className="primary" disabled={busy || !code.trim()}>
            {t(busy ? "syncSigningIn" : "syncConnect")}
          </button>
          <details>
            <summary>{t("syncUrl")}</summary>
            <Field label={t("syncUrl")}>
              <input type="url" required value={address} placeholder="https://"
                autoCapitalize="none" autoCorrect="off" spellCheck={false}
                disabled={busy} onChange={e => { setDraftAddress(e.target.value); setCode(""); setReveal(false); setFeedback(""); }} />
            </Field>
          </details>
        </form>
      )}
      {data.connected && !expired && !connectionOpen && (
        <div className="settings-actions">
          <button disabled={busy} onClick={() => void sync()}>
            {t("syncNow")}
          </button>
          <button
            onClick={() => void disconnect().catch(() => notice("syncError"))}
          >
            {t("disconnect")}
          </button>
        </div>
      )}
      {data.connected && !expired && !connectionOpen && <p className="hint">{t("disconnectHint")}</p>}
      {issues.length > 0 && (
        <>
          <h3>{t("syncAttentionTitle")}</h3>
          <p>{t("syncAttentionDescription")}</p>
          {issues.map((issue) => (
            <section
              className="conflict"
              key={`${issue.record.id}:${issue.field}`}
            >
              <h4>
                {value(issue.record, "title") || value(issue.record, "name")} ·{" "}
                {t(`syncField_${issue.field}`)}
              </h4>
              {issue.versions.map((v) => (
                <div key={v.id}>
                  <pre>{v.value || t("syncEmpty")}</pre>
                  <p className="hint">
                    {v.source?.name || t("syncUnknownDevice")}
                  </p>
                  <button
                    onClick={() =>
                      action((d) =>
                        resolve(
                          d,
                          issue.record.id,
                          issue.field,
                          v.value,
                          issue.versions.map((v) => v.id),
                        ),
                      )
                    }
                  >
                    {t("syncKeep")}
                  </button>
                </div>
              ))}
            </section>
          ))}
        </>
      )}
    </Modal>
  );
}
