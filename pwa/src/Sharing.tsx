import { useEffect, useState } from "react";
import { Field, Modal } from "./components";
import type { Tag } from "./model";
import type { Text } from "./i18n";
import { api, sync } from "./sync";

type Person = { id: string; name: string; handle: string };
type Invitation = { id: string; name: string; inviter: Person };
export type Sharing = {
  tags: Record<string, { name: string; members: Person[] }>;
  invitations: Invitation[];
};
export const emptySharing: Sharing = { tags: {}, invitations: [] };
export async function readSharing(workspace: string): Promise<Sharing> {
  const state = await api("sharing", { action: "list" }, workspace);
  if (!state?.tags || !Array.isArray(state.invitations))
    throw Error("shareError");
  localStorage.setItem("shared-tags:" + workspace, JSON.stringify(state.tags));
  return state;
}
export function cachedSharing(workspace: string): Sharing {
  try {
    return {
      tags: JSON.parse(
        localStorage.getItem("shared-tags:" + workspace) || "{}",
      ),
      invitations: [],
    };
  } catch {
    return emptySharing;
  }
}
export function invitationCode(input: string) {
  return input.trim().split("#invite=").pop() || "";
}
export function SharingDialog({
  t,
  tag,
  state,
  workspace,
  refresh,
  close,
  initialCode = "",
}: {
  t: Text;
  tag?: Tag;
  state: Sharing;
  workspace: string;
  refresh: () => Promise<void>;
  close: () => void;
  initialCode?: string;
}) {
  const [handle, setHandle] = useState(""),
    [code, setCode] = useState(initialCode),
    [link, setLink] = useState("");
  const [preview, setPreview] = useState<Invitation>(),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [leave, setLeave] = useState(false);
  async function perform(fn: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setNotice(
        e instanceof Error &&
          [
            "alreadyMember",
            "handleUnknown",
            "sharingUnavailable",
            "signIn",
          ].includes(e.message)
          ? e.message
          : "shareError",
      );
    } finally {
      setBusy(false);
    }
  }
  const request = (action: string, extra = {}) =>
    api("sharing", { action, tag: tag?.id, ...extra }, workspace);
  useEffect(() => {
    if (initialCode)
      void perform(async () =>
        setPreview(await request("preview", { code: initialCode })),
      );
  }, [initialCode]);
  const members = tag && state.tags[tag.id]?.members;
  return (
    <Modal
      title={tag ? t("shareTag") + " · " + tag.name : t("shareInvites")}
      onClose={close}
    >
      <fieldset disabled={busy} className="sharing-controls">
        {tag ? (
          <>
            {members && (
              <>
                <h3>{t("shareMembers")}</h3>
                <ul>
                  {members.map((p) => (
                    <li key={p.id}>
                      {p.name} (@{p.handle})
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Field label={t("profileHandle")}>
              <input
                value={handle}
                placeholder="@handle"
                onChange={(e) => setHandle(e.target.value)}
              />
            </Field>
            <button
              disabled={!handle.trim()}
              onClick={() =>
                void perform(async () => {
                  await request("invite", { handle: handle.trim() });
                  setHandle("");
                  await refresh();
                  setNotice("shareSent");
                })
              }
            >
              {t("shareInvite")}
            </button>
            <button
              onClick={() =>
                void perform(async () => {
                  const r = await request("invite");
                  setLink(location.origin + "/#invite=" + r.code);
                  await refresh();
                })
              }
            >
              {t("shareCreateCode")}
            </button>
            {link && (
              <>
                <Field label={t("shareLink")}>
                  <input
                    readOnly
                    value={link}
                    onFocus={(e) => e.target.select()}
                  />
                </Field>
                <button
                  onClick={() =>
                    void perform(async () => {
                      await navigator.clipboard.writeText(link);
                      setNotice("shareCopied");
                    })
                  }
                >
                  {t("shareCopy")}
                </button>
              </>
            )}
            {members && (
              <button
                className="danger"
                onClick={() =>
                  leave
                    ? void perform(async () => {
                        await request("leave");
                        await refresh();
                        void sync();
                        close();
                      })
                    : setLeave(true)
                }
              >
                {t(leave ? "shareConfirmLeave" : "shareLeave")}
              </button>
            )}
          </>
        ) : (
          <>
            <Field label={t("shareCode")}>
              <input
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setPreview(undefined);
                }}
              />
            </Field>
            <button
              disabled={!code.trim()}
              onClick={() =>
                void perform(async () =>
                  setPreview(
                    await request("preview", { code: invitationCode(code) }),
                  ),
                )
              }
            >
              {t("sharePreview")}
            </button>
            {(preview ? [preview] : state.invitations).map((inv) => (
              <div key={inv.id}>
                <p>
                  <strong>{inv.name}</strong> · {inv.inviter.name} (@
                  {inv.inviter.handle})
                </p>
                <button
                  onClick={() =>
                    void perform(async () => {
                      await request(
                        "accept",
                        preview
                          ? { code: invitationCode(code) }
                          : { invitation: inv.id },
                      );
                      setPreview(undefined);
                      setCode("");
                      await refresh();
                      void sync();
                      setNotice("shareAccepted");
                    })
                  }
                >
                  {t("shareAccept")}
                </button>
              </div>
            ))}
          </>
        )}
        {notice && <p role="status">{t(notice)}</p>}
      </fieldset>
    </Modal>
  );
}

export function SharedRemovalDialog({
  t,
  title,
  tags,
  workspace,
  task,
  done,
  close,
}: {
  t: Text;
  title: string;
  tags: Tag[];
  workspace: string;
  task: string;
  done: () => void;
  close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function remove(tag: Tag) {
    setBusy(true);
    setError(false);
    try {
      await api("sharing", { action: "remove", tag: tag.id, task }, workspace);
      done();
      void sync();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={t("shareChoose")} onClose={close}>
      <p>{title}</p>
      {tags.map((tag) => (
        <button key={tag.id} disabled={busy} onClick={() => void remove(tag)}>
          {t("shareRemove").replace("{tag}", tag.name)}
        </button>
      ))}
      {error && <p role="alert">{t("shareError")}</p>}
    </Modal>
  );
}
