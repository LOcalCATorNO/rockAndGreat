import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { loadModel } from './model-transport.js';

const UP = new T.Vector3(0, 1, 0);
const channelLayouts = [
    { eye: [0.20, 1.64, 4.18], target: [0.15, 1.22, -1.6], tint: 0x92b9b3, ambient: 1.12, fov: 66 },
    { eye: [2.78, 2.69, 3.95], target: [-0.70, 0.87, -2.80], tint: 0x72a59b, ambient: .83, fov: 67 },
    { eye: [-2.72, 2.64, 3.88], target: [0.62, 0.95, -2.35], tint: 0x9a8672, ambient: .91, fov: 65 },
    { eye: [2.86, 2.72, 3.99], target: [-0.55, .91, -2.36], tint: 0x77989a, ambient: .79, fov: 67 },
];

function canvasTex(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function grit(seed, base, tile = false) {
    let n = seed >>> 0;
    const random = () => {
        n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
        return n / 4294967296;
    };
    const t = canvasTex(256, 256, (g, w, h) => {
        const image = g.createImageData(w, h);
        const warp = Array.from({ length: 27 }, () => [random()*w, random()*h, random()*73+6, random()*18-13]);
        for (let y=0; y<h; y++) {
            for(let x=0; x<w; x++) {
                let v = (random() - .5) * 32;
                const m = (Math.sin(x*.025 + y*.013) + Math.cos(y*.137-x*.052))*3;
                for (const [cx, cy, r, depth] of warp) {
                    const d = (x-cx)*(x-cx)+(y-cy)*(y-cy);
                    if (d < r*r) v += (1-d/(r*r))*depth;
                }
                const edge = Math.min(x,y,w-x,h-y);
                const k=4*(y*w+x);
                for (let i=0;i<3;i++) image.data[k+i] = base[i]+v+m-(tile && edge<4 ? 25-edge*3 : 0);
                image.data[k+3]=255;
            }
        }
        g.putImageData(image, 0, 0);
        for(let i=0;i<18;i++) {
            g.globalAlpha = .14+random()*.17;
            g.strokeStyle = i%2 ? '#20221d' : '#c3b29a';
            g.lineWidth = random()*.7+.25;
            const y = random()*h, x = random()*w;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x+random()*32, y+random()*5);
            g.stroke();
        }
    });
    t.wrapS=t.wrapT=T.RepeatWrapping;
    return t;
}

function signTexture(code, label, dark=false) {
    return canvasTex(512, 224, (g, w, h) => {
        g.fillStyle = dark ? '#262d2a' : '#d7c499';
        g.fillRect(0,0,w,h);
        let seed=21741;
        const rand=() => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
        for (let i=0;i<2400;i++) {
            g.fillStyle = rand()>.5 ? 'rgba(255,244,215,.12)' : 'rgba(22,16,10,.21)';
            g.fillRect(rand()*w,rand()*h,1+rand()*5,.5+rand()*2);
        }
        g.strokeStyle=dark ? '#a68852' : '#343931';
        g.lineWidth=4;
        g.strokeRect(12,12,w-24,h-24);
        g.fillStyle=dark ? '#cbaf72' : '#3a271b';
        g.font='900 96px monospace';
        g.fillText(code,31,116);
        g.font='bold 34px monospace';
        g.fillText(label,31,179);
        g.fillStyle=dark ? '#665d50' : '#8b5a38';
        for(const [x,y] of [[22,22],[22,h-22],[w-22,22],[w-22,h-22]]) {
            g.beginPath(); g.arc(x,y,5,0,Math.PI*2); g.fill();
        }
    });
}

function screenTexture() {
    return canvasTex(384, 288, (g,w,h) => {
        g.beginPath();
        g.roundRect(2,2,w-4,h-4,17);
        g.clip();
        const grd=g.createRadialGradient(w/2,h/2,.08*h,w/2,h/2,.63*h);
        grd.addColorStop(0,'#2c694f'); grd.addColorStop(1,'#0b201a');
        g.fillStyle=grd; g.fillRect(0,0,w,h);
        for(let i=0;i<h;i+=4) { g.fillStyle='#061711'; g.globalAlpha=.48; g.fillRect(0,i,w,1.3); }
        g.globalAlpha=1;
        g.strokeStyle='#8cdbb4'; g.lineWidth=2;
        g.strokeRect(24,22,w-48,h-44);
        g.globalAlpha=.5;
        for(let x=40;x<w-24;x+=24){g.beginPath();g.moveTo(x,74);g.lineTo(x,h-42);g.stroke();}
        for(let y=74;y<h-36;y+=16){g.beginPath();g.moveTo(27,y);g.lineTo(w-28,y);g.stroke();}
        g.globalAlpha=1;g.fillStyle='#99e7ba';g.font='19px monospace';
        g.fillText('РЕЛЕЙНАЯ СТАНЦИЯ',37,56);
        g.fillText('• КОНТУР АКТИВЕН',37,263);
        g.lineWidth=4;g.beginPath();
        [[30,146],[71,146],[86,104],[103,202],[118,146],[159,146],[172,136],[180,158],[189,146],[229,146],[241,94],[267,190],[278,146],[350,146]]
            .forEach(([x,y],i) => i ? g.lineTo(x,y) : g.moveTo(x,y));
        g.stroke();
    });
}

