// Board markings belong to the editor overlay, never to the simulation.
const showcase = [
  "Direct", "NOT", "OR", "NOR",
  "Signal range", "Fan-out", "NAND", "AND",
  "Battery", "Ignition", "Counter", "Lamp heater",
].map((label,i)=>[32+62*(i%4),132-46*Math.floor(i/4),label]);

const boards = {
  "first-bloom":[[17,51,"Spring"],[82,8,"Seed"]],
  icebreaker:[[52,41,"Snow"],[52,22,"Oil"]],
  fireline:[[12,32,"Power"],[31,32,"Fuse"],[81,32,"Flash powder"]],
  waxworks:[[37,46,"Power"],[53,49,"Heater"],[52,5,"Mold"],[67,15,"Power"]],
  "circuit-lab":showcase,
  "circuit-forge":[[16,31,"Power"],[31,17,"1"],[47,17,"2"],[63,17,"3"],[78,31,"Ice"]],
  "circuit-counter":[[14,20,"Clock"],...Array.from({length:8},(_,i)=>[20+i*12,44,String(1<<i)])],
  "steam-elevator":[[28,25,"Boiler"],[80,26,"Condenser"]],
  tideworks:[[45,87,"Intake"],[45,9,"Boiler"],[89,84,"Riser"],[132,87,"Condenser"],
    [15,29,"Heat"],[101,65,"Pressure"],[159,74,"Level"]],
};

export function drawLabels(viewport,scene) {
  const list=boards[scene];
  if(!list || viewport.px<2.3)return;
  const ctx=viewport.ctx;
  ctx.save();
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.fillStyle="#ced4e3";
  ctx.shadowColor="#020817";
  ctx.shadowBlur=4;
  ctx.font="550 "+Math.min(15,Math.max(10,viewport.px*2))+"px system-ui";
  for (const [x,y,name] of list) {
    const p=viewport.screen({x,y});
    ctx.fillText(name,Math.round(p.x),Math.round(p.y));
  }
  ctx.restore();
}
