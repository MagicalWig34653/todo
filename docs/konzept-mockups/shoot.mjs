import { chromium } from '/Volumes/TrueNAS-Vol1/orchestrator-auslagerung/worktrees/todo/k6-jetzt-fuer-dich/web/node_modules/@playwright/test/index.mjs';
const b = await chromium.launch();
for (const s of ['std','liste','edit','leer','ruhe1','ruhe2','ruhe']) for (const d of ['desk','phone']) for (const t of ['hell','dunkel']) {
  const p = await b.newPage({ viewport: d==='phone'?{width:390,height:844}:{width:1280,height:900} });
  await p.goto(`./mock.html?s=${s}&d=${d}&t=${t}`);
  await p.waitForTimeout(300);
  await p.screenshot({ path: `/private/tmp/claude-501/konzept/img/soll-${s}-${d==='phone'?'handy':'desktop'}-${t}.png` });
  await p.close();
}
await b.close();