function inventoryTexture() {
    return canvasTex(256, 320, (g,w,h) => {
        g.fillStyle='#c9b481';g.fillRect(0,0,w,h);
        g.fillStyle='#a88253';
        for(let i=0;i<50;i++) {
            const x=(i*115.57)%w, y=(i*57.19)%h;
            g.globalAlpha=.16;g.fillRect(x,y,18,3);
        }
        g.globalAlpha=1;g.fillStyle='#3d3a2a';g.font='bold 23px monospace';
        g.fillText('ГРАФИК ОБХОДА',22,45);
        g.font='16px monospace';
        for(let y=83;y<294;y+=24) {
            g.strokeStyle='#7d7154';g.beginPath();g.moveTo(21,y+6);g.lineTo(w-24,y+6);g.stroke();
            g.fillText(y%48 ? '01      02      03' : '··      ··      ··',25,y);
        }
        g.strokeStyle='#963d31';g.lineWidth=4;
        g.beginPath();g.ellipse(175,237,42,15,-.13,0,Math.PI*2);g.stroke();
    });
}

function radialShadow() {
    return canvasTex(64,64,(g,w,h) => {
        const r=g.createRadialGradient(w/2,h/2,.02*w,w/2,h/2,.47*w);
        r.addColorStop(0,'rgba(0,0,0,.68)');
        r.addColorStop(.4,'rgba(0,0,0,.45)');
        r.addColorStop(1,'rgba(0,0,0,0)');
        g.fillStyle=r;g.fillRect(0,0,w,h);
    });
}

function dustMaterial() {
    return new T.PointsMaterial({ size: .016, color: 0xd7d3b2, opacity:.28, transparent:true, depthWrite:false, sizeAttenuation:true });
}

function textureMaterial(tex, props={}) {
    return new T.MeshStandardMaterial({ map:tex, roughness:.84, ...props });
}

function box(p, mat, w,h,d, x=0,y=0,z=0) {
    const o=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
    o.position.set(x,y,z);
    p.add(o);
    return o;
}

function disc(p, mat, r, depth, x,y,z, segments=18) {
    const o=new T.Mesh(new T.CylinderGeometry(r,r,depth,segments),mat);
    o.position.set(x,y,z);
    p.add(o);
    return o;
}

function pipe(p, mat, r, a,b, sides=10) {
    const av = new T.Vector3(...a), bv = new T.Vector3(...b);
    const delta=bv.clone().sub(av);
    const o = new T.Mesh(new T.CylinderGeometry(r,r,delta.length(),sides),mat);
    o.position.copy(av).lerp(bv,.5);
    o.quaternion.setFromUnitVectors(UP, delta.normalize());
    p.add(o);
    return o;
}

function tube(p,mat,r,pts) {
    const curve=new T.CatmullRomCurve3(pts.map(pt=>new T.Vector3(...pt)));
    const o=new T.Mesh(new T.TubeGeometry(curve,Math.max(18,pts.length*5),r,6,false),mat);
    p.add(o);
    return o;
}

function planar(p, mat, w,h, x,y,z, rx=0, ry=0) {
    const o=new T.Mesh(new T.PlaneGeometry(w,h),mat);
    o.position.set(x,y,z);o.rotation.set(rx,ry,0);p.add(o);return o;
}

function floorShade(p, mat, w,h,x,z) {
    return planar(p,mat,w,h,x,.015,z,-Math.PI/2);
}

function marker(p, label, x,y,z, yaw=0, dark=false) {
    return planar(p,textureMaterial(signTexture(...label,dark), {metalness:.08}),1.14,.50,x,y,z,0,yaw);
}

function mountSpot(p, { x,y,z, target, tint, power, distance=13, angle=.67, shadow=false }) {
    const l=new T.SpotLight(tint,power,distance,angle,.52,1.28);
    l.position.set(x,y,z);
    l.target.position.set(...target);
    if(shadow) {
        l.castShadow=true;
        l.shadow.mapSize.set(1024,1024);
        l.shadow.bias = -.0011;
        l.shadow.normalBias = .032;
    }
    p.add(l,l.target);
    return l;
}

function flagShadows(o,cast=true,receive=true) {
    o.traverse(child=>{
        if(child.isMesh) {
            child.castShadow=cast;
            child.receiveShadow=receive;
        }
    });
    return o;
}

function practical(room, m, x, z, tint, target, power, shadow=false, emergency=false) {
    const support=box(room,m.hardware,1.36,.16,.28,x,3.22,z);
    support.castShadow=false;
    const diffuserMat=new T.MeshStandardMaterial({color:tint,emissive:tint,emissiveIntensity:2,roughness:.5});
    box(room,diffuserMat,1.18,.05,.108,x,3.11,z);
    const light=mountSpot(room,{x,y:3.07,z,tint,target,power,distance:11,angle:.78,shadow});
    return {light,power,diffuserMat, emergency};
}

function anglePosts(p,m,x,z,yaw=0) {
    const joint=new T.Group();joint.position.set(x,0,z);joint.rotation.y=yaw;p.add(joint);
    for(const a of [-1,1]) {
        box(joint,m.rib,.21,3.31,.27, .98*a,1.64,0);
        box(joint,m.steel,.33,.13,.43, .98*a,.11,0);
        box(joint,m.hardware,.26,.12,.32, .98*a,2.77,0);
    }
    box(joint,m.rib,2.18,.21,.27,0,2.92,0);
    return joint;
}

function hazard(p,x,y,z,w=1.6,h=.09,yaw=0) {
    const map=canvasTex(256,64,(g,W,H)=>{
        g.fillStyle='#b5944d';g.fillRect(0,0,W,H);
        g.fillStyle='#2e2925';
        for(let i=-1;i<9;i++){
            const l=i*36;
            g.beginPath();g.moveTo(l,0);g.lineTo(l+16,0);g.lineTo(l+45,H);g.lineTo(l+29,H);g.closePath();g.fill();
        }
        for(let i=0;i<90;i++) {g.fillStyle= i%2?'#493d2d88':'#d7c88f48';g.fillRect((i*71)%W,(i*39)%H,7,2);}
    });
    return planar(p,textureMaterial(map),w,h,x,y,z,0,yaw);
}

