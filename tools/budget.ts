/** Counts what is in view, without the extra passes for shadows and contact shade. */
import { wait, withChrome } from './chrome.ts';
await withChrome(async (page) => {
  for (const shot of ['corner', 'cornerBend', 'overlook']) {
    await page.open(`/?shot=${shot}&quality=high`, 1280, 720);
    await wait(500);
    console.log(shot, await page.js<string>(`(async () => {
      const c = crumbwheel, r = c.renderer, all = r.info.render;
      const passes = all.drawCalls + ' draws, ' + Math.round(all.triangles / 1000) + 'k triangles over all passes';
      r.setAnimationLoop(null); await new Promise((q) => setTimeout(q, 100));
      r.shadowMap.enabled = false; c.scene.traverse((o) => { if (o.isLight) o.castShadow = false; });
      r.info.reset(); r.render(c.scene, c.view.camera);
      return all.drawCalls + ' draws, ' + Math.round(all.triangles / 1000) + 'k triangles in view; ' + passes;
    })()`));
  }
}, 60);
process.exit(process.exitCode ?? 0);
