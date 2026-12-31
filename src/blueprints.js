import { grid, cell } from "./cells.js";
import { Particle as P } from "./particles.js";

// These are editable collections of cells. No special behavior is attached
// to a template after it is placed.
export function templates() {
  const items=[];
  function add(name, description, w, h, build) {
    const g=grid(w,h);
    build(g);
    items.push({name,description,cells:g.cells});
  }
  add("Steam jet","A spring feeds a row of heaters. The narrow nozzle releases the steam.",23,19,
    ({fill,hline,dot})=>{
      fill(P.STONE,0,0,22,13);
      fill(P.EMPTY,2,3,20,11);
      fill(P.WATER,2,3,20,7);
      hline(P.CIRCUIT_POWER,2,20,1);
      hline(P.HEATER,2,20,2);
      fill(P.STONE,8,14,14,18);
      fill(P.EMPTY,10,12,12,18);
      dot(cell(P.SPRING,{flags:1}),1,5);
      dot(cell(P.SPRING,{flags:3}),21,5);
    });
  add("Glass capsule","Place a spark inside or touch the powder with the heat brush.",27,19,
    ({box,fill,hline})=>{
      box(1,1,25,17,P.GLASS);
      fill(P.POWDER,2,2,24,7);
      hline(P.SAND,2,24,8);
      hline(P.STONE,0,26,0);
    });
  add("Wind tunnel","A wall of fans blows to the right. Rotate before placing to change direction.",19,15,
    ({vline,hline,fill})=>{
      hline(P.BASALT,0,18,0);
      hline(P.BASALT,0,18,14);
      vline(P.CIRCUIT_POWER,0,1,13);
      vline(P.FAN,1,1,13);
      fill(P.SMOKE,2,1,6,13);
    });
  add("Pulse train","A slow clock drives a row of lamps through repeaters.",38,7,
    ({dot,hline})=>{
      hline(P.BASALT,0,37,0);
      hline(P.CIRCUIT_WIRE,1,36,3);
      dot(cell(P.CIRCUIT_CLOCK_E,{data:79,flags:15}),0,3);
      for(let x=5;x<=36;x+=5) dot(P.CIRCUIT_LAMP,x,4);
      for(let x=11;x<=33;x+=11) dot(P.RELAY,x,3);
    });
  add("Ice machine","A cooler bank freezes a basin of water. Erase the red strip to cut power.",26,14,
    ({box,fill,hline})=>{
      box(0,0,25,13,P.STONE);
      fill(P.WATER,1,3,24,11);
      hline(P.CIRCUIT_POWER,1,24,1);
      hline(P.COOLER,1,24,2);
    });
  add("Sand printer","Gliders paint parallel trails of sand as they travel.",15,15,
    ({dot,vline})=>{
      vline(P.STONE,0,1,13);
      for(let i=1;i<14;i+=2)dot(cell(P.GLIDER,{data:P.SAND}),i, i);
    });
  return items;
}