function stanchion(p,m,x,y,z,label){
    const base=flagShadows(disc(p,m.hardware,.23,.05,x,y+.026,z));
    const stem=pipe(p,m.rib,.058,[x,y+.05,z],[x,y+.38,z],14);
    stem.castShadow=true;
    const top=disc(p,m.hardware,.20,.04,x,y+.39,z);
    top.castShadow=true;
    if(label) {
        const slab=planar(p,textureMaterial(signTexture(label,'ОБЪЕКТ',true)),.43,.18,x,y+.26,z+.142,0,0);
        slab.castShadow=false;
    }
    return base;
}

function architecture(room, m, id) {
    const floor=box(room,m.floor,7.40,.15,9.20,0,-.076,-.8);floor.receiveShadow=true;
    box(room,m.ceiling,7.44,.15,9.2,0,3.42,-.8);
    const left=box(room,m.concrete,.24,3.45,9.20,-3.69,1.65,-.8);left.receiveShadow=true;
    const right=box(room,m.concrete,.24,3.45,9.2,3.69,1.65,-.8);right.receiveShadow=true;
    if(id!==0) box(room,m.concrete,7.40,3.45,.24,0,1.65,-5.43).receiveShadow=true;
    for(const s of [-1,1]){
        box(room,m.lower,.025,.99,9.12,s*3.553,.51,-.82).receiveShadow=true;
        box(room,m.rail,.07,.07,9.1,s*3.51,1.04,-.82);
        box(room,m.rib,.08,.19,9.1,s*3.51,.10,-.82);
        for(const z of [-4.7,-2.62,-.54,1.54,3.62]){
            box(room,m.rib,.16,3.27,.14,s*3.46,1.66,z);
            box(room,m.hardware,.20,.16,.18,s*3.40,.13,z);
            for(const yy of [.27,2.84]){
                const b=disc(room,m.steel,.031,.045,s*3.38,yy,z,6);
                b.rotation.z=Math.PI/2;
            }
        }
        for(const y of [2.45,2.63]){
            pipe(room,m.pipe,.054,[s*3.35,y,3.5],[s*3.35,y,-5.18],12);
            for(const z of [-4.7,-1.7,1.45]){
                const o=disc(room,m.hardware,.073,.12,s*3.35,y,z,10);o.rotation.x=Math.PI/2;
            }
        }
    }
    for(const z of [-4.75,-1.65,1.45]){
        box(room,m.rib,7.17,.16,.23,0,3.26,z);
    }
    if(id!==0){
        box(room,m.lower,7.1,1.01,.026,0,.51,-5.30);
        box(room,m.rail,7.1,.07,.07,0,1.04,-5.26);
        box(room,m.rib,7.1,.17,.08,0,.10,-5.26);
        for(const x of [-2.0,2.0]) box(room,m.rib,.17,3.3,.19,x,1.68,-5.25);
        const seam = box(room,m.hardware,.01,.004,9.1,1.45,.005,-.7);seam.receiveShadow=true;
        box(room,m.hardware,.01,.004,9.1,-1.45,.005,-.7);
    }
}

function doorAssembly(room,m) {
    const rearZ=-5.39;
    box(room,m.concrete,2.5,3.5,.25,-2.45,1.73,rearZ).receiveShadow=true;
    box(room,m.concrete,2.5,3.5,.25,2.45,1.73,rearZ).receiveShadow=true;
    box(room,m.concrete,2.55,.65,.25,0,3.09,rearZ);
    for(const s of [-1,1]) {box(room,m.lower,2.38,1.0,.03,2.49*s,.52,-5.24);box(room,m.rail,2.38,.07,.06,2.49*s,1.04,-5.21);}
    const portal=new T.Group();portal.position.set(0,0,-5.20);room.add(portal);
    box(portal,m.rib,2.72,.24,.25,0,.09,0);
    for(const s of [-1,1]){
        box(portal,m.hardware,.30,2.85,.30,s*1.35,1.45,0);
        box(portal,m.steel,.10,2.65,.18,s*1.13,1.39,.047);
        for(const y of [.23,.88,1.63,2.43]) {
            const bolt=disc(portal,m.rib,.046,.026,s*1.37,y,.164,6);bolt.rotation.x=Math.PI/2;
        }
    }
    box(portal,m.hardware,2.88,.40,.49,0,2.79,0);
    hazard(portal,0,2.72,.254,2.6,.15);
    const closure=new T.Group();closure.position.set(0,2.65,-5.24);room.add(closure);
    const shutter=box(closure,m.shutter,2.37,2.49,.10,0,-1.19,0);
    shutter.castShadow=true;shutter.receiveShadow=true;
    for(let i=0;i<15;i++) box(closure,m.steel,2.37,.032,.029,0,-2.36+i*.158,.062);
    box(closure,m.hardware,2.38,.13,.14,0,-2.41,.03);
    hazard(closure,0,-2.38,.104,2.17,.071);
    for(const s of [-1,1]) box(room,m.concrete,.16,3.1,4.52,1.47*s,1.55,-7.59).receiveShadow=true;
    box(room,m.concrete,3,3.0,.28,0,1.5,-9.63).receiveShadow=true;
    box(room,m.floor,3,.15,4.72,0,-.073,-7.59).receiveShadow=true;
    const red = 0xff5d38;
    practical(room,m,0,-7.61,red,[0,.72,-6.14],13,false,true);
    const statusMat = new T.MeshStandardMaterial({ color:0x317a5c, emissive:0x64ffb9, emissiveIntensity:.75, roughness:.3 });
    box(portal,m.rib,.31,.52,.057,1.55,1.12,.25);
    for(const y of [1.01,1.18]){
        const diode=disc(portal,statusMat,.041,.018,1.54,y,.294,14);diode.rotation.x=Math.PI/2;
    }
    return { shutter:closure, statusMat };
}

