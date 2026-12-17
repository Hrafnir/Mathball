import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Local space is in centimetres with the bore pointing down -Z.
const graphite = 0x252a45, rubber = 0x111528, ink = 0x080b15, steel = 0x9aabc8;
const aqua = 0x00e4ff, teal = 0x0090a7, flame = 0xff6519, ice = 0xf2fbff;
const up = new T.Vector3(0, 1, 0);
const vec = (v) => new T.Vector3(...v);
// The feed neck occupies the top rail. Roll the offset optic upright to aim.
const cant = T.MathUtils.degToRad(72);
const sightHeight = 10.5, sightZ = 8;
const wrist = new T.Vector3(-7.4,-11.7,-5);

// Bake static details into a single draw per surface finish.
function parts() {
  const batches = new Map();
  function add(geometry, color, finish = 'alloy') {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    const c = new T.Color(color);
    const colors = new Float32Array(3 * n);
    for (let i = 0; i < n; ++i) c.toArray(colors, i * 3);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    if (!batches.has(finish)) batches.set(finish, []);
    batches.get(finish).push(g);
  }
  function box(position, size, color, bevel = .15, angles = [0,0,0], finish) {
    const shape = bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new T.BoxGeometry(...size);
    shape.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...angles)));
    add(shape.translate(...position), color, finish);
  }
  function tube(start, end, r, r2, color, finish, sides = 20) {
    const axis = vec(end).sub(vec(start));
    const shape = new T.CylinderGeometry(r2, r, axis.length(), sides);
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()));
    add(shape.translate(...vec(start).lerp(vec(end), .5)), color, finish);
  }
  function pad(position, radii, color, finish = 'fabric') {
    add(new T.SphereGeometry(1, 12, 8).scale(...radii).translate(...position), color, finish);
  }
  // Profile points are (distance along barrel, height). Near-facing panels sit at -X.
  function panel(x, width, points, color, bevel = .05, finish) {
    const outline = new T.Shape(points.map(([z,y]) => new T.Vector2(z, y)));
    const shape = new T.ExtrudeGeometry(outline, {
      depth: width, bevelEnabled: !!bevel, bevelSegments: bevel > .5 ? 3 : 1, bevelSize: bevel, bevelThickness: bevel
    });
    add(shape.rotateY(-Math.PI / 2).translate(x + width / 2, 0, 0), color, finish);
  }
  function bake() {
    const group = new T.Group();
    for (const [finish, geometries] of batches) {
      const fabric = finish === 'fabric';
      const material = finish === 'lit'
        ? new T.MeshBasicMaterial({vertexColors:true})
        : new T.MeshPhongMaterial({
          vertexColors: true, shininess: fabric ? 12 : 34,
          specular: fabric ? 0x141a20 : 0x67768a
        });
      const mesh = new T.Mesh(mergeGeometries(geometries), material);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    return group;
  }
  return { box, tube, pad, panel, add, bake };
}

function barrel({tube}) {
  // Ported barrel with a two-piece anodized back and compression collar.
  const rings = [
    [-44,-43.6,1.35,1.56, aqua], [-43.6,-42,1.56,1.56,rubber],
    [-42,-41.6,1.52,1.52,teal], [-41.6,-40.8,1.48,1.33,graphite],
    [-40.8,-27,1.32,1.32,rubber], [-27,-26.5,1.32,1.54,graphite],
    [-26.5,-25.9,1.54,1.54,aqua], [-25.9,-25,1.5,1.5,ink],
    [-25,-24.7,1.52,1.52,steel], [-24.7,-18,1.53,1.72,teal],
    [-18,-17.4,1.73,1.78,aqua], [-17.4,-12,1.78,1.78,rubber],
    [-12,-11.6,1.88,2,steel], [-11.6,-10,2,2,ink]
  ];
  for (const [z1,z2,r,r2,c] of rings) tube([0,0,z1],[0,0,z2],r,r2,c);
  for (let i=0; i<5; i++) {
    const z = -17 + i;
    tube([0,0,z],[0,0,z+.55],1.92,1.92,graphite);
  }
  for (let i=0; i<8; i++) {
    for (let j=0; j<2; j++) {
      const a = .4 + j * .74;
      const pos = r => [-Math.sin(a) * r, Math.cos(a) * r, -39 + i*1.35 + j*.44];
      tube(pos(1.3),pos(1.34),.32,.28,0x020508,'fabric',8);
    }
  }
}

