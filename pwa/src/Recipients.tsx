import {useEffect, useState} from "react";
import {api} from "./sync";
import type {Text} from "./i18n";

export type Recipient = {id:string; name:string; handle:string; known:boolean};

export function useRecipients(workspace:string, t:Text) {
  const [selected, setSelected] = useState<Recipient[]>([]);
  const [input, setInput] = useState("");
  const prefix = input.trim().replace(/^@/,"").toLowerCase();
  const [found,setFound] = useState<{prefix:string;people:Recipient[];error?:boolean}>();
  useEffect(() => {
    if (!prefix) return;
    let active = true;
    const timer = setTimeout(() => {
      api("sharing",{action:"search",handle:prefix},workspace).then(result => {
        if(active) setFound({prefix, people:result.people});
      }).catch(() => {if(active) setFound({prefix,people:[],error:true})});
    },180);
    return () => {active=false; clearTimeout(timer)};
  },[prefix,workspace]);
  const people = prefix && found?.prefix===prefix ? found.people : [];
  function add(p:Recipient) {
    setSelected(current => current.some(existing => existing.id===p.id) ? current : [...current,p]);
    setInput("");
  }
  const exact = people.find(p=>p.handle===prefix);
  const unfamiliar = selected.filter(p=>!p.known);
  function confirm() {
    return !unfamiliar.length || window.confirm(t("shareFirst")+"\n\n"+unfamiliar.map(p=>p.name+" (@"+p.handle+")").join("\n"));
  }
  async function send(tag:string) {
    for(const person of selected) {
      await api("sharing",{action:"invite",tag,handle:person.handle,recipientId:person.id},workspace);
      setSelected(current=>current.filter(p=>p.id!==person.id));
    }
  }
  const picker = <section className="recipient-picker">
    <label>{t("shareWith")}
      <span className="recipient-entry"><input value={input} onChange={e=>setInput(e.target.value)}
        autoCapitalize="none" spellCheck={false} autoComplete="off" placeholder={t("profileHandle")}
        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(exact)add(exact)}}}/>
      <button type="button" aria-label={t("shareAdd")} disabled={!exact} onClick={()=>exact && add(exact)}>+</button></span>
    </label>
    {!!prefix && found?.prefix===prefix && people.length===0 && <small role="status">{t(found.error?"shareError":"handleUnknown")}</small>}
    {people.map(p=><button className="recipient-option" type="button" key={p.id} onClick={()=>add(p)}>{p.name} <span>@{p.handle}</span></button>)}
    <div className="recipient-chips">{selected.map(p=><button type="button" key={p.id} aria-label={t("shareDrop")+" @"+p.handle}
      onClick={()=>setSelected(current=>current.filter(item=>item.id!==p.id))}>@{p.handle} ×</button>)}</div>
  </section>;
  return {picker,confirm,send,selected,editing:!!input.trim()};
}