function boothDesk(room, m){
    const desk=new T.Group();desk.position.set(-1.06,0,1.52);desk.rotation.y=-.12;room.add(desk);
    box(desk,m.desk,2.48,.10,.91,0,.89,0).castShadow=true;
    box(desk,m.steel,2.50,.04,.94,0,.835,0);
    for(const x of [-1.04,1.04]){
        const leg=box(desk,m.rib,.09,.83,.08,x,.415,-.33);leg.castShadow=true;
        box(desk,m.rib,.09,.83,.08,x,.415,.33).castShadow=true;
        box(desk,m.rib,.07,.10,.64,x,.23,0).castShadow=true;
    }
    box(desk,m.rail,2.18,.10,.10,0,.28,-.35).castShadow=true;
    const monitor=new T.Group();monitor.position.set(-.71,.96,-.24);monitor.rotation.y=.17;desk.add(monitor);
    disc(monitor,m.hardware,.20,.046,0,.03,0);
    disc(monitor,m.rib,.078,.115,0,.092,0);
    const screenMat = new T.MeshStandardMaterial({ color:0xa9d0b4, map:screenTexture(), emissive:0x74c095, emissiveMap:screenTexture(), emissiveIntensity:2.6, roughness:.4 });
    box(monitor,m.rib,.77,.59,.42,0,.415,0).castShadow=true;
    box(monitor,m.hardware,.70,.53,.035,0,.43,.218);
    planar(monitor,screenMat,.609,.438,-.007,.449,.237);
    const statusMat=new T.MeshStandardMaterial({color:0x88af54,emissive:0x88ff5b,emissiveIntensity:1});
    const diode=disc(monitor,statusMat,.016,.018,.29,.184,.248);diode.rotation.x=Math.PI/2;
    for(let i=0;i<12;i++) box(monitor,m.steel,.019,.02,.28,-.29+i*.049,.716,-.036);
    const lamp=new T.Group();lamp.position.set(.9,.95,-.22);desk.add(lamp);
    disc(lamp,m.hardware,.16,.052,0,.02,0);
    pipe(lamp,m.rib,.023,[0,.05,0],[.09,.49,-.13]);
    pipe(lamp,m.rib,.022,[.09,.49,-.13],[-.12,.69,.01]);
    const lampHead=new T.Mesh(new T.CylinderGeometry(.13,.205,.15,24),m.lamp);
    lampHead.position.set(-.14,.66,.035);lampHead.rotation.z=-.42;lamp.add(lampHead);
    const lampGlow=new T.MeshBasicMaterial({color:0xffe6a8});
    const glow = disc(lamp,lampGlow,.18,.012,-.11,.59,.03,24);glow.rotation.z=-.42;
    const light=mountSpot(room,{x:-.32,y:1.55,z:1.30,target:[-.94,.88,1.72],tint:0xffc073,power:4.7,distance:2.5,angle:.85});
    const paper=planar(desk,textureMaterial(inventoryTexture()),.32,.42,.49,.948,.19,-Math.PI/2);
    paper.rotation.z=.17;
    tube(desk,m.cable,.022,[[-.81,1.02,-.40],[-.92,.963,-.47],[-1.28,.88,-.54],[-1.29,.35,-.64],[-1.10,.10,-.66],[-.92,.036,-.32]]);
    tube(desk,m.cable,.014,[[1.04,1.02,-.22],[1.13,.955,-.44],[1.31,.66,-.52],[1.29,.11,-.63]]);
    return { desk, monitor, light, provisionalDesk: desk.children.slice(0,9) };
}

function makeRack(room,m,x,z,yaw=0) {
    const p = new T.Group();p.position.set(x,0,z);p.rotation.y=yaw;room.add(p);
    for(const a of [-1,1]){
        for(const b of [-1,1]){
            box(p,m.rib,.063,2.25,.075,a*.72,1.135,b*.29);
            box(p,m.hardware,.13,.05,.125,a*.72,.06,b*.29);
        }
    }
    for(const y of [.25,.88,1.49,2.10]){
        const s=box(p,m.steel,1.49,.07,.645,0,y,0);
        s.castShadow=true;s.receiveShadow=true;
        box(p,m.rib,1.50,.04,.04,0,y-.057,.31);
    }
    return p;
}

function wallCage(room,m,x,y,z) {
    const stand = new T.Group();stand.position.set(x,y,z);room.add(stand);
    box(stand,m.hardware,.66,.48,.12,0,0,0).castShadow=true;
    for(const xx of [-.26,0,.26]) box(stand,m.steel,.012,.33,.18,xx,0,.083);
    for(const yy of [-.19,.19]) box(stand,m.rib,.66,.04,.26,0,yy,.078);
    const nodeMat=new T.MeshStandardMaterial({color:0xffad6a,emissive:0xf37c39,emissiveIntensity:.62,roughness:.51});
    for(const dx of [-.14,.09]) {
        const bulb=disc(stand,nodeMat,.062,.025,dx,0,.201,24);bulb.rotation.x=Math.PI/2;
    }
    tube(room,m.cable,.025,[[x+.2,y+.18,z+.08],[x+.34,y+.50,z+.05],[x+.34,2.88,z+.05],[x+.43,3.19,z+.08]]);
    return stand;
}

