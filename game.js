import * as THREE from 'three';

const $ = id => document.getElementById(id);
const fa = n => Math.floor(n).toLocaleString('fa-IR');
const saveKey = 'taxi_city_save_v1';
const defaults = {money:1200,score:0,level:1,completed:0,owned:[0],car:0,engine:0,brakes:0,color:'#f5c21b',quality:'high',weather:'sun'};
let data = {...defaults};
try { data = {...defaults,...JSON.parse(localStorage.getItem(saveKey)||'{}')}; } catch {}
const cars = [
  {name:'تاکسی شهری',price:0,speed:30,color:'#f5c21b',desc:'خودروی اقتصادی و قابل اعتماد'},
  {name:'سدان اسپرت',price:4200,speed:42,color:'#d83b36',desc:'شتاب بیشتر و فرمان‌پذیری بهتر'},
  {name:'لیموزین لوکس',price:9500,speed:52,color:'#e6e9ef',desc:'سفرهای ویژه با پاداش بیشتر'},
  {name:'کوپه برقی',price:15000,speed:60,color:'#45c5b5',desc:'سریع، آرام و مدرن'}
];
let scene,camera,renderer,clock,car,carBody,carCabin,headlights=[],world=[];
let running=false,paused=false,gameStarted=false,cameraMode=0;
let speed=0,steer=0,heading=0,position=new THREE.Vector3(0,0,0);
let controls={gas:false,brake:false,left:false,right:false,handbrake:false};
let passenger=null,destination=null,missionActive=false,missionPicked=false,missionTime=0,missionTotal=0;
let rain=null, rainVel=null, traffic=[], pedestrians=[], trafficTimer=0;
const citySize=420, roadWidth=13, roadGap=42;

