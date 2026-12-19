import "./accents.css";

export const accents = ["default","ocean","forest","teal","lavender","rose","sunset"];
const colours = ["#f6f7fa","#0061A4","#386A20","#006A6A","#6750A4","#984061","#9C432E"];

export function accentIcon(value: string) {
  return accents.indexOf(value) > 0 ? "/accents/" + value + "/icon.svg" : "/icons/app.svg";
}

export function applyAccent(value: string, language: string) {
  const index = Math.max(0, accents.indexOf(value));
  const prefix = index ? "/accents/" + value : "";
  document.documentElement.dataset.accent = accents[index];
  const manifest = language === "fr" ? "/manifest-fr.webmanifest" : "/manifest.webmanifest";
  document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href = prefix + manifest;
  document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = accentIcon(value);
  document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')!.href = index ? prefix + "/192.png" : "/icons/app-192.png";
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = colours[index];
}