function deviceFallback(room,m,id) {
    // Emergency electrical housing: frame, two flanged coils and ceramic insulating collars.
    // Once the downloaded model loads it completely replaces this item.
    const g=new T.Group();room.add(g);
    const base=disc(g,m.hardware,.22,.07,0,.032,0,24);
    base.castShadow=true;
    const coilMat = new T.MeshStandardMaterial({color:[0xb6543d,0xc37840,0x467c79][id-1],metalness:.47,roughness:.4});
    pipe(g,m.steel,.040,[0,.08,0],[0,.58,0],16);
    for(const y of [.12,.22,.32,.42,.52]){
        const coil = new T.Mesh(new T.TorusGeometry(.14,.037,10,24),coilMat);
        coil.rotation.x=Math.PI/2;coil.position.y=y;g.add(coil);
        const collar=disc(g,m.rib,.10,.045,0,y,0,18);collar.castShadow=true;
    }
    disc(g,m.steel,.12,.046,0,.59,0,18);
    return g;
}

function ash(room,m,x,z) {
    const scatter = new T.BufferGeometry();
    const ps=[];
    for(let i=0;i<115;i++){
        const f=(Math.sin(441.41*(i+.128))*22137.42)%1+.5;
        const g=(Math.cos(119.51*(i+.382))*8923.96)%1+.5;
        const h=(Math.sin(791.34*(i+.828))*9135.83)%1+.5;
        ps.push(x+(f-.5)*6.7,.26+Math.abs(g)*2.77,z+(h-.5)*5);
    }
    scatter.setAttribute('position',new T.Float32BufferAttribute(ps,3));
    const cloud=new T.Points(scatter,m.dust);room.add(cloud);
    return cloud;
}

function makeup(room, m, id) {
    const practicals=[];
    const features={};
    const warm=0xffa05b, pale=0x9ccfc2, cold=0xa8d8e6;
    architecture(room,m,id);
    if(id===0) {
        Object.assign(features,doorAssembly(room,m),boothDesk(room,m));
        marker(room,['00','ДЕЖУРНАЯ'],2.18,2.34,-5.245);
        practicals.push(practical(room,m,-2.08,.64,0xffd396,[-.82,.88,1.64],13,true));
        practicals.push(practical(room,m,1.6,-2.19,pale,[.13,1,-4.43],27,false));
        practicals.push(practical(room,m,0,-6.08,0xff754f,[0,1.22,-7.5],10,false,true));
        features.rack=makeRack(room,m,2.89,-1.52,-Math.PI/2);
        wallCage(room,m,-2.63,1.52,-5.12);
        floorShade(room,m.shadow,3.18,1.36,-1.21,1.44);
    }
    if(id===1) {
        marker(room,['01','ГАЛЕРЕЯ'],.13,2.52,-5.23);
        anglePosts(room,m,-.83,-3.11,0);
        practicals.push(practical(room,m,-1.45,-1.65,pale,[-.84,.85,-2],30,true));
        practicals.push(practical(room,m,1.64,-4.12,0x52887b,[-.46,.32,-4.55],14));
        practicals.push(practical(room,m,2.35,-4.81,warm,[2.12,.63,-4.7],3.7,false,true));
        features.rack=makeRack(room,m,2.73,-3.32,-Math.PI/2);
        wallCage(room,m,1.88,1.47,-5.16);
        box(room,m.floor,1.5,.031,4.31,-.85,.022,-2.94).receiveShadow=true;
        floorShade(room,m.shadow,2.20,1.0,2.61,-3.28);
    }
    if(id===2) {
        marker(room,['02','ЩИТОВАЯ'],-1.37,2.56,-5.22);
        makeRack(room,m,1.98,-4.13,.24);
        features.rack=makeRack(room,m,3.01,-1.3,-Math.PI/2);
        for(let j=0;j<3;j++){
            wallCage(room,m,-2.63+j*.75,1.62,-5.12);
        }
        tube(room,m.cable,.045,[[-2.8,.021,-4.78],[-2.44,.022,-3.86],[-1.5,.023,-2.74],[-1.7,.022,-1.68],[-2.4,.022,-.71]]);
        practicals.push(practical(room,m,1.32,-1.09,warm,[.85,.66,-2.18],35,true));
        practicals.push(practical(room,m,-1.74,-3.88,0xe1b789,[-1.82,.98,-4.75],13));
        practicals.push(practical(room,m,2.95,-4.74,0x9cd3a2,[1.55,.61,-4.83],5.3,false,true));
        floorShade(room,m.shadow,2.14,1.04,2.75,-1.25);
    }
    if(id===3) {
        marker(room,['03','НАСОСНАЯ'],.31,2.62,-5.22);
        anglePosts(room,m,.95,-2.99,0);
        const intake=new T.Group();intake.position.set(-2.51,.30,-4.89);room.add(intake);
        for(let i=0;i<3;i++){
            const p=new T.Group();p.position.x=i*.66;intake.add(p);
            pipe(p,m.pipe,.118,[0,0,.58],[0,2.08,.58],14);
            pipe(p,m.pipe,.118,[0,2.08,.58],[0,2.34,.04],14);
            for(const y of [.1,.82,1.69]) disc(p,m.steel,.162,.09,0,y,.58,16);
            const valve=new T.Mesh(new T.TorusGeometry(.31,.034,12,24),m.lamp);
            valve.position.set(0,1.14,.82);p.add(valve);
            for(let j=0;j<3;j++){
                const bb=box(p,m.lamp,.042,.56,.05,0,1.14,.82);bb.rotateZ(j*Math.PI/3);
            }
            const c=disc(p,m.hardware,.075,.08,0,1.14,.82,12);c.rotation.x=Math.PI/2;
        }
        practicals.push(practical(room,m,-1.30,-1.76,cold,[-.84,.71,-2.91],31,true));
        practicals.push(practical(room,m,.45,-4.44,0x88aab2,[-1.32,.51,-4.8],10));
        practicals.push(practical(room,m,2.51,-4.91,warm,[1.20,.49,-4.97],5,false,true));
        wallCage(room,m,2.36,1.49,-5.12);
        features.rack=makeRack(room,m,-2.94,-2.36,Math.PI/2);
        floorShade(room,m.shadow,2.50,1.66,-1.8,-4.34);
    }
    if(id>0){
        const cluePos=[null,[-.78,.40,-2.02],[.64,.40,-1.53],[-.86,.40,-1.82]][id];
        const [cx,cy,cz]=cluePos;
        stanchion(room,m,cx,0,cz,`Р-${id}`);
        floorShade(room,m.shadow,1.0,1.0,cx,cz);
        const painted=new T.MeshStandardMaterial({ color:0x9d8b63, roughness:.89 });
        for(const xSign of [-1,1]) for(const zSign of [-1,1]){
            box(room,painted,.14,.012,.014,cx+xSign*.325,.009,cz+zSign*.45);
            box(room,painted,.014,.012,.14,cx+xSign*.395,.009,cz+zSign*.38);
        }
        const clue=deviceFallback(room,m,id);
        clue.position.set(cx,cy,cz);
        Object.assign(features,{clue,cluePos});
    }
    features.details = ash(room,m,0,-1.68);
    return { ...features, practicals };
}

