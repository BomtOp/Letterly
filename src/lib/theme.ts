/** Where the choice is kept, and the name of the event that says it changed. */
export const THEME_KEY = "letterly-theme";
/** Runs before anything is drawn, so a dark page never flashes white. Follows the device until somebody chooses. */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function go(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}var k=t==="dark"||(t!=="light"&&m.matches);d.dataset.theme=k?"dark":"light";document.querySelectorAll('meta[name="theme-color"]').forEach(function(x){x.content=k?"#14122a":"#fff2da"})}go();document.addEventListener("DOMContentLoaded",go);m.addEventListener("change",go);addEventListener("${THEME_KEY}",go);addEventListener("storage",go)})()`;

