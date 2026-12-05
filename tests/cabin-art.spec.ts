import { expect, test } from "@playwright/test";
import { build } from "esbuild";

test("both recipes rebuild each partial cabin in the rotated footprint", async ({ page }) => {
  // The model module creates its foliage canvas at import time, so exercise it in Chromium.
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
    import {Cabin} from "./src/cabin";
    import {cabinModel3d} from "./src/scene3d-models";
    window.checkCabins=()=>{
      let checked=0;
      for(const rules of ["quick","realistic"]){
        const south=new Cabin({x:4,y:3},"south",rules);
        const east=new Cabin({x:4,y:3},"east",rules);
        for(let stage=0;stage<=south.stages.length;stage++){
          south.stage=east.stage=stage;
          south.worked=east.worked=south.complete?0:Math.floor(south.stages[stage].minutes/2);
          for(const inside of [false,true]){
            const a=cabinModel3d(south,inside).raw;
            const b=cabinModel3d(east,inside).raw;
            if(!a.length || a.length!==b.length) throw Error("Missing cabin faces");
            a.forEach(({vertices,color},i)=>{
              if(color!==b[i].color) throw Error("Finish changed on rotation");
              vertices.forEach(([x,y,z],j)=>{
                const [u,v,w]=b[i].vertices[j];
                if(!(Math.hypot(u-(z+1),v-y,w-(10-x))<1e-8))
                  throw Error("Misplaced face at stage "+stage);
              });
            });
            checked++;
          }
        }
      }
      return checked;
    };
  `,
    },
    bundle: true,
    write: false,
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  expect(await page.evaluate("window.checkCabins()")).toBe(24);
});