function materialSet() {
    const floor=grit(552,[87,90,80],true);floor.repeat.set(7,8);
    const concrete=grit(419,[116,120,105],false);concrete.repeat.set(5,2);
    const lower=grit(150,[54,78,70],false);lower.repeat.set(5,1.3);
    const steel=grit(433,[65,67,61],true);steel.repeat.set(2,2);
    const desk=grit(688,[96,70,44],false);desk.repeat.set(2,2);
    return {
        floor:textureMaterial(floor,{roughness:.71}),
        concrete:textureMaterial(concrete),
        ceiling:textureMaterial(concrete,{color:0x99978c}),
        lower:textureMaterial(lower,{metalness:.22,roughness:.65}),
        rail:textureMaterial(steel,{color:0x7d8074,metalness:.45,roughness:.51}),
        steel:textureMaterial(steel,{metalness:.55,roughness:.57}),
        hardware:textureMaterial(steel,{color:0x60685e,metalness:.34}),
        rib:textureMaterial(steel,{color:0x494e49,metalness:.28}),
        shutter:textureMaterial(steel,{color:0x999a8a,metalness:.42}),
        pipe:textureMaterial(steel,{color:0xc2aa99,metalness:.54,roughness:.50}),
        lamp:new T.MeshStandardMaterial({color:0xaa633a,metalness:.35,roughness:.51}),
        desk:textureMaterial(desk,{roughness:.66}),
        cable:new T.MeshStandardMaterial({color:0x272925,roughness:.86}),
        shadow:new T.MeshBasicMaterial({map:radialShadow(), transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1}),
        dust:dustMaterial(),
    };
}

function fitted(original, normalized, axis, name) {
    const media=cloneRig(original);
    media.updateMatrixWorld(true);
    const b=new T.Box3().setFromObject(media);
    const size=b.getSize(new T.Vector3());
    if(size[axis]<.001) return null;
    const c=b.getCenter(new T.Vector3());
    media.position.add(new T.Vector3(-c.x,-b.min.y,-c.z));
    const o=new T.Group();
    o.name=name;
    o.add(media);
    o.scale.setScalar(normalized/size[axis]);
    return {o,media,size};
}

function put(sceneG, model, options) {
    if(!model || !sceneG) return null;
    const {fit=1,axis='y',name='asset',at=[0,0,0],yaw=0,cast=true}=options;
    const item=fitted(model.scene,fit,axis,name);
    if(!item) return null;
    const {o}=item;
    o.rotation.y=yaw;
    o.position.set(...at);
    flagShadows(o,cast,true);
    sceneG.add(o);
    return item;
}

function adjustMaterials(node, tint, roughness) {
    const color=new T.Color(tint);
    node.traverse(obj => {
        if(!obj.isMesh) return;
        const adjust = mat => {
            const c=mat.clone();
            c.color?.multiply(color);
            if('roughness' in c) c.roughness=Math.max(c.roughness??0,roughness);
            if('metalness' in c) c.metalness=Math.min(c.metalness??0,.55);
            return c;
        };
        obj.material=Array.isArray(obj.material) ? obj.material.map(adjust) : adjust(obj.material);
    });
}

const threatPositions=[
    [ .03,.01,-5.75 ], [ .27,.01,-3.64 ], [1.01,.01,-3.04], [-1.77,.01,-3.73]
];
const threatYaw=[0,.85,-.83,.8];

async function loadModels() {
    const load = new GLTFLoader();
    const base=import.meta.env.BASE_URL;
    const slug = (id) => `${base}assets/models/${id}.glb`;
    const models={};
    const ids=['robot','monitor','door','desk','prop','crt','locker'];
    await Promise.all(ids.map(async id => {
        try {
            models[id]=await loadModel(load,slug(id));
        } catch (error) {
            // A corrupted deployment must be surfaced, rather than silently pretending to have the licensed mesh.
            throw new Error('Required game model failed to load: '+id,{cause:error});
        }
    }));
    return models;
}