function receiver({box, tube, panel, pad}) {
  tube([0,0,-11],[0,0,14],1.97,2.15,graphite);
  panel(0,3.8,[[-10,-2],[-10,.1],[-8,1.1],[10,1.1],[13,.3],[13,-2],[9,-4],[-7,-4]],rubber,.25);
  panel(0,4.35,[[-10.7,.55],[-8.5,1.35],[4,1.35],[6,.6],[12.7,.6],[12.7,-.86],[9,-2.4],[-8,-2.4],[-10.7,-1]],aqua,.19);
  panel(-2.38,.06,[[-6.8,.92],[-4.1,.92],[-2.96,.16],[4.5,.16],[3.15,1.02],[-7.3,1.13]],ice,.02);
  panel(-2.4,.13,[[-8,.84],[-4,.84],[-2.6,-.3],[7,-.3],[9,0],[11,0],[8.7,-1.86],[-5,-1.86]],teal,.06);
  panel(-2.58,.13,[[-5.5,-.5],[4,-.5],[5,.2],[8,.2],[6,-1.5],[-4.5,-1.5]],ink,.03);
  for (let i = 0; i < 3; i++) {
    const z = 1.3 + i*1.3;
    panel(-2.67,.04,[[z,-1.34],[z+.66,-1.34],[z+1.32,-.52],[z+.66,-.52]],ice,0);
  }
  for (const z of [-9,10.9]) {
    tube([-2.3,-.5,z],[-2.55,-.5,z],.44,.37,steel);
    tube([-2.5,-.5,z],[-2.58,-.5,z],.19,.19,ink,'fabric',6);
  }
  // Locking bolt and regulator.
  for (const [z,c,r] of [[12.8,ink,2.25],[13.5,flame,2.25],[14,graphite,2.42],[14.7,ink,2.32],[15,graphite,2.4],[15.6,rubber,2.32]]) {
    tube([0,0,z],[0,0,z+.65],r,r,c);
  }
  tube([0,0,16],[0,0,16.6],2.18,1.9,graphite);
  tube([0,0,16.5],[0,0,16.8],1.4,1.27,ink);
  tube([0,0,16.75],[0,0,16.9],.88,.86,teal);
  tube([0,0,16.9],[0,0,17],.59,.59,rubber,'fabric',6);
  box([0,1.9,7],[1.4,.64,8],rubber);
  box([0,2.24,9],[.54,.1,2.8],aqua,.04,undefined,'lit');
  // Front handle, trigger guard, grip and hand.
  tube([0,-2,-7],[0,-14,-8],2.06,1.85,rubber,'fabric');
  tube([0,-3.4,-7.1],[0,-4.3,-7.2],2.16,2.16,teal);
  tube([0,-13.1,-7.92],[0,-14.55,-8.04],2.1,1.93,graphite);
  tube([0,-3,-1.8],[0,-9,-.8],.54,.45,graphite);
  tube([0,-9,-.8],[0,-9,7],.45,.45,graphite);
  panel(0,3.8,[[4,-2],[9,-2],[13,-15],[7,-15]],rubber,.5);
  pad([.8,-10,10.6],[3.2,5.3,3.76],rubber);
  tube([1,-10,12],[1.6,-15,19],3.7,4.6,graphite,'fabric');
  tube([1.6,-15,19],[1.72,-16,20.4],4.7,4.85,aqua,'fabric');
  for (let i=0; i<3; i++) {
    box([-1.4,-9.3-i*1.9,7+i*.5],[3.74,1.84,5.24],rubber,.78,[0,-.16,0],'fabric');
  }
  box([0,-6.48,3.87],[2.24,2.22,5.3],rubber,.92,[-.04,-.33,0],'fabric');
  box([0,-7.04,2.58],[.58,2,.68],flame,.2,[.38,0,0]);
  const knuckle = [-2.56,-6.43,10.37];
  tube([-1.9,-10,13.2],knuckle,2.78,1.8,graphite,'fabric');
  pad(knuckle,[1.8,1.8,1.8],graphite);
  tube(knuckle,[-3.25,-5.83,6.63],1.62,1.22,rubber,'fabric');
  pad([-3.25,-5.83,6.63],[1.22,1.22,1.22],rubber);
  box([-4.15,-6.01,7.12],[.82,1.2,2.1],graphite,.33,[-.16,.18,0],'fabric');
}

