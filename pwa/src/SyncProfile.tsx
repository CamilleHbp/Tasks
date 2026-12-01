import { useEffect, useState } from "react";
import { Field } from "./components";
import type { Text } from "./i18n";
import { api } from "./sync";

type Profile = { id: string; name: string; handle: string };
export function SyncProfile({ t, workspace }: { t: Text; workspace: string }) {
  const [profile, setProfile] = useState<Profile>();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [taken, setTaken] = useState(false);
  const [saved, setSaved] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    api("profile", { action: "get" }, workspace)
      .then((p) => {
        if (active) {
          if (p.id) setProfile(p);
          else setError(true);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [workspace, retry]);
  const valid = name.trim() && /^[a-z][a-z0-9_-]{2,31}$/.test(handle);
  return (
    <section className="sync-identity" aria-label={t("profileTitle")}>
      <h3>{t("profileTitle")}</h3>
      {profile && !editing && (
        <div className="sync-account-row">
          <div>
            <strong>{profile.name}</strong>
            <span>@{profile.handle}</span>
          </div>
          <button
            onClick={() => {
              setName(profile.name);
              setHandle(profile.handle);
              setError(false);
              setSaved(false);
              setEditing(true);
            }}
          >
            {t("profileEdit")}
          </button>
        </div>
      )}
      {editing && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!valid || busy) return;
            setBusy(true);
            setError(false);
            setTaken(false);
            try {
              setProfile(
                await api(
                  "profile",
                  { action: "edit", name: name.trim(), handle },
                  workspace,
                ),
              );
              setEditing(false);
              setSaved(true);
            } catch (e) {
              setError(true);
              setTaken(e instanceof Error && e.message === "handleTaken");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label={t("profileName")}>
            <input
              autoFocus
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label={t("profileHandle")}>
            <input
              required
              maxLength={32}
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby="handle-help"
              value={handle}
              onChange={(e) =>
                setHandle(e.target.value.trim().replace(/^@/, "").toLowerCase())
              }
            />
          </Field>
          <p className="hint" id="handle-help">
            {t("profileHandleHint")}
          </p>
          <div className="settings-actions">
            <button className="primary" disabled={busy || !valid}>
              {t("profileSave")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setError(false);
              }}
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      )}
      {saved && <p role="status">{t("profileSaved")}</p>}
      {error && (
        <p role="alert">
          {t(
            editing
              ? taken
                ? "profileHandleTaken"
                : "profileError"
              : "profileLoadError",
          )}{" "}
          {!editing && (
            <button onClick={() => setRetry((n) => n + 1)}>
              {t("profileRetry")}
            </button>
          )}
        </p>
      )}
    </section>
  );
}
