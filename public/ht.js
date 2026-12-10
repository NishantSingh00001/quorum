const T=THREE,cv=document.getElementById('c'),r=new T.WebGLRenderer({canvas:cv,antialias:true});r.setSize(innerWidth,innerHeight,false);r.outputEncoding=T.sRGBEncoding;r.toneMapping=T.ACESFilmicToneMapping;r.shadowMap.enabled=true;
const sc=new T.Scene();sc.background=new T.Color(0x9fb4c8);const cam=new T.PerspectiveCamera(35,innerWidth/innerHeight,.1,50);cam.position.set(0,1.3,5);cam.lookAt(0,.9,0);
sc.add(new T.HemisphereLight(0xcfe3ff,0x4a4030,1.1));const sun=new T.DirectionalLight(0xfff1dc,2.6);sun.position.set(3,5,4);sun.castShadow=true;sc.add(sun);
const fl=new T.Mesh(new T.PlaneGeometry(20,20),new T.MeshStandardMaterial({color:0x6a7a5a,roughness:1}));fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;sc.add(fl);
const P=new URLSearchParams(location.search),sp=+P.get('s')||0,air=+P.get('a')||0;
T.Human.load().then(()=>{const hs=[];[-1.6,0,1.6].forEach((x,i)=>{const h=T.Human.make();h.root.position.x=x;sc.add(h.root);hs.push(h);});
let t=0;const ck=new T.Clock();(function f(){const dt=ck.getDelta();hs.forEach((h,i)=>h.pose(dt,{speed:[0,4.6,8.2][i]*(sp?1:1)||0,air:i==2?air:0}));r.render(sc,cam);window.__ok=1;requestAnimationFrame(f)})();});