function splatter(add, center, radius, color) {
  // Small fixed spatters on the loader, independent of the match random seed.
  let seed = 137;
  const random = () => ((seed = 48271 * seed % 2147483647) / 2147483647);
  const shape = new T.Shape();
  const place = (g) => {
    g.scale(radius * 1.3, radius, 1).rotateY(-Math.PI / 2).translate(...center);
    add(g, color, 'lit');
  };
  for (let i = 0; i < 72; i++) {
    const angle = Math.PI * 2 * i / 72;
    const x = Math.cos(angle), y = Math.sin(angle);
    const r = .74 + .25*random() + (i % 5 === 0 ? random()*.98 : 0);
    if (i) shape.lineTo(x*r, y*r);
    else shape.moveTo(x*r, y*r);
    if (random() < .42) {
      const d = 1.08 + random()*1.08;
      place(new T.CircleGeometry(.03+random()*.1, 7).translate(x*d,y*d,0));
    }
  }
  place(new T.ShapeGeometry(shape));
}

function hopper({box, tube, panel, add}) {
  // Feed neck and quick-release clamp.
  tube([0,1,0],[0,7,0],1.95,1.95,ink);
  tube([0,2.15,0],[0,2.72,0],2.4,2.4,steel);
  tube([0,2.7,0],[0,5.06,0],2.31,2.31,graphite);
  tube([0,5,0],[0,5.8,0],2.52,2.52,teal);
  box([-2,3.8,1.67],[1.25,1.45,4.2],flame,.3);
  tube([-2.4,3.8,.45],[-2.75,3.8,.45],.52,.52,ink,'fabric',6);
  panel(0,5.1,[[-8.7,10],[-1,5.6],[1,5.6],[12,9.3],[12,11],[-8,11]],rubber,.7);
  // Wraparound side rails and layered shell.
  panel(0,8.1,[[-10,12.5],[-5,9.4],[1,8.5],[8.5,9],[13.8,11],[14.3,12.9],[-10,12.9]],graphite,1.45);
  panel(0,10.1,[[-11.2,12.1],[-3.8,10.1],[8,10.1],[14.9,11.7],[15.25,12.4],[14.8,13.4],[-10.6,13.4]],ink,.58);
  panel(0,8.1,[[-10.15,13.3],[-5.2,15.6],[1,16.85],[9.3,16.85],[14.1,13.7],[14.1,12.8],[8,11.7],[-3.6,11.7]],graphite,1.6);
  panel(-5.64,.07,[[-10.9,13.15],[-4.9,11.5],[7.9,11.5],[14,12.5],[8.7,11],[-4.4,10.96]],aqua,.05);
  panel(-5.67,.06,[[-5.5,15.39],[-1.9,12.4],[.1,12.4],[-3.8,15.74]],teal,.01);
  panel(-5.67,.06,[[-2.98,15.88],[.86,12.4],[1.6,12.4],[-2.2,16]],aqua,.01);
  panel(-5.67,.06,[[-.95,16.18],[2.57,12.4],[3.29,12.4],[-.18,16.18]],ice,.01);
  for(let i=0; i<4; i++) {
    const z = 6+i*1.2;
    panel(-5.67,.06,[[z,12.42],[z+.65,12.42],[z+1.88,13.92],[z+1.15,13.92]],ink,.05);
  }
  splatter(add, [-5.75,14.75,4.73],1.12,0xffd800);
  splatter(add, [-5.78,14.97,8.54],.66,0xff009a);
  // Sloping feed lid and latch.
  const lidPoint = d => [0,15.4+.74*d,12.35+.67*d];
  tube(lidPoint(-.34),lidPoint(1.3),5.4,5.6,ink,undefined,32);
  tube(lidPoint(1.3),lidPoint(1.83),5.6,5.52,teal,undefined,32);
  tube(lidPoint(1.84),lidPoint(2.3),5.52,5.36,graphite,undefined,32);
  tube(lidPoint(2.3),lidPoint(2.38),4.7,4.6,ink,undefined,32);
  tube(lidPoint(2.38),lidPoint(2.48),4.2,4,rubber,undefined,32);
  // Racing monogram on the hinged cap.
  const italic = points => new T.Shape(points.map(([x,y]) => new T.Vector2(x+.25*y,y)));
  const m = italic([[-2.92,-1.35],[-2.92,1.35],[-2.03,1.35],[-1.48,.35],[-.93,1.35],[-.04,1.35],
    [-.04,-1.35],[-.89,-1.35],[-.89,0],[-1.48,-.92],[-2.06,0],[-2.06,-1.35]]);
  const b = italic([[.21,-1.35],[.21,1.35],[2.48,1.35],[2.86,1],[2.86,.29],[2.5,0],
    [2.9,-.26],[2.9,-.96],[2.5,-1.35]]);
  for (const y of [-.68,.26]) b.holes.push(italic([[1.06,y],[2,y],[2,y+.42],[1.06,y+.42]]));
  for (const [outline,color] of [[m,ice],[b,0xffed00]]) {
    add(new T.ShapeGeometry(outline).rotateX(-.835).translate(...lidPoint(2.52)), color, 'lit');
  }
  box([0,12.9,16.45],[4.6,2.22,1.38],ink,.4);
  box([0,13,17.14],[3.67,1.17,.42],flame,.2);
}

