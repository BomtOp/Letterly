/** Where the choice is kept, and the name of the event that says it changed. */
export const THEME_KEY = "letterly-theme";
export const TEXT_KEY = "letterly-text";
/** What somebody has found and thrown, and whether they want doodles at all. */
export const PLAY_KEY = "letterly-play";
export const DOODLES_KEY = "letterly-doodles";
/** Notes on the page whether this browser holds a sign-in. For choosing a label, never for letting anyone in. */
export function knownHere() {
  document.documentElement.toggleAttribute("data-in", /(^|; )sb-[^=;]+-auth-token/.test(document.cookie));
}
/** Runs before anything is drawn, so a dark page never flashes white. Light until somebody chooses otherwise. */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function go(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}var k=t==="dark"||(t==="device"&&m.matches);d.dataset.theme=k?"dark":"light";document.querySelectorAll('meta[name="theme-color"]').forEach(function(x){x.content=k?"#14122a":"#fff2da"})}try{var s=localStorage.getItem("${TEXT_KEY}");if(s==="large"||s==="larger")d.dataset.text=s;if(localStorage.getItem("${DOODLES_KEY}")==="off")d.dataset.play="off"}catch(e){}go();document.addEventListener("DOMContentLoaded",go);m.addEventListener("change",go);addEventListener("${THEME_KEY}",go);addEventListener("storage",go);(${knownHere})()})()`;

