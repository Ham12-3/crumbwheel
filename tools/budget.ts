/** Counts what is in view along a level, without the extra passes for shadows and contact shade. Usage: node tools/budget.ts [sill|lines|chimneys|tea|tower] [detail] */
import { wait, withChrome } from './chrome.ts';
const level = process.argv[2] ?? 'sill';
const shots = level === 'lines' ? ['spawn', 'planksAhead', 'onPlanks', 'spoonAhead', 'twoSpoons', 'climbUp', 'yardAhead', 'yard', 'descent', 'lastRun', 'finishAhead', 'theEnd']
  : level === 'chimneys' ? ['spawn', 'gullCall', 'gullStrike', 'gust', 'calm', 'climbUp', 'bigGap', 'windRow', 'onRow', 'descent', 'gullTwo', 'lastGap', 'finishAhead', 'theEnd']
  : level === 'tea' ? ['spawn', 'saucerAhead', 'onSaucer', 'pools', 'pourTip', 'pourFlow', 'climbUp', 'twoPots', 'descent', 'lastSaucer', 'lastPour', 'theEnd']
  : level === 'tower' ? ['spawn', 'climbUp', 'towerTurn', 'handAhead', 'handTurning', 'pendulum', 'towerGap', 'hand2', 'towerPlanks', 'handPair', 'towerHigh', 'handLast', 'topEnd', 'theEnd']
  : ['spawn', 'sillWindow', 'theEnd', 'sillStart', 'firstBend', 'crack', 'parapet', 'descent', 'bigGap', 'sWay', 'alley', 'lastGap', 'finishAhead', 'corner', 'overlook'];
const lots = [0, 1, 2].map((n) => shots.filter((_, i) => i % 3 === n));
await Promise.all(lots.map((lot) => withChrome(async (page) => {
  for (const shot of lot) {
    await page.open(`/?shot=${shot}&quality=high${level === 'sill' ? '' : `&track=${level}`}`, 1280, 720);
    await wait(400);
    console.log(shot.padEnd(12), await page.js<string>(`(async () => {
      const c = crumbwheel, r = c.renderer, all = r.info.render;
      const passes = all.drawCalls + ' draws, ' + Math.round(all.triangles / 1000) + 'k triangles over all passes';
      r.setAnimationLoop(null); await new Promise((q) => setTimeout(q, 100));
      r.shadowMap.enabled = false; c.scene.traverse((o) => { if (o.isLight) o.castShadow = false; });
      r.info.reset(); r.render(c.scene, c.view.camera);
      return all.drawCalls + ' draws, ' + Math.round(all.triangles / 1000) + 'k triangles in view; ' + passes;
    })()`));
    if (process.argv[3]) console.log(await page.js<string>(`(() => {
      const c = crumbwheel, sum = {}, f = new Map();
      c.scene.traverseVisible((o) => {
        if (!o.isMesh) return;
        const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3, n = o.isInstancedMesh ? o.count : g.instanceCount > 0 && isFinite(g.instanceCount) ? g.instanceCount : 1;
        const k = Math.round(t) + ' each, shadow ' + o.castShadow; (sum[k] ??= [0, 0, 0]); sum[k][0] += t * n; sum[k][1] += n; sum[k][2]++;
      });
      return Object.entries(sum).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14).map(([k, v]) => '   ' + Math.round(v[0]) + '  x' + v[1] + ' in ' + v[2] + '  ' + k).join('\\n');
    })()`));
  }
}, 60)));
process.exit(process.exitCode ?? 0);