function persist(){localStorage.setItem(saveKey,JSON.stringify(data));updateHUD();}
function updateHUD(){
  $('money').textContent=fa(data.money);$('level').textContent=fa(data.level);$('score').textContent=fa(data.score);
  $('menuMoney').textContent=fa(data.money);$('menuLevel').textContent=fa(data.level);
  $('speed').textContent=fa(Math.abs(speed)*2.8);
}
function toast(msg){$('missionToast').textContent=msg;$('missionToast').classList.remove('hidden');setTimeout(()=>$('missionToast').classList.add('hidden'),2200);}
function showPanel(id){document.querySelectorAll('.panel').forEach(p=>p.classList.add('hidden'));$(id).classList.remove('hidden');}
function closePanels(){document.querySelectorAll('.panel').forEach(p=>p.classList.add('hidden'));}
function init3D(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x9bb7cc);scene.fog=new THREE.Fog(0x9bb7cc,100,370);
  camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,700);
  renderer=new THREE.WebGLRenderer({antialias:data.quality!=='low'});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,data.quality==='high'?1.7:1.15));
  renderer.shadowMap.enabled=data.quality!=='low';renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  $('game').appendChild(renderer.domElement);
  clock=new THREE.Clock();
  const hemi=new THREE.HemisphereLight(0xcce7ff,0x35402f,2.1);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xffedc4,2.5);sun.position.set(-80,120,60);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);
  buildCity();buildCar();createTraffic();createPedestrians();setWeather(data.weather);animate();
}
function mat(color,rough=.8,metal=0){return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});}
function box(w,h,d,material,x,y,z,parent=scene){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function buildCity(){
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(citySize,citySize),mat(0x526653));ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;scene.add(ground);
  const roadMat=mat(0x303944,.95),lineMat=mat(0xe4d8a6),sideMat=mat(0x9ba2a2);
  for(let i=-4;i<=4;i++){
    const p=i*roadGap;
    const r1=new THREE.Mesh(new THREE.PlaneGeometry(citySize,roadWidth),roadMat);r1.rotation.x=-Math.PI/2;r1.position.set(0,.01,p);scene.add(r1);
    const r2=new THREE.Mesh(new THREE.PlaneGeometry(roadWidth,citySize),roadMat);r2.rotation.x=-Math.PI/2;r2.position.set(p,.012,0);scene.add(r2);
    for(let k=-190;k<200;k+=9){box(.22,.025,3,lineMat,k,.04,p);box(3,.025,.22,lineMat,p,.04,k);}
    const s1=new THREE.Mesh(new THREE.PlaneGeometry(citySize,1.8),sideMat);s1.rotation.x=-Math.PI/2;s1.position.set(0,.02,p+roadWidth/2+1.3);scene.add(s1);
    const s2=new THREE.Mesh(new THREE.PlaneGeometry(1.8,citySize),sideMat);s2.rotation.x=-Math.PI/2;s2.position.set(p+roadWidth/2+1.3,.02,0);scene.add(s2);
  }
  const buildingColors=[0x71899c,0x9b8c80,0x7d8c91,0x9d9a8b,0x647b88,0xb0a18a];
  for(let x=-190;x<=190;x+=21)for(let z=-190;z<=190;z+=21){
    if(Math.abs(x%roadGap)<11||Math.abs(z%roadGap)<11)continue;
    const h=10+Math.random()*40,w=9+Math.random()*6,d=9+Math.random()*6;
    const b=box(w,h,d,mat(buildingColors[Math.floor(Math.random()*buildingColors.length)]),x,h/2,z);
    if(Math.random()>.72){const roof=box(w*.45,2,d*.45,mat(0x414e5a),x,h+1,z);roof.castShadow=false;}
    // Window bands
    for(let yy=3;yy<h-2;yy+=4){for(let xx=-w/2+1;xx<w/2;xx+=2.5){box(.9,1.2,.08,mat(0x9ed2df,.35,.2),x+xx,yy,z+d/2+.05);}}
  }
  // Park
  const park=box(32,.3,32,mat(0x39734b),63,.05,63);park.position.y=.05;
  for(let i=0;i<18;i++){const x=49+Math.random()*28,z=49+Math.random()*28;const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,3,7),mat(0x68472d));trunk.position.set(x,1.5,z);scene.add(trunk);const crown=new THREE.Mesh(new THREE.SphereGeometry(2.2,8,7),mat(0x2d8148));crown.position.set(x,4,z);crown.castShadow=true;scene.add(crown);}
  // Petrol station
  box(18,.3,12,mat(0xb7b9b6),-65,.1,65);box(15,.5,2,mat(0xd52f28),-65,4,60);box(2,7,2,mat(0xe8e8e8),-70,3,66);box(2,7,2,mat(0xe8e8e8),-60,3,66);
  for(let i=0;i<4;i++){box(2,2,1.2,mat(0xe9e9e9),-71+i*4,1,65);}
  // street lamps
  for(let x=-180;x<=180;x+=42)for(let z=-180;z<=180;z+=42){if(Math.abs(x%roadGap)>8&&Math.abs(z%roadGap)>8)continue;const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,6,6),mat(0x303b43));pole.position.set(x+8,3,z+8);scene.add(pole);const bulb=new THREE.PointLight(0xffd88b,0,18);bulb.position.set(x+8,6,z+8);scene.add(bulb);}
}
function buildCar(){
  car=new THREE.Group();car.position.set(0,.7,0);scene.add(car);
  const bodyMat=mat(data.color,.38,.2),black=mat(0x111923,.3),glass=mat(0x6da0b6,.22,.25);
  carBody=box(2.4,.75,4.4,bodyMat,0,0,0,car);carCabin=box(1.8,.85,2.25,glass,0,.68,-.25,car);
  box(1.9,.18,2.1,bodyMat,0,1.12,-.25,car);
  box(.55,.18,.55,mat(0xffffff,.2),-.78,.1,2.22,car);box(.55,.18,.55,mat(0xffffff,.2),.78,.1,2.22,car);
  for(const x of [-1.22,1.22])for(const z of [-1.45,1.45]){
    const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.28,18),black);wheel.rotation.z=Math.PI/2;wheel.position.set(x,-.25,z);wheel.castShadow=true;car.add(wheel);
  }
  const sign=box(.7,.22,.3,mat(0xffe26b),0,1.55,-.25,car);
  box(.35,.08,.08,mat(0xffffff),-.8,.25,-2.2,car);box(.35,.08,.08,mat(0xffffff),.8,.25,-2.2,car);
  const lampMat=new THREE.MeshStandardMaterial({color:0xfff0b0,emissive:0xffcc66,emissiveIntensity:1.5});
  for(const x of [-.78,.78]){const l=box(.48,.22,.08,lampMat,x,.05,-2.22,car);headlights.push(l);}
  updateCarColor();
}
function updateCarColor(){if(carBody){carBody.material=mat(data.color,.38,.2);car.children[6].material=mat(data.color,.38,.2);}}
function createTraffic(){
  for(let i=0;i<18;i++){
    const g=new THREE.Group();const c=mat([0x4c83b6,0xb8b8b8,0x9a4540,0xeeeeee,0x343b46][i%5]);
    box(1.8,.6,3.3,c,0,0,0,g);box(1.4,.6,1.5,mat(0x6e9aa9),0,.55,-.1,g);
    g.position.set((Math.floor(Math.random()*8)-4)*roadGap,.55,(Math.floor(Math.random()*8)-4)*roadGap);g.userData.dir=Math.random()>.5?1:-1;g.userData.axis=Math.random()>.5?'x':'z';scene.add(g);traffic.push(g);
  }
}
function createPedestrians(){
  for(let i=0;i<35;i++){const g=new THREE.Group();const shirt=mat([0xd46a48,0x4777a8,0x5d9b6b,0xb5a14a][i%4]);const torso=new THREE.Mesh(new THREE.CylinderGeometry(.25,.32,1,7),shirt);torso.position.y=.9;g.add(torso);const head=new THREE.Mesh(new THREE.SphereGeometry(.23,8,8),mat(0xc58d68));head.position.y=1.58;g.add(head);g.position.set((Math.random()-.5)*350,0,(Math.random()-.5)*350);scene.add(g);pedestrians.push(g);}
}
function setWeather(mode){
  data.weather=mode;scene.fog.color.set(mode==='rain'?0x586b7c:0x9bb7cc);scene.background.set(mode==='rain'?0x586b7c:0x9bb7cc);
  if(rain){scene.remove(rain);rain.geometry.dispose();rain.material.dispose();rain=null;}
  if(mode==='rain'){
    const geo=new THREE.BufferGeometry(),pts=[];for(let i=0;i<1200;i++)pts.push((Math.random()-.5)*180,Math.random()*65,(Math.random()-.5)*180);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));rain=new THREE.Points(geo,new THREE.PointsMaterial({color:0xbad8eb,size:.13,transparent:true,opacity:.65}));scene.add(rain);
  }
}
function missionStart(){
  if(missionActive){toast('ابتدا مأموریت فعلی را تمام کن.');return;}
  const points=[[-126,-126],[126,126],[-126,84],[84,-126],[0,168],[168,0],[-168,0],[0,-168]];
  const p=points[Math.floor(Math.random()*points.length)];
  passenger=new THREE.Group();const body=new THREE.Mesh(new THREE.CylinderGeometry(.35,.4,1.3,8),mat(0x3f8dca));body.position.y=.8;passenger.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.28,9,8),mat(0xd2a07d));head.position.y=1.65;passenger.add(head);passenger.position.set(p[0],0,p[1]);scene.add(passenger);
  destination=null;missionActive=true;missionPicked=false;missionTime=95;missionTotal=95;
  $('missionCard').classList.remove('hidden');$('pickupBtn').classList.remove('hidden');$('finishBtn').classList.add('hidden');
  $('missionTitle').textContent='مسافر منتظر است';$('missionText').textContent='به نشانگر آبی نزدیک شو و مسافر را سوار کن.';$('destination').textContent='مقصد: محل مسافر';
  toast('مأموریت تازه پیدا شد!');
}
function pickup(){
  if(!missionActive||missionPicked)return;
  if(car.position.distanceTo(passenger.position)>8){toast('برای سوار کردن مسافر نزدیک‌تر شو.');return;}
  scene.remove(passenger);passenger=null;missionPicked=true;
  const opts=[[-168,126],[168,-126],[126,168],[-126,-168],[0,0]];
  const p=opts[Math.floor(Math.random()*opts.length)];
  destination=new THREE.Vector3(p[0],0,p[1]);
  const marker=new THREE.Mesh(new THREE.CylinderGeometry(2,2,.25,20),new THREE.MeshStandardMaterial({color:0x2de0d1,emissive:0x0d897e}));marker.position.copy(destination);marker.position.y=.2;scene.add(marker);destination.userDataMarker=marker;
  missionTime=110;missionTotal=110;$('pickupBtn').classList.add('hidden');$('finishBtn').classList.remove('hidden');
  $('missionTitle').textContent='مسافر سوار شد';$('missionText').textContent='به مقصد سبزآبی روی نقشه برو.';$('destination').textContent='مقصد: '+fa(Math.round(p[0]))+'، '+fa(Math.round(p[1]));
  toast('مسافر سوار شد؛ حرکت کن!');
}
function finishMission(){
  if(!missionActive||!missionPicked)return;
  if(car.position.distanceTo(destination)>10){toast('هنوز به مقصد نرسیده‌ای.');return;}
  if(destination.userDataMarker)scene.remove(destination.userDataMarker);
  const reward=Math.max(250,Math.round(600+missionTime*7+(Math.abs(speed)<25?150:0)));
  data.money+=reward;data.score+=100;data.completed++;data.level=1+Math.floor(data.score/500);
  missionActive=false;missionPicked=false;destination=null;$('missionCard').classList.add('hidden');persist();
  toast('مأموریت کامل شد! پاداش: '+fa(reward)+' تومان');
}
function updateDriving(dt){
  const maxSpeed=(cars[data.car].speed+data.engine*5)/3.6;
  if(controls.gas)speed+=12*dt*(1+data.engine*.08);
  if(controls.brake)speed-=16*dt;
  if(!controls.gas&&!controls.brake)speed*=Math.pow(.985,dt*60);
  if(controls.handbrake)speed*=Math.pow(.94,dt*60);
  speed=THREE.MathUtils.clamp(speed,-maxSpeed*.35,maxSpeed);
  const steerInput=(controls.left?1:0)-(controls.right?1:0);
  steer=THREE.MathUtils.damp(steer,steerInput,7,dt);
  heading+=steer*speed*.042*dt;
  car.rotation.y=heading;
  const forward=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));
  car.position.addScaledVector(forward,speed*dt);
  car.position.x=THREE.MathUtils.clamp(car.position.x,-202,202);car.position.z=THREE.MathUtils.clamp(car.position.z,-202,202);
  // Gentle collision response with traffic and buildings
  for(const t of traffic){if(car.position.distanceTo(t.position)<2.7){speed*=.72;}}
  position.copy(car.position);
  const target=new THREE.Vector3(car.position.x-Math.sin(heading)*12,7+cameraMode*2,car.position.z-Math.cos(heading)*12);
  if(cameraMode===1)target.set(car.position.x,2.1,car.position.z);
  camera.position.lerp(target,1-Math.pow(.001,dt));camera.lookAt(car.position.x,1.1,car.position.z);
  if(missionActive){
    missionTime-=dt;
    $('missionTime').textContent=fa(Math.max(0,Math.ceil(missionTime)))+' ثانیه';
    if(missionTime<=0){missionActive=false;missionPicked=false;if(passenger)scene.remove(passenger);if(destination?.userDataMarker)scene.remove(destination.userDataMarker);$('missionCard').classList.add('hidden');toast('زمان مأموریت تمام شد.');}
    if(!missionPicked&&passenger){passenger.rotation.y+=dt;passenger.position.y=.08+Math.sin(performance.now()*.004)*.08;}
  }
  updateHUD();
}
function updateTraffic(dt){
  for(const t of traffic){const v=8*dt*t.userData.dir;if(t.userData.axis==='x')t.position.x+=v;else t.position.z+=v;if(Math.abs(t.position.x)>195||Math.abs(t.position.z)>195){t.position.x=(Math.random()-.5)*300;t.position.z=(Math.random()-.5)*300;}}
  for(const p of pedestrians){p.position.x+=Math.sin(performance.now()*.0003+p.position.z)*dt*.6;p.rotation.y=Math.sin(performance.now()*.0005)*.1;}
  if(rain){const a=rain.geometry.attributes.position;for(let i=0;i<a.count;i++){a.array[i*3+1]-=35*dt;if(a.array[i*3+1]<0)a.array[i*3+1]=65;}a.needsUpdate=true;}
}
function drawMap(canvas,big=false){
  if(!canvas)return;const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#182a3d';ctx.fillRect(0,0,w,h);
  const scale=w/420;ctx.save();ctx.translate(w/2,h/2);
  ctx.strokeStyle='#65717b';ctx.lineWidth=roadWidth*scale;
  for(let i=-4;i<=4;i++){ctx.beginPath();ctx.moveTo(-210*scale,i*roadGap*scale);ctx.lineTo(210*scale,i*roadGap*scale);ctx.stroke();ctx.beginPath();ctx.moveTo(i*roadGap*scale,-210*scale);ctx.lineTo(i*roadGap*scale,210*scale);ctx.stroke();}
  if(passenger){ctx.fillStyle='#39c5ff';ctx.beginPath();ctx.arc(passenger.position.x*scale,passenger.position.z*scale,5,0,Math.PI*2);ctx.fill();}
  if(destination){ctx.fillStyle='#40f0ce';ctx.beginPath();ctx.arc(destination.x*scale,destination.z*scale,6,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#ffd33d';ctx.save();ctx.translate(car.position.x*scale,car.position.z*scale);ctx.rotate(-heading);ctx.fillRect(-4,-7,8,14);ctx.restore();
  ctx.restore();
}
function animate(){
  requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);
  if(running&&!paused){updateDriving(dt);updateTraffic(dt);}
  else updateTraffic(dt*.3);
  if(scene&&renderer){renderer.render(scene,camera);drawMap($('minimap'));if(!$('mapPanel').classList.contains('hidden'))drawMap($('bigMap'),true);}
}
function startGame(){
  if(!scene)init3D();
  gameStarted=true;running=true;paused=false;closePanels();
  $('hud').classList.remove('hidden');$('minimap-wrap').classList.remove('hidden');$('missionCard').classList.remove('hidden');$('helpHint').classList.remove('hidden');
  if(innerWidth<800)$('mobileControls').classList.remove('hidden');
  else $('mobileControls').classList.add('hidden');
  if(!missionActive)missionStart();
}
function openGarage(){renderGarage();$('garagePanel').classList.remove('hidden');}
function renderGarage(){
  $('carList').innerHTML='';
  cars.forEach((c,i)=>{
    const owned=data.owned.includes(i),selected=data.car===i;
    const div=document.createElement('div');div.className='car-card';
    div.innerHTML=`<strong>${c.name}</strong><p>${c.desc}</p><p>سرعت پایه: ${fa(c.speed)} | قیمت: ${fa(c.price)}</p><button>${selected?'خودروی انتخاب‌شده':owned?'انتخاب خودرو':'خرید خودرو'}</button>`;
    div.querySelector('button').onclick=()=>{
      if(owned){data.car=i;data.color=c.color;updateCarColor();persist();renderGarage();toast('خودرو انتخاب شد.');}
      else if(data.money>=c.price){data.money-=c.price;data.owned.push(i);data.car=i;data.color=c.color;updateCarColor();persist();renderGarage();toast('خودرو خریداری شد!');}
      else toast('موجودی کافی نیست.');
    };
    $('carList').appendChild(div);
  });
  $('engineCost').textContent='('+fa(800+data.engine*650)+' تومان)';
  $('brakeCost').textContent='('+fa(650+data.brakes*550)+' تومان)';
}
function upgrade(type){
  const cost=type==='engine'?800+data.engine*650:650+data.brakes*550;
  if(data.money<cost){toast('پول کافی نداری.');return;}
  if((type==='engine'?data.engine:data.brakes)>=5){toast('این بخش به حداکثر ارتقا رسیده است.');return;}
  data.money-=cost;data[type]++;persist();renderGarage();toast('ارتقا با موفقیت انجام شد.');
}
function bindUI(){
  $('startBtn').onclick=startGame;$('continueBtn').onclick=startGame;
  $('garageBtn').onclick=openGarage;$('pauseGarageBtn').onclick=openGarage;
  $('shopBtn').onclick=()=>{$('shopSummary').textContent='موجودی شما: '+fa(data.money)+' تومان';$('shopPanel').classList.remove('hidden');};
  $('shopGarageBtn').onclick=()=>{$('shopPanel').classList.add('hidden');openGarage();};
  $('mapBtn').onclick=()=>{$('mapPanel').classList.remove('hidden');};
  $('pauseMapBtn').onclick=()=>{$('pausePanel').classList.add('hidden');$('mapPanel').classList.remove('hidden');};
  $('settingsBtn').onclick=()=>{$('settingsPanel').classList.remove('hidden');$('qualitySelect').value=data.quality;$('weatherSelect').value=data.weather;};
  $('settingsDone').onclick=()=>{data.quality=$('qualitySelect').value;setWeather($('weatherSelect').value);persist();$('settingsPanel').classList.add('hidden');toast('تنظیمات ذخیره شد. برای کیفیت جدید بازی را دوباره بارگذاری کن.');};
  $('pauseBtn').onclick=()=>{paused=true;$('pausePanel').classList.remove('hidden');};
  $('resumeBtn').onclick=()=>{paused=false;$('pausePanel').classList.add('hidden');};
  $('homeBtn').onclick=()=>{running=false;paused=false;$('hud').classList.add('hidden');$('minimap-wrap').classList.add('hidden');$('mobileControls').classList.add('hidden');$('helpHint').classList.add('hidden');$('missionCard').classList.add('hidden');showPanel('mainMenu');persist();};
  $('pickupBtn').onclick=pickup;$('finishBtn').onclick=finishMission;
  $('engineUpgrade').onclick=()=>upgrade('engine');$('brakeUpgrade').onclick=()=>upgrade('brakes');
  $('paintBtn').onclick=()=>{const colors=['#f5c21b','#e64b45','#3685c5','#f1f1f1','#38b9a2','#272d37'];let idx=colors.indexOf(data.color);data.color=colors[(idx+1)%colors.length];updateCarColor();persist();toast('رنگ خودرو تغییر کرد.');};
  $('garageBack').onclick=()=>{$('garagePanel').classList.add('hidden');};
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).classList.add('hidden'));
  $('mobileHorn').onclick=horn;$('mobileCamera').onclick=changeCamera;$('mobileHandbrake').onpointerdown=()=>controls.handbrake=true;$('mobileHandbrake').onpointerup=()=>controls.handbrake=false;
  document.querySelectorAll('[data-control]').forEach(b=>{
    const key=b.dataset.control;b.onpointerdown=e=>{e.preventDefault();controls[key]=true;};b.onpointerup=b.onpointerleave=()=>controls[key]=false;
  });
  window.addEventListener('keydown',e=>{if(e.repeat)return;const map={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'handbrake'};if(map[e.code]){controls[map[e.code]]=true;e.preventDefault();}if(e.code==='KeyC')changeCamera();if(e.code==='KeyE'&&missionActive){missionPicked?finishMission():pickup();}});
  window.addEventListener('keyup',e=>{const map={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'handbrake'};if(map[e.code])controls[map[e.code]]=false;});
  window.addEventListener('blur',()=>Object.keys(controls).forEach(k=>controls[k]=false));
  window.addEventListener('resize',()=>{if(camera&&renderer){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);if(innerWidth>=800)$('mobileControls').classList.add('hidden');else if(gameStarted)$('mobileControls').classList.remove('hidden');}});
}
function horn(){if(!running)return;try{const ctx=new (window.AudioContext||window.webkitAudioContext)();const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sawtooth';osc.frequency.value=390;gain.gain.value=.08;osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.22);}catch{}}
function changeCamera(){cameraMode=(cameraMode+1)%2;toast(cameraMode?'نمای نزدیک':'دوربین سوم‌شخص');}
bindUI();updateHUD();showPanel('mainMenu');