function forearm({tube}) {
  const elbow = [-35,-22,19];
  const p = t => wrist.clone().lerp(vec(elbow), t).toArray();
  tube(p(.04),elbow,4.32,6.5,0x133fe0,'fabric',16);
  for (const [a,b,r,c] of [
    [.02,.13,4.65,rubber], [.13,.18,4.74,aqua], [.18,.22,4.83,teal],
    [.22,.25,4.92,rubber], [.29,.31,5.06,ice], [.34,.43,5.32,teal],
    [.43,.46,5.39,aqua], [.49,.51,5.53,ink]
  ]) {
    tube(p(a),p(b),r,r+.08,c,'fabric',16);
  }
}

function glove({tube, pad, box}) {
  tube(wrist.toArray(),[-2.8,-9,-7.2],4,3.82,rubber,'fabric');
  pad([-3.1,-9,-7.3],[3.06,4.22,4.5],rubber);
  box([-5.2,-8.95,-7.5],[2.7,5.75,6.9],graphite,.9,[.22,.2,.32],'fabric');
  box([-6.8,-7.48,-5.96],[5.75,1.25,5.43],graphite,.58,[-.07,-.73,.25],'fabric');
  box([-6.79,-6.91,-5.92],[4.75,.38,4.33],rubber,.18,[-.07,-.73,.25],'fabric');
  for (let i = 0; i < 2; i++) {
    box([-6.95-i*.62,-6.67-i*.18,-5.84+i*.64],[4,.24,.56],aqua,.12,[-.07,-.73,.25],'fabric');
  }
  for (let i = 0; i < 4; ++i) {
    const y=-5.77-i*1.95, z=-10.16-i*.14;
    box([-2.46,y,z],[4.8,2,2.9],rubber,.9,[0,.64,-.1],'fabric');
    box([.6,y,z-.85],[3.2,1.96,2.35],graphite,.78,[0,-.44,0],'fabric');
    pad([-3.81,y,z+.75],[1.12,.86,1.08],graphite);
  }
  // Thumb wraps around the rear edge of the foregrip.
  const knuckle = [-3,-5.78,-4.05];
  tube([-4.4,-9,-5.4],knuckle,1.92,1.46,graphite,'fabric');
  pad(knuckle,[1.47,1.47,1.47],graphite);
  tube(knuckle,[0,-4.38,-4.62],1.35,1.17,rubber,'fabric');
  pad([0,-4.38,-4.62],[1.18,1.18,1.18],rubber);
}

