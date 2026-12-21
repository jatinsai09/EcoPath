const fs = require("node:fs");
let s = fs.readFileSync("evaluation/find-three-route-example.cjs", "utf8");
s = s.replace("n<20000", "n<100000");
s = s.replace(
  "if(a===b)continue;",
  "if(a===b||a!=='Airport'||b!=='Beach')continue;",
);
fs.writeFileSync("evaluation/find-long.cjs", s);
