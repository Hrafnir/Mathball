// Authoritative dimensions in metres. Static scenery outside the fence is decorative.
function makeArena(id, name, hint, width, depth, layout, middle, view) {
  const blocks = []
  function place([type,x,z,w,d,h,variant=0], sign) {
    blocks.push({type, x:x*sign, z:z*sign, w,d,h, variant, side:sign})
  }
  for (const block of layout) {
    place(block, 1)
    place(block,-1)
  }
  for (const block of middle) place(block, 1)
  const start = depth/2 - 2
  const spawns = [-2.4, -9, 3.8, 9].map(x=>({x,z:start,yaw:0}))
  return {
    id,name,hint,width,depth,blocks,view,
    zone:{x:0,z:0,r:4.15},
    spawns:{blue:spawns,orange:spawns.map(p=>({x:-p.x,z:-p.z,yaw:Math.PI}))}
  }
}

export const arenas = [
  makeArena('port','Containerhavna','Fargerike containere og lange siktlinjer', 36,48,[
    ['cargo', -7.4,16.8,8,3,3.1,1], ['cargo',7.4,16.6,7.6,3,3.1,0],
    ['tires',-13.9,16,1.55,1.55,1.2],['case',13.4,18.4,2,2,2],
    ['barrier',0.8,13.1,4.6,1.1,1.25],
    ['cargo',-14.2,8.4,3,7,3.1,2],['case',-10.8,6.3,2.5,2.5,2.5],
    ['case',-7.6,10,1.8,1.8,1.8],['cargo',-4.4,6,3,7,3.1,0],
    ['tires',-1.95,6,1.5,1.5,1.75],['cargo',8.8,7,8,3,3.1,1],
    ['barrier',14,10.6,3.5,1.1,1.25],['case',4.7,3.2,1.9,1.9,1.9],
    ['tires',14.6,2.6,1.55,1.55,1.65],['barrier',0.6,4.4,3.8,1,1.1]
  ],[['cargo',-9.5,0,6.5,3,3.1,1],['cargo',9.5,0,6.5,3,3.1,0]], [-4,6.5,17, 3,1,2]),
  makeArena('pine','Furuskogen','Tette passasjer gjennom en norsk skogsleir',38,46,[
    ['timber',-10.7,15.5,7,1.4,2.45],['timber',5,16,9,1.4,2.45],
    ['pine',-16.3,17,1,1,6],['stone',13.3,13.8,3.1,3,2.7],
    ['timber',-4,12,1.25,6,2.2],['case',-2.1,10.05,2,2,2],
    ['pine',0.8,8,1,1,7.5],['logs',6.9,9.7,5,1.6,1.13],
    ['timber',-13.5,7.55,6.5,1.35,2.5],['stone',-8,4.6,3,3,2.6],
    ['pine',-13,5.8,1,1,6.7],['timber',14.6,6.2,1.4,6,2.45],
    ['pine',17.2,7.7,1,1,7],['timber',5.8,3.5,1.25,6,2.25],
    ['case',9.4,3.1,2.5,2.5,2.5],['logs',-1.4,4.8,5.3,1.4,1.23],
    ['stone',-13,0,3,3,2.2],['pine',-4.6,1.4,1.15,1.15,8],
  ],[], [0.4,5,13,-3,1,1]),
  makeArena('sun','Soltempelet','Sandsteinsruiner med åpne sideveier',40,50,[
    ['wall',-8,17,9,2,3.6],['wall',8,17,9,2,3.6],
    ['pillar',-15.8,16,2,2,4.1],['pillar',15.8,16,2,2,4.1],
    ['wall',0,13,4.6,1.65,2.3],
    ['wall',-13.7,9.6,2,7,3.2],['wall',12,10.8,6,2,1.1],
    ['pillar',15.9,10.8,1.8,1.8,3.8],['wall',5.4,9.4,2,6,2.8],
    ['pillar',-6,10.5,2.4,2.4,4.5],['wall',-6.2,5,6,1.8,2.2],
    ['pillar',-2.5,5,1.8,1.8,3.8],['pillar',2.5,5,1.8,1.8,3.8],
    ['wall',13,3.6,7,2,2.55],['pillar',9.2,0,2.2,2.2,4],
    ['pillar',16,0,2.2,2.2,4], ['wall',5.6,0,3,1.8,1.15]
  ],[], [-4,6.3,15,2,1,0])
]
