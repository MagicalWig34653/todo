import { chromium } from '/Volumes/TrueNAS-Vol1/orchestrator-auslagerung/worktrees/todo/k6-jetzt-fuer-dich/web/node_modules/@playwright/test/index.mjs';
const b=await chromium.launch();const p=await b.newPage();await p.goto('./konzept.html');await p.waitForTimeout(500);
await p.pdf({path:'/private/tmp/claude-501/konzept/Konzept-Fuer-dich-Leitstand.pdf',format:'A4',printBackground:true,margin:{top:'16mm',bottom:'16mm',left:'15mm',right:'15mm'}});await b.close();
