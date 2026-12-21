const fs = require("node:fs");
const file = "public/index.html";
let h = fs.readFileSync(file, "utf8");
const helper = `function timeToTarget(target,cost){const reverse=new Map(),motor=currentMode.startsWith('Car')||currentMode.startsWith('Two');for(const [node,edges] of graph)for(const e of edges){if(motor&&e.oneway===-1)continue;if(!reverse.has(e.to))reverse.set(e.to,[]);reverse.get(e.to).push({to:node,time:cost(e).time})}const dist=new Map([[target,0]]),heap=[];heapPush(heap,{node:target,cost:0});while(heap.length){const c=heapPop(heap);if(c.cost!==dist.get(c.node))continue;for(const e of reverse.get(c.node)||[]){const next=c.cost+e.time;if(next<(dist.get(e.to)??Infinity)){dist.set(e.to,next);heapPush(heap,{node:e.to,cost:next})}}}return dist}\n`;
if (!h.includes("function timeToTarget("))
  h = h.replace(
    "function leastExposure(start,end,budget,cost){",
    helper + "function leastExposure(start,end,budget,cost){",
  );
h = h.replace(
  "let expanded=0;const maxExpanded=20000;",
  "const lower=timeToTarget(end,cost);if(!lower.has(start)||lower.get(start)>budget)return null;let expanded=0;const maxExpanded=50000;",
);
h = h.replace(
  "const w=cost(e),time=c.time+w.time;if(time>budget)continue;",
  "const w=cost(e),time=c.time+w.time,remaining=lower.get(e.to);if(time>budget||remaining===undefined||time+remaining>budget)continue;",
);
fs.writeFileSync(file, h);
