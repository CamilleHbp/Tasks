import { useEffect, useState } from "react";
import { Field } from "./components";
import type { Text } from "./i18n";
import { api } from "./sync";

type Profile = {id:string; name:string; handle:string};
export function SyncProfile({t,workspace}:{t:Text;workspace:string}) {
  const [profile,setProfile]=useState<Profile>();
  const [name,setName]=useState("");
  const [handle,setHandle]=useState("");
  const [code,setCode]=useState("");
  const [target,setTarget]=useState<Profile>();
  const [account,setAccount]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  function show(p:Profile) {setProfile(p.id?p:undefined);setName(p.name??"");setHandle(p.handle??"");}
  useEffect(()=>{
    let active=true;
    api("profile",{action:"get"},workspace).then(p=>{if(active)show(p)}).catch(()=>{if(active)setError(true)});
    return ()=>{active=false;};
  },[workspace]);
  async function run(action:()=>Promise<void>) {
    if(busy)return;
    setBusy(true);setError(false);
    try{await action()}catch{setError(true)}finally{setBusy(false)}
  }
  return <section><h3>{t("profileTitle")}</h3>
    <form onSubmit={e=>{e.preventDefault();void run(async()=>show(await api("profile",{action:profile?"edit":"claim",name,handle},workspace)));}}>
      <Field label={t("profileName")}><input required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></Field>
      <Field label={t("profileHandle")}><input required autoCapitalize="none" spellCheck={false} value={handle} onChange={e=>setHandle(e.target.value)}/></Field>
      <button disabled={busy}>{t(profile?"profileSave":"profileCreate")}</button>
    </form>
    <details><summary>{t("profilePair")}</summary>
      <Field label={t("profileCode")}><input value={code} onChange={e=>{setCode(e.target.value);setTarget(undefined)}}/></Field>
      {target && <p>{t("profilePairConfirm")} {account} → {target.name} (@{target.handle})</p>}
      <button disabled={busy||!code.trim()} onClick={()=>void run(async()=>{
        if(target) {show(await api("profile",{action:"pair",code:code.trim(),handle:target.handle},workspace));setTarget(undefined);setCode("");}
        else {const r=await api("profile",{action:"preview",code:code.trim()},workspace);setTarget(r.profile);setAccount(profile?.name??r.tasksAccount);}
      })}>{t(target?"profileConfirm":"profilePreview")}</button>
    </details>
    {profile && <button disabled={busy} onClick={()=>void run(async()=>{
      const r=await api("profile",{action:"groceries"},workspace);
      location.assign("https://courses.camille.studio/#profile="+encodeURIComponent(r.code));
    })}>{t("profileGroceries")}</button>}
    {error && <p role="alert">{t("profileError")}</p>}
  </section>;
}