function addModels(rooms, art, models) {
    const {robot,door,monitor,desk,prop,crt,locker}=models;
    if(door){
        for(const [id,x,z] of [[1,-.83,-5.11],[2,1.71,-5.12],[3,.95,-5.09]]) {
            const a=put(rooms[id],door,{fit:2.32,axis:'y',at:[x,0,z],name:'downloaded hatch'});
            if(a) adjustMaterials(a.o,0xc0ad96,.59);
        }
    }
    if(desk){
        const consoleDesk=put(art[0].desk,desk,{fit:.91,axis:'y',at:[0,0,.03],yaw:0,name:'downloaded operator console'});
        if(consoleDesk){
            art[0].provisionalDesk.forEach(child=>{child.visible=false;});
            adjustMaterials(consoleDesk.o,0xb5b7a5,.64);
        }
        const offAxisDesk=put(rooms[2],desk,{fit:.84,axis:'y',at:[-2.24,0,-2.62],yaw:.25,name:'downloaded utility bench'});
        if(offAxisDesk) adjustMaterials(offAxisDesk.o,0xb7b2a1,.66);
    }
    if(crt){
        const crtFit=put(art[0].desk,crt,{fit:.61,axis:'y',at:[-.72,.932,-.21],yaw:.17,name:'downloaded Poly Haven CRT'});
        if(crtFit){
            art[0].monitor.visible=false;
            adjustMaterials(crtFit.o,0xd1c1a8,.65);
            const phosphor=screenTexture();
            planar(crtFit.o,new T.MeshBasicMaterial({map:phosphor,transparent:true,color:0x79a187,toneMapped:true}),.348,.268,-.093,.218,.221);
            const softGlow=new T.PointLight(0x71bf9d,.56,1.75,2);
            softGlow.position.set(-.73,1.17,.23);
            art[0].desk.add(softGlow);
        }
    }
    if(locker){
        for(const [id,x,z,yaw,height] of [[0,2.77,-4.58,-.16,2.26],[1,2.89,-4.58,-.16,2.11],[2,2.76,-4.98,0,2.03],[3,2.67,-4.83,0,2.19]]){
            const fixture=put(rooms[id],locker,{fit:height,axis:'y',at:[x,0,z],yaw,name:'downloaded equipment locker'});
            if(fixture) adjustMaterials(fixture.o,0xafaf98,.6);
        }
    }
    if(monitor){
        put(art[0].desk,monitor,{fit:.42,axis:'y',at:[.16,.95,-.29],yaw:.44,name:'downloaded secondary monitor'});
        put(rooms[2],monitor,{fit:.38,axis:'y',at:[2.68,.92,-1.30],yaw:-Math.PI/2,name:'downloaded rack monitor'});
        put(rooms[1],monitor,{fit:.32,axis:'y',at:[2.69,.92,-3.18],yaw:-Math.PI/2,name:'downloaded rack monitor'});
    }
    if(prop){
        for (const [level, x, yaw] of [[.285,.23,.45],[.916,-.38,-.3]]) {
            const unit=put(art[0].rack,prop,{fit:.52,axis:'z',at:[x,level,0],yaw,name:'downloaded spare relay'});
            if(unit) adjustMaterials(unit.o,0xa0a293,.7);
        }
    }
    for(let i=1;i<4;i++){
        if(prop){
            const clue=put(art[i].clue,prop,{fit:1.04,axis:'z',name:'downloaded relay anomaly'});
            if(clue){
                // Keep the luminous electrical collar as a silhouette aid when the cell is viewed from a high lens.
                art[i].clue.children.forEach(child => {
                    if(child!==clue.o && child.position.y>.18) child.visible=false;
                });
                art[i].clueModel=clue.o;
                clue.o.rotation.y=[0,.18,-.34,.42][i];
                const rack=put(art[i].rack,prop,{fit:.57,axis:'z',at:[-.34,.29,0],name:'downloaded field equipment'});
                if(rack) adjustMaterials(rack.o,0x959c89,.72);
            }
        }
        if(desk && i===3){
            put(rooms[i],desk,{fit:.86,axis:'y',at:[2.25,0,-3.35],yaw:-Math.PI/2,name:'downloaded maintenance bench'});
        }
    }
    return rooms.map((room,i)=>{
        if(!robot) return null;
        const creep=put(room,robot,{fit:i===0?2.16:2.12,axis:'y',name:'downloaded animated station operator',at:threatPositions[i],yaw:threatYaw[i]});
        if(!creep) return null;
        adjustMaterials(creep.o,0x939287,.51);
        creep.o.traverse(obj=>{
            if(obj.isMesh && obj.material?.name==='Main'){
                obj.material.color.setHex(0x584239);
                obj.material.roughness=.66;
            }
            if(obj.isMesh && obj.material?.name==='Black' && obj.parent?.name.toLowerCase().includes('head')){
                obj.geometry.computeBoundingBox();
                const b=obj.geometry.boundingBox;
                const eyeTint=new T.MeshBasicMaterial({color:0xe98e36});
                for(const side of [-1,1]){
                    const pin=new T.Mesh(new T.SphereGeometry(.00069,12,8),eyeTint);
                    pin.position.set(side*(b.max.x-b.min.x)*.297,b.min.y-.00015,(b.min.z+b.max.z)*.5);
                    obj.add(pin);
                }
            }
        });
        const clips=robot.animations;
        const clip=clips.find(c=>/(^|\b|_)(idle|walk)/i.test(c.name)) || clips.find(c=>/idle|walk/i.test(c.name)) || clips[0];
        let mixer=null;
        if(clip){
            mixer=new T.AnimationMixer(creep.media);
            const act=mixer.clipAction(clip);
            act.play();
            act.timeScale=i===0?.81:.68;
        }
        creep.o.visible=false;
        return {node:creep.o,mixer};
    });
}