function reflexSight() {
  const { add, box, tube, bake } = parts();
  // Chamfered, open window. Coordinates here are relative to the optical axis.
  function outline(r) {
    const x = r * 1.15;
    return new T.Shape([
      [-x,-r*.59],[-x,r*.42],[-x*.72,r*.87],[-x*.43,r],
      [x*.43,r],[x*.72,r*.87],[x,r*.42],[x,-r*.59],
      [x*.75,-r*.91],[-x*.75,-r*.91]
    ].map(([x,y])=>new T.Vector2(x,y)));
  }
  function bezel(outer,inner,z,depth,color,bevel=.04) {
    const shape=outline(outer);
    shape.holes.push(outline(inner));
    const g=new T.ExtrudeGeometry(shape,{
      depth, bevelEnabled:!!bevel, bevelSegments:1, bevelSize:bevel, bevelThickness:bevel
    });
    add(g.translate(0,0,z),color);
  }
  bezel(4.45,3.96,-2.65,3.6,graphite,.10);
  bezel(4.50,4.19,-2.2,.33,teal);
  bezel(4.46,3.85,.98,.46,ink);
  bezel(4.18,3.96,1.46,.06,graphite,.02);
  bezel(3.92,3.83,.16,.045,teal,.01);
  // The base clamps onto the side of the receiver behind the feed.
  box([0,-4.66,0],[8.6,1.73,6.35],graphite,.26);
  box([0,-5.67,0],[7.72,.62,6.17],ink,.1);
  box([0,-6.12,0],[6.52,.32,6.02],teal,.06);
  box([0,-7.36,0],[4.5,2.47,5.9],rubber,.23);
  box([0,-8.55,0],[5.25,.65,6.15],graphite,.14);
  box([0,-4.7,3.18],[4.87,1.16,.21],ink,.08);
  box([0,-4.72,3.31],[1.72,.16,.07],aqua,.02,undefined,'lit');
  for (const side of [-1,1]) {
    const x=side*3.43;
    tube([x,-4.65,3.14],[x,-4.65,3.33],.47,.41,steel);
    tube([x,-4.65,3.32],[x,-4.65,3.36],.24,.24,ink,'fabric',6);
    box([side*4.77,-.27,1.52],[.13,.6,.04],aqua,.01,undefined,'lit');
    for (let i=0;i<3;i++)
      box([side*(1.36+.34*i),-4.7,3.31],[.16,.39,.045],steel,.01,[0,0,-.28]);
  }
  const sight=bake();
  const lens=new T.Mesh(new T.ShapeGeometry(outline(4)),new T.MeshBasicMaterial({
    color:0x4adaff,transparent:true,opacity:.065,depthWrite:false,side:T.DoubleSide
  }));
  lens.name='Reflex lens';
  sight.add(lens);
  sight.rotation.z=cant;
  sight.position.set(-Math.sin(cant)*sightHeight, Math.cos(cant)*sightHeight, sightZ);
  return sight;
}

export function createMarker() {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(48, 1, 1, 200);
  scene.add(new T.HemisphereLight(0xe7f5ff,0xb69072,1.35));
  for (const [color,intensity,x,y,z] of [
    [0xfff5df,2.24,-3,6,1], [0x86d9ff,2.8,2,3,-4], [0xc5e4ff,.85,0,1,5],
    [0x92bcff,2.2,-1,1,-3]
  ]) {
    const light = new T.DirectionalLight(color,intensity);
    light.position.set(x,y,z);
    scene.add(light);
  }
  const marker = parts(), sleeve = parts();
  barrel(marker);
  receiver(marker);
  hopper(marker);
  glove(marker);
  forearm(sleeve);
  const model = marker.bake(), arm = sleeve.bake();
  const elbowPivot = new T.Group();
  elbowPivot.position.copy(wrist);
  arm.position.copy(wrist).negate();
  elbowPivot.add(arm);
  model.add(elbowPivot,reflexSight());
  scene.add(model);

  let stride = 0, run = 0, walk = 0;
  // Movement inputs and recoil range from 0 to 1. Reload is normalized progress.
  function update(dt, {time=0, speed=0, sprint=0, aim=0, recoil=0, reload=0, aspect=1}) {
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    run = T.MathUtils.damp(run, sprint * speed * (1-aim), 16, dt);
    walk = T.MathUtils.damp(walk, speed, 20, dt);
    stride = (stride + dt * (10 + 4*run) * speed) % (Math.PI * 2);
    const bob = Math.sin(stride)*walk;
    const dip = Math.cos(stride*2)*walk;
    const lift = Math.sin(reload*Math.PI);
    const scale = Math.min(1, aspect / 1.5);
    const portrait = Math.max(0, 1 - aspect);
    const hip=1-aim;
    // At full aim the lens centre is on the -Z camera ray. Allow only axial
    // recoil so the reticle stays aligned with the shot even while walking.
    model.position.set(
      hip*(24*scale + bob*.85 - 2*lift),
      hip*(-19.2 + Math.sin(time*1.7)*.15 + .58*dip - 4*run - 7*lift + recoil*.64 - 20*portrait) - aim*sightHeight,
      hip*(-77 + 2*recoil + 2*run - 29*portrait) + aim*(-sightZ-35+1.3*recoil)
    );
    model.rotation.set(hip*(.234 + .046*recoil - .13*run),
      hip*(.334*scale + .25*run), hip*(-.14 + bob*.03 - .19*run + .78*lift) - aim*cant, 'YXZ');
    // Rotate around the wrist to keep the supporting elbow below the sight.
    elbowPivot.rotation.z = (cant+.52)*aim;
    elbowPivot.position.y = wrist.y - 11*lift;
    elbowPivot.position.z = wrist.z + 4*lift;
  }
  return {scene, camera, update};
}