export async function createScene(canvas) {
    const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    renderer.setClearColor(0x101715,1);
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.15;
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    const scene=new T.Scene();
    scene.fog=new T.FogExp2(0x121914,.061);
    scene.background=new T.Color(0x111814);
    const ambient=new T.HemisphereLight(0xb2c6bb,0x736855,1.1);
    scene.add(ambient);
    const front=new T.DirectionalLight(0xcfd6c1,.42);
    front.position.set(-1.7,3.8,5.6);scene.add(front);
    const camera=new T.PerspectiveCamera(64,1,.065,40);
    const mat=materialSet();
    const rooms = channelLayouts.map(() => {
        const room=new T.Group();scene.add(room);return room;
    });
    const art=rooms.map((room,i)=>makeup(room,mat,i));
    const modelLib=await loadModels();
    const creatures=addModels(rooms,art,modelLib);
    let elapsed=0, view=-1, aspect=1, globalShutter=1;
    const cameraFocus=new T.Vector3();
    const rememberedClues=art.map(a=>a.cluePos ? new T.Vector3(...a.cluePos) : null);

    function lens() {
        const defaultFov=channelLayouts[Math.max(0,view)].fov;
        camera.fov=Math.min(106,2*Math.atan(Math.tan(T.MathUtils.degToRad(defaultFov*.5))*Math.max(1,1.30/aspect))*180/Math.PI);
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
    }
    function resize() {
        const rect=canvas.getBoundingClientRect();
        const w=Math.round(rect.width || canvas.clientWidth || innerWidth);
        const h=Math.round(rect.height || canvas.clientHeight || innerHeight);
        aspect=Math.max(.2,w/Math.max(h,1));
        renderer.setSize(w,Math.max(h,1),false);
        lens();
    }

    function update(state={},dt=0) {
        const t=Math.min(.07,Math.max(0,dt));
        const active=state.phase==='playing';
        elapsed += t*(active?1:.32);
        const next=Number.isInteger(state.view)&&state.view>=0&&state.view<=3 ? state.view : 0;
        if(next!==view){
            view=next;
            rooms.forEach((g,i)=>g.visible=i===view);
            lens();
        }
        const layout=channelLayouts[view];
        camera.position.set(...layout.eye);
        cameraFocus.set(...layout.target);
        if(view===0){
            camera.position.x += .018*Math.sin(elapsed*.82);
            camera.position.y += .011*Math.sin(elapsed*1.12);
            cameraFocus.y += .010*Math.sin(elapsed*.93);
        }
        camera.lookAt(cameraFocus);
        if(view>0) camera.rotateZ([0,.014,-.018,.021][view]);
        const rear=art[0];
        globalShutter=T.MathUtils.lerp(globalShutter,state.shutter?0:1,1-Math.exp(-t*13));
        rear.shutter.position.y=2.69+globalShutter*2.52;
        rear.statusMat.color.setHex(state.shutter ? 0x9e472d : 0x317a5c);
        rear.statusMat.emissive.setHex(state.shutter ? 0xff794a : 0x64ffb9);
        const anomaly=state.anomaly?.cam===view ? state.anomaly.kind : null;
        const outage=anomaly==='blackout';
        const low=(state.power??100)<18;
        const current=art[view];
        ambient.color.setHex(layout.tint);
        ambient.intensity=outage?.09:layout.ambient*(low?.76:1);
        front.intensity=outage?.025:.48;
        scene.fog.color.setHex(outage?0x0d120e:0x121914);
        scene.fog.density=outage?.125:.053;
        current.practicals.forEach((fixture,j)=>{
            const buzz=(j===0 && (outage||low)) ? (.9+.1*Math.sin(elapsed*33)) : 1;
            const factors=outage?(fixture.emergency ? 1.45 : .015) : (low && !fixture.emergency ? .76 : 1);
            fixture.light.intensity = fixture.power * factors*buzz;
            fixture.diffuserMat.emissiveIntensity = 1.75*factors;
        });
        if(view>0 && current.clue){
            current.clue.visible=anomaly!=='missing';
            current.clue.position.copy(rememberedClues[view]);
            current.clue.rotation.y = 0;
            if(anomaly==='moved'){
                current.clue.position.x+=[0,1.16,-1.14,1.52][view];
                current.clue.position.y-=.40;
                current.clue.position.z+=.46;
                current.clue.rotation.y=.73;
            }
        }
        current.details.rotation.y=.014*Math.sin(elapsed*.38);
        current.details.position.y=.018*Math.sin(elapsed*.81);
        const threatIndex=state.threat===4?0:state.threat;
        creatures.forEach((c,i)=>{
            if(!c) return;
            const present = threatIndex===i && state.threat>0;
            c.node.visible=present && (active || state.phase==='paused' || state.phase==='lost');
            if(i!==view||!c.node.visible) return;
            if(active) c.mixer?.update(t);
            const mainThreat=threatPositions[i];
            c.node.rotation.y=threatYaw[i]+Math.sin(elapsed*.94)*.09;
            c.node.position.x=mainThreat[0]+Math.sin(elapsed*1.27)*.11;
            c.node.position.z=mainThreat[2]+Math.sin(elapsed*.77)*.075+(i===0&&state.phase==='lost'?.87:0);
            c.node.position.y=mainThreat[1]+Math.sin(elapsed*2.12)*.012;
        });
    }
    resize();
    update({view:0,shutter:false,power:100},.5);
    // Initial view should never briefly show a shutter that isn't closed in game state.
    rearSetOpen();
    function rearSetOpen(){ art[0].shutter.position.y=5.21; }
    return { update, resize, render:()=>renderer.render(scene,camera), dispose:()=>{renderer.dispose();} };
}
